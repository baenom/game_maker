export type DisplayType = 'ILI9341' | 'VGA';
export type BoardType = '30pin' | '38pin';
export type PowerSource = 'usb_5v' | 'lipo_tp4056' | 'aa_6v_buck' | 'aa_6v_direct';

export type ButtonKey =
  | 'UP'
  | 'DOWN'
  | 'LEFT'
  | 'RIGHT'
  | 'A'
  | 'B'
  | 'START'
  | 'SELECT'
  | 'MENU';

export type EmulatorId = 'nes' | 'gb' | 'sms' | 'gg' | 'pce' | 'col' | 'lnx';

export type ThemeId =
  | 'retro_dark'
  | 'retro_crt'
  | 'minimal'
  | 'gameboy_dmg'
  | 'famicom';

export interface ILI9341Pins {
  mosi: number;
  sclk: number;
  cs: number;
  dc: number;
  rst: number;
  bl: number;
}

export interface VGAPins {
  r0: number;
  r1: number;
  g0: number;
  g1: number;
  b0: number;
  b1: number;
  hsync: number;
  vsync: number;
}

export type DisplayPins = Record<string, number>;

export interface DisplayConfig {
  type: DisplayType;
  pins: DisplayPins;
}

export interface ButtonConfig {
  gpio: number;
  image_id: string | null;
  label: string;
  previewUrl?: string | null;
}

export interface UIConfig {
  title: string;
  theme: ThemeId;
  accent_color: string;
  background_image_id: string | null;
  backgroundPreviewUrl?: string | null;
  crtScanlines?: boolean;
  rgb565Preview?: boolean;
}

export type InputMode = 'dpad' | 'joystick';

export interface JoystickConfig {
  enabled: boolean;
  vrx: number;
  vry: number;
  sw: number | null;
  invert_x: boolean;
  invert_y: boolean;
  deadzone: number; // percentage 5~40
}

export interface SDCardConfig {
  enabled: boolean;
  share_spi_with_lcd: boolean;
  mosi: number;
  miso: number;
  sclk: number;
  cs: number;
}

export interface BuilderConfig {
  project_name: string;
  board_type: BoardType;
  power_source: PowerSource;
  display: DisplayConfig;
  sd_card: SDCardConfig;
  emulators: EmulatorId[];
  joystick: JoystickConfig;
  buttons: Record<ButtonKey, ButtonConfig>;
  ui: UIConfig;
}

export type PinCategory =
  | 'recommended'
  | 'strapping'
  | 'input_only'
  | 'flash_blocked'
  | 'uart'
  | 'power'
  | 'gnd'
  | 'en';

export interface BoardPinDef {
  side: 'left' | 'right';
  index: number; // 0-based index from top
  label: string;
  gpio: number | null;
  category: PinCategory;
  description: string;
  adc?: string;
}

export interface GpioAssignment {
  targetId: string; // e.g. 'display.mosi' or 'button.UP'
  targetLabel: string;
  kind: 'display' | 'button' | 'joystick' | 'sd';
  wireColor: string;
  requiresOutput: boolean;
}

export interface ValidationIssue {
  id: string;
  severity: 'error' | 'warning';
  code:
    | 'DUPLICATE_GPIO'
    | 'FLASH_PIN_BLOCKED'
    | 'INPUT_ONLY_OUTPUT'
    | 'INPUT_ONLY_PULLUP'
    | 'STRAPPING_PIN'
    | 'UART_PIN'
    | 'PIN_NOT_ON_BOARD'
    | 'POWER_6V_DIRECT'
    | 'NO_EMULATORS'
    | 'JOYSTICK_NOT_ADC'
    | 'JOYSTICK_ADC2_WARNING';
  title: string;
  message: string;
  affectedGpios: number[];
  affectedTargets: string[];
  suggestion?: string;
}

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  gpioUsageMap: Record<number, GpioAssignment[]>;
  conflictingGpios: Set<number>;
  warningGpios: Set<number>;
}

export type BuildStatus = 'idle' | 'queued' | 'building' | 'done' | 'failed';

export interface GithubStepInfo {
  name: string;
  status: string;
  conclusion: string | null;
  number: number;
}

export interface BuildJobState {
  jobId: string | null;
  mode: 'github' | 'local';
  status: BuildStatus;
  step: string;
  progress: number;
  logs: string[];
  githubSteps: GithubStepInfo[];
  runUrl: string | null;
  releaseUrl: string | null;
  errorMessage: string | null;
  downloadUrl: string | null;
  sourcesUrl: string | null;
  mockBinBlobUrl: string | null;
  startedAt: number | null;
  finishedAt: number | null;
}
