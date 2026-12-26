import React from 'react';
import { BookOpen, X } from 'lucide-react';
import { useBuilderStore } from '../../store/useBuilderStore';
import { TutorialContent } from './TutorialContent';

export const TutorialDrawer: React.FC = () => {
  const { tutorialDrawerOpen, setTutorialDrawerOpen } = useBuilderStore();

  if (!tutorialDrawerOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/70"
        onClick={() => setTutorialDrawerOpen(false)}
      />

      {/* Slide-over Panel */}
      <div className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-[#2a2d36] bg-[#14161b]">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2 text-base font-bold text-slate-100">
            <BookOpen className="h-5 w-5 text-zinc-300" />
            GPIO 가이드 & 게임기 제작 튜토리얼
          </div>
          <button
            onClick={() => setTutorialDrawerOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition"
            aria-label="닫기"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          <TutorialContent compact />
        </div>
      </div>
    </div>
  );
};
