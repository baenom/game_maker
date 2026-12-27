import { create } from 'zustand';
import {
  BoardType,
  BuildJobState,
  BuilderConfig,
  ButtonKey,
  DisplayType,
  EmulatorId,
  JoystickConfig,
  PowerSource,
  SDCardConfig,
  ThemeId,
} from '../types/builder';
import {
  BUTTON_KEYS,
  DEFAULT_BUTTONS,
  DEFAULT_JOYSTICK,
  DEFAULT_SD_CARD,
  ILI9341_DEFAULT_PINS,
  VGA_DEFAULT_PINS,
  findFreeAdc1Gpio,
  findFreeSafeGpio,
  validateBuilderConfig,
} from '../utils/gpioRules';

export type ActiveTab = 'wiring' | 'ui' | 'tutorial' | 'build';

interface BuilderStore {
  config: BuilderConfig;
  activeTab: ActiveTab;
  tutorialDrawerOpen: boolean;
  hoveredTarget: string | null; // 'display.mosi' | 'button.UP' | 'gpio.23'
  selectedTarget: string | null;
  buildJob: BuildJobState;
  backendAvailable: boolean | null;
  dockerAvailable: boolean;

  setActiveTab: (tab: ActiveTab) => void;
  setTutorialDrawerOpen: (open: boolean) => void;
  setHoveredTarget: (target: string | null) => void;
  setSelectedTarget: (target: string | null) => void;
  setServerStatus: (backendAvailable: boolean, dockerAvailable?: boolean) => void;

  // Config mutators
  setProjectName: (name: string) => void;
  setWokwiCompat: (enabled: boolean) => void;
  setBoardType: (board: BoardType) => void;
  setPowerSource: (power: PowerSource) => void;
  setDisplayType: (type: DisplayType) => void;
  setDisplayPin: (pinKey: string, gpio: number) => void;
  setDisplayMadctl: (madctl: string) => void;
  updateSdCard: (patch: Partial<SDCardConfig>) => void;
  toggleEmulator: (emu: EmulatorId) => void;
  setButtonGpio: (key: ButtonKey, gpio: number) => void;
  setButtonLabel: (key: ButtonKey, label: string) => void;
  setButtonImage: (key: ButtonKey, imageId: string | null, previewUrl: string | null) => void;
  setJoystickEnabled: (enabled: boolean) => void;
  updateJoystick: (patch: Partial<JoystickConfig>) => void;
  setUiTitle: (title: string) => void;
  setUiTheme: (theme: ThemeId) => void;
  setUiAccentColor: (color: string) => void;
  setUiBackground: (imageId: string | null, previewUrl: string | null) => void;
  setUiCrtScanlines: (enabled: boolean) => void;
  setUiRgb565Preview: (enabled: boolean) => void;

  autoFixConflicts: () => void;
  resetToDefaults: () => void;

  // Build state
  setBuildJob: (patch: Partial<BuildJobState>) => void;
  appendBuildLog: (line: string) => void;
  resetBuildJob: () => void;
}

const initialConfig: BuilderConfig = {
  project_name: 'my-retro-handheld',
  wokwi_compat: false,
  board_type: '30pin',
  power_source: 'lipo_tp4056',
  display: {
    type: 'ILI9341',
    pins: { ...ILI9341_DEFAULT_PINS },
    madctl: '0x28',
  },
  sd_card: { ...DEFAULT_SD_CARD },
  emulators: ['nes', 'gb', 'sms'],
  joystick: { ...DEFAULT_JOYSTICK },
  buttons: structuredClone(DEFAULT_BUTTONS),
  ui: {
    title: '친구들의 레트로 게임기',
    theme: 'retro_dark',
    accent_color: '#8EAEC8',
    background_image_id: null,
    backgroundPreviewUrl: null,
    crtScanlines: true,
    rgb565Preview: false,
  },
};

const initialBuildJob: BuildJobState = {
  jobId: null,
  mode: 'server',
  status: 'idle',
  step: '대기 중',
  progress: 0,
  logs: [],
  errorMessage: null,
  downloadUrl: null,
  sourcesUrl: null,
  mockBinBlobUrl: null,
  startedAt: null,
  finishedAt: null,
};

