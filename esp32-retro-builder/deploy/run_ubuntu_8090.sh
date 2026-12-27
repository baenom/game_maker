#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${PORT:-8090}"

echo "=== [1/4] Frontend 빌드 (frontend/dist) ==="
cd "${ROOT_DIR}/frontend"
if command -v npm >/dev/null 2>&1; then
  npm ci || npm install
  npm run build
elif command -v docker >/dev/null 2>&1; then
  echo "호스트에 npm이 없어 node:20-alpine Docker로 프론트엔드를 빌드합니다..."
  docker run --rm -v "${ROOT_DIR}/frontend:/app" -w /app node:20-alpine sh -c "npm ci && npm run build"
else
  echo "[ERR] npm과 docker가 모두 없습니다. Node.js 20 또는 Docker를 먼저 설치하세요." >&2
  exit 1
fi

echo "=== [2/4] Backend Python 가상환경 및 패키지 설치 ==="
cd "${ROOT_DIR}/backend"
if [ ! -d ".venv" ]; then
  python3 -m venv .venv
fi
.venv/bin/pip install --upgrade pip
.venv/bin/pip install -r requirements.txt

echo "=== [3/4] ESP-IDF Docker 이미지 확인 ==="
if command -v docker >/dev/null 2>&1; then
  if ! docker image inspect espressif/idf:v5.2 >/dev/null 2>&1; then
    echo "espressif/idf:v5.2 이미지를 미리 다운로드합니다..."
    docker pull espressif/idf:v5.2 || true
  fi
else
  echo "[WARN] docker가 설치되어 있지 않습니다. 실제 .bin 컴파일을 위해 Docker를 설치하세요."
fi

echo "=== [4/4] 통합 서버 실행 (Frontend + Backend → 0.0.0.0:${PORT}) ==="
export MAX_CONCURRENT_BUILDS="${MAX_CONCURRENT_BUILDS:-1}"
export RETRO_BUILDS_DIR="${RETRO_BUILDS_DIR:-/var/tmp/esp32_retro_builds}"
export RETRO_ASSETS_DIR="${RETRO_ASSETS_DIR:-/var/tmp/esp32_retro_assets}"
exec "${ROOT_DIR}/backend/.venv/bin/uvicorn" app.main:app --host 0.0.0.0 --port "${PORT}"
