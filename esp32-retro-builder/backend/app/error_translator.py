from __future__ import annotations

import re
from typing import Tuple

ERROR_PATTERNS: list[Tuple[str, str]] = [
    (
        r"region [`']?(?:drom0_0_seg|irom0_0_seg|flash)[`']? overflowed|does not fit in partition",
        "펌웨어 용량이 ESP32 플래시 파티션 크기를 초과했습니다. 선택한 에뮬레이터 코어 수를 1~2개 줄이거나 배경화면 크기를 낮춘 뒤 다시 빌드해보세요.",
    ),
    (
        r"region [`']?iram0_0_seg[`']? overflowed",
        "ESP32 내부 IRAM 메모리가 부족합니다. 일부 에뮬레이터 코어를 제외하고 다시 빌드해주세요.",
    ),
    (
        r"GPIO_NUM_\d+.*undeclared|invalid gpio",
        "지원되지 않는 GPIO 번호가 설정에 포함되었습니다. 배선도 탭에서 충돌 핀이 없는지 확인해주세요.",
    ),
    (
        r"exit code 137|Killed|Cannot allocate memory",
        "빌드 서버 메모리(RAM)가 부족하여 컴파일이 중단되었습니다(OOM). 잠시 후 다시 시도하거나 동시 빌드 수를 1로 유지하세요.",
    ),
    (
        r"permission denied.*docker\.sock|Cannot connect to the Docker daemon|docker: not found",
        "우분투 서버에서 Docker 실행 권한이 없거나 데몬이 꺼져 있습니다. `sudo usermod -aG docker $USER` 또는 `sudo systemctl start docker`를 확인하세요.",
    ),
]


def translate_build_error(raw_output: str) -> str:
    for pattern, friendly in ERROR_PATTERNS:
        if re.search(pattern, raw_output, flags=re.IGNORECASE):
            return friendly
    lines = [line.strip() for line in raw_output.splitlines() if line.strip()]
    tail = lines[-1] if lines else "상세 로그 없음"
    return f"펌웨어 컴파일 중 오류가 발생했습니다. 로그 마지막 줄을 확인해주세요: {tail[:180]}"
