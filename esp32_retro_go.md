# ESP32 Retro-Go No-Code Customizer & Builder 개발 명세서

> **대상:** AI 코딩 에이전트 (Antigravity) 및 개발자  
> **목적:** 초보자(입문자)가 코드 수정 없이 웹 UI만으로 ESP32 기반 `retro-go` 레트로 게임기의 하드웨어 배선, 버튼 GPIO, 디스플레이(VGA / ILI9341), 에뮬레이터 코어, 메인화면 UI(배경화면 + 버튼 사진 매핑)를 커스터마이징하고, 실시간 배선도와 제작 튜토리얼을 보며 펌웨어 재빌드(`.bin`) 및 플래싱까지 완료할 수 있는 웹 플랫폼 구축.

---

## 1. 프로젝트 개요 및 핵심 목표

1. **노코드 하드웨어/펌웨어 설정:** `VGA` vs `ILI9341` 선택, 포함할 에뮬레이터 코어 선택, 버튼 GPIO 매핑을 폼 기반 UI로 제공.
2. **실시간 인터랙티브 배선도(Live Wiring Diagram):** 사용자가 디스플레이 타입, 버튼, 오디오 등의 GPIO를 변경할 때마다 **실제 ESP32 보드 모형과 주변 기기(LCD/VGA/버튼/배터리) 간의 연결선(Wire)이 실시간으로 갱신**되어 시각화됨.
3. **메인화면 UI & 버튼 사진 매핑 커스터마이저:** 배경화면 이미지 업로드뿐만 아니라, 필수 조작 버튼(UP, DOWN, LEFT, RIGHT, A, B, START, SELECT 등)에 **실제 버튼 사진(아이콘/이미지)을 매핑**하여 메인 런처 UI와 함께 실시간 미리보기 및 에셋 빌드 지원.
4. **내장형 GPIO 가이드 & 게임기 제작 튜토리얼:** 초보자를 위한 단계별 제작 가이드, 안전 배선(전원/스트래핑 핀/입력 전용 핀) 안내를 앱 내 튜토리얼 패널/탭으로 제공.
5. **실제 재빌드 파이프라인:** UI 설정값을 `config.json` → `config.h` / 에셋 헤더로 변환하여 Docker 기반 ESP-IDF 워커에서 `retro-go` 펌웨어를 재빌드하고 `.bin` 다운로드 및 Web Serial 플래싱 지원.

---

## 2. 권장 기술 스택 (Tech Stack)

### Frontend
- **Framework:** React (TypeScript) + Vite + Tailwind CSS
- **실시간 배선 시각화:** SVG / React Flow 기반 인터랙티브 캔버스 (ESP32 핀 좌표 ↔ 주변기기 핀 좌표 베지어 곡선 실시간 렌더링, 핀 충돌 시 빨간색 하이라이트)
- **상태 관리:** Zustand 또는 React Context (모든 UI 변경 사항을 단일 `BuilderConfig` 상태로 동기화)
- **이미지/에셋 처리:** HTML5 Canvas API (배경화면 및 버튼 사진 리사이징, 팔레트 양자화, C 배열/SPIFFS 이미지 변환 프리뷰)
- **브라우저 플래싱(선택):** `esptool-js` 또는 `ESP Web Tools` (Web Serial API)

### Backend (Build Server)
- **API Server:** FastAPI (Python 3.11+) + Pydantic (엄격한 GPIO 및 설정 검증)
- **Build Queue:** Redis + Celery 또는 경량 비동기 순차 워커(`asyncio.Queue` — 소규모 서버 환경에서 동시 빌드 1~2개로 제한해 OOM 방지)
- **Build Environment:** Docker (ESP-IDF + `retro-go` 소스 + `ccache` 볼륨 마운트, `VGA` / `ILI9341` 캐시 디렉터리 분리)

---

## 3. 핵심 기능 상세 요구사항

