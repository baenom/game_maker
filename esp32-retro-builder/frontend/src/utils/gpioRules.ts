import {
  BoardPinDef,
  BoardType,
  BuilderConfig,
  ButtonConfig,
  ButtonKey,
  DisplayType,
  EmulatorId,
  GpioAssignment,
  PinCategory,
  ValidationIssue,
  ValidationResult,
} from '../types/builder';

export const FLASH_BLOCKED_GPIOS = new Set([6, 7, 8, 9, 10, 11]);
export const INPUT_ONLY_GPIOS = new Set([34, 35, 36, 39]);
export const STRAPPING_GPIOS = new Set([0, 2, 12, 15]);
export const UART_GPIOS = new Set([1, 3]);
export const ADC1_GPIOS = new Set([32, 33, 34, 35, 36, 39]);
export const ADC2_GPIOS = new Set([0, 2, 4, 12, 13, 14, 15, 25, 26, 27]);
export const ALL_ADC_GPIOS = new Set([...ADC1_GPIOS, ...ADC2_GPIOS]);

export const DPAD_KEYS: ButtonKey[] = ['UP', 'DOWN', 'LEFT', 'RIGHT'];
export const ACTION_BUTTON_KEYS: ButtonKey[] = ['A', 'B', 'START', 'SELECT', 'MENU'];

export const JOYSTICK_WIRE_COLORS = {
  vrx: '#6e9bc5',
  vry: '#7ea888',
  sw: '#b07896',
};

export const SD_PIN_META: Array<{
  key: 'cs' | 'miso' | 'mosi' | 'sclk';
  short: string;
  label: string;
  color: string;
  requiresOutput: boolean;
  desc: string;
}> = [
  { key: 'cs', short: 'CS', label: 'SD CS (Chip Select)', color: '#c4a65a', requiresOutput: true, desc: 'SD 카드 선택 핀 (LCD CS와 반드시 분리)' },
  { key: 'miso', short: 'MISO', label: 'SD MISO (DO)', color: '#7ea888', requiresOutput: false, desc: 'SD → ESP32 데이터 입력' },
  { key: 'mosi', short: 'MOSI', label: 'SD MOSI (DI)', color: '#6ba3ad', requiresOutput: true, desc: 'ESP32 → SD 데이터 출력 (LCD와 공유 가능)' },
  { key: 'sclk', short: 'SCLK', label: 'SD CLK (SCK)', color: '#9a7eb3', requiresOutput: true, desc: 'SPI 클럭 (LCD와 공유 가능)' },
];

export const DEFAULT_SD_CARD = {
  enabled: true,
  share_spi_with_lcd: false,
  mosi: 13,
  miso: 39,
  sclk: 14,
  cs: 17,
};

export const DEFAULT_JOYSTICK = {
  enabled: false,
  vrx: 34,
  vry: 35,
  sw: 32,
  invert_x: false,
  invert_y: false,
  deadzone: 15,
};

export const BUTTON_KEYS: ButtonKey[] = [
  'UP',
  'DOWN',
  'LEFT',
  'RIGHT',
  'A',
  'B',
  'START',
  'SELECT',
  'MENU',
];

export const BUTTON_WIRE_COLORS: Record<ButtonKey, string> = {
  UP: '#6e9bc5',
  DOWN: '#5d83a8',
  LEFT: '#7f87b8',
  RIGHT: '#9684b5',
  A: '#c46b74',
  B: '#6687b3',
  START: '#669e82',
  SELECT: '#c29b5b',
  MENU: '#b07896',
};

export const DISPLAY_PIN_META: Record<
  DisplayType,
  Array<{ key: string; label: string; short: string; color: string; desc: string }>
> = {
  ILI9341: [
    { key: 'mosi', label: 'SDI (MOSI)', short: 'MOSI', color: '#6ba3ad', desc: 'SPI 데이터 출력 (ESP32 → LCD)' },
    { key: 'sclk', label: 'SCK (SCLK)', short: 'SCLK', color: '#c4a65a', desc: 'SPI 클럭 신호' },
    { key: 'cs', label: 'CS', short: 'CS', color: '#c2835b', desc: '칩 선택 (Chip Select)' },
    { key: 'dc', label: 'DC (RS)', short: 'DC', color: '#9a7eb3', desc: '데이터/명령 구분 핀' },
    { key: 'rst', label: 'RESET', short: 'RST', color: '#bf6b6b', desc: '디스플레이 하드웨어 리셋' },
    { key: 'bl', label: 'LED (BL)', short: 'BL', color: '#6ca37b', desc: '백라이트 밝기 제어(PWM)' },
  ],
  VGA: [
    { key: 'r0', label: 'Red Low (R0)', short: 'R0', color: '#b57b7b', desc: 'VGA 빨강 하위 비트 (510Ω)' },
    { key: 'r1', label: 'Red High (R1)', short: 'R1', color: '#bf5c5c', desc: 'VGA 빨강 상위 비트 (270Ω)' },
    { key: 'g0', label: 'Green Low (G0)', short: 'G0', color: '#7ea888', desc: 'VGA 초록 하위 비트 (510Ω)' },
    { key: 'g1', label: 'Green High (G1)', short: 'G1', color: '#5c946b', desc: 'VGA 초록 상위 비트 (270Ω)' },
    { key: 'b0', label: 'Blue Low (B0)', short: 'B0', color: '#7d98b5', desc: 'VGA 파랑 하위 비트 (510Ω)' },
    { key: 'b1', label: 'Blue High (B1)', short: 'B1', color: '#5b7ea8', desc: 'VGA 파랑 상위 비트 (270Ω)' },
    { key: 'hsync', label: 'H-SYNC', short: 'HSYNC', color: '#c4a65a', desc: '수평 동기화 신호 (13번 핀)' },
    { key: 'vsync', label: 'V-SYNC', short: 'VSYNC', color: '#a87aa8', desc: '수직 동기화 신호 (14번 핀)' },
  ],
};

