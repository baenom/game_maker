import React, { useMemo, useState } from 'react';
import { Battery, Cpu, Volume2 } from 'lucide-react';
import { useBuilderStore } from '../../store/useBuilderStore';
import { EMULATOR_CATALOG } from '../../utils/gpioRules';
import { ButtonKey, ThemeId } from '../../types/builder';

const THEME_STYLES: Record<
  ThemeId,
  {
    bgFallback: string;
    overlay: string;
    headerBg: string;
    text: string;
    muted: string;
    cardBg: string;
  }
> = {
  retro_dark: {
    bgFallback: '#14171f',
    overlay: 'rgba(18, 20, 26, 0.68)',
    headerBg: 'rgba(20, 22, 28, 0.92)',
    text: '#f4f4f5',
    muted: '#a1a1aa',
    cardBg: 'rgba(24, 27, 34, 0.85)',
  },
  retro_crt: {
    bgFallback: '#0d1a13',
    overlay: 'rgba(10, 20, 14, 0.72)',
    headerBg: 'rgba(11, 24, 17, 0.92)',
    text: '#d9f99d',
    muted: '#86efac',
    cardBg: 'rgba(13, 30, 20, 0.85)',
  },
  minimal: {
    bgFallback: '#1c1d21',
    overlay: 'rgba(24, 24, 27, 0.7)',
    headerBg: 'rgba(24, 24, 27, 0.92)',
    text: '#fafafa',
    muted: '#a1a1aa',
    cardBg: 'rgba(34, 35, 40, 0.88)',
  },
  gameboy_dmg: {
    bgFallback: '#1d3b1d',
    overlay: 'rgba(15, 56, 15, 0.72)',
    headerBg: 'rgba(15, 56, 15, 0.94)',
    text: '#9bbc0f',
    muted: '#8bac0f',
    cardBg: 'rgba(18, 52, 18, 0.88)',
  },
  famicom: {
    bgFallback: '#2e1212',
    overlay: 'rgba(38, 12, 12, 0.7)',
    headerBg: 'rgba(56, 15, 15, 0.92)',
    text: '#fef3c7',
    muted: '#fcd34d',
    cardBg: 'rgba(44, 18, 18, 0.86)',
  },
};

