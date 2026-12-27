from __future__ import annotations

import asyncio
import json
import os
import re
import shutil
import time
import uuid
import zipfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional

from .codegen import write_build_files
from .error_translator import translate_build_error
from .schemas import BuilderConfig

BUILDS_ROOT = Path(os.environ.get("RETRO_BUILDS_DIR", "/tmp/esp32_retro_builds"))
ASSETS_ROOT = Path(os.environ.get("RETRO_ASSETS_DIR", "/tmp/esp32_retro_assets"))
RETRO_GO_SRC = Path(os.environ.get("RETRO_GO_DIR", str(BUILDS_ROOT / "retro-go-src")))
IDF_DOCKER_IMAGE = os.environ.get("RETRO_DOCKER_IMAGE", "espressif/idf:v5.2")
DOCKER_CPUS = os.environ.get("RETRO_DOCKER_CPUS", "2")
DOCKER_MEMORY = os.environ.get("RETRO_DOCKER_MEMORY", "3g")
MAX_CONCURRENT_BUILDS = int(os.environ.get("MAX_CONCURRENT_BUILDS", "1"))
BUILD_MODE = os.environ.get("BUILD_MODE", "auto")  # auto | docker | mock


@dataclass
class BuildJob:
    job_id: str
    config: BuilderConfig
    status: str = "queued"  # queued | building | done | failed
    step: str = "빌드 대기열 등록됨"
    progress: int = 5
    logs: List[str] = field(default_factory=list)
    friendly_error: Optional[str] = None
    output_bin_path: Optional[Path] = None
    sources_zip_path: Optional[Path] = None
    generated_files: List[str] = field(default_factory=list)
    created_at: float = field(default_factory=time.time)
    finished_at: Optional[float] = None