export const ILI9341_DEFAULT_PINS: Record<string, number> = {
  mosi: 23,
  sclk: 18,
  cs: 5,
  dc: 21,
  rst: 22,
  bl: 4,
};

export const VGA_DEFAULT_PINS: Record<string, number> = {
  r0: 21,
  r1: 22,
  g0: 18,
  g1: 19,
  b0: 4,
  b1: 5,
  hsync: 23,
  vsync: 17,
};

export const DEFAULT_BUTTONS: Record<ButtonKey, ButtonConfig> = {
  UP: { gpio: 32, image_id: null, label: '위', previewUrl: null },
  DOWN: { gpio: 33, image_id: null, label: '아래', previewUrl: null },
  LEFT: { gpio: 25, image_id: null, label: '왼쪽', previewUrl: null },
  RIGHT: { gpio: 26, image_id: null, label: '오른쪽', previewUrl: null },
  A: { gpio: 27, image_id: null, label: 'A', previewUrl: null },
  B: { gpio: 16, image_id: null, label: 'B', previewUrl: null },
  START: { gpio: 19, image_id: null, label: 'START', previewUrl: null },
  SELECT: { gpio: 15, image_id: null, label: 'SELECT', previewUrl: null },
  MENU: { gpio: 2, image_id: null, label: 'MENU', previewUrl: null },
};

export interface EmulatorMeta {
  id: EmulatorId;
  name: string;
  fullName: string;
  flashKB: number;
  badgeColor: string;
  sampleGames: string[];
}

export const EMULATOR_CATALOG: EmulatorMeta[] = [
  {
    id: 'nes',
    name: 'NES',
    fullName: 'Nintendo Entertainment System (패미컴)',
    flashKB: 420,
    badgeColor: '#b85c5c',
    sampleGames: ['Super Mario Bros.', 'Legend of Zelda', 'Mega Man 2', 'Tetris'],
  },
  {
    id: 'gb',
    name: 'GB / GBC',
    fullName: 'Game Boy / Game Boy Color',
    flashKB: 380,
    badgeColor: '#7a9954',
    sampleGames: ['Pokemon Crystal', 'Link\'s Awakening', 'Kirby\'s Dream Land'],
  },
  {
    id: 'sms',
    name: 'SMS',
    fullName: 'Sega Master System',
    flashKB: 310,
    badgeColor: '#5c7fa8',
    sampleGames: ['Sonic the Hedgehog', 'Alex Kidd', 'Phantasy Star'],
  },
  {
    id: 'gg',
    name: 'GG',
    fullName: 'Sega Game Gear',
    flashKB: 290,
    badgeColor: '#6f73a8',
    sampleGames: ['Sonic Triple Trouble', 'Shinobi', 'Columns'],
  },
  {
    id: 'pce',
    name: 'PCE',
    fullName: 'PC Engine / TurboGrafx-16',
    flashKB: 460,
    badgeColor: '#b87a52',
    sampleGames: ['Bonk\'s Adventure', 'Bomberman \'94', 'R-Type'],
  },
  {
    id: 'col',
    name: 'COL',
    fullName: 'ColecoVision',
    flashKB: 240,
    badgeColor: '#b39a50',
    sampleGames: ['Donkey Kong', 'Zaxxon', 'Q*bert'],
  },
  {
    id: 'lnx',
    name: 'LYNX',
    fullName: 'Atari Lynx',
    flashKB: 340,
    badgeColor: '#a86b88',
    sampleGames: ['California Games', 'Chip\'s Challenge', 'Blue Lightning'],
  },
];

export const BASE_FIRMWARE_KB = 980; // Retro-Go launcher + ESP-IDF core

