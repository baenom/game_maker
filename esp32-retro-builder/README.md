# ESP32 Retro-Go No-Code Customizer & Builder (Ubuntu :8090 통합 서버)

프론트엔드(React + Vite)와 백엔드(FastAPI + ESP-IDF Docker 빌더)를 **우분투 서버 단일 포트(`8090`)**에서 한 번에 호스팅하는 ESP32 `retro-go` 레트로 게임기 노코드 빌더입니다.

---

## 주요 기능

- **실시간 SVG 배선도:** ESP32 30/38핀, `ILI9341` / `VGA`, **MicroSD 카드 슬롯(SPI 버스 공유 지원)**, **4방향 버튼 / 2축 아날로그 조이스틱(KY-023 ADC)**, 전원 모듈 실시간 시각화 및 충돌/스트래핑/ADC 안전 가드레일.
- **메인 UI & 버튼 사진 매핑:** 배경화면(`320×240`) + 버튼 사진(`96×96` → `32×32 RGB565`) 업로드 및 런처 실시간 프리뷰.
- **내장형 GPIO 가이드 & 단계별 제작 튜토리얼:** 동적 부품 목록(BOM), 6V 직결 전원 경고, 개인화 배선 체크리스트.
- **우분투 서버 직접 ESP-IDF 재빌드 (`:8090`):** `ducalex/retro-go` + `espressif/idf:v5.2` + `ccache` 증분 빌드로 `.bin` 및 소스 `.zip` 생성, 완료 시 Web Serial(`esptool-js`) 플래셔로 자동 로드.

---

## 우분투 서버 `8090` 포트 배포 방법

### 방법 1. Docker Compose로 한 번에 올리기 (가장 추천)
우분투 서버에서 아래 명령어만 실행하면 프론트엔드 빌드 + 백엔드 API + `8090` 포트 오픈이 한 번에 완료됩니다.

```bash
git clone https://github.com/baenom/game_maker.git
cd game_maker/esp32-retro-builder

# ESP-IDF 컴파일러 이미지 미리 받기 (최초 1회)
docker pull espressif/idf:v5.2

# 8090 포트로 프론트엔드 + 백엔드 통합 실행
docker compose up -d --build
```
접속 주소: `http://<우분투-서버-IP>:8090` (API 문서: `http://<우분투-서버-IP>:8090/docs`)

---

### 방법 2. 우분투 호스트에서 직접 실행 (`systemd` 백그라운드 포함)
Node.js 20+, Python 3.11+, Docker가 설치되어 있는 경우:

```bash
cd game_maker/esp32-retro-builder
chmod +x deploy/run_ubuntu_8090.sh
./deploy/run_ubuntu_8090.sh
```

서버 재부팅 후에도 자동 실행되게 하려면 `deploy/esp32-retro-builder.service` 안의 `User`와 경로를 본인 우분투 계정명에 맞춰 수정한 뒤 등록하세요:
```bash
sudo cp deploy/esp32-retro-builder.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now esp32-retro-builder
sudo systemctl status esp32-retro-builder
```

---

### 방화벽 & Web Serial HTTPS 참고
- 우분투 방화벽(`ufw`) 사용 시 포트 열기:
  ```bash
  sudo ufw allow 8090/tcp
  ```
- **Web Serial USB 직접 플래싱**은 브라우저 보안 정책상 `localhost` 또는 **`HTTPS`** 주소에서만 활성화됩니다. (HTTP `http://<IP>:8090`에서도 `.bin` 빌드 및 다운로드는 정상 동작하며, 브라우저 직접 USB 굽기까지 쓰려면 도메인 + Nginx/Caddy HTTPS 리버스 프록시로 `127.0.0.1:8090`을 연결하세요.)
