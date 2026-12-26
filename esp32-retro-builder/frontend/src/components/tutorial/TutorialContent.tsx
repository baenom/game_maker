import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  BookOpen,
  Cable,
  CheckCircle2,
  CheckSquare,
  Cpu,
  Gamepad2,
  Package,
  ShieldAlert,
  Square,
  Zap,
} from 'lucide-react';
import { useBuilderStore } from '../../store/useBuilderStore';
import {
  DISPLAY_PIN_META,
  INPUT_ONLY_GPIOS,
  SD_PIN_META,
  getActiveButtonKeys,
  validateBuilderConfig,
} from '../../utils/gpioRules';

const GPIO_GUIDE_GROUPS = [
  {
    title: '안전 추천 핀 (일반 입출력)',
    badge: 'RECOMMENDED',
    badgeClass: 'bg-[#2a2e38] text-zinc-100 border-emerald-500/40',
    cardClass: 'border-emerald-500/30 bg-emerald-950/15',
    gpios: [4, 5, 13, 14, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33],
    summary:
      '입출력이 모두 가능하고 내부 풀업/풀다운 저항을 지원합니다. 디스플레이(SPI/VGA)와 버튼 모두 안심하고 연결할 수 있습니다.',
  },
  {
    title: '입력 전용 핀 (내부 풀업 없음)',
    badge: 'INPUT ONLY · 10kΩ 필요',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    cardClass: 'border-amber-500/30 bg-amber-950/15',
    gpios: [34, 35, 36, 39],
    summary:
      '출력 기능이 없어 LCD/VGA/LED에는 연결할 수 없습니다. 버튼에 사용할 경우 반드시 3.3V와 핀 사이에 10kΩ 외부 풀업 저항을 추가하세요.',
  },
  {
    title: '부팅 스트래핑 핀 (주의 필요)',
    badge: 'STRAPPING PIN',
    badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
    cardClass: 'border-orange-500/30 bg-orange-950/15',
    gpios: [0, 2, 12, 15],
    summary:
      '전원을 켤 때 부팅 모드와 플래시 전압을 결정합니다. 전원 인가 시 해당 핀에 연결된 버튼이 눌려 있으면 부팅이나 펌웨어 업로드에 실패할 수 있습니다.',
  },
  {
    title: '절대 사용 금지 핀 (내부 SPI 플래시)',
    badge: 'BLOCKED',
    badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    cardClass: 'border-rose-500/40 bg-rose-950/20',
    gpios: [6, 7, 8, 9, 10, 11],
    summary:
      'ESP32 모듈 내부 플래시 메모리와 직결되어 있습니다. 외부 부품을 연결하면 즉시 크래시 또는 부팅 불가가 발생하므로 본 빌더에서 선택이 차단됩니다.',
  },
  {
    title: 'USB 시리얼 통신 핀 (UART0)',
    badge: 'UART0',
    badgeClass: 'bg-slate-600/30 text-slate-300 border-slate-500/40',
    cardClass: 'border-slate-700 bg-slate-900/60',
    gpios: [1, 3],
    summary:
      'PC와 USB로 연결하여 펌웨어를 굽고 로그를 확인하는 핀입니다. 다른 핀이 여유 있다면 비워 두는 것이 좋습니다.',
  },
];