export function getGpioCategory(gpio: number): PinCategory {
  if (FLASH_BLOCKED_GPIOS.has(gpio)) return 'flash_blocked';
  if (INPUT_ONLY_GPIOS.has(gpio)) return 'input_only';
  if (STRAPPING_GPIOS.has(gpio)) return 'strapping';
  if (UART_GPIOS.has(gpio)) return 'uart';
  return 'recommended';
}

export const BOARD_PINS_30: BoardPinDef[] = [
  // Left side (top to bottom)
  { side: 'left', index: 0, label: 'EN', gpio: null, category: 'en', description: '칩 활성화/리셋 (3.3V 풀업)' },
  { side: 'left', index: 1, label: 'VP (36)', gpio: 36, category: 'input_only', description: '입력 전용 핀 (내부 풀업 없음, 외부 10kΩ 필요)', adc: 'ADC1_0' },
  { side: 'left', index: 2, label: 'VN (39)', gpio: 39, category: 'input_only', description: '입력 전용 핀 (내부 풀업 없음, 외부 10kΩ 필요)', adc: 'ADC1_3' },
  { side: 'left', index: 3, label: 'D34', gpio: 34, category: 'input_only', description: '입력 전용 핀 (내부 풀업 없음, 외부 10kΩ 필요)', adc: 'ADC1_6' },
  { side: 'left', index: 4, label: 'D35', gpio: 35, category: 'input_only', description: '입력 전용 핀 (내부 풀업 없음, 외부 10kΩ 필요)', adc: 'ADC1_7' },
  { side: 'left', index: 5, label: 'D32', gpio: 32, category: 'recommended', description: '범용 입출력 추천 핀 (터치/ADC1)', adc: 'ADC1_4' },
  { side: 'left', index: 6, label: 'D33', gpio: 33, category: 'recommended', description: '범용 입출력 추천 핀 (터치/ADC1)', adc: 'ADC1_5' },
  { side: 'left', index: 7, label: 'D25', gpio: 25, category: 'recommended', description: '범용 입출력 추천 핀 (DAC1)', adc: 'ADC2_8' },
  { side: 'left', index: 8, label: 'D26', gpio: 26, category: 'recommended', description: '범용 입출력 추천 핀 (DAC2)', adc: 'ADC2_9' },
  { side: 'left', index: 9, label: 'D27', gpio: 27, category: 'recommended', description: '범용 입출력 추천 핀 (버튼/SPI 권장)', adc: 'ADC2_7' },
  { side: 'left', index: 10, label: 'D14', gpio: 14, category: 'recommended', description: '범용 입출력 추천 핀 (HSPI CLK)', adc: 'ADC2_6' },
  { side: 'left', index: 11, label: 'D12', gpio: 12, category: 'strapping', description: '부팅 스트래핑 핀 (부팅 시 HIGH이면 플래시 전압 오류)' },
  { side: 'left', index: 12, label: 'GND', gpio: null, category: 'gnd', description: '접지 (공통 GND)' },
  { side: 'left', index: 13, label: 'D13', gpio: 13, category: 'recommended', description: '범용 입출력 추천 핀 (HSPI MOSI)', adc: 'ADC2_4' },
  { side: 'left', index: 14, label: 'VIN', gpio: null, category: 'power', description: '외부 5V 전원 입력 (안정된 5V 공급 필수)' },

  // Right side (top to bottom)
  { side: 'right', index: 0, label: 'D23', gpio: 23, category: 'recommended', description: 'VSPI MOSI 기본 추천 핀' },
  { side: 'right', index: 1, label: 'D22', gpio: 22, category: 'recommended', description: 'I2C SCL / 디스플레이 RST 추천 핀' },
  { side: 'right', index: 2, label: 'TX0 (1)', gpio: 1, category: 'uart', description: 'USB 시리얼 송신(TX) — 디버깅용, 가급적 미사용 권장' },
  { side: 'right', index: 3, label: 'RX0 (3)', gpio: 3, category: 'uart', description: 'USB 시리얼 수신(RX) — 디버깅용, 가급적 미사용 권장' },
  { side: 'right', index: 4, label: 'D21', gpio: 21, category: 'recommended', description: 'I2C SDA / 디스플레이 DC 추천 핀' },
  { side: 'right', index: 5, label: 'D19', gpio: 19, category: 'recommended', description: 'VSPI MISO / 범용 추천 핀' },
  { side: 'right', index: 6, label: 'D18', gpio: 18, category: 'recommended', description: 'VSPI SCLK 기본 추천 핀' },
  { side: 'right', index: 7, label: 'D5', gpio: 5, category: 'recommended', description: 'VSPI CS 기본 추천 핀' },
  { side: 'right', index: 8, label: 'TX2 (17)', gpio: 17, category: 'recommended', description: 'UART2 TX / 범용 입출력 추천 핀' },
  { side: 'right', index: 9, label: 'RX2 (16)', gpio: 16, category: 'recommended', description: 'UART2 RX / 범용 입출력 추천 핀' },
  { side: 'right', index: 10, label: 'D4', gpio: 4, category: 'recommended', description: 'PWM 백라이트 / 범용 추천 핀' },
  { side: 'right', index: 11, label: 'D2', gpio: 2, category: 'strapping', description: '내장 LED & 부팅 스트래핑 핀 (플래싱 시 LOW 유지 필요)' },
  { side: 'right', index: 12, label: 'D15', gpio: 15, category: 'strapping', description: '부팅 스트래핑 핀 (부팅 로그 출력 제어, 버튼 사용 시 주의)' },
  { side: 'right', index: 13, label: 'GND', gpio: null, category: 'gnd', description: '접지 (공통 GND)' },
  { side: 'right', index: 14, label: '3V3', gpio: null, category: 'power', description: '3.3V 안정화 출력 (LCD 로직 전원용)' },
];

