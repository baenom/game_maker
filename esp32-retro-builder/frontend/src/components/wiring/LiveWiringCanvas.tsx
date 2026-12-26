import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, Sparkles, Zap } from 'lucide-react';
import { useBuilderStore } from '../../store/useBuilderStore';
import {
  ALL_ADC_GPIOS,
  BUTTON_WIRE_COLORS,
  DISPLAY_PIN_META,
  FLASH_BLOCKED_GPIOS,
  INPUT_ONLY_GPIOS,
  JOYSTICK_WIRE_COLORS,
  SD_PIN_META,
  getActiveButtonKeys,
  getBoardPins,
  validateBuilderConfig,
} from '../../utils/gpioRules';
import { BoardPinDef, ButtonKey } from '../../types/builder';

interface WireItem {
  id: string;
  targetId: string;
  targetLabel: string;
  gpio: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  sourceSide: 'left' | 'right';
  boardSide: 'left' | 'right';
  color: string;
  isError: boolean;
  isWarning: boolean;
}

const SVG_W = 1140;
const SVG_H = 740;
const BOARD_X = 435;
const BOARD_W = 270;
const BOARD_Y = 72;
const BOARD_H = 595;

function getBoardPinCoords(pin: BoardPinDef, totalPerSide: number): { x: number; y: number } {
  const startY = BOARD_Y + 95;
  const endY = BOARD_Y + BOARD_H - 68;
  const step = totalPerSide > 1 ? (endY - startY) / (totalPerSide - 1) : 0;
  const y = startY + pin.index * step;
  const x = pin.side === 'left' ? BOARD_X + 12 : BOARD_X + BOARD_W - 12;
  return { x, y };
}

function buildWirePath(wire: WireItem, wireIdx: number): string {
  const { x1, y1, x2, y2, sourceSide, boardSide } = wire;

  // Same side routing: smooth S-curve bezier
  if (sourceSide === boardSide) {
    const dx = Math.abs(x2 - x1);
    const offset = Math.max(48, dx * 0.48);
    const c1x = sourceSide === 'left' ? x1 + offset : x1 - offset;
    const c2x = boardSide === 'left' ? x2 - offset : x2 + offset;
    return `M ${x1} ${y1} C ${c1x} ${y1}, ${c2x} ${y2}, ${x2} ${y2}`;
  }

  // Cross-side routing: route cleanly around top or bottom of ESP32 board
  const goTop = y1 + y2 < SVG_H;
  const laneOffset = (wireIdx % 7) * 7;
  const channelY = goTop ? 24 + laneOffset : SVG_H - 20 - laneOffset;
  const exitX = sourceSide === 'left' ? BOARD_X - 46 - laneOffset : BOARD_X + BOARD_W + 46 + laneOffset;
  const entryX = boardSide === 'left' ? BOARD_X - 42 - laneOffset : BOARD_X + BOARD_W + 42 + laneOffset;

  return [
    `M ${x1} ${y1}`,
    `C ${x1 + (sourceSide === 'left' ? 35 : -35)} ${y1}, ${exitX} ${y1}, ${exitX} ${channelY}`,
    `L ${entryX} ${channelY}`,
    `C ${entryX} ${y2}, ${x2 + (boardSide === 'left' ? -30 : 30)} ${y2}, ${x2} ${y2}`,
  ].join(' ');
}