class BuildWorkerManager:
    def __init__(self) -> None:
        self.jobs: Dict[str, BuildJob] = {}
        self.queue: Optional[asyncio.Queue[str]] = None
        self._workers: List[asyncio.Task] = []
        BUILDS_ROOT.mkdir(parents=True, exist_ok=True)
        ASSETS_ROOT.mkdir(parents=True, exist_ok=True)

    def docker_available(self) -> bool:
        if BUILD_MODE == "mock":
            return False
        return shutil.which("docker") is not None

    async def start(self) -> None:
        self._workers = [t for t in self._workers if not t.done()]
        if self._workers and self.queue is not None:
            return
        self.queue = asyncio.Queue()
        for idx in range(MAX_CONCURRENT_BUILDS):
            task = asyncio.create_task(self._worker_loop(idx))
            self._workers.append(task)

    async def stop(self) -> None:
        for task in self._workers:
            task.cancel()
        self._workers.clear()
        self.queue = None

    async def enqueue(self, config: BuilderConfig) -> BuildJob:
        if self.queue is None or not self._workers:
            await self.start()
        assert self.queue is not None
        job_id = uuid.uuid4().hex[:12]
        job = BuildJob(
            job_id=job_id,
            config=config,
            logs=[f"[QUEUE] 빌드 작업 등록됨 (job_id={job_id}, display={config.display.type})"],
        )
        self.jobs[job_id] = job
        await self.queue.put(job_id)
        return job

    def get_job(self, job_id: str) -> Optional[BuildJob]:
        return self.jobs.get(job_id)

    async def _worker_loop(self, worker_idx: int) -> None:
        assert self.queue is not None
        queue = self.queue
        while True:
            job_id = await queue.get()
            job = self.jobs.get(job_id)
            if job is None:
                queue.task_done()
                continue
            try:
                await self._execute_job(job, worker_idx)
            except Exception as exc:  # pragma: no cover
                job.status = "failed"
                job.step = "예기치 못한 워커 오류"
                job.logs.append(f"[ERR] {exc}")
                job.friendly_error = translate_build_error(str(exc))
                job.finished_at = time.time()
            finally:
                queue.task_done()

    async def _ensure_retro_go_repo(self, job: BuildJob) -> bool:
        if (RETRO_GO_SRC / "rg_tool.py").exists():
            return True
        job.logs.append(f"[GIT] retro-go 소스 클론 중 → {RETRO_GO_SRC}")
        RETRO_GO_SRC.parent.mkdir(parents=True, exist_ok=True)
        proc = await asyncio.create_subprocess_exec(
            "git",
            "clone",
            "--depth",
            "1",
            "https://github.com/ducalex/retro-go.git",
            str(RETRO_GO_SRC),
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.STDOUT,
        )
        out, _ = await proc.communicate()
        if proc.returncode != 0:
            job.logs.append(f"[ERR] retro-go 클론 실패: {out.decode('utf-8', errors='replace')[:240]}")
            return False
        job.logs.append("[OK] retro-go 소스 준비 완료")
        return True

    async def _execute_job(self, job: BuildJob, worker_idx: int) -> None:
        job.status = "building"
        job.step = "격리 작업 디렉터리 및 C 헤더 생성 중..."
        job.progress = 15
        job_dir = BUILDS_ROOT / job.job_id
        job_dir.mkdir(parents=True, exist_ok=True)
        out_dir = job_dir / "output"
        out_dir.mkdir(exist_ok=True)

        job.logs.append(f"[WORKER-{worker_idx}] 격리 디렉터리 생성: {job_dir}")
        generated = write_build_files(job_dir, job.config, assets_dir=ASSETS_ROOT)
        job.generated_files = generated
        for rel in generated:
            job.logs.append(f"[GEN] {rel} 생성 완료")

        if job.config.wokwi_compat:
            wokwi_hdr = Path(__file__).parent / "ili9341_wokwi.h"
            shutil.copyfile(wokwi_hdr, job_dir / "config" / "ili9341_wokwi.h")
            job.logs.append("[WOKWI] Non-DMA 폴링 SPI ILI9341 호환 드라이버 적용됨")

        zip_path = job_dir / f"{job.config.project_name}-sources.zip"
        with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
            for rel in generated:
                zf.write(job_dir / rel, arcname=rel)
        job.sources_zip_path = zip_path
        job.progress = 30

        display_cache_name = f"ccache_{job.config.display.type.lower()}"
        ccache_dir = BUILDS_ROOT / display_cache_name
        ccache_dir.mkdir(parents=True, exist_ok=True)

        use_docker = False
        docker_err_msg = ""
        if self.docker_available():
            ping = await asyncio.create_subprocess_exec(
                "docker",
                "info",
                "--format",
                "{{.ServerVersion}}",
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.STDOUT,
            )
            ping_out, _ = await ping.communicate()
            use_docker = ping.returncode == 0
            if not use_docker:
                docker_err_msg = ping_out.decode("utf-8", errors="replace").strip()
                job.logs.append(f"[ERR] docker info 실패: {docker_err_msg}")
        elif BUILD_MODE == "docker":
            docker_err_msg = "컨테이너 내부에 docker CLI가 없습니다."
            job.logs.append(f"[ERR] {docker_err_msg}")

        if not use_docker and BUILD_MODE == "docker":
            job.status = "failed"
            job.step = "Docker 데몬 연결 실패"
            job.friendly_error = f"실제 ESP-IDF Docker 빌드를 실행할 수 없습니다: {docker_err_msg}"
            job.finished_at = time.time()
            return

        if use_docker:
            ok_repo = await self._ensure_retro_go_repo(job)
            if not ok_repo:
                job.status = "failed"
                job.step = "retro-go 소스 준비 실패"
                job.friendly_error = "GitHub에서 retro-go 소스를 받아오지 못했습니다. 서버 인터넷 연결과 git 설치 여부를 확인하세요."
                job.finished_at = time.time()
                return

            job.step = f"ESP-IDF Docker 컴파일 중 ({display_cache_name})..."
            job.progress = 55
            job.logs.append(f"[DOCKER] 컨테이너 실행: {IDF_DOCKER_IMAGE} (ccache={display_cache_name})")

            # Reuse proven retro-go build flow (base_config.h override + odroid-go target + *.img copy)
            wokwi_patch_cmd = (
                'DISP_H=/opt/retro-go/components/retro-go/drivers/display/ili9341.h; '
                'if [ ! -f "${DISP_H}.orig" ]; then cp "${DISP_H}" "${DISP_H}.orig"; fi; '
                + (
                    'cp /workspace/job/config/ili9341_wokwi.h "${DISP_H}"; '
                    if job.config.wokwi_compat
                    else 'cp "${DISP_H}.orig" "${DISP_H}"; '
                )
            )
            build_cmd = (
                "set -euo pipefail; "
                "git config --global --add safe.directory /opt/retro-go; "
                "TARGET_DIR=/opt/retro-go/components/retro-go/targets/odroid-go; "
                'if [ ! -f "${TARGET_DIR}/base_config.h" ]; then cp "${TARGET_DIR}/config.h" "${TARGET_DIR}/base_config.h"; fi; '
                'if [ -f "${TARGET_DIR}/sdkconfig" ]; then '
                'grep -q "^CONFIG_ESP_INT_WDT_TIMEOUT_MS=" "${TARGET_DIR}/sdkconfig" '
                '&& sed -i "s/^CONFIG_ESP_INT_WDT_TIMEOUT_MS=.*/CONFIG_ESP_INT_WDT_TIMEOUT_MS=2000/" "${TARGET_DIR}/sdkconfig" '
                '|| echo "CONFIG_ESP_INT_WDT_TIMEOUT_MS=2000" >> "${TARGET_DIR}/sdkconfig"; '
                'fi; '
                + wokwi_patch_cmd
                + 'cp /workspace/job/config/target_config.h "${TARGET_DIR}/config.h"; '
                'cp /workspace/job/config/ui_assets.h "${TARGET_DIR}/ui_assets.h"; '
                "cd /opt/retro-go; "
                "rm -f *.img; "
                "python3 rg_tool.py --target odroid-go build-img launcher retro-core; "
                'IMG_FILE=$(ls -t *.img 2>/dev/null | head -n 1 || true); '
                'if [ -z "${IMG_FILE}" ]; then echo "ERROR: .img not found" >&2; exit 1; fi; '
                f'cp "${{IMG_FILE}}" "/workspace/job/output/{job.config.project_name}-{job.config.display.type.lower()}.bin"; '
                'echo "[DONE] Built ${IMG_FILE}"; '
                "ccache -s || true"
            )

            proc = await asyncio.create_subprocess_exec(
                "docker",
                "run",
                "--rm",
                f"--cpus={DOCKER_CPUS}",
                f"--memory={DOCKER_MEMORY}",
                "-v",
                f"{job_dir}:/workspace/job",
                "-v",
                f"{RETRO_GO_SRC}:/opt/retro-go",
                "-v",
                f"{ccache_dir}:/root/.ccache",
                "-e",
                "IDF_CCACHE_ENABLE=1",
                "-e",
                "CCACHE_DIR=/root/.ccache",
                IDF_DOCKER_IMAGE,
                "bash",
                "-lc",
                build_cmd,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.STDOUT,
            )

            collected: List[str] = []
            ninja_re = re.compile(r"^\[(\d+)/(\d+)\]")
            phase_base = 35
            phase_span = 25
            assert proc.stdout is not None
            while True:
                line_bytes = await proc.stdout.readline()
                if not line_bytes:
                    break
                line = line_bytes.decode("utf-8", errors="replace").rstrip()
                collected.append(line)
                if "Building app 'launcher'" in line or 'App "launcher"' in line:
                    phase_base, phase_span = 35, 25
                    job.step = "ESP-IDF 컴파일 중: launcher 앱..."
                elif "Building app 'retro-core'" in line or 'App "retro-core"' in line:
                    phase_base, phase_span = 62, 26
                    job.step = "ESP-IDF 컴파일 중: retro-core 에뮬레이터..."
                elif "=== Step: Packing ===" in line or "Building bootloader" in line:
                    phase_base, phase_span = 90, 8
                    job.step = "부트로더 & 통합 펌웨어(.bin) 병합 중..."
                else:
                    m = ninja_re.match(line)
                    if m:
                        cur, tot = int(m.group(1)), max(int(m.group(2)), 1)
                        job.progress = min(98, phase_base + int((cur / tot) * phase_span))

                job.logs.append(line)
                if len(job.logs) > 250:
                    job.logs = job.logs[-250:]

            await proc.wait()
            if proc.returncode != 0:
                job.status = "failed"
                job.step = "ESP-IDF 컴파일 실패"
                job.friendly_error = translate_build_error("\n".join(collected))
                job.finished_at = time.time()
                return

            out_bin = out_dir / f"{job.config.project_name}-{job.config.display.type.lower()}.bin"
            if not out_bin.exists():
                job.status = "failed"
                job.step = "출력 .bin 파일 없음"
                job.friendly_error = "빌드는 종료되었으나 출력 .bin 파일을 찾지 못했습니다."
                job.finished_at = time.time()
                return
            job.output_bin_path = out_bin
        else:
            job.step = f"시뮬레이션 빌드 중 ({display_cache_name})..."
            job.progress = 65
            job.logs.append("[SIM] Docker 미설치 환경 — C 헤더는 실제 생성하고 테스트용 .bin을 패키징합니다.")
            await asyncio.sleep(0.5)
            job.progress = 90
            out_bin = out_dir / f"{job.config.project_name}-{job.config.display.type.lower()}.bin"
            header_payload = json.dumps(job.config.model_dump(), ensure_ascii=False).encode("utf-8")
            raw = bytearray(b"\xe9" + b"\x00" * 15 + b"RETRO-GO-SIM-FW\n" + header_payload)
            pad_len = (4096 - (len(raw) % 4096)) % 4096
            raw.extend(b"\xff" * pad_len)
            out_bin.write_bytes(bytes(raw))
            job.output_bin_path = out_bin
            job.logs.append(f"[DONE] 시뮬레이션 펌웨어 생성 완료 ({len(raw)} bytes)")

        job.status = "done"
        job.step = "빌드 완료"
        job.progress = 100
        job.finished_at = time.time()


worker_manager = BuildWorkerManager()