export const BOARD_PINS_38: BoardPinDef[] = [
  // Left side (19 pins)
  { side: 'left', index: 0, label: '3V3', gpio: null, category: 'power', description: '3.3V 안정화 출력' },
  { side: 'left', index: 1, label: 'EN', gpio: null, category: 'en', description: '칩 활성화/리셋' },
  { side: 'left', index: 2, label: 'VP (36)', gpio: 36, category: 'input_only', description: '입력 전용 핀 (외부 10kΩ 풀업 필요)' },
  { side: 'left', index: 3, label: 'VN (39)', gpio: 39, category: 'input_only', description: '입력 전용 핀 (외부 10kΩ 풀업 필요)' },
  { side: 'left', index: 4, label: 'IO34', gpio: 34, category: 'input_only', description: '입력 전용 핀 (외부 10kΩ 풀업 필요)' },
  { side: 'left', index: 5, label: 'IO35', gpio: 35, category: 'input_only', description: '입력 전용 핀 (외부 10kΩ 풀업 필요)' },
  { side: 'left', index: 6, label: 'IO32', gpio: 32, category: 'recommended', description: '범용 입출력 추천 핀' },
  { side: 'left', index: 7, label: 'IO33', gpio: 33, category: 'recommended', description: '범용 입출력 추천 핀' },
  { side: 'left', index: 8, label: 'IO25', gpio: 25, category: 'recommended', description: '범용 입출력 추천 핀 (DAC1)' },
  { side: 'left', index: 9, label: 'IO26', gpio: 26, category: 'recommended', description: '범용 입출력 추천 핀 (DAC2)' },
  { side: 'left', index: 10, label: 'IO27', gpio: 27, category: 'recommended', description: '범용 입출력 추천 핀' },
  { side: 'left', index: 11, label: 'IO14', gpio: 14, category: 'recommended', description: '범용 입출력 추천 핀' },
  { side: 'left', index: 12, label: 'IO12', gpio: 12, category: 'strapping', description: '부팅 스트래핑 핀 (부팅 시 LOW 권장)' },
  { side: 'left', index: 13, label: 'GND', gpio: null, category: 'gnd', description: '접지 (GND)' },
  { side: 'left', index: 14, label: 'IO13', gpio: 13, category: 'recommended', description: '범용 입출력 추천 핀' },
  { side: 'left', index: 15, label: 'SD2 (9)', gpio: 9, category: 'flash_blocked', description: '내부 SPI 플래시 전용 — 절대 사용 금지' },
  { side: 'left', index: 16, label: 'SD3 (10)', gpio: 10, category: 'flash_blocked', description: '내부 SPI 플래시 전용 — 절대 사용 금지' },
  { side: 'left', index: 17, label: 'CMD (11)', gpio: 11, category: 'flash_blocked', description: '내부 SPI 플래시 전용 — 절대 사용 금지' },
  { side: 'left', index: 18, label: '5V', gpio: null, category: 'power', description: '외부 5V 전원 입력' },

  // Right side (19 pins)
  { side: 'right', index: 0, label: 'GND', gpio: null, category: 'gnd', description: '접지 (GND)' },
  { side: 'right', index: 1, label: 'IO23', gpio: 23, category: 'recommended', description: 'VSPI MOSI 추천 핀' },
  { side: 'right', index: 2, label: 'IO22', gpio: 22, category: 'recommended', description: 'I2C SCL / 추천 핀' },
  { side: 'right', index: 3, label: 'TX0 (1)', gpio: 1, category: 'uart', description: 'USB 시리얼 TX — 디버깅용' },
  { side: 'right', index: 4, label: 'RX0 (3)', gpio: 3, category: 'uart', description: 'USB 시리얼 RX — 디버깅용' },
  { side: 'right', index: 5, label: 'IO21', gpio: 21, category: 'recommended', description: 'I2C SDA / 추천 핀' },
  { side: 'right', index: 6, label: 'GND', gpio: null, category: 'gnd', description: '접지 (GND)' },
  { side: 'right', index: 7, label: 'IO19', gpio: 19, category: 'recommended', description: 'VSPI MISO / 추천 핀' },
  { side: 'right', index: 8, label: 'IO18', gpio: 18, category: 'recommended', description: 'VSPI SCLK / 추천 핀' },
  { side: 'right', index: 9, label: 'IO5', gpio: 5, category: 'recommended', description: 'VSPI CS / 추천 핀' },
  { side: 'right', index: 10, label: 'IO17', gpio: 17, category: 'recommended', description: 'UART2 TX / 추천 핀' },
  { side: 'right', index: 11, label: 'IO16', gpio: 16, category: 'recommended', description: 'UART2 RX / 추천 핀' },
  { side: 'right', index: 12, label: 'IO4', gpio: 4, category: 'recommended', description: '범용 입출력 추천 핀' },
  { side: 'right', index: 13, label: 'IO0', gpio: 0, category: 'strapping', description: 'BOOT 버튼 연결 스트래핑 핀 (부팅 시 LOW이면 다운로드 모드)' },
  { side: 'right', index: 14, label: 'IO2', gpio: 2, category: 'strapping', description: '내장 LED & 부팅 스트래핑 핀' },
  { side: 'right', index: 15, label: 'IO15', gpio: 15, category: 'strapping', description: '부팅 스트래핑 핀 (주의 필요)' },
  { side: 'right', index: 16, label: 'SD1 (8)', gpio: 8, category: 'flash_blocked', description: '내부 SPI 플래시 전용 — 절대 사용 금지' },
  { side: 'right', index: 17, label: 'SD0 (7)', gpio: 7, category: 'flash_blocked', description: '내부 SPI 플래시 전용 — 절대 사용 금지' },
  { side: 'right', index: 18, label: 'CLK (6)', gpio: 6, category: 'flash_blocked', description: '내부 SPI 플래시 전용 — 절대 사용 금지' },
];

