import React, { useMemo } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  BatteryCharging,
  Cpu,
  Gamepad2,
  HardDrive,
  Monitor,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { useBuilderStore } from '../../store/useBuilderStore';
import {
  ADC1_GPIOS,
  ADC2_GPIOS,
  BUTTON_WIRE_COLORS,
  DISPLAY_PIN_META,
  INPUT_ONLY_GPIOS,
  JOYSTICK_WIRE_COLORS,
  SD_PIN_META,
  STRAPPING_GPIOS,
  UART_GPIOS,
  getActiveButtonKeys,
  getAdcSelectableGpios,
  getSelectableGpios,
  validateBuilderConfig,
} from '../../utils/gpioRules';
import { PowerSource } from '../../types/builder';

export const WiringControlPanel: React.FC = () => {
  const {
    config,
    setDisplayType,
    setDisplayPin,
    setDisplayMadctl,
    updateSdCard,
    setButtonGpio,
    setJoystickEnabled,
    updateJoystick,
    setPowerSource,
    setHoveredTarget,
    selectedTarget,
    setSelectedTarget,
    autoFixConflicts,
    resetToDefaults,
  } = useBuilderStore();

  const validation = useMemo(() => validateBuilderConfig(config), [config]);
  const outputSelectable = useMemo(
    () => getSelectableGpios(config.board_type, false),
    [config.board_type]
  );
  const inputSelectable = useMemo(
    () => getSelectableGpios(config.board_type, true),
    [config.board_type]
  );
  const adcSelectable = useMemo(
    () => getAdcSelectableGpios(config.board_type),
    [config.board_type]
  );
  const activeButtons = useMemo(() => getActiveButtonKeys(config), [config]);

  const displayMeta = DISPLAY_PIN_META[config.display.type];

  const formatGpioOption = (gpio: number, currentTargetId: string) => {
    const usages = validation.gpioUsageMap[gpio] ?? [];
    const otherUsages = usages.filter((u) => u.targetId !== currentTargetId);
    const tags: string[] = [];
    if (INPUT_ONLY_GPIOS.has(gpio)) tags.push('입력전용·10kΩ필요');
    if (STRAPPING_GPIOS.has(gpio)) tags.push('스트래핑 주의');
    if (UART_GPIOS.has(gpio)) tags.push('UART0');
    if (otherUsages.length > 0) tags.push(`충돌: ${otherUsages[0].targetLabel}`);
    return `GPIO ${gpio}${tags.length ? ` (${tags.join(', ')})` : ''}`;
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Guardrail Validation Summary */}
      {(validation.errors.length > 0 || validation.warnings.length > 0) && (
        <div className="rounded-2xl border border-[#2a2d36] bg-[#181a20] p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              실시간 안전 가드레일
            </h3>
            {validation.errors.length > 0 && (
              <button
                onClick={autoFixConflicts}
                className="inline-flex items-center gap-1 rounded-md bg-rose-500/20 px-2 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/30"
              >
                <Sparkles className="h-3 w-3" />
                자동 해결
              </button>
            )}
          </div>

          {validation.errors.map((err) => (
            <div
              key={err.id}
              className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-2.5 text-xs"
            >
              <div className="flex items-center gap-1.5 font-semibold text-rose-300">
                <AlertOctagon className="h-3.5 w-3.5 shrink-0" />
                {err.title}
              </div>
              <p className="mt-1 text-rose-200/80 leading-relaxed">{err.message}</p>
            </div>
          ))}

          {validation.warnings.map((warn) => (
            <div
              key={warn.id}
              className="rounded-xl border border-amber-500/35 bg-amber-950/30 p-2.5 text-xs"
            >
              <div className="flex items-center gap-1.5 font-semibold text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                {warn.title}
              </div>
              <p className="mt-1 text-amber-200/80 leading-relaxed">{warn.message}</p>
            </div>
          ))}
        </div>
      )}

      {/* Display Selection & Pin Mapping */}
      <div className="rounded-2xl border border-[#2a2d36] bg-[#181a20] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Monitor className="h-4 w-4 text-zinc-300" />
            디스플레이 핀 설정
          </div>
          <button
            onClick={resetToDefaults}
            className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200"
            title="기본 추천 핀맵으로 복원"
          >
            <RotateCcw className="h-3 w-3" />
            초기화
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setDisplayType('ILI9341')}
            className={`rounded-xl border p-2.5 text-left transition ${
              config.display.type === 'ILI9341'
                ? 'border-zinc-400 bg-[#252933] text-zinc-100'
                : 'border-slate-700 bg-[#14161b] text-slate-400 hover:border-slate-600'
            }`}
          >
            <div className="text-xs font-bold">ILI9341 (SPI)</div>
            <div className="text-[10px] opacity-75">2.4~2.8" TFT LCD · 6핀</div>
          </button>
          <button
            onClick={() => setDisplayType('VGA')}
            className={`rounded-xl border p-2.5 text-left transition ${
              config.display.type === 'VGA'
                ? 'border-zinc-400 bg-[#252933] text-zinc-100'
                : 'border-slate-700 bg-[#14161b] text-slate-400 hover:border-slate-600'
            }`}
          >
            <div className="text-xs font-bold">VGA 모니터</div>
            <div className="text-[10px] opacity-75">D-Sub 15핀 RGB · 8핀</div>
          </button>
        </div>

        {config.display.type === 'ILI9341' && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-[#2c303b] bg-[#14161b] px-2.5 py-2 text-xs">
            <span className="font-medium text-zinc-300">화면 방향 / 좌우 반전 보정</span>
            <select
              value={config.display.madctl || '0x28'}
              onChange={(e) => setDisplayMadctl(e.target.value)}
              className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100 focus:border-zinc-400 focus:outline-none"
            >
              <option value="0x28">표준 가로 (0x28 · 일반 LCD / Wokwi)</option>
              <option value="0xE8">180° 회전 (0xE8)</option>
              <option value="0xA8">좌우 반전 패널용 (0xA8 · ODROID-GO)</option>
              <option value="0x68">상하 반전 패널용 (0x68)</option>
            </select>
          </div>
        )}

        <div className="space-y-2 pt-1">
          {displayMeta.map((dp) => {
            const targetId = `display.${dp.key}`;
            const val = config.display.pins[dp.key];
            const isErr = validation.conflictingGpios.has(val) || INPUT_ONLY_GPIOS.has(val);
            return (
              <div
                key={dp.key}
                onMouseEnter={() => setHoveredTarget(targetId)}
                onMouseLeave={() => setHoveredTarget(null)}
                onClick={() => setSelectedTarget(targetId)}
                className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 transition cursor-pointer ${
                  isErr
                    ? 'border-rose-500/60 bg-rose-950/30'
                    : selectedTarget === targetId
                    ? 'border-zinc-400 bg-[#242832]'
                    : 'border-[#2a2d36] bg-[#14161b] hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: dp.color }}
                  />
                  <div className="truncate">
                    <div className="text-xs font-semibold text-slate-200">{dp.short}</div>
                    <div className="text-[10px] text-slate-500 truncate">{dp.desc}</div>
                  </div>
                </div>
                <select
                  value={val}
                  onChange={(e) => setDisplayPin(dp.key, Number(e.target.value))}
                  onClick={(e) => e.stopPropagation()}
                  className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-mono text-slate-100 focus:border-zinc-400 focus:outline-none max-w-[140px]"
                >
                  {outputSelectable.map((pin) => (
                    <option key={pin.gpio} value={pin.gpio!}>
                      {formatGpioOption(pin.gpio!, targetId)}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      </div>

      {/* MicroSD Card Slot (SPI) Pin Mapping */}
      <div className="rounded-2xl border border-[#2a2d36] bg-[#181a20] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <HardDrive className="h-4 w-4 text-zinc-300" />
            MicroSD 카드 슬롯 (ROM 저장소)
          </div>
          <label className="inline-flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={config.sd_card.enabled}
              onChange={(e) => updateSdCard({ enabled: e.target.checked })}
              className="rounded border-slate-600 bg-slate-800"
            />
            사용
          </label>
        </div>

        {config.sd_card.enabled && (
          <>
            {config.display.type === 'ILI9341' && (
              <label className="flex items-center justify-between rounded-lg border border-[#2c303b] bg-[#14161b] px-3 py-2 text-xs text-zinc-300 cursor-pointer">
                <span>ILI9341과 SPI 공유 (MOSI/SCLK 공유 · 핀 절약)</span>
                <input
                  type="checkbox"
                  checked={config.sd_card.share_spi_with_lcd}
                  onChange={(e) => updateSdCard({ share_spi_with_lcd: e.target.checked })}
                  className="rounded border-slate-600 bg-slate-800"
                />
              </label>
            )}

            <div className="space-y-1.5">
              {SD_PIN_META.map((sp) => {
                const targetId = `sd.${sp.key}`;
                const shareSpi = config.display.type === 'ILI9341' && config.sd_card.share_spi_with_lcd;
                const isSharedPin = shareSpi && (sp.key === 'mosi' || sp.key === 'sclk');
                const val = isSharedPin ? config.display.pins[sp.key] : config.sd_card[sp.key];
                const isErr = validation.conflictingGpios.has(val) || (sp.requiresOutput && INPUT_ONLY_GPIOS.has(val));
                const options = sp.requiresOutput ? outputSelectable : inputSelectable;

                return (
                  <div
                    key={sp.key}
                    onMouseEnter={() => setHoveredTarget(targetId)}
                    onMouseLeave={() => setHoveredTarget(null)}
                    onClick={() => setSelectedTarget(targetId)}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 cursor-pointer ${
                      isErr
                        ? 'border-rose-500/60 bg-rose-950/30'
                        : selectedTarget === targetId
                        ? 'border-zinc-400 bg-[#242832]'
                        : 'border-[#2a2d36] bg-[#14161b] hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: sp.color }} />
                      <div className="truncate">
                        <div className="text-xs font-semibold text-zinc-200">
                          SD {sp.short}
                          {isSharedPin && (
                            <span className="ml-1.5 text-[10px] font-normal text-zinc-400">(LCD 공유)</span>
                          )}
                        </div>
                        <div className="text-[10px] text-zinc-500 truncate">{sp.desc}</div>
                      </div>
                    </div>

                    {isSharedPin ? (
                      <span className="rounded-md border border-[#323642] bg-[#1e2129] px-2.5 py-1 text-xs font-mono text-zinc-300">
                        GPIO {val}
                      </span>
                    ) : (
                      <select
                        value={val}
                        onChange={(e) => updateSdCard({ [sp.key]: Number(e.target.value) })}
                        onClick={(e) => e.stopPropagation()}
                        className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-mono text-slate-100 focus:border-zinc-400 focus:outline-none max-w-[140px]"
                      >
                        {options.map((pin) => (
                          <option key={pin.gpio} value={pin.gpio!}>
                            {formatGpioOption(pin.gpio!, targetId)}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Control Input Mode & Button / Joystick GPIO Mapping */}
      <div className="rounded-2xl border border-[#2a2d36] bg-[#181a20] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Gamepad2 className="h-4 w-4 text-zinc-300" />
            방향 조작 방식 & 버튼 매핑
          </div>
        </div>

        {/* D-Pad vs Analog Joystick Toggle */}
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setJoystickEnabled(false)}
            className={`rounded-xl border p-2.5 text-left transition ${
              !config.joystick.enabled
                ? 'border-zinc-400 bg-[#252933] text-zinc-100'
                : 'border-slate-700 bg-[#14161b] text-slate-400 hover:border-slate-600'
            }`}
          >
            <div className="text-xs font-bold">4방향 택트 버튼</div>
            <div className="text-[10px] opacity-75">UP/DOWN/LEFT/RIGHT</div>
          </button>
          <button
            onClick={() => setJoystickEnabled(true)}
            className={`rounded-xl border p-2.5 text-left transition ${
              config.joystick.enabled
                ? 'border-zinc-400 bg-[#252933] text-zinc-100'
                : 'border-slate-700 bg-[#14161b] text-slate-400 hover:border-slate-600'
            }`}
          >
            <div className="text-xs font-bold">아날로그 조이스틱</div>
            <div className="text-[10px] opacity-75">KY-023 (VRX/VRY/SW)</div>
          </button>
        </div>

        {/* Analog Joystick Pin Settings */}
        {config.joystick.enabled && (
          <div className="rounded-xl border border-[#2e323d] bg-[#14161b] p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-zinc-200">
                조이스틱 핀 설정 (ADC1 권장 · VCC 3.3V)
              </span>
            </div>

            {(
              [
                { key: 'vrx', label: 'VRX (X축 아날로그)', color: JOYSTICK_WIRE_COLORS.vrx },
                { key: 'vry', label: 'VRY (Y축 아날로그)', color: JOYSTICK_WIRE_COLORS.vry },
              ] as const
            ).map((axis) => {
              const targetId = `joystick.${axis.key}`;
              const val = config.joystick[axis.key];
              const isErr = validation.conflictingGpios.has(val);
              const isAdc2 = ADC2_GPIOS.has(val);
              return (
                <div
                  key={axis.key}
                  onMouseEnter={() => setHoveredTarget(targetId)}
                  onMouseLeave={() => setHoveredTarget(null)}
                  onClick={() => setSelectedTarget(targetId)}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 cursor-pointer ${
                    isErr
                      ? 'border-rose-500/60 bg-rose-950/30'
                      : isAdc2
                      ? 'border-amber-500/40 bg-amber-950/20'
                      : selectedTarget === targetId
                      ? 'border-zinc-400 bg-[#242832]'
                      : 'border-[#2a2d36] bg-[#181a20]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: axis.color }} />
                    <span className="text-xs font-semibold text-zinc-200 truncate">{axis.label}</span>
                  </div>
                  <select
                    value={val}
                    onChange={(e) => updateJoystick({ [axis.key]: Number(e.target.value) })}
                    onClick={(e) => e.stopPropagation()}
                    className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-mono text-slate-100 max-w-[148px]"
                  >
                    {adcSelectable.map((pin) => {
                      const g = pin.gpio!;
                      const tag = ADC1_GPIOS.has(g) ? 'ADC1 권장' : 'ADC2·Wi-Fi주의';
                      return (
                        <option key={g} value={g}>
                          GPIO {g} ({tag})
                        </option>
                      );
                    })}
                  </select>
                </div>
              );
            })}

            {/* SW Click Button */}
            <div
              onMouseEnter={() => setHoveredTarget('joystick.sw')}
              onMouseLeave={() => setHoveredTarget(null)}
              onClick={() => setSelectedTarget('joystick.sw')}
              className="flex items-center justify-between gap-2 rounded-lg border border-[#2a2d36] bg-[#181a20] px-2.5 py-1.5 cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: JOYSTICK_WIRE_COLORS.sw }}
                />
                <span className="text-xs font-semibold text-zinc-200 truncate">SW (스틱 클릭)</span>
              </div>
              <select
                value={config.joystick.sw ?? -1}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  updateJoystick({ sw: v === -1 ? null : v });
                }}
                onClick={(e) => e.stopPropagation()}
                className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-mono text-slate-100 max-w-[148px]"
              >
                <option value={-1}>미사용</option>
                {inputSelectable.map((pin) => (
                  <option key={pin.gpio} value={pin.gpio!}>
                    {formatGpioOption(pin.gpio!, 'joystick.sw')}
                  </option>
                ))}
              </select>
            </div>

            {/* Deadzone & Axis Invert */}
            <div className="pt-1 space-y-2 text-[11px] text-zinc-300">
              <div className="flex items-center justify-between">
                <span>데드존 (중립 오차 보정)</span>
                <span className="font-mono font-bold text-zinc-100">{config.joystick.deadzone}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={35}
                value={config.joystick.deadzone}
                onChange={(e) => updateJoystick({ deadzone: Number(e.target.value) })}
                className="w-full accent-zinc-300"
              />
              <div className="flex items-center gap-4 pt-0.5">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.joystick.invert_x}
                    onChange={(e) => updateJoystick({ invert_x: e.target.checked })}
                    className="rounded border-slate-600 bg-slate-800"
                  />
                  X축 반전
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.joystick.invert_y}
                    onChange={(e) => updateJoystick({ invert_y: e.target.checked })}
                    className="rounded border-slate-600 bg-slate-800"
                  />
                  Y축 반전
                </label>
              </div>
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          {activeButtons.map((key) => {
            const btn = config.buttons[key];
            const targetId = `button.${key}`;
            const isErr = validation.conflictingGpios.has(btn.gpio);
            const isWarn = !isErr && validation.warningGpios.has(btn.gpio);
            return (
              <div
                key={key}
                onMouseEnter={() => setHoveredTarget(targetId)}
                onMouseLeave={() => setHoveredTarget(null)}
                onClick={() => setSelectedTarget(targetId)}
                className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 transition cursor-pointer ${
                  isErr
                    ? 'border-rose-500/60 bg-rose-950/30'
                    : isWarn
                    ? 'border-amber-500/40 bg-amber-950/20'
                    : selectedTarget === targetId
                    ? 'border-zinc-400 bg-[#242832]'
                    : 'border-[#2a2d36] bg-[#14161b] hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {btn.previewUrl ? (
                    <img
                      src={btn.previewUrl}
                      alt={key}
                      className="h-6 w-6 rounded-full object-cover border border-slate-600 shrink-0"
                    />
                  ) : (
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: BUTTON_WIRE_COLORS[key] }}
                    />
                  )}
                  <span className="text-xs font-bold text-slate-200 w-14">{key}</span>
                  <span className="text-[11px] text-slate-400 truncate">{btn.label}</span>
                </div>

                <select
                  value={btn.gpio}
                  onChange={(e) => setButtonGpio(key, Number(e.target.value))}
                  onClick={(e) => e.stopPropagation()}
                  className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-mono text-slate-100 focus:border-zinc-400 focus:outline-none max-w-[148px]"
                >
                  {inputSelectable.map((pin) => (
                    <option key={pin.gpio} value={pin.gpio!}>
                      {formatGpioOption(pin.gpio!, targetId)}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      </div>

      {/* Power Configuration */}
      <div className="rounded-2xl border border-[#2a2d36] bg-[#181a20] p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <BatteryCharging className="h-4 w-4 text-zinc-300" />
          전원 구성 선택
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          {(
            [
              { id: 'lipo_tp4056', label: '1셀 Li-Po (3.7V) + TP4056 충전 모듈', tag: '추천', danger: false },
              { id: 'usb_5v', label: 'USB 5V 보조배터리 / 어댑터', tag: '입문 추천', danger: false },
              { id: 'aa_6v_buck', label: 'AA 4직렬 + 5V 벅 컨버터 + 커패시터', tag: '안전', danger: false },
              { id: 'aa_6v_direct', label: 'AA 4직렬 6V 홀더 VIN 직결', tag: '위험 경고', danger: true },
            ] as Array<{ id: PowerSource; label: string; tag: string; danger: boolean }>
          ).map((opt) => (
            <button
              key={opt.id}
              onClick={() => setPowerSource(opt.id)}
              className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${
                config.power_source === opt.id
                  ? opt.danger
                    ? 'border-rose-500 bg-rose-500/15 text-rose-200'
                    : 'border-zinc-400 bg-[#252933] text-zinc-100'
                  : 'border-[#2a2d36] bg-[#14161b] text-slate-400 hover:border-slate-700'
              }`}
            >
              <span className="font-medium">{opt.label}</span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  opt.danger
                    ? 'bg-rose-500/20 text-rose-300'
                    : 'bg-emerald-500/15 text-emerald-300'
                }`}
              >
                {opt.tag}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Quick Board Note */}
      <div className="rounded-xl border border-[#2a2d36]/80 bg-[#14161b] p-3 text-[11px] text-slate-400 flex items-start gap-2">
        <Cpu className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" />
        <span>
          GPIO 6~11(내부 SPI 플래시)은 보드 고장 및 부팅 불가를 방지하기 위해 선택 목록에서 자동 차단됩니다.
        </span>
      </div>
    </div>
  );
};
