import React, { useEffect, useMemo } from 'react';
import {
  AlertOctagon,
  BookOpen,
  Cable,
  CheckCircle2,
  Cpu,
  Gamepad2,
  Hammer,
  Palette,
} from 'lucide-react';
import { ActiveTab, useBuilderStore } from './store/useBuilderStore';
import { validateBuilderConfig } from './utils/gpioRules';
import { WiringWorkspace } from './components/wiring/WiringWorkspace';
import { UICustomizerWorkspace } from './components/ui-customizer/UICustomizerWorkspace';
import { TutorialContent } from './components/tutorial/TutorialContent';
import { TutorialDrawer } from './components/tutorial/TutorialDrawer';
import { BuildPanelWorkspace } from './components/build-panel/BuildPanelWorkspace';

const TABS: Array<{ id: ActiveTab; label: string; short: string; icon: React.ReactNode }> = [
  { id: 'wiring', label: '1. 실시간 배선도', short: '배선도', icon: <Cable className="h-4 w-4" /> },
  { id: 'ui', label: '2. 메인 UI & 버튼 사진', short: 'UI 커마', icon: <Palette className="h-4 w-4" /> },
  { id: 'tutorial', label: '3. GPIO 가이드 & 튜토리얼', short: '튜토리얼', icon: <BookOpen className="h-4 w-4" /> },
  { id: 'build', label: '4. 코어 선택 & 펌웨어 빌드', short: '빌드/플래싱', icon: <Hammer className="h-4 w-4" /> },
];

export default function App() {
  const {
    config,
    activeTab,
    backendAvailable,
    dockerAvailable,
    setActiveTab,
    setTutorialDrawerOpen,
    setServerStatus,
  } = useBuilderStore();

  const validation = useMemo(() => validateBuilderConfig(config), [config]);

  useEffect(() => {
    let mounted = true;
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => {
        if (mounted) setServerStatus(true, Boolean(data?.docker_available));
      })
      .catch(() => {
        if (mounted) setServerStatus(false, false);
      });
    return () => {
      mounted = false;
    };
  }, [setServerStatus]);

  return (
    <div className="min-h-screen bg-[#121316] text-zinc-100 flex flex-col">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-40 border-b border-[#272a32] bg-[#16181d]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#272b34] border border-[#3a3f4b] text-zinc-100">
              <Gamepad2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-bold tracking-tight text-zinc-100 flex items-center gap-2">
                ESP32 Retro-Go 노코드 빌더
                <span className="hidden sm:inline-block rounded border border-[#343844] bg-[#22252d] px-1.5 py-0.5 text-[10px] font-semibold text-zinc-300">
                  {config.display.type}
                </span>
              </h1>
              <p className="text-[11px] text-zinc-400">
                코드 수정 없이 배선도 · 버튼 사진 · 펌웨어(.bin)까지 한 번에
              </p>
            </div>
          </div>

          {/* Right Status & Quick Guide Button */}
          <div className="flex items-center gap-2">
            {validation.isValid ? (
              <span className="hidden md:inline-flex items-center gap-1.5 rounded-md border border-emerald-800/70 bg-[#17231e] px-2.5 py-1 text-xs font-medium text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                배선 안전
              </span>
            ) : (
              <button
                onClick={() => setActiveTab('wiring')}
                className="inline-flex items-center gap-1.5 rounded-md border border-rose-800/80 bg-[#29171a] px-2.5 py-1 text-xs font-semibold text-rose-300 hover:bg-[#331c20]"
              >
                <AlertOctagon className="h-3.5 w-3.5" />
                핀 오류 {validation.errors.length}건
              </button>
            )}

            <button
              onClick={() => setActiveTab('build')}
              className="hidden lg:inline-flex items-center gap-1.5 rounded-md border border-[#2c303a] bg-[#1c1f26] px-2.5 py-1 text-[11px] text-zinc-400 hover:text-zinc-200 transition"
              title="우분투 빌드 서버 연결 상태"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  backendAvailable ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              {backendAvailable
                ? dockerAvailable
                  ? 'Ubuntu ESP-IDF 서버 연결됨'
                  : 'Ubuntu API 연결됨 (시뮬레이션)'
                : '로컬 모드 (서버 미연결)'}
            </button>

            <button
              onClick={() => setTutorialDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#363b47] bg-[#232730] px-3 py-1.5 text-xs font-semibold text-zinc-100 hover:bg-[#2c313d] transition"
            >
              <BookOpen className="h-3.5 w-3.5 text-zinc-300" />
              제작 가이드
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto max-w-[1440px] px-4 pb-2.5">
          <nav className="flex items-center gap-1.5 overflow-x-auto">
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition shrink-0 ${
                    active
                      ? 'bg-[#262a33] text-white border border-[#3b404d]'
                      : 'text-zinc-400 hover:bg-[#1e2128] hover:text-zinc-200 border border-transparent'
                  }`}
                >
                  {tab.icon}
                  <span className="hidden sm:inline">{tab.label}</span>
                  <span className="sm:hidden">{tab.short}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6">
        {activeTab === 'wiring' && <WiringWorkspace />}
        {activeTab === 'ui' && <UICustomizerWorkspace />}
        {activeTab === 'tutorial' && <TutorialContent />}
        {activeTab === 'build' && <BuildPanelWorkspace />}
      </main>

      {/* Footer */}
      <footer className="border-t border-[#24272f] bg-[#14161a] py-4 text-center text-xs text-zinc-500">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4">
          <span className="inline-flex items-center gap-1.5">
            <Cpu className="h-3.5 w-3.5 text-zinc-600" />
            ESP32 Retro-Go No-Code Customizer & Builder
          </span>
          <span>
            ILI9341 SPI · VGA 6-bit RGB · Live SVG Wiring · Web Serial Flasher
          </span>
        </div>
      </footer>

      {/* Always-accessible Slide-over Tutorial Drawer */}
      <TutorialDrawer />
    </div>
  );
}