export const LiveWiringCanvas: React.FC = () => {
  const {
    config,
    hoveredTarget,
    selectedTarget,
    setHoveredTarget,
    setSelectedTarget,
    setDisplayPin,
    updateSdCard,
    setButtonGpio,
    setBoardType,
    setDisplayType,
    setJoystickEnabled,
    updateJoystick,
    autoFixConflicts,
  } = useBuilderStore();

  const svgRef = useRef<SVGSVGElement | null>(null);
  const [tooltipPin, setTooltipPin] = useState<{ pin: BoardPinDef; x: number; y: number } | null>(null);

  const validation = useMemo(() => validateBuilderConfig(config), [config]);
  const boardPins = useMemo(() => getBoardPins(config.board_type), [config.board_type]);
  const pinsPerSide = config.board_type === '38pin' ? 19 : 15;

  const pinCoordByGpio = useMemo(() => {
    const map = new Map<number, { x: number; y: number; side: 'left' | 'right'; pin: BoardPinDef }>();
    for (const p of boardPins) {
      if (p.gpio !== null) {
        const coords = getBoardPinCoords(p, pinsPerSide);
        map.set(p.gpio, { ...coords, side: p.side, pin: p });
      }
    }
    return map;
  }, [boardPins, pinsPerSide]);

  const gndPin = useMemo(() => {
    const p = boardPins.find((b) => b.category === 'gnd' && b.side === 'left') ?? boardPins.find((b) => b.category === 'gnd');
    return p ? getBoardPinCoords(p, pinsPerSide) : { x: BOARD_X + 12, y: BOARD_Y + 460 };
  }, [boardPins, pinsPerSide]);

  const vinPin = useMemo(() => {
    const p = boardPins.find((b) => b.label === 'VIN' || b.label === '5V');
    return p ? getBoardPinCoords(p, pinsPerSide) : { x: BOARD_X + 12, y: BOARD_Y + 520 };
  }, [boardPins, pinsPerSide]);

  // Display module pin positions (top-left: y=24..344)
  const displayMeta = DISPLAY_PIN_META[config.display.type];
  const displayPinPositions = useMemo(() => {
    const startY = config.display.type === 'ILI9341' ? 124 : 92;
    const gap = config.display.type === 'ILI9341' ? 30 : 28;
    return displayMeta.map((m, idx) => ({
      ...m,
      x: 312,
      y: startY + idx * gap,
    }));
  }, [config.display.type, displayMeta]);

  // MicroSD card module pin positions (mid-left: y=360..532)
  const sdPinPositions = useMemo(() => {
    if (!config.sd_card.enabled) return [];
    const shareSpi = config.display.type === 'ILI9341' && config.sd_card.share_spi_with_lcd;
    return SD_PIN_META.map((m, idx) => ({
      ...m,
      gpio:
        shareSpi && m.key === 'mosi'
          ? config.display.pins.mosi
          : shareSpi && m.key === 'sclk'
          ? config.display.pins.sclk
          : config.sd_card[m.key],
      shared: shareSpi && (m.key === 'mosi' || m.key === 'sclk'),
      x: 312,
      y: 416 + idx * 27,
    }));
  }, [config.sd_card, config.display]);

  // Right side: Analog Joystick (optional) + Active Buttons
  const activeButtonKeys = useMemo(() => getActiveButtonKeys(config), [config]);

  const joystickPinPositions = useMemo(() => {
    if (!config.joystick.enabled) return [];
    const list: Array<{
      key: 'vrx' | 'vry' | 'sw';
      label: string;
      short: string;
      gpio: number | null;
      color: string;
      x: number;
      y: number;
    }> = [
      { key: 'vrx', label: 'VRX (X축 ADC)', short: 'VRX', gpio: config.joystick.vrx, color: JOYSTICK_WIRE_COLORS.vrx, x: 826, y: 122 },
      { key: 'vry', label: 'VRY (Y축 ADC)', short: 'VRY', gpio: config.joystick.vry, color: JOYSTICK_WIRE_COLORS.vry, x: 826, y: 158 },
      { key: 'sw', label: 'SW (클릭 버튼)', short: 'SW', gpio: config.joystick.sw, color: JOYSTICK_WIRE_COLORS.sw, x: 826, y: 194 },
    ];
    return list;
  }, [config.joystick]);

  const buttonPositions = useMemo(() => {
    const startY = config.joystick.enabled ? 336 : 88;
    const gap = config.joystick.enabled ? 68 : 66;
    return activeButtonKeys.map((key, idx) => ({
      key,
      x: 826,
      y: startY + idx * gap,
    }));
  }, [activeButtonKeys, config.joystick.enabled]);

  // Build active wire list
  const wires = useMemo<WireItem[]>(() => {
    const list: WireItem[] = [];

    // Display wires
    for (const dp of displayPinPositions) {
      const gpio = config.display.pins[dp.key];
      const boardTarget = pinCoordByGpio.get(gpio);
      if (!boardTarget) continue;
      const isError =
        validation.conflictingGpios.has(gpio) ||
        INPUT_ONLY_GPIOS.has(gpio) ||
        FLASH_BLOCKED_GPIOS.has(gpio);
      const isWarning = !isError && validation.warningGpios.has(gpio);

      list.push({
        id: `wire-display-${dp.key}`,
        targetId: `display.${dp.key}`,
        targetLabel: `${config.display.type} ${dp.short}`,
        gpio,
        x1: dp.x,
        y1: dp.y,
        x2: boardTarget.x,
        y2: boardTarget.y,
        sourceSide: 'left',
        boardSide: boardTarget.side,
        color: dp.color,
        isError,
        isWarning,
      });
    }

    // MicroSD wires (when enabled)
    for (const sp of sdPinPositions) {
      const boardTarget = pinCoordByGpio.get(sp.gpio);
      if (!boardTarget) continue;
      const isErr =
        validation.conflictingGpios.has(sp.gpio) ||
        FLASH_BLOCKED_GPIOS.has(sp.gpio) ||
        (sp.requiresOutput && INPUT_ONLY_GPIOS.has(sp.gpio));
      const isWarning = !isErr && validation.warningGpios.has(sp.gpio);

      list.push({
        id: `wire-sd-${sp.key}`,
        targetId: `sd.${sp.key}`,
        targetLabel: `SD ${sp.short}`,
        gpio: sp.gpio,
        x1: sp.x,
        y1: sp.y,
        x2: boardTarget.x,
        y2: boardTarget.y,
        sourceSide: 'left',
        boardSide: boardTarget.side,
        color: sp.color,
        isError: isErr,
        isWarning,
      });
    }

    // Joystick wires (when enabled)
    for (const jp of joystickPinPositions) {
      if (jp.gpio === null) continue;
      const boardTarget = pinCoordByGpio.get(jp.gpio);
      if (!boardTarget) continue;
      const isErr =
        validation.conflictingGpios.has(jp.gpio) ||
        FLASH_BLOCKED_GPIOS.has(jp.gpio) ||
        ((jp.key === 'vrx' || jp.key === 'vry') && !ALL_ADC_GPIOS.has(jp.gpio));
      const isWarning = !isErr && validation.warningGpios.has(jp.gpio);

      list.push({
        id: `wire-joystick-${jp.key}`,
        targetId: `joystick.${jp.key}`,
        targetLabel: `조이스틱 ${jp.short}`,
        gpio: jp.gpio,
        x1: jp.x,
        y1: jp.y,
        x2: boardTarget.x,
        y2: boardTarget.y,
        sourceSide: 'right',
        boardSide: boardTarget.side,
        color: jp.color,
        isError: isErr,
        isWarning,
      });
    }

    // Button wires
    for (const bp of buttonPositions) {
      const btn = config.buttons[bp.key];
      const boardTarget = pinCoordByGpio.get(btn.gpio);
      if (!boardTarget) continue;
      const isError =
        validation.conflictingGpios.has(btn.gpio) || FLASH_BLOCKED_GPIOS.has(btn.gpio);
      const isWarning = !isError && validation.warningGpios.has(btn.gpio);

      list.push({
        id: `wire-button-${bp.key}`,
        targetId: `button.${bp.key}`,
        targetLabel: `버튼 ${bp.key}`,
        gpio: btn.gpio,
        x1: bp.x,
        y1: bp.y,
        x2: boardTarget.x,
        y2: boardTarget.y,
        sourceSide: 'right',
        boardSide: boardTarget.side,
        color: BUTTON_WIRE_COLORS[bp.key],
        isError,
        isWarning,
      });
    }

    return list;
  }, [config, displayPinPositions, sdPinPositions, joystickPinPositions, buttonPositions, pinCoordByGpio, validation]);

  const isWireHighlighted = (w: WireItem): boolean => {
    if (!hoveredTarget && !selectedTarget) return true;
    const active = hoveredTarget || selectedTarget;
    if (!active) return true;
    if (active === w.targetId) return true;
    if (active === `gpio.${w.gpio}`) return true;
    return false;
  };

  const handleBoardPinClick = (pin: BoardPinDef) => {
    if (pin.gpio === null || FLASH_BLOCKED_GPIOS.has(pin.gpio)) return;
    if (!selectedTarget) {
      setSelectedTarget(`gpio.${pin.gpio}`);
      return;
    }

    if (selectedTarget.startsWith('display.')) {
      const key = selectedTarget.replace('display.', '');
      // Block input-only pin on display outputs
      if (INPUT_ONLY_GPIOS.has(pin.gpio)) return;
      setDisplayPin(key, pin.gpio);
      setSelectedTarget(null);
    } else if (selectedTarget.startsWith('sd.')) {
      const key = selectedTarget.replace('sd.', '') as 'cs' | 'miso' | 'mosi' | 'sclk';
      if (key !== 'miso' && INPUT_ONLY_GPIOS.has(pin.gpio)) return;
      if (config.display.type === 'ILI9341' && config.sd_card.share_spi_with_lcd && (key === 'mosi' || key === 'sclk')) {
        setDisplayPin(key, pin.gpio);
      } else {
        updateSdCard({ [key]: pin.gpio });
      }
      setSelectedTarget(null);
    } else if (selectedTarget.startsWith('joystick.')) {
      const key = selectedTarget.replace('joystick.', '') as 'vrx' | 'vry' | 'sw';
      if ((key === 'vrx' || key === 'vry') && !ALL_ADC_GPIOS.has(pin.gpio)) return;
      updateJoystick({ [key]: pin.gpio });
      setSelectedTarget(null);
    } else if (selectedTarget.startsWith('button.')) {
      const key = selectedTarget.replace('button.', '') as ButtonKey;
      setButtonGpio(key, pin.gpio);
      setSelectedTarget(null);
    } else {
      setSelectedTarget(`gpio.${pin.gpio}`);
    }
  };

  const handleExportSvg = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgRef.current);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${config.project_name}-wiring-diagram.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const powerInfo = {
    usb_5v: {
      title: 'USB 5V 보조배터리 / 어댑터',
      voltage: '5.0V 안정화',
      badge: '권장',
      color: '#5c8f73',
      danger: false,
    },
    lipo_tp4056: {
      title: '1셀 Li-Po (3.7V) + TP4056',
      voltage: '3.7V~4.2V (충전/보호)',
      badge: '휴대용 권장',
      color: '#6e90ad',
      danger: false,
    },
    aa_6v_buck: {
      title: 'AA 4직렬 + 5V 벅 컨버터',
      voltage: '6V → 5.0V 강압 + 커패시터',
      badge: '안전 구성',
      color: '#6a87a6',
      danger: false,
    },
    aa_6v_direct: {
      title: 'AA 4직렬 6V 홀더 직결',
      voltage: '6.0V 직결 — LDO 발열/리셋 위험!',
      badge: '주의/비권장',
      color: '#b85c63',
      danger: true,
    },
  }[config.power_source];

  return (
    <div className="flex flex-col rounded-xl border border-[#2a2d36] bg-[#181a20] overflow-hidden">
      {/* Canvas Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#272a32] bg-[#14161b] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-zinc-100">
            실시간 인터랙티브 배선도
          </span>
          <div className="flex rounded-md border border-[#303440] bg-[#1c1f26] p-0.5 text-xs">
            <button
              onClick={() => setBoardType('30pin')}
              className={`rounded px-2.5 py-1 font-medium transition ${
                config.board_type === '30pin'
                  ? 'bg-[#2e333f] text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              ESP32 30핀
            </button>
            <button
              onClick={() => setBoardType('38pin')}
              className={`rounded px-2.5 py-1 font-medium transition ${
                config.board_type === '38pin'
                  ? 'bg-[#2e333f] text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              ESP32 38핀
            </button>
          </div>

          <div className="flex rounded-md border border-[#303440] bg-[#1c1f26] p-0.5 text-xs">
            <button
              onClick={() => setDisplayType('ILI9341')}
              className={`rounded px-2.5 py-1 font-medium transition ${
                config.display.type === 'ILI9341'
                  ? 'bg-[#253630] text-emerald-300'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              ILI9341 SPI
            </button>
            <button
              onClick={() => setDisplayType('VGA')}
              className={`rounded px-2.5 py-1 font-medium transition ${
                config.display.type === 'VGA'
                  ? 'bg-[#2c263b] text-violet-300'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              VGA D-Sub
            </button>
          </div>

          <div className="flex rounded-md border border-[#303440] bg-[#1c1f26] p-0.5 text-xs">
            <button
              onClick={() => setJoystickEnabled(false)}
              className={`rounded px-2.5 py-1 font-medium transition ${
                !config.joystick.enabled
                  ? 'bg-[#2e333f] text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              4방향 버튼
            </button>
            <button
              onClick={() => setJoystickEnabled(true)}
              className={`rounded px-2.5 py-1 font-medium transition ${
                config.joystick.enabled
                  ? 'bg-[#2e333f] text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              조이스틱 (ADC)
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!validation.isValid ? (
            <button
              onClick={autoFixConflicts}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#2d181c] border border-rose-700/70 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-[#381d22] transition"
            >
              <Sparkles className="h-3.5 w-3.5" />
              충돌 {validation.errors.length}건 자동 해결
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#18241f] border border-emerald-800/70 px-2.5 py-1 text-xs font-medium text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              핀 충돌 없음
            </span>
          )}

          <button
            onClick={handleExportSvg}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#343844] bg-[#22252d] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-[#2b2f39] transition"
            title="현재 배선도를 SVG 이미지로 저장"
          >
            <Download className="h-3.5 w-3.5" />
            SVG 저장
          </button>
        </div>
      </div>

      {/* Interactive Hint Bar */}
      {selectedTarget &&
        (selectedTarget.startsWith('display.') ||
          selectedTarget.startsWith('sd.') ||
          selectedTarget.startsWith('button.') ||
          selectedTarget.startsWith('joystick.')) && (
        <div className="flex items-center justify-between bg-[#1b242c] border-b border-[#2e3e4d] px-4 py-2 text-xs text-sky-200">
          <span>
            <strong className="text-sky-300">{selectedTarget}</strong> 선택됨 — 가운데 ESP32 보드에서 원하는 GPIO 핀을 클릭하면 즉시 배선이 변경됩니다.
          </span>
          <button
            onClick={() => setSelectedTarget(null)}
            className="rounded bg-[#263340] px-2 py-0.5 text-sky-100 hover:bg-[#2f3f4f]"
          >
            선택 취소
          </button>
        </div>
      )}

      {/* Main SVG Schematic Canvas */}
      <div className="relative w-full overflow-x-auto bg-[#111317]">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="w-full min-w-[820px] h-auto select-none"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedTarget(null);
          }}
        >
          <defs>
            <pattern id="blueprintGrid" width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="12" cy="12" r="1" fill="#23262e" />
            </pattern>
            {buttonPositions.map((bp) => (
              <clipPath key={`clip-${bp.key}`} id={`btn-clip-${bp.key}`}>
                <circle cx={bp.x + 42} cy={bp.y} r="21" />
              </clipPath>
            ))}
          </defs>

          {/* Grid background */}
          <rect width={SVG_W} height={SVG_H} fill="url(#blueprintGrid)" />

          {/* ================= POWER WIRES (Background layer) ================= */}
          <g opacity={hoveredTarget && hoveredTarget !== 'power' ? 0.15 : 0.7}>
            {/* 5V/VIN Power Wire */}
            <path
              d={`M 312 628 C 365 628, 370 ${vinPin.y}, ${vinPin.x} ${vinPin.y}`}
              fill="none"
              stroke={powerInfo.danger ? '#c95d63' : '#b85c63'}
              strokeWidth={powerInfo.danger ? 3.5 : 2.3}
              strokeDasharray={powerInfo.danger ? '6 4' : undefined}
              className={powerInfo.danger ? 'wire-pulse' : undefined}
            />
            {/* GND Wire */}
            <path
              d={`M 312 672 C 365 672, 370 ${gndPin.y}, ${gndPin.x} ${gndPin.y}`}
              fill="none"
              stroke="#64748b"
              strokeWidth="2.3"
            />
          </g>

          {/* ================= DYNAMIC SIGNAL WIRES ================= */}
          <g>
            {wires.map((w, idx) => {
              const highlighted = isWireHighlighted(w);
              const isExplicitFocus =
                hoveredTarget === w.targetId ||
                hoveredTarget === `gpio.${w.gpio}` ||
                selectedTarget === w.targetId ||
                selectedTarget === `gpio.${w.gpio}`;
              const pathD = buildWirePath(w, idx);
              const strokeColor = w.isError ? '#ef4444' : w.color;

              return (
                <g
                  key={w.id}
                  onMouseEnter={() => setHoveredTarget(w.targetId)}
                  onMouseLeave={() => setHoveredTarget(null)}
                  className="cursor-pointer"
                >
                  {/* Invisible wider hit area */}
                  <path d={pathD} fill="none" stroke="transparent" strokeWidth="14" />
                  {/* Actual wire */}
                  <path
                    d={pathD}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={w.isError ? 3.5 : isExplicitFocus ? 3.8 : 2.2}
                    strokeLinecap="round"
                    opacity={w.isError ? 1 : highlighted ? 0.92 : 0.14}
                    className={w.isError ? 'wire-pulse' : 'transition-opacity duration-150'}
                  />
                  {/* Warning dashed overlay for strapping / input-only */}
                  {w.isWarning && highlighted && (
                    <path
                      d={pathD}
                      fill="none"
                      stroke="#fbbf24"
                      strokeWidth="1.5"
                      strokeDasharray="4 6"
                      opacity="0.85"
                    />
                  )}
                </g>
              );
            })}
          </g>

          {/* ================= LEFT TOP: DISPLAY MODULE ================= */}
          <g transform="translate(24, 24)">
            <rect
              x="0"
              y="0"
              width="288"
              height="320"
              rx="14"
              fill={config.display.type === 'ILI9341' ? '#24181b' : '#181e26'}
              stroke={config.display.type === 'ILI9341' ? '#7a3542' : '#4a668a'}
              strokeWidth="2"
            />

            {/* Module Header */}
            <text x="16" y="24" fill="#f8fafc" fontSize="12.5" fontWeight="700">
              {config.display.type === 'ILI9341'
                ? 'ILI9341 2.8" SPI TFT LCD'
                : 'VGA D-Sub 15핀 + 저항 DAC'}
            </text>
            <text x="16" y="40" fill="#94a3b8" fontSize="10">
              {config.display.type === 'ILI9341'
                ? '320×240 RGB565 · 3.3V 로직'
                : '6-bit RGB222 · 270Ω/510Ω 저항 래더'}
            </text>

            {/* Visual preview graphic inside display module */}
            {config.display.type === 'ILI9341' ? (
              <g transform="translate(16, 54)">
                <rect width="156" height="106" rx="6" fill="#0e1015" stroke="#3f4554" strokeWidth="1.5" />
                {config.ui.backgroundPreviewUrl ? (
                  <image
                    href={config.ui.backgroundPreviewUrl}
                    x="4"
                    y="4"
                    width="148"
                    height="98"
                    preserveAspectRatio="xMidYMid slice"
                    opacity="0.65"
                  />
                ) : (
                  <rect x="4" y="4" width="148" height="98" rx="4" fill="#161920" />
                )}
                <text
                  x="78"
                  y="42"
                  textAnchor="middle"
                  fill={config.ui.accent_color}
                  fontSize="10"
                  fontWeight="700"
                >
                  {config.ui.title.slice(0, 14)}
                </text>
                <text x="78" y="60" textAnchor="middle" fill="#cbd5e1" fontSize="9">
                  {config.emulators.map((e) => e.toUpperCase()).join(' · ') || 'NO CORES'}
                </text>
                <text x="78" y="90" textAnchor="middle" fill="#71717a" fontSize="8">
                  320 × 240 SPI
                </text>
              </g>
            ) : (
              <g transform="translate(16, 56)">
                <path
                  d="M 10 8 L 146 8 L 138 64 L 18 64 Z"
                  fill="#243a5e"
                  stroke="#7d98b5"
                  strokeWidth="1.8"
                />
                {[0, 1, 2, 3, 4].map((i) => (
                  <g key={`vga-r1-${i}`}>
                    <circle cx={34 + i * 22} cy={21} r="3.2" fill="#12141a" stroke="#d4d4d8" />
                    <circle cx={40 + i * 22} cy={36} r="3.2" fill="#12141a" stroke="#d4d4d8" />
                    <circle cx={34 + i * 22} cy={50} r="3.2" fill="#12141a" stroke="#d4d4d8" />
                  </g>
                ))}
                <text x="78" y="82" textAnchor="middle" fill="#a1a1aa" fontSize="9" fontWeight="600">
                  R/G/B: 270Ω(High) + 510Ω(Low)
                </text>
                <text x="78" y="96" textAnchor="middle" fill="#71717a" fontSize="8.5">
                  Pin 13: HSYNC · Pin 14: VSYNC
                </text>
              </g>
            )}

            {/* VCC / GND reference badges */}
            <g transform="translate(16, 272)">
              <rect width="142" height="34" rx="6" fill="#14161b" stroke="#2f333e" />
              <text x="10" y="15" fill="#d4d4d8" fontSize="9.5" fontWeight="700">
                {config.display.type === 'ILI9341' ? 'VCC → ESP32 3V3' : 'GND → Pin 5,6,7,8,10'}
              </text>
              <text x="10" y="28" fill="#8b929e" fontSize="9">
                GND → 공통 접지
              </text>
            </g>

            {/* Display Signal Pins (right edge of module) */}
            {displayPinPositions.map((dp) => {
              const targetId = `display.${dp.key}`;
              const assignedGpio = config.display.pins[dp.key];
              const isSelected = selectedTarget === targetId;
              const isHovered = hoveredTarget === targetId;
              const isErr =
                validation.conflictingGpios.has(assignedGpio) ||
                INPUT_ONLY_GPIOS.has(assignedGpio);
              const localY = dp.y - 24;

              return (
                <g
                  key={dp.key}
                  transform={`translate(186, ${localY - 12})`}
                  onMouseEnter={() => setHoveredTarget(targetId)}
                  onMouseLeave={() => setHoveredTarget(null)}
                  onClick={() => setSelectedTarget(isSelected ? null : targetId)}
                  className="cursor-pointer"
                >
                  <rect
                    width="96"
                    height="24"
                    rx="6"
                    fill={isErr ? '#3b151a' : isSelected || isHovered ? '#232732' : '#12141a'}
                    stroke={isErr ? '#c95d63' : isSelected ? '#a1a1aa' : dp.color}
                    strokeWidth={isSelected || isHovered || isErr ? 1.8 : 1}
                  />
                  <text x="8" y="15.5" fill="#f1f5f9" fontSize="10" fontWeight="700">
                    {dp.short}
                  </text>
                  <text x="54" y="15.5" fill={isErr ? '#fca5a5' : '#94a3b8'} fontSize="9.5" fontFamily="monospace">
                    IO{assignedGpio}
                  </text>
                  <circle
                    cx="102"
                    cy="12"
                    r="5.5"
                    fill={isErr ? '#c95d63' : dp.color}
                    stroke="#111317"
                    strokeWidth="1.5"
                  />
                </g>
              );
            })}
          </g>

          {/* ================= LEFT MIDDLE: MICROSD CARD MODULE (SPI) ================= */}
          <g transform="translate(24, 360)">
            <rect
              x="0"
              y="0"
              width="288"
              height="172"
              rx="14"
              fill="#171a21"
              stroke={config.sd_card.enabled ? '#4b5563' : '#262932'}
              strokeWidth="1.8"
              opacity={config.sd_card.enabled ? 1 : 0.45}
            />
            <text x="16" y="24" fill="#f4f4f5" fontSize="12.5" fontWeight="700">
              MicroSD 카드 슬롯 (SPI)
            </text>
            <text x="16" y="40" fill="#a1a1aa" fontSize="9.5">
              {!config.sd_card.enabled
                ? '비활성화됨 (게임 ROM 저장소)'
                : config.display.type === 'ILI9341' && config.sd_card.share_spi_with_lcd
                ? 'LCD와 SPI 공유 (MOSI/SCLK 공유 · CS 분리)'
                : '독립 SPI 버스 · FAT32 /roms/'}
            </text>

            {/* Matte MicroSD Card Icon */}
            <g transform="translate(16, 54)">
              <path
                d="M 4 0 L 72 0 L 72 86 L 0 86 L 0 22 L 8 14 L 8 8 Z"
                fill="#111317"
                stroke="#4b5263"
                strokeWidth="1.5"
              />
              <rect x="14" y="10" width="46" height="22" rx="2" fill="#272b36" />
              <text x="37" y="25" textAnchor="middle" fill="#d4d4d8" fontSize="9.5" fontWeight="800">
                microSD
              </text>
              <text x="37" y="54" textAnchor="middle" fill="#8b929e" fontSize="8.5" fontFamily="monospace">
                FAT32
              </text>
              <text x="37" y="70" textAnchor="middle" fill="#6e9bc5" fontSize="8" fontFamily="monospace">
                /roms/
              </text>
            </g>

            <text x="16" y="158" fill="#8b929e" fontSize="9">
              VCC → 3V3 · GND → 공통 GND
            </text>

            {/* SD Card Signal Pins */}
            {sdPinPositions.map((sp) => {
              const targetId = `sd.${sp.key}`;
              const isSelected = selectedTarget === targetId;
              const isHovered = hoveredTarget === targetId;
              const isErr =
                validation.conflictingGpios.has(sp.gpio) ||
                (sp.requiresOutput && INPUT_ONLY_GPIOS.has(sp.gpio));
              const localY = sp.y - 360;

              return (
                <g
                  key={sp.key}
                  transform={`translate(174, ${localY - 11})`}
                  onMouseEnter={() => setHoveredTarget(targetId)}
                  onMouseLeave={() => setHoveredTarget(null)}
                  onClick={() => setSelectedTarget(isSelected ? null : targetId)}
                  className="cursor-pointer"
                >
                  <rect
                    width="108"
                    height="22"
                    rx="5"
                    fill={isErr ? '#3b151a' : isSelected || isHovered ? '#232732' : '#12141a'}
                    stroke={isErr ? '#c95d63' : isSelected ? '#a1a1aa' : sp.color}
                    strokeWidth={isSelected || isHovered || isErr ? 1.8 : 1}
                  />
                  <text x="7" y="14.5" fill="#f4f4f5" fontSize="9.5" fontWeight="700">
                    {sp.short}
                    {sp.shared ? '*' : ''}
                  </text>
                  <text
                    x="100"
                    y="14.5"
                    textAnchor="end"
                    fill={isErr ? '#fca5a5' : '#a1a1aa'}
                    fontSize="9.5"
                    fontFamily="monospace"
                  >
                    IO{sp.gpio}
                  </text>
                  <circle
                    cx="114"
                    cy="11"
                    r="5"
                    fill={isErr ? '#c95d63' : sp.color}
                    stroke="#111317"
                    strokeWidth="1.5"
                  />
                </g>
              );
            })}
          </g>

          {/* ================= LEFT BOTTOM: POWER MODULE ================= */}
          <g
            transform="translate(24, 548)"
            onMouseEnter={() => setHoveredTarget('power')}
            onMouseLeave={() => setHoveredTarget(null)}
          >
            <rect
              x="0"
              y="0"
              width="288"
              height="168"
              rx="14"
              fill={powerInfo.danger ? '#291518' : '#171a21'}
              stroke={powerInfo.color}
              strokeWidth={powerInfo.danger ? 2.2 : 1.5}
            />
            <text x="16" y="26" fill="#f8fafc" fontSize="12" fontWeight="700">
              전원 공급 모듈 (Power)
            </text>
            <rect x="206" y="12" width="68" height="20" rx="6" fill={powerInfo.color} opacity="0.2" />
            <text x="240" y="25.5" textAnchor="middle" fill={powerInfo.color} fontSize="9.5" fontWeight="700">
              {powerInfo.badge}
            </text>

            <text x="16" y="50" fill="#e2e8f0" fontSize="11" fontWeight="600">
              {powerInfo.title}
            </text>
            <text x="16" y="68" fill={powerInfo.danger ? '#fca5a5' : '#94a3b8'} fontSize="9.5">
              {powerInfo.voltage}
            </text>

            {powerInfo.danger && (
              <g transform="translate(16, 82)">
                <rect width="204" height="42" rx="6" fill="#3b151a" stroke="#c95d63" strokeWidth="1" />
                <text x="10" y="17" fill="#fecaca" fontSize="9" fontWeight="700">
                  ⚠ 브라운아웃 & LDO 과열 경고
                </text>
                <text x="10" y="32" fill="#fca5a5" fontSize="8.5">
                  5V 벅 컨버터 또는 Li-Po 사용 권장
                </text>
              </g>
            )}

            {/* +5V / GND output pads */}
            <g transform="translate(230, 68)">
              <rect width="52" height="24" rx="5" fill="#33181c" stroke="#b85c63" />
              <text x="26" y="15.5" textAnchor="middle" fill="#fecdd3" fontSize="10" fontWeight="700">
                +5V
              </text>
              <circle cx="58" cy="12" r="5" fill="#b85c63" stroke="#111317" strokeWidth="1.5" />
            </g>
            <g transform="translate(230, 112)">
              <rect width="52" height="24" rx="5" fill="#1e222b" stroke="#64748b" />
              <text x="26" y="15.5" textAnchor="middle" fill="#cbd5e1" fontSize="10" fontWeight="700">
                GND
              </text>
              <circle cx="58" cy="12" r="5" fill="#64748b" stroke="#111317" strokeWidth="1.5" />
            </g>
          </g>

          {/* ================= CENTER: ESP32 DEVKIT BOARD ================= */}
          <g>
            {/* Main PCB Body */}
            <rect
              x={BOARD_X}
              y={BOARD_Y}
              width={BOARD_W}
              height={BOARD_H}
              rx="12"
              fill="#191d24"
              stroke="#343946"
              strokeWidth="2"
            />

            {/* PCB Antenna Zone */}
            <rect
              x={BOARD_X + 66}
              y={BOARD_Y - 12}
              width="138"
              height="38"
              rx="4"
              fill="#12141a"
              stroke="#3a3f4c"
              strokeWidth="1.5"
            />
            <path
              d={`M ${BOARD_X + 86} ${BOARD_Y + 18} L ${BOARD_X + 86} ${BOARD_Y - 2} L ${BOARD_X + 106} ${BOARD_Y - 2} L ${BOARD_X + 106} ${BOARD_Y + 14} L ${BOARD_X + 126} ${BOARD_Y + 14} L ${BOARD_X + 126} ${BOARD_Y - 2} L ${BOARD_X + 146} ${BOARD_Y - 2} L ${BOARD_X + 146} ${BOARD_Y + 14} L ${BOARD_X + 166} ${BOARD_Y + 14} L ${BOARD_X + 166} ${BOARD_Y - 2} L ${BOARD_X + 184} ${BOARD_Y - 2}`}
              fill="none"
              stroke="#b47b2b"
              strokeWidth="2.5"
              opacity="0.85"
            />

            {/* ESP-WROOM-32 Matte Metal Shield */}
            <rect
              x={BOARD_X + 64}
              y={BOARD_Y + 26}
              width="142"
              height="152"
              rx="5"
              fill="#8b929e"
              stroke="#525866"
              strokeWidth="1.5"
            />
            <text
              x={BOARD_X + BOARD_W / 2}
              y={BOARD_Y + 86}
              textAnchor="middle"
              fill="#0f172a"
              fontSize="13"
              fontWeight="800"
              letterSpacing="0.5"
            >
              ESP-WROOM-32
            </text>
            <text
              x={BOARD_X + BOARD_W / 2}
              y={BOARD_Y + 106}
              textAnchor="middle"
              fill="#1e293b"
              fontSize="9.5"
              fontWeight="600"
            >
              Wi-Fi + BT · Dual Core
            </text>
            <text
              x={BOARD_X + BOARD_W / 2}
              y={BOARD_Y + 126}
              textAnchor="middle"
              fill="#334155"
              fontSize="9"
              fontFamily="monospace"
            >
              {config.board_type === '30pin' ? 'DevKit V1 (30-Pin)' : 'DevKitC (38-Pin)'}
            </text>

            {/* Center Board Status Badge */}
            <rect
              x={BOARD_X + 74}
              y={BOARD_Y + 235}
              width="122"
              height="74"
              rx="10"
              fill="#0f172a"
              stroke="#1e293b"
            />
            <text
              x={BOARD_X + BOARD_W / 2}
              y={BOARD_Y + 258}
              textAnchor="middle"
              fill="#94a3b8"
              fontSize="9.5"
            >
              사용 중인 GPIO
            </text>
            <text
              x={BOARD_X + BOARD_W / 2}
              y={BOARD_Y + 286}
              textAnchor="middle"
              fill={validation.isValid ? '#d4d4d8' : '#d16b72'}
              fontSize="20"
              fontWeight="800"
              fontFamily="monospace"
            >
              {Object.keys(validation.gpioUsageMap).length} / {config.board_type === '38pin' ? 25 : 23}
            </text>

            {/* EN & BOOT Micro-Buttons */}
            <g transform={`translate(${BOARD_X + 74}, ${BOARD_Y + BOARD_H - 96})`}>
              <rect width="38" height="24" rx="4" fill="#1e293b" stroke="#64748b" />
              <circle cx="19" cy="12" r="5" fill="#020617" />
              <text x="19" y="38" textAnchor="middle" fill="#94a3b8" fontSize="9" fontWeight="700">
                EN
              </text>
            </g>
            <g transform={`translate(${BOARD_X + 158}, ${BOARD_Y + BOARD_H - 96})`}>
              <rect width="38" height="24" rx="4" fill="#1e293b" stroke="#64748b" />
              <circle cx="19" cy="12" r="5" fill="#020617" />
              <text x="19" y="38" textAnchor="middle" fill="#94a3b8" fontSize="9" fontWeight="700">
                BOOT
              </text>
            </g>

            {/* USB Connector */}
            <rect
              x={BOARD_X + 104}
              y={BOARD_Y + BOARD_H - 32}
              width="62"
              height="40"
              rx="6"
              fill="#94a3b8"
              stroke="#475569"
              strokeWidth="2"
            />
            <text
              x={BOARD_X + BOARD_W / 2}
              y={BOARD_Y + BOARD_H - 8}
              textAnchor="middle"
              fill="#0f172a"
              fontSize="9.5"
              fontWeight="800"
            >
              USB
            </text>

            {/* ESP32 Header Pins */}
            {boardPins.map((pin) => {
              const { x, y } = getBoardPinCoords(pin, pinsPerSide);
              const usages = pin.gpio !== null ? validation.gpioUsageMap[pin.gpio] ?? [] : [];
              const isUsed = usages.length > 0;
              const isErr = pin.gpio !== null && (validation.conflictingGpios.has(pin.gpio) || FLASH_BLOCKED_GPIOS.has(pin.gpio));
              const isWarn = pin.gpio !== null && !isErr && (validation.warningGpios.has(pin.gpio) || pin.category === 'strapping' || pin.category === 'input_only');
              const isBlocked = pin.category === 'flash_blocked';

              let fill = '#334155';
              if (pin.category === 'power') fill = '#f43f5e';
              else if (pin.category === 'gnd') fill = '#64748b';
              else if (pin.category === 'en') fill = '#94a3b8';
              else if (isBlocked) fill = '#7f1d1d';
              else if (isErr) fill = '#ef4444';
              else if (isUsed) fill = usages[0].wireColor;
              else if (pin.category === 'input_only') fill = '#78350f';
              else if (pin.category === 'strapping') fill = '#854d0e';

              const canAssignHere =
                selectedTarget !== null &&
                (selectedTarget.startsWith('display.') ||
                  selectedTarget.startsWith('sd.') ||
                  selectedTarget.startsWith('button.') ||
                  selectedTarget.startsWith('joystick.')) &&
                pin.gpio !== null &&
                !isBlocked &&
                !(selectedTarget.startsWith('display.') && INPUT_ONLY_GPIOS.has(pin.gpio)) &&
                !(
                  selectedTarget.startsWith('sd.') &&
                  selectedTarget !== 'sd.miso' &&
                  INPUT_ONLY_GPIOS.has(pin.gpio)
                ) &&
                !(
                  (selectedTarget === 'joystick.vrx' || selectedTarget === 'joystick.vry') &&
                  !ALL_ADC_GPIOS.has(pin.gpio)
                );

              const labelX = pin.side === 'left' ? x + 13 : x - 13;
              const textAnchor = pin.side === 'left' ? 'start' : 'end';

              return (
                <g
                  key={`${pin.side}-${pin.index}`}
                  className={pin.gpio !== null && !isBlocked ? 'cursor-pointer' : 'cursor-not-allowed'}
                  onMouseEnter={() => {
                    if (pin.gpio !== null) setHoveredTarget(`gpio.${pin.gpio}`);
                    setTooltipPin({ pin, x, y });
                  }}
                  onMouseLeave={() => {
                    setHoveredTarget(null);
                    setTooltipPin(null);
                  }}
                  onClick={() => handleBoardPinClick(pin)}
                >
                  {/* Target ring when user is picking a pin */}
                  {canAssignHere && !isUsed && (
                    <circle
                      cx={x}
                      cy={y}
                      r="9.5"
                      fill="none"
                      stroke="#a1a1aa"
                      strokeWidth="1.2"
                      strokeDasharray="2 2"
                      opacity="0.7"
                    />
                  )}
                  {/* Conflict pulsing ring */}
                  {isErr && isUsed && (
                    <circle cx={x} cy={y} r="10" fill="#ef4444" opacity="0.3" />
                  )}
                  {/* Gold header pad */}
                  <circle
                    cx={x}
                    cy={y}
                    r="6"
                    fill={fill}
                    stroke={isErr ? '#fca5a5' : isWarn && isUsed ? '#fbbf24' : '#e2e8f0'}
                    strokeWidth={isUsed ? 2 : 1.2}
                  />
                  {/* Silkscreen label */}
                  <text
                    x={labelX}
                    y={y + 3.5}
                    textAnchor={textAnchor}
                    fill={
                      isBlocked
                        ? '#f87171'
                        : isUsed
                        ? '#f8fafc'
                        : pin.category === 'power'
                        ? '#fda4af'
                        : '#94a3b8'
                    }
                    fontSize={config.board_type === '38pin' ? '8.8' : '9.8'}
                    fontWeight={isUsed ? '700' : '500'}
                    fontFamily="monospace"
                  >
                    {pin.label}
                  </text>
                </g>
              );
            })}
          </g>

          {/* ================= RIGHT: JOYSTICK (OPTIONAL) + TACTILE BUTTON ARRAY ================= */}
          <g>
            {config.joystick.enabled && (
              <g>
                <rect
                  x="826"
                  y="34"
                  width="290"
                  height="228"
                  rx="14"
                  fill="#171a21"
                  stroke="#343946"
                  strokeWidth="2"
                />
                <text x="844" y="58" fill="#f4f4f5" fontSize="12.5" fontWeight="700">
                  2축 아날로그 조이스틱 (KY-023)
                </text>
                <text x="844" y="75" fill="#a1a1aa" fontSize="9.8">
                  VCC → 3.3V 필수 (5V 금지!) · 데드존 {config.joystick.deadzone}%
                </text>

                {/* Matte Thumbstick Visual */}
                <g transform="translate(1038, 152)">
                  <rect x="-46" y="-46" width="92" height="92" rx="12" fill="#12141a" stroke="#343946" strokeWidth="1.5" />
                  <circle cx="0" cy="0" r="34" fill="#1e222b" stroke="#444a59" strokeWidth="1.5" />
                  <circle cx="0" cy="0" r="24" fill="#2b303c" stroke="#525866" strokeWidth="2" />
                  <circle cx="0" cy="0" r="14" fill="#1f232c" stroke="#3f4554" strokeWidth="1" />
                  <text x="0" y="3.5" textAnchor="middle" fill="#a1a1aa" fontSize="8.5" fontWeight="700">
                    XY
                  </text>
                </g>

                {/* Joystick Pins (VRX, VRY, SW) */}
                {joystickPinPositions.map((jp) => {
                  const targetId = `joystick.${jp.key}`;
                  const isSelected = selectedTarget === targetId;
                  const isHovered = hoveredTarget === targetId;
                  const isErr =
                    jp.gpio !== null &&
                    (validation.conflictingGpios.has(jp.gpio) ||
                      ((jp.key === 'vrx' || jp.key === 'vry') && !ALL_ADC_GPIOS.has(jp.gpio)));
                  const isWarn = jp.gpio !== null && !isErr && validation.warningGpios.has(jp.gpio);

                  return (
                    <g
                      key={jp.key}
                      onMouseEnter={() => setHoveredTarget(targetId)}
                      onMouseLeave={() => setHoveredTarget(null)}
                      onClick={() => setSelectedTarget(isSelected ? null : targetId)}
                      className="cursor-pointer"
                    >
                      <rect
                        x="838"
                        y={jp.y - 14}
                        width="142"
                        height="28"
                        rx="6"
                        fill={isErr ? '#3b151a' : isSelected || isHovered ? '#232732' : '#12141a'}
                        stroke={isErr ? '#c95d63' : isSelected ? '#a1a1aa' : isHovered ? jp.color : '#2c303a'}
                        strokeWidth={isSelected || isHovered || isErr ? 1.8 : 1}
                      />
                      <circle
                        cx={jp.x}
                        cy={jp.y}
                        r="5.5"
                        fill={jp.gpio === null ? '#3f4451' : isErr ? '#c95d63' : jp.color}
                        stroke="#111317"
                        strokeWidth="1.5"
                      />
                      <text x="848" y={jp.y + 4} fill="#f4f4f5" fontSize="10.5" fontWeight="700">
                        {jp.short}
                      </text>
                      <text
                        x="970"
                        y={jp.y + 4}
                        textAnchor="end"
                        fill={isErr ? '#fca5a5' : isWarn ? '#fde68a' : '#a1a1aa'}
                        fontSize="10"
                        fontFamily="monospace"
                        fontWeight="700"
                      >
                        {jp.gpio !== null ? `IO${jp.gpio}` : '미사용'}
                      </text>
                    </g>
                  );
                })}

                <text x="844" y="246" fill="#9ca3af" fontSize="9.5">
                  VCC → ESP32 3V3 · GND → 공통 GND
                </text>
              </g>
            )}

            <rect
              x="826"
              y={config.joystick.enabled ? 280 : 34}
              width="290"
              height={config.joystick.enabled ? 404 : 650}
              rx="14"
              fill="#171a21"
              stroke="#343946"
              strokeWidth="2"
            />
            <text
              x="844"
              y={config.joystick.enabled ? 304 : 59}
              fill="#f4f4f5"
              fontSize="13"
              fontWeight="700"
            >
              {config.joystick.enabled
                ? '액션 / 시스템 버튼 (5키 · Active-LOW)'
                : '조작 버튼 배열 (9키 · Active-LOW → GND)'}
            </text>

            {buttonPositions.map((bp) => {
              const btn = config.buttons[bp.key];
              const targetId = `button.${bp.key}`;
              const isSelected = selectedTarget === targetId;
              const isHovered = hoveredTarget === targetId;
              const isErr = validation.conflictingGpios.has(btn.gpio);
              const isWarn = !isErr && validation.warningGpios.has(btn.gpio);
              const color = BUTTON_WIRE_COLORS[bp.key];

              return (
                <g
                  key={bp.key}
                  onMouseEnter={() => setHoveredTarget(targetId)}
                  onMouseLeave={() => setHoveredTarget(null)}
                  onClick={() => setSelectedTarget(isSelected ? null : targetId)}
                  className="cursor-pointer"
                >
                  {/* Button card */}
                  <rect
                    x="840"
                    y={bp.y - 26}
                    width="262"
                    height="52"
                    rx="10"
                    fill={isErr ? '#3b0a14' : isSelected || isHovered ? '#1e293b' : '#111b2e'}
                    stroke={isErr ? '#c95d63' : isSelected ? '#a1a1aa' : isHovered ? color : '#2c303a'}
                    strokeWidth={isSelected || isHovered || isErr ? 2 : 1.2}
                  />

                  {/* Wire terminal pad on left edge */}
                  <circle
                    cx={bp.x}
                    cy={bp.y}
                    r="5.5"
                    fill={isErr ? '#ef4444' : color}
                    stroke="#020617"
                    strokeWidth="1.5"
                  />

                  {/* Tactile button cap / Mapped Button Photo Thumbnail */}
                  <circle
                    cx={bp.x + 42}
                    cy={bp.y}
                    r="21"
                    fill="#0f172a"
                    stroke={color}
                    strokeWidth="2"
                  />
                  {btn.previewUrl ? (
                    <image
                      href={btn.previewUrl}
                      x={bp.x + 21}
                      y={bp.y - 21}
                      width="42"
                      height="42"
                      preserveAspectRatio="xMidYMid slice"
                      clipPath={`url(#btn-clip-${bp.key})`}
                    />
                  ) : (
                    <text
                      x={bp.x + 42}
                      y={bp.y + 4}
                      textAnchor="middle"
                      fill={color}
                      fontSize="11"
                      fontWeight="800"
                    >
                      {bp.key.slice(0, 3)}
                    </text>
                  )}

                  {/* Button Info */}
                  <text x={bp.x + 74} y={bp.y - 5} fill="#f8fafc" fontSize="11.5" fontWeight="700">
                    {bp.key}{' '}
                    <tspan fill="#94a3b8" fontWeight="500" fontSize="10">
                      ({btn.label})
                    </tspan>
                  </text>
                  <text x={bp.x + 74} y={bp.y + 13} fill="#94a3b8" fontSize="9.5">
                    {btn.previewUrl ? '사진 매핑됨 ✓' : '기본 스위치'}
                    {INPUT_ONLY_GPIOS.has(btn.gpio) ? ' · 10kΩ 풀업 필요' : ''}
                  </text>

                  {/* Assigned GPIO Pill */}
                  <rect
                    x="1032"
                    y={bp.y - 12}
                    width="58"
                    height="24"
                    rx="6"
                    fill={isErr ? '#7f1d1d' : isWarn ? '#78350f' : '#0f172a'}
                    stroke={isErr ? '#f87171' : isWarn ? '#fbbf24' : '#334155'}
                  />
                  <text
                    x="1061"
                    y={bp.y + 3.5}
                    textAnchor="middle"
                    fill={isErr ? '#fecaca' : isWarn ? '#fde68a' : '#e2e8f0'}
                    fontSize="10.5"
                    fontWeight="700"
                    fontFamily="monospace"
                  >
                    IO{btn.gpio}
                  </text>
                </g>
              );
            })}
          </g>

          {/* ================= FLOATING PIN TOOLTIP ================= */}
          {tooltipPin && (
            <g
              transform={`translate(${
                tooltipPin.x > SVG_W / 2 ? tooltipPin.x - 245 : tooltipPin.x + 22
              }, ${Math.min(Math.max(tooltipPin.y - 38, 16), SVG_H - 115)})`}
              pointerEvents="none"
            >
              <rect
                width="228"
                height="90"
                rx="10"
                fill="#020617"
                fillOpacity="0.96"
                stroke="#525866"
                strokeWidth="1.2"
              />
              <text x="12" y="21" fill="#e4e4e7" fontSize="11.5" fontWeight="700">
                {tooltipPin.pin.gpio !== null
                  ? `GPIO ${tooltipPin.pin.gpio} (${tooltipPin.pin.label})`
                  : tooltipPin.pin.label}
              </text>
              <text x="12" y="39" fill="#e2e8f0" fontSize="9.5">
                {tooltipPin.pin.description.slice(0, 32)}
              </text>
              {tooltipPin.pin.description.length > 32 && (
                <text x="12" y="53" fill="#e2e8f0" fontSize="9.5">
                  {tooltipPin.pin.description.slice(32, 66)}
                </text>
              )}
              <text x="12" y="75" fill="#94a3b8" fontSize="9.5" fontWeight="600">
                {tooltipPin.pin.gpio !== null && validation.gpioUsageMap[tooltipPin.pin.gpio]?.length
                  ? `연결됨: ${validation.gpioUsageMap[tooltipPin.pin.gpio]
                      .map((u) => u.targetLabel)
                      .join(', ')}`
                  : tooltipPin.pin.category === 'flash_blocked'
                  ? '상태: 사용 불가 (내부 플래시)'
                  : '상태: 미사용 (클릭하여 할당 가능)'}
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* Bottom Legend Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#272a32] bg-[#14161b] px-4 py-2.5 text-xs text-zinc-400">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#6e9bc5]" />
            안전 연결됨
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#c29b5b]" />
            주의 (스트래핑 / 입력전용 10kΩ)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#c46b74]" />
            충돌 / 차단 오류
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Zap className="h-3.5 w-3.5 text-rose-400" />
            버튼을 클릭한 뒤 ESP32 핀을 클릭해도 배선을 바꿀 수 있어요
          </span>
        </div>
        {validation.warnings.length > 0 && (
          <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
            <AlertTriangle className="h-3.5 w-3.5" />
            주의 알림 {validation.warnings.length}건
          </span>
        )}
      </div>
    </div>
  );
};
