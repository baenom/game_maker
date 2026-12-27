import io
import time

from fastapi.testclient import TestClient
from PIL import Image

from app.codegen import generate_target_config_h
from app.main import app
from app.schemas import BuilderConfig


def sample_valid_config():
    return {
        "project_name": "my-retro-handheld",
        "display": {
            "type": "ILI9341",
            "pins": {"mosi": 23, "sclk": 18, "cs": 5, "dc": 21, "rst": 22, "bl": 4},
        },
        "sd_card": {
            "enabled": True,
            "share_spi_with_lcd": False,
            "mosi": 13,
            "sclk": 14,
            "miso": 39,
            "cs": 17,
        },
        "joystick": {
            "enabled": True,
            "vrx": 34,
            "vry": 35,
            "sw": 32,
            "invert_x": False,
            "invert_y": True,
            "deadzone": 16,
        },
        "emulators": ["nes", "gb", "sms"],
        "buttons": {
            "A": {"gpio": 27, "image_id": None, "label": "A"},
            "B": {"gpio": 16, "image_id": None, "label": "B"},
            "START": {"gpio": 19, "image_id": None, "label": "START"},
            "SELECT": {"gpio": 15, "image_id": None, "label": "SELECT"},
            "MENU": {"gpio": 2, "image_id": None, "label": "MENU"},
        },
        "ui": {
            "title": "친구들의 레트로 게임기",
            "theme": "retro_dark",
            "accent_color": "#8EAEC8",
            "background_image_id": None,
        },
    }


def test_validate_ili9341_sd_share_and_joystick():
    with TestClient(app) as client:
        res = client.post("/api/validate", json=sample_valid_config())
        assert res.status_code == 200
        data = res.json()
        assert data["is_valid"] is True
        assert data["errors"] == []
        assert any(w["code"] == "STRAPPING_PIN" and 15 in w["affected_gpios"] for w in data["warnings"])


def test_validate_blocks_bad_pins():
    cfg = sample_valid_config()
    cfg["sd_card"]["cs"] = 5  # duplicate with LCD CS -> error
    cfg["joystick"]["vrx"] = 21  # non-ADC + duplicate -> error
    cfg["buttons"]["A"]["gpio"] = 6  # flash blocked -> error

    with TestClient(app) as client:
        res = client.post("/api/validate", json=cfg)
        assert res.status_code == 200
        data = res.json()
        assert data["is_valid"] is False
        codes = {e["code"] for e in data["errors"]}
        assert "DUPLICATE_GPIO" in codes
        assert "JOYSTICK_NOT_ADC" in codes
        assert "FLASH_PIN_BLOCKED" in codes


def test_codegen_and_full_build_download():
    cfg = sample_valid_config()
    header = generate_target_config_h(BuilderConfig(**cfg))
    assert '#include "base_config.h"' in header
    assert "#define RG_SCREEN_HOST          SPI3_HOST" in header
    assert "#define RG_STORAGE_SDSPI_HOST   SPI2_HOST" in header
    assert "#define RG_GPIO_SDSPI_CS        GPIO_NUM_17" in header
    assert "#define RG_GAMEPAD_ADC_MAP" in header

    with TestClient(app) as client:
        # Upload button photo
        img = Image.new("RGB", (180, 120), color=(180, 90, 100))
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        up = client.post(
            "/api/assets",
            files={"file": ("btn_a.png", buf.getvalue(), "image/png")},
            data={"kind": "button"},
        )
        assert up.status_code == 200
        cfg["buttons"]["A"]["image_id"] = up.json()["image_id"]

        b = client.post("/api/build", json=cfg)
        assert b.status_code == 200
        job_id = b.json()["job_id"]

        status_data = None
        for _ in range(30):
            r = client.get(f"/api/build/{job_id}")
            status_data = r.json()
            if status_data["status"] in ("done", "failed"):
                break
            time.sleep(0.1)

        assert status_data["status"] == "done"
        dl = client.get(f"/api/download/{job_id}")
        assert dl.status_code == 200
        assert dl.content[0] == 0xE9

        # Verify unified single-port SPA frontend serving on same server
        spa = client.get("/")
        assert spa.status_code == 200
        assert "<!doctype html>" in spa.text.lower()