export const TutorialContent: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { config, setActiveTab } = useBuilderStore();
  const [section, setSection] = useState<'steps' | 'gpio'>('steps');
  const [checkedWires, setCheckedWires] = useState<Record<string, boolean>>({});
  const [checkedBom, setCheckedBom] = useState<Record<string, boolean>>({});

  const validation = useMemo(() => validateBuilderConfig(config), [config]);
  const displayMeta = DISPLAY_PIN_META[config.display.type];

  const activeButtons = useMemo(() => getActiveButtonKeys(config), [config]);

  const inputOnlyButtonsUsed = useMemo(
    () => activeButtons.filter((k) => INPUT_ONLY_GPIOS.has(config.buttons[k].gpio)),
    [activeButtons, config.buttons]
  );

  const bomItems = useMemo(() => {
    const items = [
      {
        id: 'esp32',
        name: `ESP32 DevKit (${config.board_type === '30pin' ? '30핀 V1' : '38핀 DevKitC'})`,
        qty: '1개',
        note: 'ESP-WROOM-32 모듈 (4MB 이상 플래시 권장)',
      },
      config.display.type === 'ILI9341'
        ? {
            id: 'display',
            name: 'ILI9341 2.4"~2.8" SPI TFT LCD 모듈',
            qty: '1개',
            note: '320×240 해상도, 3.3V 로직 지원 모델',
          }
        : {
            id: 'display',
            name: 'VGA D-Sub 15핀 브레이크아웃 + 저항 (270Ω×3, 510Ω×3)',
            qty: '1세트',
            note: '6-bit RGB222 저항 래더 DAC 구성용',
          },
      ...(config.sd_card.enabled
        ? [
            {
              id: 'sdcard',
              name: 'MicroSD 카드 리더 모듈 (SPI) + MicroSD 카드 (FAT32)',
              qty: '1세트',
              note: '게임 ROM 파일(/roms/nes, /roms/gb 등) 저장용 (3.3V 호환 모듈 권장)',
            },
          ]
        : []),
      ...(config.joystick.enabled
        ? [
            {
              id: 'joystick',
              name: '2축 아날로그 조이스틱 모듈 (KY-023 / PSP 슬라이드 패드)',
              qty: '1개',
              note: '반드시 3.3V 전원에 연결! (5V 직결 시 ESP32 ADC 핀 손상 위험)',
            },
            {
              id: 'buttons',
              name: '택트 스위치 (6×6mm 또는 아케이드 버튼)',
              qty: '5개',
              note: 'A, B, START, SELECT, MENU',
            },
          ]
        : [
            {
              id: 'buttons',
              name: '택트 스위치 (6×6mm 또는 아케이드 버튼)',
              qty: '9개',
              note: 'UP, DOWN, LEFT, RIGHT, A, B, START, SELECT, MENU',
            },
          ]),
      {
        id: 'wires',
        name: '점퍼선(암-암/암-수) 또는 만능기판 + 납땜 도구',
        qty: '1세트',
        note: '브레드보드 테스트 후 납땜 권장',
      },
      {
        id: 'power',
        name:
          config.power_source === 'lipo_tp4056'
            ? '1셀 Li-Po 배터리 (3.7V) + TP4056 충전/보호 모듈'
            : config.power_source === 'usb_5v'
            ? '5V 2A USB 보조배터리 또는 어댑터 + 데이터 케이블'
            : '5V 벅 컨버터 (LM2596/MP1584) + 100~470µF 전해 커패시터',
        qty: '1세트',
        note: '안정적인 전류 공급용 (아래 Step 2 전원 주의사항 필독)',
      },
    ];

    if (inputOnlyButtonsUsed.length > 0) {
      items.push({
        id: 'pullup',
        name: '10kΩ 외부 풀업 저항',
        qty: `${inputOnlyButtonsUsed.length}개`,
        note: `입력 전용 핀(${inputOnlyButtonsUsed.map((k) => `GPIO ${config.buttons[k].gpio}`).join(', ')}) 연결 버튼용`,
      });
    }
    return items;
  }, [config.board_type, config.display.type, config.power_source, config.sd_card.enabled, config.joystick.enabled, config.buttons, inputOnlyButtonsUsed]);

  const dynamicWiringChecklist = useMemo(() => {
    const rows: Array<{ id: string; group: string; from: string; to: string; note?: string }> = [
      {
        id: 'pwr-vcc',
        group: '전원',
        from: config.display.type === 'ILI9341' ? 'LCD VCC' : 'VGA GND(5,6,7,8,10)',
        to: config.display.type === 'ILI9341' ? 'ESP32 3V3' : 'ESP32 GND',
        note: config.display.type === 'ILI9341' ? '3.3V 전원 공급' : '공통 접지 필수',
      },
      ...displayMeta.map((dp) => ({
        id: `disp-${dp.key}`,
        group: config.display.type,
        from: `${config.display.type} ${dp.label}`,
        to: `ESP32 GPIO ${config.display.pins[dp.key]}`,
        note: dp.desc,
      })),
      ...(config.sd_card.enabled
        ? [
            {
              id: 'sd-pwr',
              group: 'MicroSD',
              from: 'MicroSD 모듈 VCC / GND',
              to: 'ESP32 3V3 / GND',
              note: '3.3V 전용 모듈은 3V3에 연결 (5V 레벨시프터 내장 모듈은 VIN 5V 확인)',
            },
            ...SD_PIN_META.map((sp) => {
              const shareSpi = config.display.type === 'ILI9341' && config.sd_card.share_spi_with_lcd;
              const isShared = shareSpi && (sp.key === 'mosi' || sp.key === 'sclk');
              const gpio = isShared ? config.display.pins[sp.key] : config.sd_card[sp.key];
              return {
                id: `sd-${sp.key}`,
                group: 'MicroSD',
                from: sp.label,
                to: `ESP32 GPIO ${gpio}`,
                note: isShared ? 'ILI9341 LCD의 같은 핀과 병렬(Y분기) 연결' : sp.desc,
              };
            }),
          ]
        : []),
      ...(config.joystick.enabled
        ? [
            {
              id: 'joy-vcc',
              group: '조이스틱',
              from: '조이스틱 VCC / +5V 표기 핀',
              to: 'ESP32 3V3 (주의: 5V 금지!)',
              note: 'ESP32 ADC 최대 입력은 3.3V입니다. 반드시 3V3 핀에 연결하세요.',
            },
            {
              id: 'joy-vrx',
              group: '조이스틱',
              from: '조이스틱 VRX (X축)',
              to: `ESP32 GPIO ${config.joystick.vrx}`,
              note: 'ADC 아날로그 입력 (별도 풀업 저항 불필요)',
            },
            {
              id: 'joy-vry',
              group: '조이스틱',
              from: '조이스틱 VRY (Y축)',
              to: `ESP32 GPIO ${config.joystick.vry}`,
              note: 'ADC 아날로그 입력 (별도 풀업 저항 불필요)',
            },
            ...(config.joystick.sw !== null
              ? [
                  {
                    id: 'joy-sw',
                    group: '조이스틱',
                    from: '조이스틱 SW (클릭)',
                    to: `ESP32 GPIO ${config.joystick.sw}`,
                    note: '조이스틱을 꾹 누를 때 동작하는 버튼 신호선',
                  },
                ]
              : []),
          ]
        : []),
      ...activeButtons.map((key) => {
        const btn = config.buttons[key];
        return {
          id: `btn-${key}`,
          group: '버튼',
          from: `버튼 ${key} (${btn.label}) 한쪽 다리`,
          to: `ESP32 GPIO ${btn.gpio}`,
          note: INPUT_ONLY_GPIOS.has(btn.gpio)
            ? '반대쪽 다리→GND, 3.3V↔GPIO 사이 10kΩ 저항 추가!'
            : '반대쪽 다리는 공통 GND에 연결',
        };
      }),
    ];
    return rows;
  }, [config.display, config.sd_card, config.joystick, config.buttons, activeButtons, displayMeta]);

  const completedWireCount = dynamicWiringChecklist.filter((w) => checkedWires[w.id]).length;

  return (
    <div className="space-y-5">
      {/* Sub-tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[#2a2d36] bg-slate-900 p-1">
          <button
            onClick={() => setSection('steps')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              section === 'steps'
                ? 'bg-[#2a2e38] text-zinc-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            단계별 제작 튜토리얼 (Step 1~5)
          </button>
          <button
            onClick={() => setSection('gpio')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              section === 'gpio'
                ? 'bg-[#2a2e38] text-zinc-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Cpu className="h-3.5 w-3.5" />
            ESP32 GPIO 핵심 안전 가이드
          </button>
        </div>

        {!compact && (
          <button
            onClick={() => setActiveTab('wiring')}
            className="text-xs font-semibold text-zinc-300 hover:text-zinc-200 underline underline-offset-4"
          >
            실시간 배선도로 돌아가기 →
          </button>
        )}
      </div>

      {section === 'gpio' ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#2a2d36] bg-[#181a20] p-5">
            <h2 className="text-base font-bold text-slate-100">
              ESP32 GPIO 색상별 안전 가이드
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              현재 배선 설정에서 사용 중인 핀은 <span className="text-zinc-200 font-semibold">파란 테두리</span>로 함께 표시됩니다.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3.5">
              {GPIO_GUIDE_GROUPS.map((group) => (
                <div
                  key={group.title}
                  className={`rounded-xl border p-4 space-y-2.5 ${group.cardClass}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-100">{group.title}</h3>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${group.badgeClass}`}
                    >
                      {group.badge}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{group.summary}</p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {group.gpios.map((gpio) => {
                      const usages = validation.gpioUsageMap[gpio] ?? [];
                      const inUse = usages.length > 0;
                      return (
                        <div
                          key={gpio}
                          className={`rounded-lg border px-2 py-1 text-[11px] font-mono ${
                            inUse
                              ? 'border-zinc-400 bg-[#252933] text-zinc-100 font-bold'
                              : 'border-slate-700/80 bg-[#14161b] text-slate-300'
                          }`}
                          title={inUse ? `현재 할당: ${usages.map((u) => u.targetLabel).join(', ')}` : '미사용'}
                        >
                          IO{gpio}
                          {inUse && (
                            <span className="ml-1 text-[9px] text-zinc-300">
                              ({usages[0].targetLabel.split(' ')[1] || usages[0].targetLabel})
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* STEP 1: Dynamic BOM */}
          <div className="rounded-2xl border border-[#2a2d36] bg-[#181a20] p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#2a2e38] text-xs font-bold text-zinc-200">
                1
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
                  <Package className="h-4 w-4 text-zinc-300" />
                  Step 1. 부품 준비 (현재 설정 맞춤 체크리스트)
                </h3>
                <p className="text-xs text-slate-400">
                  디스플레이({config.display.type})와 버튼 GPIO 설정에 맞춰 필요한 부품이 자동 계산됩니다.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {bomItems.map((item) => {
                const checked = Boolean(checkedBom[item.id]);
                return (
                  <button
                    key={item.id}
                    onClick={() => setCheckedBom((s) => ({ ...s, [item.id]: !s[item.id] }))}
                    className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
                      checked
                        ? 'border-emerald-500/40 bg-emerald-950/20 opacity-80'
                        : 'border-[#2a2d36] bg-[#14161b] hover:border-slate-700'
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Square className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs font-bold ${
                            checked ? 'line-through text-slate-400' : 'text-slate-100'
                          }`}
                        >
                          {item.name}
                        </span>
                        <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-zinc-200 shrink-0">
                          {item.qty}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-400">{item.note}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* STEP 2: CRITICAL POWER SAFETY */}
          <div className="rounded-xl border border-amber-700/60 bg-[#1f1b16] p-5 space-y-3.5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/25 text-xs font-black text-amber-300">
                2
              </span>
              <div>
                <h3 className="text-sm font-bold text-amber-200 flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 text-amber-400" />
                  Step 2. 전원 주의사항 (초보자 필독!)
                </h3>
                <p className="text-xs text-amber-200/75">
                  ESP32 게임기가 갑자기 꺼지거나 무한 재부팅되는 원인의 90%는 전원 문제입니다.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-rose-500/40 bg-rose-950/45 p-3.5 text-xs space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-rose-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                AA 4직렬(6V) 배터리 홀더를 ESP32 VIN에 직결하지 마세요!
              </div>
              <p className="text-rose-100/85 leading-relaxed">
                새 알카라인 건전지 4개는 <strong>6.0V~6.4V</strong>가 걸려 보드 내장 LDO(AMS1117)에서 심한 발열이 발생하고,
                화면 백라이트와 CPU 피크 전류가 겹칠 때 전압 강하로 <strong>브라운아웃(Brownout) 리셋</strong>이 반복됩니다.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl border border-[#2f333e] bg-[#14161b] p-3 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-emerald-300">
                  <Zap className="h-3.5 w-3.5" />
                  추천 1: USB 5V 전원
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  스마트폰 5V USB 보조배터리 또는 어댑터를 USB 포트에 바로 연결. 가장 쉽고 안전합니다.
                </p>
              </div>
              <div className="rounded-xl border border-[#2f333e] bg-[#14161b] p-3 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-zinc-200">
                  <BatteryCharging className="h-3.5 w-3.5" />
                  추천 2: 1셀 Li-Po + TP4056
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  3.7V 리튬폴리머 + TP4056 충전/보호 모듈(+ 5V 승압 또는 저드롭 LDO). 휴대용 게임기에 최적!
                </p>
              </div>
              <div className="rounded-xl border border-[#2f333e] bg-[#14161b] p-3 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-sky-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  대안 3: 6V→5V 벅 컨버터
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  건전지 홀더를 꼭 써야 한다면 5V 강압 벅 컨버터와 출력단 100~470µF 디커플링 커패시터를 함께 달아주세요.
                </p>
              </div>
            </div>
          </div>

          {/* STEP 3: Personalized Live Wiring Checklist */}
          <div className="rounded-2xl border border-[#2a2d36] bg-[#181a20] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#2a2e38] text-xs font-bold text-zinc-200">
                  3
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
                    <Cable className="h-4 w-4 text-zinc-300" />
                    Step 3. 나만의 배선 연결 체크리스트
                  </h3>
                  <p className="text-xs text-slate-400">
                    선을 하나씩 꽂을 때마다 체크해보세요 ({completedWireCount}/{dynamicWiringChecklist.length} 완료)
                  </p>
                </div>
              </div>
              <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-zinc-300 transition-all"
                  style={{
                    width: `${(completedWireCount / Math.max(dynamicWiringChecklist.length, 1)) * 100}%`,
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-[340px] overflow-y-auto pr-1">
              {dynamicWiringChecklist.map((w) => {
                const done = Boolean(checkedWires[w.id]);
                return (
                  <button
                    key={w.id}
                    onClick={() => setCheckedWires((s) => ({ ...s, [w.id]: !s[w.id] }))}
                    className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition ${
                      done
                        ? 'border-emerald-500/40 bg-emerald-950/20 opacity-75'
                        : 'border-[#2a2d36] bg-[#14161b] hover:border-slate-700'
                    }`}
                  >
                    {done ? (
                      <CheckSquare className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Square className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-slate-100">
                        <span className="text-zinc-200">{w.from}</span> →{' '}
                        <span className="font-mono text-emerald-300">{w.to}</span>
                      </div>
                      {w.note && <div className="text-[10px] text-slate-400 mt-0.5">{w.note}</div>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* STEP 4: Button Photo & Case Assembly */}
          <div className="rounded-2xl border border-[#2a2d36] bg-[#181a20] p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#2a2e38] text-xs font-bold text-zinc-200">
                4
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
                  <Gamepad2 className="h-4 w-4 text-emerald-400" />
                  Step 4. 버튼 및 케이스 조립 대조표
                </h3>
                <p className="text-xs text-slate-400">
                  UI 커스터마이저에서 매핑한 버튼 사진과 실제 스위치 핀을 대조하며 케이스에 배치하세요.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
              {activeButtons.map((key) => {
                const btn = config.buttons[key];
                return (
                  <div
                    key={key}
                    className="flex flex-col items-center rounded-xl border border-[#2a2d36] bg-[#14161b] p-2.5 text-center"
                  >
                    <div className="h-11 w-11 rounded-full border border-slate-600 bg-slate-900 overflow-hidden flex items-center justify-center text-xs font-bold text-zinc-200">
                      {btn.previewUrl ? (
                        <img src={btn.previewUrl} alt={key} className="h-full w-full object-cover" />
                      ) : (
                        key.slice(0, 3)
                      )}
                    </div>
                    <div className="mt-1.5 text-xs font-bold text-slate-100">{key}</div>
                    <div className="text-[10px] text-slate-400">{btn.label}</div>
                    <div className="mt-1 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono text-emerald-300">
                      IO{btn.gpio}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* STEP 5: Firmware Build & Flashing */}
          <div className="rounded-2xl border border-[#2a2d36] bg-[#181a20] p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#2a2e38] text-xs font-bold text-zinc-200">
                5
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-100">
                  Step 5. 펌웨어 빌드 & USB 플래싱
                </h3>
                <p className="text-xs text-slate-400">
                  배선 검증이 끝났다면 펌웨어를 빌드하고 크롬/엣지 브라우저에서 바로 업로드하세요.
                </p>
              </div>
            </div>
            <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-300 leading-relaxed pl-1">
              <li>
                상단 <strong>[빌드 & 플래싱]</strong> 탭에서 원하는 에뮬레이터 코어({config.emulators.map((e) => e.toUpperCase()).join(', ') || '선택 필요'})를 확인합니다.
              </li>
              <li>
                <strong>펌웨어 빌드 시작</strong> 버튼을 눌러 커스텀 `.bin` 파일을 생성합니다.
              </li>
              <li>
                ESP32를 데이터 전송이 가능한 USB 케이블로 PC에 연결합니다 (포트가 안 보이면 CP2102 또는 CH340 드라이버 설치).
              </li>
              <li>
                <strong>Web Serial 플래싱</strong>을 누르고 연결 대기 중 보드의 <strong>BOOT</strong> 버튼을 2초간 눌렀다 떼면 자동으로 업로드됩니다.
              </li>
            </ol>
          </div>
        </div>
      )}
    </div>
  );
};