export function getBoardPins(boardType: BoardType): BoardPinDef[] {
  return boardType === '38pin' ? BOARD_PINS_38 : BOARD_PINS_30;
}

export function getSelectableGpios(boardType: BoardType, allowInputOnly: boolean): BoardPinDef[] {
  const pins = getBoardPins(boardType);
  return pins
    .filter((p) => {
      if (p.gpio === null) return false;
      if (FLASH_BLOCKED_GPIOS.has(p.gpio)) return false;
      if (!allowInputOnly && INPUT_ONLY_GPIOS.has(p.gpio)) return false;
      return true;
    })
    .sort((a, b) => (a.gpio ?? 0) - (b.gpio ?? 0));
}

export function getActiveButtonKeys(config: BuilderConfig): ButtonKey[] {
  return config.joystick.enabled ? ACTION_BUTTON_KEYS : BUTTON_KEYS;
}

export function getAdcSelectableGpios(boardType: BoardType): BoardPinDef[] {
  const pins = getBoardPins(boardType);
  return pins
    .filter((p) => p.gpio !== null && ALL_ADC_GPIOS.has(p.gpio))
    .sort((a, b) => {
      const aAdc1 = ADC1_GPIOS.has(a.gpio!) ? 0 : 1;
      const bAdc1 = ADC1_GPIOS.has(b.gpio!) ? 0 : 1;
      if (aAdc1 !== bAdc1) return aAdc1 - bAdc1;
      return (a.gpio ?? 0) - (b.gpio ?? 0);
    });
}

