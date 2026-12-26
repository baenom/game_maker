#!/usr/bin/env python3
"""
Standalone ESP32 Retro-Go Config & Asset Generator for GitHub Actions.
Zero web-server dependencies: uses Python stdlib (+ Pillow optionally for RGB565 image arrays).
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import sys
import zipfile
from pathlib import Path
from typing import Any, Dict, List, Optional

try:
    from PIL import Image
except ImportError:  # pragma: no cover
    Image = None  # type: ignore

FLASH_BLOCKED_GPIOS = {6, 7, 8, 9, 10, 11}
INPUT_ONLY_GPIOS = {34, 35, 36, 39}
ADC1_GPIOS = {32, 33, 34, 35, 36, 39}
ADC2_GPIOS = {0, 2, 4, 12, 13, 14, 15, 25, 26, 27}
ALL_ADC_GPIOS = ADC1_GPIOS | ADC2_GPIOS

ESP32_ADC_MAP = {
    36: ("ADC_UNIT_1", "ADC_CHANNEL_0"),
    39: ("ADC_UNIT_1", "ADC_CHANNEL_3"),
    32: ("ADC_UNIT_1", "ADC_CHANNEL_4"),
    33: ("ADC_UNIT_1", "ADC_CHANNEL_5"),
    34: ("ADC_UNIT_1", "ADC_CHANNEL_6"),
    35: ("ADC_UNIT_1", "ADC_CHANNEL_7"),
    4: ("ADC_UNIT_2", "ADC_CHANNEL_0"),
    0: ("ADC_UNIT_2", "ADC_CHANNEL_1"),
    2: ("ADC_UNIT_2", "ADC_CHANNEL_2"),
    15: ("ADC_UNIT_2", "ADC_CHANNEL_3"),
    13: ("ADC_UNIT_2", "ADC_CHANNEL_4"),
    12: ("ADC_UNIT_2", "ADC_CHANNEL_5"),
    14: ("ADC_UNIT_2", "ADC_CHANNEL_6"),
    27: ("ADC_UNIT_2", "ADC_CHANNEL_7"),
    25: ("ADC_UNIT_2", "ADC_CHANNEL_8"),
    26: ("ADC_UNIT_2", "ADC_CHANNEL_9"),
}

RETRO_GO_KEY_MAP = {
    "UP": "RG_KEY_UP",
    "DOWN": "RG_KEY_DOWN",
    "LEFT": "RG_KEY_LEFT",
    "RIGHT": "RG_KEY_RIGHT",
    "A": "RG_KEY_A",
    "B": "RG_KEY_B",
    "START": "RG_KEY_START",
    "SELECT": "RG_KEY_SELECT",
    "MENU": "RG_KEY_MENU",
}

REQUIRED_DISPLAY_PINS = {
    "ILI9341": ["mosi", "sclk", "cs", "dc", "rst", "bl"],
    "VGA": ["r0", "r1", "g0", "g1", "b0", "b1", "hsync", "vsync"],
}


def validate_config(cfg: Dict[str, Any]) -> List[str]:
    errors: List[str] = []
    display = cfg.get("display", {})
    disp_type = display.get("type", "ILI9341")
    disp_pins = display.get("pins", {})
    sd_card = cfg.get("sd_card") or {}
    sd_enabled = bool(sd_card.get("enabled"))
    share_spi = disp_type == "ILI9341" and sd_enabled and bool(sd_card.get("share_spi_with_lcd"))
    joystick = cfg.get("joystick") or {}
    joy_enabled = bool(joystick.get("enabled"))
    buttons = cfg.get("buttons", {})
    emulators = cfg.get("emulators", [])

    if disp_type not in REQUIRED_DISPLAY_PINS:
        errors.append(f"지원하지 않는 디스플레이 타입: {disp_type}")
        return errors

    usage: Dict[int, List[tuple[str, bool]]] = {}

    for key in REQUIRED_DISPLAY_PINS[disp_type]:
        if key not in disp_pins:
            errors.append(f"{disp_type} 필수 핀 누락: {key}")
            continue
        gpio = int(disp_pins[key])
        usage.setdefault(gpio, []).append((f"display.{key}", True))

    if sd_enabled:
        sd_specs = [
            ("cs", True),
            ("miso", False),
            ("mosi", True),
            ("sclk", True),
        ]
        for skey, req_out in sd_specs:
            if share_spi and skey in ("mosi", "sclk"):
                gpio = int(disp_pins[skey])
            elif skey in sd_card:
                gpio = int(sd_card[skey])
            else:
                errors.append(f"MicroSD 필수 핀 누락: {skey}")
                continue
            usage.setdefault(gpio, []).append((f"sd.{skey}", req_out))

    if joy_enabled:
        for axis in ("vrx", "vry"):
            gpio = int(joystick[axis])
            usage.setdefault(gpio, []).append((f"joystick.{axis}", False))
            if gpio not in ALL_ADC_GPIOS:
                errors.append(f"GPIO {gpio}({axis})는 ADC를 지원하지 않아 조이스틱에 연결할 수 없습니다.")
        if joystick.get("sw") is not None:
            sw_gpio = int(joystick["sw"])
            usage.setdefault(sw_gpio, []).append(("joystick.sw", False))

    for btn_key, btn in buttons.items():
        if joy_enabled and btn_key in ("UP", "DOWN", "LEFT", "RIGHT"):
            continue
        gpio = int(btn["gpio"])
        usage.setdefault(gpio, []).append((f"button.{btn_key}", False))

    for gpio, items in usage.items():
        if gpio in FLASH_BLOCKED_GPIOS:
            errors.append(f"GPIO {gpio}은(는) 내부 SPI 플래시 핀이므로 사용할 수 없습니다.")
        target_names = [x[0] for x in items]
        is_valid_spi_share = (
            share_spi
            and len(items) == 2
            and (
                ("display.mosi" in target_names and "sd.mosi" in target_names)
                or ("display.sclk" in target_names and "sd.sclk" in target_names)
            )
        )
        if len(items) > 1 and not is_valid_spi_share:
            errors.append(f"GPIO {gpio} 중복 할당 충돌: {', '.join(target_names)}")
        if gpio in INPUT_ONLY_GPIOS and any(req_out for _, req_out in items):
            errors.append(f"GPIO {gpio}은(는) 입력 전용 핀으로 출력에 사용할 수 없습니다.")

    if not emulators:
        errors.append("최소 1개 이상의 에뮬레이터 코어를 선택해야 합니다.")

    return errors


def _escape_c(value: str) -> str:
    return value.replace("\\", "\\\\").replace('"', '\\"')


def _hex_to_rgb565(hex_color: str) -> int:
    clean = (hex_color or "#8EAEC8").lstrip("#")
    r = int(clean[0:2], 16)
    g = int(clean[2:4], 16)
    b = int(clean[4:6], 16)
    return ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3)


def _data_url_to_rgb565_array(data_url: str, symbol: str, width: int, height: int) -> Optional[str]:
    if Image is None or not data_url or "," not in data_url:
        return None
    _, b64 = data_url.split(",", 1)
    raw = base64.b64decode(b64)
    with Image.open(io.BytesIO(raw)) as img:
        rgb = img.convert("RGB").resize((width, height), Image.Resampling.LANCZOS)
        raw_pixels = rgb.get_flattened_data() if hasattr(rgb, "get_flattened_data") else rgb.getdata()
        pixels = list(raw_pixels)

    values = [
        f"0x{(((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3)):04X}"
        for (r, g, b) in pixels
    ]
    rows = ["    " + ", ".join(values[i : i + 16]) for i in range(0, len(values), 16)]
    return f"static const uint16_t {symbol}[{width} * {height}] = {{\n" + ",\n".join(rows) + "\n};\n"


def generate_target_config_h(cfg: Dict[str, Any]) -> str:
    project_name = cfg.get("project_name", "my-retro-handheld")
    ui = cfg.get("ui", {})
    display = cfg["display"]
    disp_type = display["type"]
    p = display["pins"]
    joystick = cfg.get("joystick") or {}
    joy_enabled = bool(joystick.get("enabled"))

    lines = [
        "/*",
        " * Auto-generated by ESP32 Retro-Go GitHub Actions Builder",
        f" * Project: {project_name}",
        f" * Display: {disp_type}",
        " */",
        "#pragma once",
        '#include "base_config.h"',
        '#include "ui_assets.h"',
        "",
        "#undef RG_TARGET_NAME",
        f'#define RG_TARGET_NAME  "{_escape_c(project_name.upper())}"',
        f'#define RG_PROJECT_NAME "{_escape_c(project_name)}"',
        f'#define RG_UI_TITLE     "{_escape_c(ui.get("title", "Retro-Go"))}"',
        "",
    ]

    if disp_type == "ILI9341":
        lines.extend(
            [
                "// Display Driver: ILI9341 SPI TFT (320x240)",
                "#define RG_DISPLAY_TYPE_ILI9341 1",
                "#undef RG_GPIO_LCD_MOSI",
                "#undef RG_GPIO_LCD_CLK",
                "#undef RG_GPIO_LCD_CS",
                "#undef RG_GPIO_LCD_DC",
                "#undef RG_GPIO_LCD_RST",
                "#undef RG_GPIO_LCD_BCKL",
                f"#define RG_GPIO_LCD_MOSI        GPIO_NUM_{int(p['mosi'])}",
                f"#define RG_GPIO_LCD_CLK         GPIO_NUM_{int(p['sclk'])}",
                f"#define RG_GPIO_LCD_CS          GPIO_NUM_{int(p['cs'])}",
                f"#define RG_GPIO_LCD_DC          GPIO_NUM_{int(p['dc'])}",
                f"#define RG_GPIO_LCD_RST         GPIO_NUM_{int(p['rst'])}",
                f"#define RG_GPIO_LCD_BCKL        GPIO_NUM_{int(p['bl'])}",
                "",
            ]
        )
    else:
        lines.extend(
            [
                "// Display Driver: VGA 6-bit RGB222 (320x240)",
                "#define RG_DISPLAY_TYPE_VGA     1",
                f"#define RG_GPIO_VGA_R0          GPIO_NUM_{int(p['r0'])}",
                f"#define RG_GPIO_VGA_R1          GPIO_NUM_{int(p['r1'])}",
                f"#define RG_GPIO_VGA_G0          GPIO_NUM_{int(p['g0'])}",
                f"#define RG_GPIO_VGA_G1          GPIO_NUM_{int(p['g1'])}",
                f"#define RG_GPIO_VGA_B0          GPIO_NUM_{int(p['b0'])}",
                f"#define RG_GPIO_VGA_B1          GPIO_NUM_{int(p['b1'])}",
                f"#define RG_GPIO_VGA_HSYNC       GPIO_NUM_{int(p['hsync'])}",
                f"#define RG_GPIO_VGA_VSYNC       GPIO_NUM_{int(p['vsync'])}",
                "",
            ]
        )

    # MicroSD Card SPI pin overrides
    sd_card = cfg.get("sd_card") or {}
    if sd_card.get("enabled"):
        share_spi = disp_type == "ILI9341" and bool(sd_card.get("share_spi_with_lcd"))
        sd_mosi = int(p["mosi"]) if share_spi else int(sd_card["mosi"])
        sd_sclk = int(p["sclk"]) if share_spi else int(sd_card["sclk"])
        sd_miso = int(sd_card["miso"])
        sd_cs = int(sd_card["cs"])
        lines.extend(
            [
                f"// MicroSD Card (SPI — {'Shared VSPI with LCD' if share_spi else 'Dedicated SPI'})",
                "#undef RG_STORAGE_SDSPI_HOST",
                "#undef RG_GPIO_SDSPI_MISO",
                "#undef RG_GPIO_SDSPI_MOSI",
                "#undef RG_GPIO_SDSPI_CLK",
                "#undef RG_GPIO_SDSPI_CS",
                f"#define RG_STORAGE_SDSPI_HOST   {'SPI3_HOST' if share_spi else 'SPI2_HOST'}",
                f"#define RG_GPIO_SDSPI_MISO      GPIO_NUM_{sd_miso}",
                f"#define RG_GPIO_SDSPI_MOSI      GPIO_NUM_{sd_mosi}",
                f"#define RG_GPIO_SDSPI_CLK       GPIO_NUM_{sd_sclk}",
                f"#define RG_GPIO_SDSPI_CS        GPIO_NUM_{sd_cs}",
                "",
            ]
        )

    # Override Odroid-Go's default ADC/GPIO gamepad maps with user's exact wiring
    lines.append("#undef RG_GAMEPAD_ADC_MAP")
    if joy_enabled:
        vrx = int(joystick["vrx"])
        vry = int(joystick["vry"])
        dz_pct = int(joystick.get("deadzone", 15))
        low_max = max(100, int(2048 * (1.0 - dz_pct / 100.0)))
        high_min = min(3995, int(2048 * (1.0 + dz_pct / 100.0)))
        vx_unit, vx_chan = ESP32_ADC_MAP[vrx]
        vy_unit, vy_chan = ESP32_ADC_MAP[vry]
        inv_x = bool(joystick.get("invert_x"))
        inv_y = bool(joystick.get("invert_y"))

        left_lo, left_hi = (high_min, 4096) if inv_x else (0, low_max)
        right_lo, right_hi = (0, low_max) if inv_x else (high_min, 4096)
        up_lo, up_hi = (high_min, 4096) if inv_y else (0, low_max)
        down_lo, down_hi = (0, low_max) if inv_y else (high_min, 4096)

        lines.extend(
            [
                "// Analog 2-Axis Joystick (KY-023 / ADC)",
                "#define RG_GAMEPAD_JOYSTICK     1",
                f"#define RG_GPIO_JOY_X           GPIO_NUM_{vrx}",
                f"#define RG_GPIO_JOY_Y           GPIO_NUM_{vry}",
                f"#define RG_JOY_DEADZONE_PCT     {dz_pct}",
                "#define RG_GAMEPAD_ADC_MAP { \\",
                f"    {{RG_KEY_UP,    {vy_unit}, {vy_chan}, ADC_ATTEN_DB_11, {up_lo}, {up_hi}}}, \\",
                f"    {{RG_KEY_DOWN,  {vy_unit}, {vy_chan}, ADC_ATTEN_DB_11, {down_lo}, {down_hi}}}, \\",
                f"    {{RG_KEY_LEFT,  {vx_unit}, {vx_chan}, ADC_ATTEN_DB_11, {left_lo}, {left_hi}}}, \\",
                f"    {{RG_KEY_RIGHT, {vx_unit}, {vx_chan}, ADC_ATTEN_DB_11, {right_lo}, {right_hi}}}, \\",
                "}",
                "",
            ]
        )

    gpio_entries: List[str] = []
    for btn_key, btn in cfg.get("buttons", {}).items():
        if joy_enabled and btn_key in ("UP", "DOWN", "LEFT", "RIGHT"):
            continue
        rg_key = RETRO_GO_KEY_MAP.get(btn_key)
        if not rg_key:
            continue
        gpio = int(btn["gpio"])
        pullup = 0 if gpio in INPUT_ONLY_GPIOS else 1
        gpio_entries.append(
            f"    {{{rg_key:<14}, .num = GPIO_NUM_{gpio:<2}, .pullup = {pullup}, .level = 0}}, \\"
        )

    if joy_enabled and joystick.get("sw") is not None:
        sw_gpio = int(joystick["sw"])
        sw_pullup = 0 if sw_gpio in INPUT_ONLY_GPIOS else 1
        gpio_entries.append(
            f"    {{RG_KEY_OPTION , .num = GPIO_NUM_{sw_gpio:<2}, .pullup = {sw_pullup}, .level = 0}}, \\"
        )

    lines.append("#undef RG_GAMEPAD_GPIO_MAP")
    lines.append("#define RG_GAMEPAD_GPIO_MAP { \\")
    lines.extend(gpio_entries)
    lines.append("}")
    lines.append("")

    lines.append("// Enabled Emulator Cores")
    for emu in cfg.get("emulators", []):
        lines.append(f"#define RG_ENABLE_CORE_{str(emu).upper()} 1")

    return "\n".join(lines) + "\n"


def generate_ui_assets_h(cfg: Dict[str, Any], assets: Dict[str, Any]) -> str:
    ui = cfg.get("ui", {})
    joystick = cfg.get("joystick") or {}
    joy_enabled = bool(joystick.get("enabled"))
    accent565 = _hex_to_rgb565(ui.get("accent_color", "#8EAEC8"))

    lines = [
        "/*",
        " * Auto-generated UI Theme, Background & Mapped Button Photo Assets (RGB565)",
        " */",
        "#pragma once",
        "#include <stdint.h>",
        "",
        f'#define RG_UI_THEME_NAME    "{_escape_c(ui.get("theme", "retro_dark"))}"',
        f"#define RG_UI_ACCENT_RGB565 0x{accent565:04X}",
        "",
    ]

    bg_data_url = assets.get("background")
    bg_arr = _data_url_to_rgb565_array(bg_data_url, "rg_ui_bg_rgb565", 160, 120) if bg_data_url else None
    if bg_arr:
        lines.append("#define RG_UI_HAS_CUSTOM_BG 1")
        lines.append("#define RG_UI_BG_WIDTH      160")
        lines.append("#define RG_UI_BG_HEIGHT     120")
        lines.append(bg_arr)
    else:
        lines.append("#define RG_UI_HAS_CUSTOM_BG 0")
        lines.append("")

    btn_assets = assets.get("buttons") or {}
    lines.append("// Mapped Physical Button Icons (32x32 RGB565)")
    for btn_key, btn in cfg.get("buttons", {}).items():
        if joy_enabled and btn_key in ("UP", "DOWN", "LEFT", "RIGHT"):
            continue
        lines.append(f'#define RG_BTN_{btn_key}_LABEL "{_escape_c(btn.get("label") or btn_key)}"')
        icon_url = btn_assets.get(btn_key)
        icon_arr = (
            _data_url_to_rgb565_array(icon_url, f"rg_btn_icon_{btn_key.lower()}", 32, 32)
            if icon_url
            else None
        )
        if icon_arr:
            lines.append(f"#define RG_BTN_{btn_key}_HAS_ICON 1")
            lines.append(icon_arr)
        else:
            lines.append(f"#define RG_BTN_{btn_key}_HAS_ICON 0")

    return "\n".join(lines) + "\n"


def generate_sdkconfig_defaults(cfg: Dict[str, Any]) -> str:
    lines = [
        "# Auto-generated ESP-IDF sdkconfig.defaults for retro-go",
        'CONFIG_IDF_TARGET="esp32"',
        "CONFIG_ESPTOOLPY_FLASHSIZE_4MB=y",
        "CONFIG_PARTITION_TABLE_CUSTOM=y",
        f"CONFIG_RG_DISPLAY_{cfg['display']['type']}=y",
    ]
    if (cfg.get("joystick") or {}).get("enabled"):
        lines.append("CONFIG_RG_GAMEPAD_JOYSTICK=y")
    for emu in cfg.get("emulators", []):
        lines.append(f"CONFIG_RG_ENABLE_{str(emu).upper()}=y")
    return "\n".join(lines) + "\n"


def generate_all(cfg: Dict[str, Any], assets: Dict[str, Any], out_dir: Path) -> Path:
    errors = validate_config(cfg)
    if errors:
        raise ValueError("설정 검증 실패:\n- " + "\n- ".join(errors))

    config_dir = out_dir / "config"
    config_dir.mkdir(parents=True, exist_ok=True)

    (config_dir / "target_config.h").write_text(generate_target_config_h(cfg), encoding="utf-8")
    (config_dir / "ui_assets.h").write_text(generate_ui_assets_h(cfg, assets), encoding="utf-8")
    (out_dir / "sdkconfig.defaults").write_text(generate_sdkconfig_defaults(cfg), encoding="utf-8")
    (out_dir / "config.json").write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")

    project_name = cfg.get("project_name", "my-retro-handheld")
    zip_path = out_dir / f"{project_name}-sources.zip"
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for rel in ("config/target_config.h", "config/ui_assets.h", "sdkconfig.defaults", "config.json"):
            zf.write(out_dir / rel, arcname=rel)
    return zip_path


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate retro-go C headers from BuilderConfig JSON")
    parser.add_argument("--config-b64", help="Base64 encoded BuilderConfig JSON")
    parser.add_argument("--config-file", help="Path to BuilderConfig JSON file")
    parser.add_argument("--assets-b64", default="", help="Optional Base64 encoded assets JSON")
    parser.add_argument("--out-dir", required=True, help="Output directory")
    args = parser.parse_args()

    if args.config_b64:
        cfg = json.loads(base64.b64decode(args.config_b64).decode("utf-8"))
    elif args.config_file:
        cfg = json.loads(Path(args.config_file).read_text(encoding="utf-8"))
    else:
        print("ERROR: --config-b64 or --config-file is required", file=sys.stderr)
        return 2

    assets: Dict[str, Any] = {}
    if args.assets_b64.strip():
        assets = json.loads(base64.b64decode(args.assets_b64).decode("utf-8"))

    out_dir = Path(args.out_dir)
    zip_path = generate_all(cfg, assets, out_dir)
    print(f"[OK] Generated firmware headers & sources bundle: {zip_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