### 3.1. 실시간 인터랙티브 배선 UI (Live Wiring Visualizer)
- **보드 모형:** 실제 ESP32 DevKit(30핀 또는 38핀) 레이아웃을 SVG 컴포넌트로 구현. 각 핀에 `GPIO 번호`, `기능`, `상태(사용중/충돌/주의)` 툴팁 표시.
- **주변 기기 모형:**
  - 디스플레이 모듈: 선택값에 따라 `ILI9341 (SPI TFT LCD)` 또는 `VGA D-Sub 15핀 모듈` 자동 전환.
  - 조작부: `UP, DOWN, LEFT, RIGHT, A, B, START, SELECT` 푸시 버튼 배열.
  - 전원부: 권장 전원 구성(USB 5V / 1셀 Li-Po + TP4056 / 6V 홀더 사용 시 벅 컨버터 경고 포함).
- **실시간 동기화 로직:**
  - 사용자가 드롭다운이나 핀 클릭으로 GPIO를 변경하면 **즉시 해당 ESP32 핀과 기기 핀 사이의 와이어 경로가 다시 그려짐.**
  - 마우스를 특정 버튼이나 핀에 올리면(Hover) 연결된 선만 강조(Highlight)하고 나머지는 반투명 처리.
- **실시간 안전 가드레일(Validation Rules):**
  - **중복 할당 차단:** 동일 GPIO에 2개 이상 기기/버튼 연결 시 빨간색 경고선 및 빌드 버튼 비활성화.
  - **입력 전용 핀 경고:** `GPIO 34, 35, 36, 39`를 출력(LCD/VGA/LED)에 할당 시 차단, 버튼에 할당 시 *"내부 풀업 없음 — 외부 풀업 저항(10kΩ) 필요"* 경고 배지 표시.
  - **부팅 스트래핑 핀 경고:** `GPIO 0, 2, 12, 15` 할당 시 부팅 실패 가능성 경고 표시.
  - **플래시 내부 핀 차단:** `GPIO 6~11` 선택 불가 처리.

### 3.2. 디스플레이 & 에뮬레이터 코어 설정
- **디스플레이 선택:** `ILI9341 (SPI)` / `VGA` 라디오 선택. 전환 시 기본 권장 핀맵 프리셋 자동 로드 및 배선도 즉시 변경.
- **에뮬레이터 코어 선택:** 포함할 코어 체크박스(`NES`, `GB/GBC`, `SMS`, `GG`, `PCE` 등). 선택한 코어 목록은 컴파일 플래그 및 파티션/메뉴 구성에 반영.

### 3.3. 메인화면 UI & 버튼 사진 매핑 커스터마이저
- **배경화면(Background) 커마:**
  - 사용자 이미지 업로드(PNG/JPG) → 타겟 디스플레이 해상도(예: `320x240`)에 맞게 크롭/리사이즈.
  - 테마 프리셋(Dark, Retro CRT, Minimal 등) 및 폰트/강조 색상 선택.
- **필수 버튼 사진 매핑(Button Image Mapping):**
  - 필수 조작 키(`UP`, `DOWN`, `LEFT`, `RIGHT`, `A`, `B`, `START`, `SELECT`, `MENU`) 각각에 대해 **사용자가 직접 촬영/준비한 버튼 사진 또는 아이콘 이미지를 업로드하여 매핑**할 수 있는 UI 제공.
  - 매핑된 버튼 사진은:
    1. **배선도 화면:** 해당 버튼 모형 위에 썸네일로 표시되어 어떤 물리 버튼인지 직관적으로 식별 가능.
    2. **에뮬레이터 메인 UI 프리뷰:** 배경화면과 함께 화면 하단/측면 조작 가이드(또는 런처 아이콘)에 실제 매핑된 버튼 사진이 합성되어 미리보기 렌더링.
    3. **펌웨어 에셋 변환:** 빌드 시 C 헤더 배열(`ui_assets.h`) 또는 파일시스템 에셋 이미지로 자동 리사이징·변환되어 포함.

