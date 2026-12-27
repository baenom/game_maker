from __future__ import annotations

from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field, field_validator

FLASH_BLOCKED_GPIOS = {6, 7, 8, 9, 10, 11}
INPUT_ONLY_GPIOS = {34, 35, 36, 39}
STRAPPING_GPIOS = {0, 2, 12, 15}
UART_GPIOS = {1, 3}
ADC1_GPIOS = {32, 33, 34, 35, 36, 39}
ADC2_GPIOS = {0, 2, 4, 12, 13, 14, 15, 25, 26, 27}
ALL_ADC_GPIOS = ADC1_GPIOS | ADC2_GPIOS
VALID_ESP32_GPIOS = {
    0, 1, 2, 3, 4, 5, 12, 13, 14, 15, 16, 17, 18, 19,
    21, 22, 23, 25, 26, 27, 32, 33, 34, 35, 36, 39,
}

REQUIRED_DISPLAY_PINS = {
    "ILI9341": ["mosi", "sclk", "cs", "dc", "rst", "bl"],
    "VGA": ["r0", "r1", "g0", "g1", "b0", "b1", "hsync", "vsync"],
}

EMULATOR_FLASH_KB = {
    "nes": 420,
    "gb": 380,
    "sms": 310,
    "gg": 290,
    "pce": 460,
    "col": 240,
    "lnx": 340,
}

BASE_FIRMWARE_KB = 980
MAX_4MB_USABLE_KB = 3840


class DisplayConfig(BaseModel):
    type: Literal["ILI9341", "VGA"] = "ILI9341"
    pins: Dict[str, int]
    madctl: str = Field(default="0x28", pattern=r"^0x[0-9A-Fa-f]{2}$")


class SDCardConfig(BaseModel):
    enabled: bool = True
    share_spi_with_lcd: bool = False
    mosi: int = Field(default=13, ge=0, le=39)
    miso: int = Field(default=39, ge=0, le=39)
    sclk: int = Field(default=14, ge=0, le=39)
    cs: int = Field(default=17, ge=0, le=39)


class JoystickConfig(BaseModel):
    enabled: bool = False
    vrx: int = Field(default=34, ge=0, le=39)
    vry: int = Field(default=35, ge=0, le=39)
    sw: Optional[int] = Field(default=32, ge=0, le=39)
    invert_x: bool = False
    invert_y: bool = False
    deadzone: int = Field(default=15, ge=5, le=40)


class ButtonConfig(BaseModel):
    gpio: int = Field(..., ge=0, le=39)
    image_id: Optional[str] = None
    label: str = Field(default="", max_length=24)


class UIConfig(BaseModel):
    title: str = Field(default="친구들의 레트로 게임기", max_length=48)
    theme: str = Field(default="retro_dark", max_length=32)
    accent_color: str = Field(default="#8EAEC8", pattern=r"^#[0-9A-Fa-f]{6}$")
    background_image_id: Optional[str] = None


class BuilderConfig(BaseModel):
    project_name: str = Field(default="my-retro-handheld", min_length=1, max_length=40)
    wokwi_compat: bool = False
    display: DisplayConfig
    sd_card: Optional[SDCardConfig] = None
    emulators: List[str] = Field(default_factory=lambda: ["nes", "gb", "sms"])
    joystick: Optional[JoystickConfig] = None
    buttons: Dict[str, ButtonConfig]
    ui: UIConfig = Field(default_factory=UIConfig)

    @field_validator("project_name")
    @classmethod
    def sanitize_project_name(cls, v: str) -> str:
        cleaned = "".join(c for c in v if c.isalnum() or c in ("-", "_"))
        if not cleaned:
            raise ValueError("project_name must contain alphanumeric characters")
        return cleaned


class ValidationIssue(BaseModel):
    severity: Literal["error", "warning"]
    code: str
    title: str
    message: str
    affected_gpios: List[int] = Field(default_factory=list)
    affected_targets: List[str] = Field(default_factory=list)


class ValidationResponse(BaseModel):
    is_valid: bool
    errors: List[ValidationIssue]
    warnings: List[ValidationIssue]
    estimated_flash_kb: int


