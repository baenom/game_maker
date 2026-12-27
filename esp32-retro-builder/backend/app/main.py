from __future__ import annotations

import io
import os
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image

from .schemas import BuilderConfig, ValidationResponse, validate_builder_config
from .worker import ASSETS_ROOT, worker_manager

# Unified single-port hosting: serve built React SPA (frontend/dist) on the same port (8090)
DEFAULT_FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
FRONTEND_DIST = Path(os.environ.get("FRONTEND_DIST_DIR", str(DEFAULT_FRONTEND_DIST)))


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await worker_manager.start()
    try:
        yield
    finally:
        await worker_manager.stop()


app = FastAPI(
    title="ESP32 Retro-Go No-Code Customizer & Builder (Ubuntu 8090)",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def health():
    return {
        "status": "ok",
        "docker_available": worker_manager.docker_available(),
        "queue_depth": worker_manager.queue.qsize() if worker_manager.queue else 0,
        "active_jobs": len(worker_manager.jobs),
        "frontend_served": (FRONTEND_DIST / "index.html").exists(),
    }


@app.post("/api/validate", response_model=ValidationResponse)
async def validate_config(config: BuilderConfig):
    return validate_builder_config(config)


@app.post("/api/assets")
async def upload_asset(
    file: UploadFile = File(...),
    kind: Literal["background", "button"] = Form("button"),
):
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="빈 파일은 업로드할 수 없습니다.")
    if len(content) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="이미지 파일 크기는 10MB 이하만 허용됩니다.")

    try:
        img = Image.open(io.BytesIO(content)).convert("RGBA")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"유효한 이미지 파일(PNG/JPG)이 아닙니다: {exc}")

    target_size = (320, 240) if kind == "background" else (96, 96)
    src_w, src_h = img.size
    dst_w, dst_h = target_size
    src_ratio = src_w / max(src_h, 1)
    dst_ratio = dst_w / dst_h

    if src_ratio > dst_ratio:
        new_w = int(src_h * dst_ratio)
        left = (src_w - new_w) // 2
        img = img.crop((left, 0, left + new_w, src_h))
    else:
        new_h = int(src_w / dst_ratio)
        top = (src_h - new_h) // 2
        img = img.crop((0, top, src_w, top + new_h))

    resized = img.resize(target_size, Image.Resampling.LANCZOS)

    image_id = f"{kind}_{uuid.uuid4().hex[:10]}"
    ASSETS_ROOT.mkdir(parents=True, exist_ok=True)
    save_path = ASSETS_ROOT / f"{image_id}.png"
    resized.save(save_path, format="PNG")

    return {
        "image_id": image_id,
        "kind": kind,
        "width": dst_w,
        "height": dst_h,
        "url": f"/api/assets/{image_id}",
    }


@app.get("/api/assets/{image_id}")
async def get_asset(image_id: str):
    safe_id = "".join(c for c in image_id if c.isalnum() or c in ("_", "-"))
    asset_path = ASSETS_ROOT / f"{safe_id}.png"
    if not asset_path.exists():
        raise HTTPException(status_code=404, detail="에셋 이미지를 찾을 수 없습니다.")
    return FileResponse(asset_path, media_type="image/png")


@app.post("/api/build")
async def create_build(config: BuilderConfig):
    validation = validate_builder_config(config)
    if not validation.is_valid:
        raise HTTPException(
            status_code=422,
            detail={
                "message": "GPIO 또는 설정 검증 오류가 있어 빌드를 시작할 수 없습니다.",
                "errors": [e.model_dump() for e in validation.errors],
            },
        )

    job = await worker_manager.enqueue(config)
    return {
        "job_id": job.job_id,
        "status": job.status,
        "warnings": [w.model_dump() for w in validation.warnings],
    }


@app.get("/api/build/{job_id}")
async def get_build_status(job_id: str):
    job = worker_manager.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="존재하지 않는 빌드 작업 ID입니다.")

    return {
        "job_id": job.job_id,
        "status": job.status,
        "step": job.step,
        "progress": job.progress,
        "logs": job.logs,
        "friendly_error": job.friendly_error,
        "generated_files": job.generated_files,
        "download_url": f"/api/download/{job.job_id}" if job.status == "done" else None,
        "sources_url": f"/api/download/{job.job_id}/sources" if job.sources_zip_path else None,
    }


@app.get("/api/download/{job_id}")
async def download_firmware(job_id: str):
    job = worker_manager.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="존재하지 않는 빌드 작업 ID입니다.")
    if job.status != "done" or not job.output_bin_path or not job.output_bin_path.exists():
        raise HTTPException(status_code=409, detail="펌웨어 빌드가 아직 완료되지 않았습니다.")

    filename = f"{job.config.project_name}-{job.config.display.type.lower()}.bin"
    return FileResponse(
        job.output_bin_path,
        media_type="application/octet-stream",
        filename=filename,
    )


@app.get("/api/download/{job_id}/sources")
async def download_sources(job_id: str):
    job = worker_manager.get_job(job_id)
    if not job or not job.sources_zip_path or not job.sources_zip_path.exists():
        raise HTTPException(status_code=404, detail="생성된 소스 패키지를 찾을 수 없습니다.")

    return FileResponse(
        job.sources_zip_path,
        media_type="application/zip",
        filename=f"{job.config.project_name}-generated-sources.zip",
    )


# Serve built React frontend directly on port 8090
if (FRONTEND_DIST / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST / "assets")), name="assets")


@app.get("/{full_path:path}")
async def serve_spa(full_path: str):
    if full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="API endpoint not found")
    index_file = FRONTEND_DIST / "index.html"
    if not index_file.exists():
        return {
            "message": "Frontend build (frontend/dist) not found. Run `cd frontend && npm run build` first.",
            "api_docs": "/docs",
        }
    target = FRONTEND_DIST / full_path
    if full_path and target.exists() and target.is_file():
        return FileResponse(target)
    return FileResponse(index_file)
