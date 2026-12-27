# Stage 1: Latest official Docker CLI binary (avoids outdated Debian docker.io API mismatch)
FROM docker:cli AS docker-cli

# Stage 2: Build React Frontend
FROM node:20-alpine AS frontend-build
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 3: FastAPI Backend serving both API & Frontend on port 8090
FROM python:3.12-slim
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    curl \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY --from=docker-cli /usr/local/bin/docker /usr/local/bin/docker

COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r ./backend/requirements.txt

COPY backend/app ./backend/app
COPY --from=frontend-build /app/frontend/dist ./frontend/dist

ENV FRONTEND_DIST_DIR=/app/frontend/dist
ENV BUILD_MODE=docker
ENV MAX_CONCURRENT_BUILDS=1
ENV RETRO_BUILDS_DIR=/tmp/esp32_retro_builds
ENV RETRO_ASSETS_DIR=/tmp/esp32_retro_assets

WORKDIR /app/backend
EXPOSE 8090

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8090"]