export const LauncherPreview: React.FC<{ bgOverrideUrl?: string | null }> = ({
  bgOverrideUrl,
}) => {
  const { config } = useBuilderStore();
  const [selectedEmuIdx, setSelectedEmuIdx] = useState(0);
  const [selectedRomIdx, setSelectedRomIdx] = useState(0);

  const activeEmulators = useMemo(() => {
    const filtered = EMULATOR_CATALOG.filter((e) => config.emulators.includes(e.id));
    return filtered.length > 0 ? filtered : [EMULATOR_CATALOG[0]];
  }, [config.emulators]);

  const safeEmuIdx = selectedEmuIdx < activeEmulators.length ? selectedEmuIdx : 0;
  const currentEmu = activeEmulators[safeEmuIdx];
  const theme = THEME_STYLES[config.ui.theme];
  const bgUrl = bgOverrideUrl ?? config.ui.backgroundPreviewUrl;

  const guideButtons: Array<{ key: ButtonKey; action: string }> = [
    { key: 'UP', action: '이동' },
    { key: 'A', action: '실행' },
    { key: 'B', action: '뒤로' },
    { key: 'START', action: '시작' },
    { key: 'MENU', action: '설정' },
  ];

  return (
    <div className="flex flex-col items-center">
      {/* Handheld Bezel Frame */}
      <div className="w-full max-w-[540px] rounded-2xl border border-[#353944] bg-[#21242b] p-4">
        {/* Bezel top dots & indicator */}
        <div className="mb-2.5 flex items-center justify-between px-2">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span className="text-[10px] font-bold tracking-widest text-zinc-400 uppercase">
              RETRO-GO · {config.display.type} 320×240
            </span>
          </div>
          <span className="text-[10px] font-mono text-zinc-500">
            {config.ui.rgb565Preview ? 'RGB565 (16-bit)' : 'RGB888 Preview'}
          </span>
        </div>

        {/* 4:3 Actual Screen Viewport */}
        <div
          className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border-4 border-[#111317]"
          style={{
            background: bgUrl ? undefined : theme.bgFallback,
          }}
        >
          {/* Custom Background Image */}
          {bgUrl && (
            <img
              src={bgUrl}
              alt="Custom Launcher Background"
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}

          {/* Theme tint overlay */}
          <div
            className="absolute inset-0"
            style={{ backgroundColor: bgUrl ? theme.overlay : 'transparent' }}
          />

          {/* Retro-Go Screen UI Layout */}
          <div
            className="relative z-10 flex h-full flex-col justify-between p-2.5 sm:p-3"
            style={{ color: theme.text }}
          >
            {/* Top Status Bar */}
            <div
              className="flex items-center justify-between rounded-md px-2.5 py-1.5 border border-white/10"
              style={{ backgroundColor: theme.headerBg }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: config.ui.accent_color }}
                />
                <span className="truncate text-xs sm:text-sm font-extrabold tracking-tight">
                  {config.ui.title || 'Retro-Go Launcher'}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[10px] opacity-85 shrink-0">
                <Volume2 className="h-3 w-3" />
                <Cpu className="h-3 w-3" />
                <Battery className="h-3.5 w-3.5 text-emerald-400" />
              </div>
            </div>

            {/* Emulator Core Tabs */}
            <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {activeEmulators.map((emu, idx) => {
                const active = idx === safeEmuIdx;
                return (
                  <button
                    key={emu.id}
                    onClick={() => {
                      setSelectedEmuIdx(idx);
                      setSelectedRomIdx(0);
                    }}
                    className="rounded-md px-2 py-1 text-[10px] sm:text-[11px] font-bold transition shrink-0 border"
                    style={{
                      backgroundColor: active ? config.ui.accent_color : theme.cardBg,
                      color: active ? '#020617' : theme.text,
                      borderColor: active ? config.ui.accent_color : 'rgba(255,255,255,0.12)',
                    }}
                  >
                    {emu.name}
                  </button>
                );
              })}
            </div>

            {/* Main Game List & Cartridge Preview */}
            <div className="my-2 grid flex-1 grid-cols-12 gap-2 min-h-0">
              <div
                className="col-span-7 flex flex-col justify-between rounded-lg p-2 border border-white/10 overflow-hidden"
                style={{ backgroundColor: theme.cardBg }}
              >
                <div className="space-y-1">
                  {currentEmu.sampleGames.map((rom, idx) => {
                    const selected = idx === selectedRomIdx;
                    return (
                      <button
                        key={rom}
                        onClick={() => setSelectedRomIdx(idx)}
                        className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-[10px] sm:text-xs font-semibold transition truncate"
                        style={{
                          backgroundColor: selected
                            ? `${config.ui.accent_color}33`
                            : 'transparent',
                          color: selected ? config.ui.accent_color : theme.text,
                          borderLeft: selected
                            ? `3px solid ${config.ui.accent_color}`
                            : '3px solid transparent',
                        }}
                      >
                        <span className="truncate">{rom}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="text-[9px] opacity-65 px-1">
                  SD:/roms/{currentEmu.id}/ · {currentEmu.sampleGames.length} ROMs
                </div>
              </div>

              {/* Right Mini Box-Art & Mapped D-Pad Indicator */}
              <div
                className="col-span-5 flex flex-col items-center justify-between rounded-lg p-2 border border-white/10"
                style={{ backgroundColor: theme.cardBg }}
              >
                <div
                  className="flex h-16 w-full flex-col items-center justify-center rounded-md border border-white/15 text-center px-1"
                  style={{
                    backgroundColor: `${currentEmu.badgeColor}29`,
                  }}
                >
                  <span className="text-[11px] font-black tracking-wider">
                    {currentEmu.name}
                  </span>
                  <span className="text-[8.5px] opacity-80 truncate max-w-full">
                    {currentEmu.sampleGames[selectedRomIdx]}
                  </span>
                </div>

                {/* Live Mini Mapped Physical Buttons Preview */}
                <div className="flex items-center justify-center gap-1.5 pt-1">
                  {(['LEFT', 'RIGHT', 'A', 'B'] as ButtonKey[]).map((key) => {
                    const b = config.buttons[key];
                    return (
                      <div
                        key={key}
                        className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full border border-white/25 bg-black/50 text-[8px] font-bold"
                        title={`${key} (${b.label}) - GPIO ${b.gpio}`}
                      >
                        {b.previewUrl ? (
                          <img
                            src={b.previewUrl}
                            alt={key}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          key[0]
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Bottom Control Guide Bar with Mapped Button Photos */}
            <div
              className="flex flex-wrap items-center justify-between gap-1 rounded-lg px-2 py-1.5 border border-white/10"
              style={{ backgroundColor: theme.headerBg }}
            >
              {guideButtons.map(({ key, action }) => {
                const btn = config.buttons[key];
                return (
                  <div key={key} className="flex items-center gap-1">
                    {btn.previewUrl ? (
                      <img
                        src={btn.previewUrl}
                        alt={key}
                        className="h-5 w-5 rounded-full object-cover border border-white/25"
                      />
                    ) : (
                      <span
                        className="inline-flex h-4 min-w-[18px] items-center justify-center rounded px-1 text-[8px] font-extrabold text-slate-950"
                        style={{ backgroundColor: config.ui.accent_color }}
                      >
                        {btn.label.slice(0, 2)}
                      </span>
                    )}
                    <span className="text-[9px] sm:text-[10px] font-medium opacity-90">
                      {action}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Optional CRT Scanlines */}
          {config.ui.crtScanlines && (
            <div className="crt-scanlines pointer-events-none absolute inset-0 z-20 opacity-55" />
          )}
        </div>

        {/* Bottom Physical Button Strip Mirror */}
        <div className="mt-3 flex items-center justify-between px-2">
          {config.joystick.enabled ? (
            <div className="flex items-center gap-2.5">
              <div
                className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#474c5a] bg-[#14161a]"
                title={`2축 조이스틱 (VRX: IO${config.joystick.vrx}, VRY: IO${config.joystick.vry})`}
              >
                <div className="h-6 w-6 rounded-full border border-[#5a6070] bg-[#2a2e38]" />
              </div>
              <div className="text-[9px] font-mono text-zinc-400 leading-tight">
                <div>JOYSTICK</div>
                <div>
                  X:IO{config.joystick.vrx} · Y:IO{config.joystick.vry}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              {(['UP', 'DOWN', 'LEFT', 'RIGHT'] as ButtonKey[]).map((key) => {
                const btn = config.buttons[key];
                return (
                  <div
                    key={key}
                    className="flex flex-col items-center gap-0.5"
                    title={`${key} (${btn.label}) - GPIO ${btn.gpio}`}
                  >
                    <div className="h-8 w-8 rounded-full border border-[#3e4350] bg-[#14161a] overflow-hidden flex items-center justify-center text-[9px] font-bold text-zinc-300">
                      {btn.previewUrl ? (
                        <img src={btn.previewUrl} alt={key} className="h-full w-full object-cover" />
                      ) : (
                        btn.label.slice(0, 2)
                      )}
                    </div>
                    <span className="text-[8px] font-mono text-slate-500">IO{btn.gpio}</span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex items-center gap-1.5">
            {(['SELECT', 'START', 'MENU'] as ButtonKey[]).map((key) => {
              const btn = config.buttons[key];
              return (
                <div key={key} className="flex flex-col items-center gap-0.5">
                  <div className="h-6 px-2 rounded-full border border-slate-600 bg-slate-950 overflow-hidden flex items-center justify-center text-[8px] font-bold text-slate-300">
                    {btn.previewUrl ? (
                      <img src={btn.previewUrl} alt={key} className="h-5 w-5 rounded-full object-cover" />
                    ) : (
                      key.slice(0, 3)
                    )}
                  </div>
                  <span className="text-[8px] font-mono text-slate-500">IO{btn.gpio}</span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            {(['B', 'A'] as ButtonKey[]).map((key) => {
              const btn = config.buttons[key];
              return (
                <div key={key} className="flex flex-col items-center gap-0.5">
                  <div className="h-9 w-9 rounded-full border-2 border-[#474c5a] bg-[#14161a] overflow-hidden flex items-center justify-center text-xs font-black text-white">
                    {btn.previewUrl ? (
                      <img src={btn.previewUrl} alt={key} className="h-full w-full object-cover" />
                    ) : (
                      key
                    )}
                  </div>
                  <span className="text-[8px] font-mono text-slate-500">IO{btn.gpio}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
