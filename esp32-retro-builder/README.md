# ESP32 Retro-Go No-Code Customizer & Builder (Serverless + GitHub Actions)

**백엔드 서버 없이(서버비 0원)** 100% 정적 웹 프론트엔드 + **GitHub Actions(무료 ESP-IDF Docker 빌더)** 조합으로 동작하는 ESP32 `retro-go` 레트로 게임기 노코드 커스터마이저입니다.

---

## 디렉터리 구조

```text
esp32-retro-builder/
├── .github/workflows/
│   └── build-firmware.yml        # GitHub Actions ESP-IDF + ccache 펌웨어 빌더 & 릴리스 배포
├── scripts/
│   ├── generate_firmware_config.py  # BuilderConfig JSON -> target_config.h / ui_assets.h 생성
│   └── test_codegen.py              # 코드 생성기 검증 테스트
└── frontend/
    ├── src/
    │   ├── components/
    │   │   ├── wiring/           # ESP32 30/38핀 SVG, ILI9341/VGA, 4방향/조이스틱 실시간 배선도
    │   │   ├── ui-customizer/    # 배경화면 + 버튼 사진 매핑 & 실시간 런처 프리뷰
    │   │   ├── tutorial/         # GPIO 안전 가이드 & 단계별 제작 튜토리얼
    │   │   └── build-panel/      # GitHub Actions 원격 빌드 트리거 & Web Serial 플래셔
    │   ├── store/                # BuilderConfig 전역 상태
    │   └── utils/                # GPIO/ADC 검증, Canvas 리사이징, GitHub API 연동
    └── vercel.json               # Vercel SPA 정적 배포 설정
```

---

## 무료 배포 & GitHub Actions 연동 방법 (5분 완성)

### 1. GitHub 저장소에 푸시
`esp32-retro-builder/` 폴더 내용(`.github/`, `scripts/`, `frontend/`)을 본인 GitHub 저장소 루트에 푸시합니다.

### 2. 프론트엔드 무료 정적 배포 (Vercel 또는 Cloudflare Pages)
- **Vercel / Cloudflare Pages**에서 저장소 연결
- **Root Directory:** `frontend`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- 배포 완료 시 자동으로 `HTTPS` 주소가 발급되어 Chrome/Edge **Web Serial USB 플래싱**이 바로 동작합니다.

### 3. GitHub Fine-grained PAT 발급 (웹에서 원클릭 빌드 실행용)
1. GitHub → `Settings` → `Developer settings` → `Personal access tokens` → `Fine-grained tokens` → `Generate new token`
2. **Repository access:** 해당 저장소만 선택
3. **Permissions:**
   - `Actions`: **Read and write**
   - `Contents`: **Read-only**
4. 발급된 토큰을 웹 앱 **[4. 코어 선택 & 펌웨어 빌드]** 탭에 입력하면 브라우저 `localStorage`에만 안전하게 저장됩니다.
   *(토큰을 입력하기 싫다면 `[수동 실행용 config_b64 복사]` 버튼으로 GitHub Actions 웹 화면에서 직접 실행할 수도 있습니다.)*

### 4. 빌드 완료 후 USB 플래싱
1. GitHub Actions가 완료되면 웹 화면에 **완성 펌웨어(`.bin`) 다운로드** 버튼이 나타납니다.
2. 내려받은 `.bin` 파일을 같은 화면의 **Web Serial 플래셔**에서 불러온 뒤, ESP32를 USB로 연결하고 **`USB 연결 후 ESP32에 바로 굽기`**를 누르면 끝!

---

## 로컬 개발 실행

```bash
cd frontend
npm install
npm run dev
```
브라우저에서 `http://localhost:5173` 접속.