### 3.4. 내장형 GPIO 가이드 & 게임기 제작 튜토리얼
앱 내 상단 탭 또는 우측 슬라이드 드로어(Drawer) 형태로 제공하며, 초보자가 빌드를 기다리거나 배선을 짜면서 바로 볼 수 있어야 함.
1. **GPIO 핵심 가이드:**
   - 사용 추천 핀 / 주의 핀(스트래핑 핀) / 입력 전용 핀(34~39) / 절대 사용 금지 핀(6~11) 색상 표 제공.
2. **단계별 게임기 제작 튜토리얼 (Step-by-Step):**
   - **Step 1. 부품 준비:** ESP32, 디스플레이(ILI9341/VGA), 택트 스위치, 점퍼선/기판, 안정적인 전원.
   - **Step 2. 전원 주의사항 (중요):** *"AA 4직렬 6V 배터리 홀더 직결 시 LDO 발열 및 순간 전류 피크(브라운아웃)로 리셋될 수 있음 → 5V USB 보조배터리, 1셀 Li-Po(3.7V) + 충전/보호 모듈, 또는 6V→5V 벅 컨버터 + 디커플링 커패시터 사용 권장"* 안내 포함.
   - **Step 3. 배선 연결:** 현재 사용자가 UI에서 설정한 **자신만의 실시간 배선도**를 그대로 보며 선 연결.
   - **Step 4. 버튼 및 케이스 조립:** 매핑한 버튼 사진과 실제 스위치 위치 대조.
   - **Step 5. 펌웨어 빌드 & 플래싱:** 빌드 완료 후 USB 연결 및 Web Serial 플래싱 진행.

---

## 4. 통합 데이터 스키마 (`BuilderConfig` JSON)

프론트엔드 상태, 백엔드 검증, 코드 생성기(Code Generator)가 공통으로 사용하는 단일 스키마 예시입니다.

```json
{
  "project_name": "my-retro-handheld",
  "display": {
    "type": "ILI9341",
    "pins": {
      "mosi": 23,
      "sclk": 18,
      "cs": 5,
      "dc": 21,
      "rst": 22,
      "bl": 4
    }
  },
  "emulators": ["nes", "gb", "sms"],
  "buttons": {
    "UP": { "gpio": 32, "image_id": "btn_up_01", "label": "위" },
    "DOWN": { "gpio": 33, "image_id": "btn_down_01", "label": "아래" },
    "LEFT": { "gpio": 25, "image_id": "btn_left_01", "label": "왼쪽" },
    "RIGHT": { "gpio": 26, "image_id": "btn_right_01", "label": "오른쪽" },
    "A": { "gpio": 27, "image_id": "btn_a_red", "label": "A" },
    "B": { "gpio": 14, "image_id": "btn_b_blue", "label": "B" },
    "START": { "gpio": 13, "image_id": "btn_start", "label": "START" },
    "SELECT": { "gpio": 15, "image_id": "btn_select", "label": "SELECT" }
  },
  "ui": {
    "title": "친구들의 레트로 게임기",
    "theme": "retro_dark",
    "accent_color": "#00E5FF",
    "background_image_id": "bg_custom_01"
  }
}
```

---

## 5. 백엔드 API 및 빌드 파이프라인 명세

### API 엔드포인트
- `POST /api/validate` : `BuilderConfig`를 받아 GPIO 충돌·스트래핑 핀·리소스 용량 검증 후 경고/에러 리스트 반환.
- `POST /api/assets` : 배경화면 및 버튼 사진 업로드 (`image_id` 반환, 서버에서 썸네일 및 리사이징 처리).
- `POST /api/build` : 빌드 작업 큐 등록 (`job_id` 반환).
- `GET /api/build/{job_id}` : 빌드 상태(`queued`, `building`, `done`, `failed`), 진행 단계, 번역된 친화적 에러 메시지 반환.
- `GET /api/download/{job_id}` : 빌드 완료된 통합 `.bin` 펌웨어 다운로드.

