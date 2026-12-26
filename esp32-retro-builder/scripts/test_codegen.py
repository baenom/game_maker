import base64
import json
import subprocess
import sys
import tempfile
from pathlib import Path

SCRIPT = Path(__file__).parent / "generate_firmware_config.py"


def run_tests():
    sample_cfg = {
        "project_name": "my-retro-handheld",
        "display": {
            "type": "ILI9341",
            "pins": {"mosi": 23, "sclk": 18, "cs": 5, "dc": 21, "rst": 22, "bl": 4},
        },
        "sd_card": {
            "enabled": True,
            "share_spi_with_lcd": True,
            "mosi": 23,
            "sclk": 18,
            "miso": 19,
            "cs": 17,
        },
        "emulators": ["nes", "gb", "sms"],
        "joystick": {
            "enabled": True,
            "vrx": 34,
            "vry": 35,
            "sw": 32,
            "invert_x": False,
            "invert_y": True,
            "deadzone": 16,
        },
        "buttons": {
            "A": {"gpio": 27, "image_id": None, "label": "A"},
            "B": {"gpio": 14, "image_id": None, "label": "B"},
            "START": {"gpio": 13, "image_id": None, "label": "START"},
            "SELECT": {"gpio": 15, "image_id": None, "label": "SELECT"},
            "MENU": {"gpio": 16, "image_id": None, "label": "MENU"},
        },
        "ui": {
            "title": "레트로 게임기",
            "theme": "retro_dark",
            "accent_color": "#8EAEC8",
            "background_image_id": None,
        },
    }

    b64 = base64.b64encode(json.dumps(sample_cfg).encode("utf-8")).decode("ascii")
    with tempfile.TemporaryDirectory() as tmp:
        out_dir = Path(tmp)
        proc = subprocess.run(
            [sys.executable, str(SCRIPT), "--config-b64", b64, "--out-dir", str(out_dir)],
            capture_output=True,
            text=True,
            check=True,
        )
        assert "[OK]" in proc.stdout
        target_h = (out_dir / "config" / "target_config.h").read_text(encoding="utf-8")
        assert '#include "base_config.h"' in target_h
        assert "#define RG_DISPLAY_TYPE_ILI9341 1" in target_h
        assert "#define RG_GPIO_SDSPI_CS        GPIO_NUM_17" in target_h
        assert "#define RG_GPIO_SDSPI_MISO      GPIO_NUM_19" in target_h
        assert "#define RG_GAMEPAD_JOYSTICK     1" in target_h
        assert "#define RG_GPIO_JOY_X           GPIO_NUM_34" in target_h
        assert "#define RG_JOY_DEADZONE_PCT     16" in target_h
        assert (out_dir / "my-retro-handheld-sources.zip").exists()

    # Invalid ADC pin on joystick must fail
    bad_cfg = json.loads(json.dumps(sample_cfg))
    bad_cfg["joystick"]["vrx"] = 19  # non-ADC pin
    bad_b64 = base64.b64encode(json.dumps(bad_cfg).encode("utf-8")).decode("ascii")
    with tempfile.TemporaryDirectory() as tmp:
        proc = subprocess.run(
            [sys.executable, str(SCRIPT), "--config-b64", bad_b64, "--out-dir", tmp],
            capture_output=True,
            text=True,
        )
        assert proc.returncode != 0
        assert "ADC" in proc.stderr

    print("ALL CODEGEN TESTS PASSED")


if __name__ == "__main__":
    run_tests()