export const useBuilderStore = create<BuilderStore>((set, get) => ({
  config: structuredClone(initialConfig),
  activeTab: 'wiring',
  tutorialDrawerOpen: false,
  hoveredTarget: null,
  selectedTarget: null,
  buildJob: { ...initialBuildJob },
  backendAvailable: null,
  dockerAvailable: false,

  setActiveTab: (activeTab) => set({ activeTab }),
  setTutorialDrawerOpen: (tutorialDrawerOpen) => set({ tutorialDrawerOpen }),
  setHoveredTarget: (hoveredTarget) => set({ hoveredTarget }),
  setSelectedTarget: (selectedTarget) => set({ selectedTarget }),
  setServerStatus: (backendAvailable, dockerAvailable = false) =>
    set({ backendAvailable, dockerAvailable }),

  setProjectName: (project_name) =>
    set((s) => ({ config: { ...s.config, project_name } })),

  setWokwiCompat: (wokwi_compat) =>
    set((s) => ({ config: { ...s.config, wokwi_compat } })),

  setBoardType: (board_type) =>
    set((s) => ({ config: { ...s.config, board_type } })),

  setPowerSource: (power_source) =>
    set((s) => ({ config: { ...s.config, power_source } })),

  setDisplayType: (type) =>
    set((s) => ({
      config: {
        ...s.config,
        display: {
          type,
          pins: type === 'ILI9341' ? { ...ILI9341_DEFAULT_PINS } : { ...VGA_DEFAULT_PINS },
        },
        sd_card:
          type === 'VGA'
            ? { ...s.config.sd_card, share_spi_with_lcd: false }
            : { ...s.config.sd_card },
      },
    })),

  setDisplayPin: (pinKey, gpio) =>
    set((s) => {
      const nextDisplayPins = { ...s.config.display.pins, [pinKey]: gpio };
      const nextSd = { ...s.config.sd_card };
      if (s.config.display.type === 'ILI9341' && nextSd.share_spi_with_lcd) {
        if (pinKey === 'mosi') nextSd.mosi = gpio;
        if (pinKey === 'sclk') nextSd.sclk = gpio;
      }
      return {
        config: {
          ...s.config,
          display: {
            ...s.config.display,
            pins: nextDisplayPins,
          },
          sd_card: nextSd,
        },
      };
    }),

  setDisplayMadctl: (madctl) =>
    set((s) => ({
      config: {
        ...s.config,
        display: { ...s.config.display, madctl },
      },
    })),

  updateSdCard: (patch) =>
    set((s) => {
      const nextSd = { ...s.config.sd_card, ...patch };
      if (s.config.display.type === 'ILI9341' && nextSd.share_spi_with_lcd) {
        nextSd.mosi = s.config.display.pins.mosi;
        nextSd.sclk = s.config.display.pins.sclk;
      } else if (patch.share_spi_with_lcd === false) {
        if (nextSd.mosi === s.config.display.pins.mosi) nextSd.mosi = DEFAULT_SD_CARD.mosi;
        if (nextSd.sclk === s.config.display.pins.sclk) nextSd.sclk = DEFAULT_SD_CARD.sclk;
      }
      return { config: { ...s.config, sd_card: nextSd } };
    }),

  toggleEmulator: (emu) =>
    set((s) => {
      const exists = s.config.emulators.includes(emu);
      const emulators = exists
        ? s.config.emulators.filter((e) => e !== emu)
        : [...s.config.emulators, emu];
      return { config: { ...s.config, emulators } };
    }),

  setButtonGpio: (key, gpio) =>
    set((s) => ({
      config: {
        ...s.config,
        buttons: {
          ...s.config.buttons,
          [key]: { ...s.config.buttons[key], gpio },
        },
      },
    })),

  setButtonLabel: (key, label) =>
    set((s) => ({
      config: {
        ...s.config,
        buttons: {
          ...s.config.buttons,
          [key]: { ...s.config.buttons[key], label },
        },
      },
    })),

  setButtonImage: (key, image_id, previewUrl) =>
    set((s) => ({
      config: {
        ...s.config,
        buttons: {
          ...s.config.buttons,
          [key]: { ...s.config.buttons[key], image_id, previewUrl },
        },
      },
    })),

  setJoystickEnabled: (enabled) =>
    set((s) => ({
      config: {
        ...s.config,
        joystick: { ...s.config.joystick, enabled },
      },
      selectedTarget: null,
    })),

  updateJoystick: (patch) =>
    set((s) => ({
      config: {
        ...s.config,
        joystick: { ...s.config.joystick, ...patch },
      },
    })),

  setUiTitle: (title) =>
    set((s) => ({ config: { ...s.config, ui: { ...s.config.ui, title } } })),

  setUiTheme: (theme) =>
    set((s) => ({ config: { ...s.config, ui: { ...s.config.ui, theme } } })),

  setUiAccentColor: (accent_color) =>
    set((s) => ({ config: { ...s.config, ui: { ...s.config.ui, accent_color } } })),

  setUiBackground: (background_image_id, backgroundPreviewUrl) =>
    set((s) => ({
      config: {
        ...s.config,
        ui: { ...s.config.ui, background_image_id, backgroundPreviewUrl },
      },
    })),

  setUiCrtScanlines: (crtScanlines) =>
    set((s) => ({ config: { ...s.config, ui: { ...s.config.ui, crtScanlines } } })),

  setUiRgb565Preview: (rgb565Preview) =>
    set((s) => ({ config: { ...s.config, ui: { ...s.config.ui, rgb565Preview } } })),

  autoFixConflicts: () => {
    const next = structuredClone(get().config);
    // Iteratively resolve conflicts, blocked pins, and input-only display pins
    for (let pass = 0; pass < 20; pass++) {
      const validation = validateBuilderConfig(next);
      if (validation.errors.length === 0) break;

      let fixedAny = false;
      for (const err of validation.errors) {
        if (err.code === 'NO_EMULATORS') {
          next.emulators = ['nes'];
          fixedAny = true;
          continue;
        }
        // For duplicate GPIO, reassign the second target (prefer moving buttons before display)
        const targets =
          err.code === 'DUPLICATE_GPIO' ? err.affectedTargets.slice(1) : err.affectedTargets;

        for (const target of targets) {
          if (target.startsWith('sd.')) {
            const sdKey = target.replace('sd.', '') as 'cs' | 'miso' | 'mosi' | 'sclk';
            const free = findFreeSafeGpio(next, sdKey !== 'miso');
            if (free !== null) {
              next.sd_card[sdKey] = free;
              fixedAny = true;
              break;
            }
          } else if (target.startsWith('joystick.')) {
            const jKey = target.replace('joystick.', '') as 'vrx' | 'vry' | 'sw';
            const free =
              jKey === 'sw' ? findFreeSafeGpio(next, false) : findFreeAdc1Gpio(next);
            if (free !== null) {
              next.joystick[jKey] = free;
              fixedAny = true;
              break;
            }
          } else if (target.startsWith('button.')) {
            const btnKey = target.replace('button.', '') as ButtonKey;
            const free = findFreeSafeGpio(next, false);
            if (free !== null && BUTTON_KEYS.includes(btnKey)) {
              next.buttons[btnKey].gpio = free;
              fixedAny = true;
              break;
            }
          } else if (target.startsWith('display.')) {
            const pinKey = target.replace('display.', '');
            const free = findFreeSafeGpio(next, true);
            if (free !== null) {
              next.display.pins[pinKey] = free;
              fixedAny = true;
              break;
            }
          }
        }
        if (fixedAny) break;
      }
      if (!fixedAny) break;
    }
    set({ config: next });
  },

  resetToDefaults: () =>
    set({
      config: structuredClone(initialConfig),
      selectedTarget: null,
      hoveredTarget: null,
    }),

  setBuildJob: (patch) =>
    set((s) => ({ buildJob: { ...s.buildJob, ...patch } })),

  appendBuildLog: (line) =>
    set((s) => ({ buildJob: { ...s.buildJob, logs: [...s.buildJob.logs, line] } })),

  resetBuildJob: () =>
    set((s) => {
      if (s.buildJob.mockBinBlobUrl) {
        URL.revokeObjectURL(s.buildJob.mockBinBlobUrl);
      }
      return { buildJob: { ...initialBuildJob } };
    }),
}));