### 코드 생성 및 Docker 빌드 흐름
1. 작업별 격리 디렉터리 `/tmp/builds/{job_id}` 생성.
2. `BuilderConfig`를 파싱해 아래 파일 자동 생성:
   - `config/target_config.h` (디스플레이 타입, 핀맵 매크로, 버튼 GPIO 매크로)
   - `config/ui_assets.h` (리사이징된 배경화면 및 매핑된 버튼 사진 비트맵/에셋 데이터)
   - `sdkconfig.defaults` (활성 에뮬레이터 및 디스플레이 드라이버 옵션)
3. Docker 워커 실행 (`ccache` 볼륨 마운트, `VGA` / `ILI9341` 캐시 분리):
   - `idf.py build` 또는 `retro-go` 빌드 스크립트 실행.
4. 컴파일 실패 시 주요 에러 패턴을 초보자용 한글 메시지로 매핑하여 반환.
5. 성공 시 `.bin` 병합 및 다운로드/Web Serial 플래싱 URL 제공.

---

## 6. 추천 프로젝트 디렉터리 구조

```text
esp32-retro-builder/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── wiring/          # ESP32 SVG 모형, 주변기기, 실시간 와이어 캔버스
│   │   │   ├── ui-customizer/   # 배경화면 + 버튼 사진 매핑 & 실시간 런처 프리뷰
│   │   │   ├── tutorial/        # GPIO 가이드 및 단계별 제작 튜토리얼 패널
│   │   │   └── build-panel/     # 검증 결과, 빌드 진행률, Web Serial 플래싱
│   │   ├── store/               # BuilderConfig 전역 상태
│   │   └── utils/               # GPIO 검증 규칙, 이미지 리사이징 유틸
│   └── package.json
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI 라우터
│   │   ├── schemas.py           # Pydantic 모델 & GPIO 안전 검증 로직
│   │   ├── codegen.py           # JSON -> target_config.h / ui_assets.h 생성기
│   │   ├── worker.py            # 비동기 순차 빌드 큐 & Docker 실행기
│   │   └── error_translator.py  # 컴파일 에러 -> 입문자용 한글 메시지 변환
│   ├── docker/
│   │   └── Dockerfile.builder   # ESP-IDF + retro-go + ccache 베이스 이미지
│   └── requirements.txt
└── README.md
```

---

## 7. 안티그래비티(AI 에이전트) 구현 지침 (Phase별 실행)

1. **Phase 1 (Frontend UI & 실시간 배선도 우선 구현):**
   - 백엔드 없이도 동작하도록 Mock 빌드 모드를 포함해 React 앱을 먼저 구성한다.
   - `ESP32 DevKit` SVG, `ILI9341 / VGA` 전환, 버튼 GPIO 변경 시 **실시간으로 선(Wire)이 다시 그려지는 기능**과 **충돌/스트래핑 핀 검증**을 완성한다.
2. **Phase 2 (버튼 사진 매핑 & 메인 UI 프리뷰):**
   - 사용자가 배경화면과 필수 버튼 사진을 업로드·매핑하면 배선도 썸네일과 메인 런처 프리뷰에 동시에 반영되도록 구현한다.
3. **Phase 3 (GPIO 가이드 & 제작 튜토리얼 통합):**
   - 전원 주의사항(6V 홀더 직결 문제 및 5V/리튬이온 대안)을 포함한 단계별 제작 튜토리얼 탭을 작성한다.
4. **Phase 4 (FastAPI + Docker 빌드 워커 연동):**
   - `POST /api/build` → `codegen.py` → Docker `ccache` 빌드 → `.bin` 반환 파이프라인을 연결한다.