def validate_builder_config(config: BuilderConfig) -> ValidationResponse:
    errors: List[ValidationIssue] = []
    warnings: List[ValidationIssue] = []

    # Map gpio -> list of (target_id, label, requires_output)
    usage_map: Dict[int, List[tuple[str, str, bool]]] = {}

    # 1. Display pins
    required_pins = REQUIRED_DISPLAY_PINS[config.display.type]
    for pin_name in required_pins:
        if pin_name not in config.display.pins:
            errors.append(
                ValidationIssue(
                    severity="error",
                    code="MISSING_DISPLAY_PIN",
                    title=f"{config.display.type} 필수 핀 누락: {pin_name}",
                    message=f"{config.display.type} 디스플레이에 필요한 '{pin_name}' 핀이 설정되지 않았습니다.",
                    affected_targets=[f"display.{pin_name}"],
                )
            )
            continue
        gpio = config.display.pins[pin_name]
        usage_map.setdefault(gpio, []).append(
            (f"display.{pin_name}", f"{config.display.type} {pin_name.upper()}", True)
        )

    # 2. MicroSD card pins (when enabled)
    sd = config.sd_card
    share_spi = bool(
        sd and sd.enabled and config.display.type == "ILI9341" and sd.share_spi_with_lcd
    )
    if sd and sd.enabled:
        sd_items = [
            ("cs", "SD CS", sd.cs, True),
            ("miso", "SD MISO", sd.miso, False),
            ("mosi", "SD MOSI", config.display.pins.get("mosi", sd.mosi) if share_spi else sd.mosi, True),
            ("sclk", "SD SCLK", config.display.pins.get("sclk", sd.sclk) if share_spi else sd.sclk, True),
        ]
        for skey, slabel, sgpio, req_out in sd_items:
            usage_map.setdefault(sgpio, []).append((f"sd.{skey}", slabel, req_out))

    # 3. Analog joystick pins (when enabled)
    joy = config.joystick
    if joy and joy.enabled:
        joy_items: List[tuple[str, str, int, bool]] = [
            ("vrx", "조이스틱 VRX (X축)", joy.vrx, True),
            ("vry", "조이스틱 VRY (Y축)", joy.vry, True),
        ]
        if joy.sw is not None:
            joy_items.append(("sw", "조이스틱 SW (클릭)", joy.sw, False))

        for jkey, jlabel, jgpio, is_analog in joy_items:
            usage_map.setdefault(jgpio, []).append((f"joystick.{jkey}", jlabel, False))
            if is_analog:
                if jgpio not in ALL_ADC_GPIOS:
                    errors.append(
                        ValidationIssue(
                            severity="error",
                            code="JOYSTICK_NOT_ADC",
                            title=f"GPIO {jgpio}: 아날로그(ADC) 미지원 핀",
                            message=f"{jlabel}에는 ADC 핀이 필요합니다. ADC1 핀(32, 33, 34, 35, 36, 39)을 사용하세요.",
                            affected_gpios=[jgpio],
                            affected_targets=[f"joystick.{jkey}"],
                        )
                    )
                elif jgpio in ADC2_GPIOS:
                    warnings.append(
                        ValidationIssue(
                            severity="warning",
                            code="JOYSTICK_ADC2_WARNING",
                            title=f"GPIO {jgpio}: ADC2 핀 (Wi-Fi 충돌 주의)",
                            message=f"{jlabel}에 ADC2 핀이 할당되었습니다. 안정적인 동작을 위해 ADC1 핀(32, 33, 34, 35, 36, 39)을 권장합니다.",
                            affected_gpios=[jgpio],
                            affected_targets=[f"joystick.{jkey}"],
                        )
                    )

    # 4. Active buttons
    for btn_key, btn in config.buttons.items():
        if joy and joy.enabled and btn_key in ("UP", "DOWN", "LEFT", "RIGHT"):
            continue
        usage_map.setdefault(btn.gpio, []).append(
            (f"button.{btn_key}", f"버튼 {btn_key} ({btn.label or btn_key})", False)
        )

    # 5. Validate each GPIO
    for gpio, usages in usage_map.items():
        targets = [u[0] for u in usages]
        labels = ", ".join(u[1] for u in usages)

        if gpio in FLASH_BLOCKED_GPIOS:
            errors.append(
                ValidationIssue(
                    severity="error",
                    code="FLASH_PIN_BLOCKED",
                    title=f"GPIO {gpio} 사용 불가 (내부 플래시 핀)",
                    message=f"GPIO 6~11은 ESP32 내부 SPI 플래시 전용 핀으로 사용할 수 없습니다. ({labels})",
                    affected_gpios=[gpio],
                    affected_targets=targets,
                )
            )
        elif gpio not in VALID_ESP32_GPIOS:
            errors.append(
                ValidationIssue(
                    severity="error",
                    code="INVALID_GPIO",
                    title=f"존재하지 않는 ESP32 GPIO {gpio}",
                    message=f"GPIO {gpio}은(는) ESP32에서 지원하지 않는 핀 번호입니다. ({labels})",
                    affected_gpios=[gpio],
                    affected_targets=targets,
                )
            )

        is_valid_spi_share = (
            share_spi
            and len(usages) == 2
            and (
                ("display.mosi" in targets and "sd.mosi" in targets)
                or ("display.sclk" in targets and "sd.sclk" in targets)
            )
        )
        if len(usages) > 1 and not is_valid_spi_share:
            errors.append(
                ValidationIssue(
                    severity="error",
                    code="DUPLICATE_GPIO",
                    title=f"GPIO {gpio} 중복 할당 충돌",
                    message=f"GPIO {gpio}에 여러 장치가 동시에 할당되었습니다: {labels}",
                    affected_gpios=[gpio],
                    affected_targets=targets,
                )
            )

        if gpio in INPUT_ONLY_GPIOS:
            outputs = [u for u in usages if u[2]]
            digital_inputs = [
                u
                for u in usages
                if not u[2] and u[0] not in ("joystick.vrx", "joystick.vry", "sd.miso")
            ]
            if outputs:
                errors.append(
                    ValidationIssue(
                        severity="error",
                        code="INPUT_ONLY_OUTPUT",
                        title=f"GPIO {gpio} 입력 전용 핀 출력 차단",
                        message=f"GPIO 34, 35, 36, 39는 출력 기능이 없어 출력 장치({', '.join(o[1] for o in outputs)})에 사용할 수 없습니다.",
                        affected_gpios=[gpio],
                        affected_targets=[o[0] for o in outputs],
                    )
                )
            if digital_inputs:
                warnings.append(
                    ValidationIssue(
                        severity="warning",
                        code="INPUT_ONLY_PULLUP",
                        title=f"GPIO {gpio}: 외부 풀업 저항(10kΩ) 필요",
                        message=f"{', '.join(i[1] for i in digital_inputs)}에 연결된 GPIO {gpio}은(는) 내부 풀업 저항이 없으므로 10kΩ 외부 풀업 저항이 필요합니다.",
                        affected_gpios=[gpio],
                        affected_targets=[i[0] for i in digital_inputs],
                    )
                )

        if gpio in STRAPPING_GPIOS:
            warnings.append(
                ValidationIssue(
                    severity="warning",
                    code="STRAPPING_PIN",
                    title=f"GPIO {gpio} 부팅 스트래핑 핀 주의",
                    message=f"GPIO {gpio}({labels})는 부팅 스트래핑 핀입니다. 부팅/플래싱 시 신호 상태에 따라 부팅에 실패할 수 있습니다.",
                    affected_gpios=[gpio],
                    affected_targets=targets,
                )
            )

        if gpio in UART_GPIOS:
            warnings.append(
                ValidationIssue(
                    severity="warning",
                    code="UART_PIN",
                    title=f"GPIO {gpio} USB 시리얼(UART0) 핀 주의",
                    message=f"GPIO {gpio}({labels})는 USB 디버깅 및 플래싱용 UART0 핀입니다.",
                    affected_gpios=[gpio],
                    affected_targets=targets,
                )
            )

    # 6. Emulators & flash capacity
    if not config.emulators:
        errors.append(
            ValidationIssue(
                severity="error",
                code="NO_EMULATORS",
                title="에뮬레이터 코어 미선택",
                message="최소 1개 이상의 에뮬레이터 코어(nes, gb, sms 등)를 선택해야 합니다.",
                affected_targets=["emulators"],
            )
        )

    unknown_emus = [e for e in config.emulators if e not in EMULATOR_FLASH_KB]
    if unknown_emus:
        errors.append(
            ValidationIssue(
                severity="error",
                code="UNKNOWN_EMULATOR",
                title="지원하지 않는 에뮬레이터 코어",
                message=f"알 수 없는 코어 이름: {', '.join(unknown_emus)}",
                affected_targets=["emulators"],
            )
        )

    est_kb = BASE_FIRMWARE_KB + sum(EMULATOR_FLASH_KB.get(e, 0) for e in config.emulators)
    if config.ui.background_image_id:
        est_kb += 150
    est_kb += sum(4 for b in config.buttons.values() if b.image_id)

    if est_kb > MAX_4MB_USABLE_KB:
        warnings.append(
            ValidationIssue(
                severity="warning",
                code="FLASH_SIZE_4MB_WARNING",
                title="4MB 플래시 용량 초과 가능성",
                message=f"예상 펌웨어 크기({est_kb} KB)가 4MB 보드 권장 용량({MAX_4MB_USABLE_KB} KB)을 초과합니다.",
                affected_targets=["emulators"],
            )
        )

    return ValidationResponse(
        is_valid=len(errors) == 0,
        errors=errors,
        warnings=warnings,
        estimated_flash_kb=est_kb,
    )