export function validateBuilderConfig(config: BuilderConfig): ValidationResult {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const gpioUsageMap: Record<number, GpioAssignment[]> = {};
  const conflictingGpios = new Set<number>();
  const warningGpios = new Set<number>();

  const boardPins = getBoardPins(config.board_type);
  const availableBoardGpios = new Set(
    boardPins.map((p) => p.gpio).filter((g): g is number => g !== null)
  );

  // 1. Collect display assignments
  const displayMeta = DISPLAY_PIN_META[config.display.type];
  for (const pinInfo of displayMeta) {
    const gpio = config.display.pins[pinInfo.key];
    if (typeof gpio !== 'number') continue;
    const assignment: GpioAssignment = {
      targetId: `display.${pinInfo.key}`,
      targetLabel: `${config.display.type} ${pinInfo.short}`,
      kind: 'display',
      wireColor: pinInfo.color,
      requiresOutput: true,
    };
    if (!gpioUsageMap[gpio]) gpioUsageMap[gpio] = [];
    gpioUsageMap[gpio].push(assignment);
  }

  // 1b. Collect MicroSD card assignments (when enabled)
  if (config.sd_card.enabled) {
    const shareSpi = config.display.type === 'ILI9341' && config.sd_card.share_spi_with_lcd;
    for (const sp of SD_PIN_META) {
      const gpio =
        shareSpi && sp.key === 'mosi'
          ? config.display.pins.mosi
          : shareSpi && sp.key === 'sclk'
          ? config.display.pins.sclk
          : config.sd_card[sp.key];
      if (typeof gpio !== 'number') continue;
      const assignment: GpioAssignment = {
        targetId: `sd.${sp.key}`,
        targetLabel: `SD ${sp.short}`,
        kind: 'sd',
        wireColor: sp.color,
        requiresOutput: sp.requiresOutput,
      };
      if (!gpioUsageMap[gpio]) gpioUsageMap[gpio] = [];
      gpioUsageMap[gpio].push(assignment);
    }
  }

  // 2. Collect joystick assignments (when enabled)
  if (config.joystick.enabled) {
    const joyPins: Array<{ key: 'vrx' | 'vry' | 'sw'; label: string; gpio: number | null; isAnalog: boolean }> = [
      { key: 'vrx', label: '조이스틱 VRX (X축)', gpio: config.joystick.vrx, isAnalog: true },
      { key: 'vry', label: '조이스틱 VRY (Y축)', gpio: config.joystick.vry, isAnalog: true },
      { key: 'sw', label: '조이스틱 SW (클릭)', gpio: config.joystick.sw, isAnalog: false },
    ];
    for (const jp of joyPins) {
      if (jp.gpio === null || typeof jp.gpio !== 'number') continue;
      const assignment: GpioAssignment = {
        targetId: `joystick.${jp.key}`,
        targetLabel: jp.label,
        kind: 'joystick',
        wireColor: JOYSTICK_WIRE_COLORS[jp.key],
        requiresOutput: false,
      };
      if (!gpioUsageMap[jp.gpio]) gpioUsageMap[jp.gpio] = [];
      gpioUsageMap[jp.gpio].push(assignment);

      if (jp.isAnalog) {
        if (!ALL_ADC_GPIOS.has(jp.gpio)) {
          conflictingGpios.add(jp.gpio);
          errors.push({
            id: `joy-not-adc-${jp.key}`,
            severity: 'error',
            code: 'JOYSTICK_NOT_ADC',
            title: `GPIO ${jp.gpio}: 아날로그(ADC) 미지원 핀`,
            message: `${jp.label}에는 아날로그 전압을 읽을 수 있는 ADC 핀이 필요합니다. ADC1 핀(GPIO 32, 33, 34, 35, 36, 39)을 선택하세요.`,
            affectedGpios: [jp.gpio],
            affectedTargets: [`joystick.${jp.key}`],
            suggestion: 'ADC1 추천 핀(34, 35, 36, 39, 32, 33)으로 변경하세요.',
          });
        } else if (ADC2_GPIOS.has(jp.gpio)) {
          warningGpios.add(jp.gpio);
          warnings.push({
            id: `joy-adc2-${jp.key}`,
            severity: 'warning',
            code: 'JOYSTICK_ADC2_WARNING',
            title: `GPIO ${jp.gpio}: ADC2 핀 (Wi-Fi 충돌 주의)`,
            message: `${jp.label}에 ADC2 핀을 연결했습니다. Wi-Fi 활성화 시 ADC2 읽기가 차단될 수 있으므로 ADC1 핀(32, 33, 34, 35, 36, 39) 사용을 권장합니다.`,
            affectedGpios: [jp.gpio],
            affectedTargets: [`joystick.${jp.key}`],
          });
        }
      }
    }
  }

  // 3. Collect active button assignments
  const activeButtons = getActiveButtonKeys(config);
  for (const key of activeButtons) {
    const btn = config.buttons[key];
    if (!btn || typeof btn.gpio !== 'number') continue;
    const assignment: GpioAssignment = {
      targetId: `button.${key}`,
      targetLabel: `버튼 ${key} (${btn.label})`,
      kind: 'button',
      wireColor: BUTTON_WIRE_COLORS[key],
      requiresOutput: false,
    };
    if (!gpioUsageMap[btn.gpio]) gpioUsageMap[btn.gpio] = [];
    gpioUsageMap[btn.gpio].push(assignment);
  }

  // 3. Evaluate each used GPIO
  for (const [gpioStr, usages] of Object.entries(gpioUsageMap)) {
    const gpio = Number(gpioStr);
    const targetIds = usages.map((u) => u.targetId);
    const targetNames = usages.map((u) => u.targetLabel).join(', ');

    // Flash blocked
    if (FLASH_BLOCKED_GPIOS.has(gpio)) {
      conflictingGpios.add(gpio);
      errors.push({
        id: `flash-${gpio}`,
        severity: 'error',
        code: 'FLASH_PIN_BLOCKED',
        title: `GPIO ${gpio} 사용 불가 (내부 플래시 핀)`,
        message: `GPIO 6~11은 ESP32 내부 SPI 플래시 메모리에 연결되어 있어 절대 사용할 수 없습니다. (${targetNames})`,
        affectedGpios: [gpio],
        affectedTargets: targetIds,
        suggestion: '다른 범용 GPIO 핀(예: 16, 17, 19, 32, 33)으로 변경하세요.',
      });
    }

    // Not physically present on selected board
    if (!availableBoardGpios.has(gpio) && !FLASH_BLOCKED_GPIOS.has(gpio)) {
      conflictingGpios.add(gpio);
      errors.push({
        id: `board-${gpio}`,
        severity: 'error',
        code: 'PIN_NOT_ON_BOARD',
        title: `GPIO ${gpio}은(는) ${config.board_type} 보드에 없습니다`,
        message: `현재 선택한 ESP32 DevKit (${config.board_type}) 레이아웃에 GPIO ${gpio} 핀이 노출되어 있지 않습니다. (${targetNames})`,
        affectedGpios: [gpio],
        affectedTargets: targetIds,
        suggestion: '38핀 보드로 전환하거나 보드에 노출된 핀을 선택하세요.',
      });
    }

    // Duplicate assignment (allow valid SPI bus sharing between ILI9341 & SD card on MOSI/SCLK)
    const shareSpi = config.display.type === 'ILI9341' && config.sd_card.enabled && config.sd_card.share_spi_with_lcd;
    const isValidSpiShare =
      shareSpi &&
      usages.length === 2 &&
      ((targetIds.includes('display.mosi') && targetIds.includes('sd.mosi')) ||
        (targetIds.includes('display.sclk') && targetIds.includes('sd.sclk')));

    if (usages.length > 1 && !isValidSpiShare) {
      conflictingGpios.add(gpio);
      errors.push({
        id: `dup-${gpio}`,
        severity: 'error',
        code: 'DUPLICATE_GPIO',
        title: `GPIO ${gpio} 핀 충돌 (중복 할당)`,
        message: `GPIO ${gpio}에 ${usages.length}개의 장치가 동시에 연결되어 있습니다: ${targetNames}`,
        affectedGpios: [gpio],
        affectedTargets: targetIds,
        suggestion: '중복된 항목 중 하나를 사용하지 않는 빈 GPIO 핀으로 변경하세요.',
      });
    }

    // Input-only pins
    if (INPUT_ONLY_GPIOS.has(gpio)) {
      const outputUsages = usages.filter((u) => u.requiresOutput);
      // Analog VRX/VRY and SD MISO do NOT need pull-up resistors
      const digitalButtonUsages = usages.filter(
        (u) =>
          !u.requiresOutput &&
          u.targetId !== 'joystick.vrx' &&
          u.targetId !== 'joystick.vry' &&
          u.targetId !== 'sd.miso'
      );

      if (outputUsages.length > 0) {
        conflictingGpios.add(gpio);
        errors.push({
          id: `input-only-out-${gpio}`,
          severity: 'error',
          code: 'INPUT_ONLY_OUTPUT',
          title: `GPIO ${gpio}은(는) 입력 전용 핀입니다`,
          message: `GPIO 34, 35, 36, 39는 출력 기능이 없어 디스플레이(${outputUsages.map((u) => u.targetLabel).join(', ')})에 연결할 수 없습니다.`,
          affectedGpios: [gpio],
          affectedTargets: outputUsages.map((u) => u.targetId),
          suggestion: '디스플레이 신호선은 출력 가능한 일반 GPIO(4, 5, 16~27 등)에 연결하세요.',
        });
      }

      if (digitalButtonUsages.length > 0) {
        warningGpios.add(gpio);
        warnings.push({
          id: `input-only-btn-${gpio}`,
          severity: 'warning',
          code: 'INPUT_ONLY_PULLUP',
          title: `GPIO ${gpio}: 외부 풀업 저항(10kΩ) 필요`,
          message: `${digitalButtonUsages.map((u) => u.targetLabel).join(', ')}에 할당된 GPIO ${gpio}은(는) 내부 풀업 저항이 없습니다. 3.3V와 핀 사이에 10kΩ 외부 풀업 저항을 반드시 달아야 버튼 오작동을 막을 수 있습니다.`,
          affectedGpios: [gpio],
          affectedTargets: digitalButtonUsages.map((u) => u.targetId),
          suggestion: '저항 없이 배선하려면 GPIO 13, 14, 16, 17, 19, 25~27, 32, 33 등 일반 핀을 추천합니다.',
        });
      }
    }

    // Strapping pins
    if (STRAPPING_GPIOS.has(gpio)) {
      warningGpios.add(gpio);
      warnings.push({
        id: `strapping-${gpio}`,
        severity: 'warning',
        code: 'STRAPPING_PIN',
        title: `GPIO ${gpio}: 부팅 스트래핑 핀 주의`,
        message: `GPIO ${gpio}(${targetNames})는 ESP32 부팅 모드를 결정하는 스트래핑 핀입니다. 전원을 켤 때 버튼이 눌려 있거나 신호 상태가 맞지 않으면 부팅 또는 펌웨어 플래싱에 실패할 수 있습니다.`,
        affectedGpios: [gpio],
        affectedTargets: targetIds,
        suggestion: '가능하면 여유 일반 핀(16, 17, 19 등)을 사용하거나, 전원 인가 시 해당 버튼을 누르지 않도록 주의하세요.',
      });
    }

    // UART0 pins
    if (UART_GPIOS.has(gpio)) {
      warningGpios.add(gpio);
      warnings.push({
        id: `uart-${gpio}`,
        severity: 'warning',
        code: 'UART_PIN',
        title: `GPIO ${gpio}: USB 시리얼(UART0) 통신 핀`,
        message: `GPIO ${gpio}(${targetNames})는 USB 펌웨어 업로드 및 로그 출력에 사용됩니다. 배선 시 플래싱이 방해될 수 있습니다.`,
        affectedGpios: [gpio],
        affectedTargets: targetIds,
        suggestion: 'USB 플래싱 편의를 위해 다른 빈 GPIO 핀으로 옮기는 것을 권장합니다.',
      });
    }
  }

  // 4. Power source check
  if (config.power_source === 'aa_6v_direct') {
    warnings.push({
      id: 'power-6v-direct',
      severity: 'warning',
      code: 'POWER_6V_DIRECT',
      title: 'AA 4직렬 6V 홀더 직결 위험 (전원 주의)',
      message:
        'AA 건전지 4개(6V)를 ESP32 VIN에 직결하면 내장 LDO(AMS1117)가 과열되거나 Wi-Fi/화면 구동 시 순간 전류 피크로 브라운아웃 리셋이 발생할 수 있습니다.',
      affectedGpios: [],
      affectedTargets: ['power'],
      suggestion:
        '5V USB 보조배터리, 1셀 Li-Po(3.7V) + TP4056, 또는 6V→5V 벅 컨버터 + 디커플링 커패시터 구성을 사용하세요.',
    });
  }

  // 5. Emulators check
  if (config.emulators.length === 0) {
    errors.push({
      id: 'no-emulators',
      severity: 'error',
      code: 'NO_EMULATORS',
      title: '에뮬레이터 코어를 1개 이상 선택하세요',
      message: '펌웨어에 포함할 에뮬레이터 코어가 하나도 선택되지 않았습니다.',
      affectedGpios: [],
      affectedTargets: ['emulators'],
      suggestion: 'NES, GB/GBC, SMS 등 최소 1개 이상의 코어를 체크하세요.',
    });
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    gpioUsageMap,
    conflictingGpios,
    warningGpios,
  };
}

