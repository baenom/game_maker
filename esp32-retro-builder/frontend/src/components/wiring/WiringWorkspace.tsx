import React, { useMemo, useState } from 'react';
import { Table2, ChevronDown, ChevronUp } from 'lucide-react';
import { LiveWiringCanvas } from './LiveWiringCanvas';
import { WiringControlPanel } from './WiringControlPanel';
import { useBuilderStore } from '../../store/useBuilderStore';
import {
  ADC2_GPIOS,
  DISPLAY_PIN_META,
  INPUT_ONLY_GPIOS,
  SD_PIN_META,
  STRAPPING_GPIOS,
  getActiveButtonKeys,
  validateBuilderConfig,
} from '../../utils/gpioRules';

export const WiringWorkspace: React.FC = () => {
  const { config, setHoveredTarget } = useBuilderStore();
  const [showTable, setShowTable] = useState(false);
  const validation = useMemo(() => validateBuilderConfig(config), [config]);
  const displayMeta = DISPLAY_PIN_META[config.display.type];
  const activeButtons = useMemo(() => getActiveButtonKeys(config), [config]);
  const sdPinCount = config.sd_card.enabled ? SD_PIN_META.length : 0;
  const joyPinCount = config.joystick.enabled ? (config.joystick.sw !== null ? 3 : 2) : 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 space-y-4">
          <LiveWiringCanvas />

          {/* Collapsible Pinout Summary Table */}
          <div className="rounded-2xl border border-[#2a2d36] bg-[#181a20] overflow-hidden">
            <button
              onClick={() => setShowTable((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold text-slate-200 hover:bg-slate-800/60 transition"
            >
              <span className="inline-flex items-center gap-2">
                <Table2 className="h-4 w-4 text-zinc-300" />
                전체 배선 요약표 ({displayMeta.length + sdPinCount + joyPinCount + activeButtons.length}개 신호선)
              </span>
              {showTable ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            {showTable && (
              <div className="border-t border-[#2a2d36] overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#14161b] text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5">구분</th>
                      <th className="px-4 py-2.5">부품 핀</th>
                      <th className="px-4 py-2.5">ESP32 핀</th>
                      <th className="px-4 py-2.5">상태 및 주의사항</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {displayMeta.map((dp) => {
                      const gpio = config.display.pins[dp.key];
                      const isErr = validation.conflictingGpios.has(gpio);
                      const isWarn = STRAPPING_GPIOS.has(gpio);
                      return (
                        <tr
                          key={`row-disp-${dp.key}`}
                          onMouseEnter={() => setHoveredTarget(`display.${dp.key}`)}
                          onMouseLeave={() => setHoveredTarget(null)}
                          className="hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-2 text-zinc-300 font-medium">{config.display.type}</td>
                          <td className="px-4 py-2 font-semibold text-slate-200">{dp.label}</td>
                          <td className="px-4 py-2 font-mono font-bold text-white">GPIO {gpio}</td>
                          <td className="px-4 py-2">
                            {isErr ? (
                              <span className="text-rose-400 font-semibold">핀 충돌/오류</span>
                            ) : isWarn ? (
                              <span className="text-amber-300">스트래핑 핀 주의</span>
                            ) : (
                              <span className="text-emerald-400">정상</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {config.sd_card.enabled &&
                      SD_PIN_META.map((sp) => {
                        const shareSpi = config.display.type === 'ILI9341' && config.sd_card.share_spi_with_lcd;
                        const isShared = shareSpi && (sp.key === 'mosi' || sp.key === 'sclk');
                        const gpio = isShared ? config.display.pins[sp.key] : config.sd_card[sp.key];
                        const isErr = validation.conflictingGpios.has(gpio);
                        return (
                          <tr
                            key={`row-sd-${sp.key}`}
                            onMouseEnter={() => setHoveredTarget(`sd.${sp.key}`)}
                            onMouseLeave={() => setHoveredTarget(null)}
                            className="hover:bg-slate-800/40"
                          >
                            <td className="px-4 py-2 text-zinc-300 font-medium">MicroSD</td>
                            <td className="px-4 py-2 font-semibold text-slate-200">{sp.label}</td>
                            <td className="px-4 py-2 font-mono font-bold text-white">GPIO {gpio}</td>
                            <td className="px-4 py-2">
                              {isErr ? (
                                <span className="text-rose-400 font-semibold">핀 충돌/오류</span>
                              ) : isShared ? (
                                <span className="text-zinc-300">정상 (ILI9341과 SPI 공유)</span>
                              ) : (
                                <span className="text-emerald-400">정상</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    {config.joystick.enabled && (
                      <>
                        {(
                          [
                            { key: 'vrx', label: 'VRX (X축 아날로그)', gpio: config.joystick.vrx, isAnalog: true },
                            { key: 'vry', label: 'VRY (Y축 아날로그)', gpio: config.joystick.vry, isAnalog: true },
                            ...(config.joystick.sw !== null
                              ? [{ key: 'sw', label: 'SW (스틱 클릭 ↔ GND)', gpio: config.joystick.sw, isAnalog: false }]
                              : []),
                          ] as Array<{ key: string; label: string; gpio: number; isAnalog: boolean }>
                        ).map((jp) => (
                          <tr
                            key={`row-joy-${jp.key}`}
                            onMouseEnter={() => setHoveredTarget(`joystick.${jp.key}`)}
                            onMouseLeave={() => setHoveredTarget(null)}
                            className="hover:bg-slate-800/40"
                          >
                            <td className="px-4 py-2 text-zinc-300 font-medium">조이스틱</td>
                            <td className="px-4 py-2 font-semibold text-slate-200">{jp.label}</td>
                            <td className="px-4 py-2 font-mono font-bold text-white">GPIO {jp.gpio}</td>
                            <td className="px-4 py-2">
                              {validation.conflictingGpios.has(jp.gpio) ? (
                                <span className="text-rose-400 font-semibold">핀 충돌/오류</span>
                              ) : jp.isAnalog && ADC2_GPIOS.has(jp.gpio) ? (
                                <span className="text-amber-300">ADC2 (Wi-Fi 충돌 주의)</span>
                              ) : (
                                <span className="text-emerald-400">정상 ({jp.isAnalog ? 'ADC1' : '내부 풀업'})</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </>
                    )}
                    {activeButtons.map((key) => {
                      const btn = config.buttons[key];
                      const isErr = validation.conflictingGpios.has(btn.gpio);
                      const needsPullup = INPUT_ONLY_GPIOS.has(btn.gpio);
                      const isStrap = STRAPPING_GPIOS.has(btn.gpio);
                      return (
                        <tr
                          key={`row-btn-${key}`}
                          onMouseEnter={() => setHoveredTarget(`button.${key}`)}
                          onMouseLeave={() => setHoveredTarget(null)}
                          className="hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-2 text-zinc-300 font-medium">버튼</td>
                          <td className="px-4 py-2 font-semibold text-slate-200">
                            {key} ({btn.label}) ↔ GND
                          </td>
                          <td className="px-4 py-2 font-mono font-bold text-white">GPIO {btn.gpio}</td>
                          <td className="px-4 py-2">
                            {isErr ? (
                              <span className="text-rose-400 font-semibold">핀 충돌</span>
                            ) : needsPullup ? (
                              <span className="text-amber-300">외부 10kΩ 풀업 저항 필수</span>
                            ) : isStrap ? (
                              <span className="text-amber-300">스트래핑 핀 (부팅 시 누름 주의)</span>
                            ) : (
                              <span className="text-emerald-400">정상 (내부 풀업)</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="xl:col-span-4">
          <WiringControlPanel />
        </div>
      </div>
    </div>
  );
};