export function findFreeSafeGpio(
  config: BuilderConfig,
  requiresOutput: boolean
): number | null {
  const { gpioUsageMap } = validateBuilderConfig(config);
  const candidates = getSelectableGpios(config.board_type, !requiresOutput);

  // Prefer 'recommended' first, then 'strapping', then 'input_only'
  const priorityOrder: PinCategory[] = requiresOutput
    ? ['recommended', 'strapping', 'uart']
    : ['recommended', 'input_only', 'strapping', 'uart'];

  for (const cat of priorityOrder) {
    for (const pin of candidates) {
      if (pin.gpio !== null && pin.category === cat && !gpioUsageMap[pin.gpio]) {
        return pin.gpio;
      }
    }
  }
  return null;
}

export function findFreeAdc1Gpio(config: BuilderConfig): number | null {
  const { gpioUsageMap } = validateBuilderConfig(config);
  const adcPins = getAdcSelectableGpios(config.board_type);
  for (const pin of adcPins) {
    if (pin.gpio !== null && !gpioUsageMap[pin.gpio]) {
      return pin.gpio;
    }
  }
  return null;
}

export function toBackendConfigPayload(config: BuilderConfig) {
  const activeKeys = getActiveButtonKeys(config);
  const buttons: Record<string, { gpio: number; image_id: string | null; label: string }> = {};
  for (const key of activeKeys) {
    const b = config.buttons[key];
    buttons[key] = {
      gpio: b.gpio,
      image_id: b.image_id,
      label: b.label,
    };
  }
  const shareSpi = config.display.type === 'ILI9341' && config.sd_card.share_spi_with_lcd;
  return {
    project_name: config.project_name,
    wokwi_compat: config.wokwi_compat,
    display: {
      type: config.display.type,
      pins: { ...config.display.pins },
      madctl: config.display.madctl || '0x28',
    },
    sd_card: {
      enabled: config.sd_card.enabled,
      share_spi_with_lcd: shareSpi,
      mosi: shareSpi ? config.display.pins.mosi : config.sd_card.mosi,
      sclk: shareSpi ? config.display.pins.sclk : config.sd_card.sclk,
      miso: config.sd_card.miso,
      cs: config.sd_card.cs,
    },
    emulators: [...config.emulators],
    joystick: { ...config.joystick },
    buttons,
    ui: {
      title: config.ui.title,
      theme: config.ui.theme,
      accent_color: config.ui.accent_color,
      background_image_id: config.ui.background_image_id,
    },
  };
}
