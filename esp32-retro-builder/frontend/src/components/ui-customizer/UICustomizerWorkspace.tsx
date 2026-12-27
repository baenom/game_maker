import React, { useMemo, useState } from 'react';
import {
  Code2,
  Image as ImageIcon,
  Palette,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { useBuilderStore } from '../../store/useBuilderStore';
import { getActiveButtonKeys } from '../../utils/gpioRules';
import {
  generateSampleButtonPhoto,
  generateSampleWallpaper,
  processImageFile,
} from '../../utils/imageProcessor';
import { generateTargetConfigHeader, generateUiAssetsHeader } from '../../utils/codePreview';
import { ButtonKey, ThemeId } from '../../types/builder';
import { LauncherPreview } from './LauncherPreview';

const THEME_OPTIONS: Array<{ id: ThemeId; label: string; desc: string; swatch: string }> = [
  { id: 'retro_dark', label: 'Retro Dark', desc: '매트 다크 테마', swatch: '#1c1f26' },
  { id: 'retro_crt', label: 'Retro CRT', desc: '다크 그린 모니터', swatch: '#152920' },
  { id: 'minimal', label: 'Minimal', desc: '깔끔한 모노톤', swatch: '#27272a' },
  { id: 'gameboy_dmg', label: 'GameBoy DMG', desc: '클래식 도트 그린', swatch: '#2c4a2c' },
  { id: 'famicom', label: 'Famicom', desc: '버건디 & 골드', swatch: '#592323' },
];

const ACCENT_PRESETS = ['#8EAEC8', '#D4D4D8', '#7AA88B', '#C4717A', '#C9A25B', '#9D88B8'];

export const UICustomizerWorkspace: React.FC = () => {
  const {
    config,
    backendAvailable,
    setUiTitle,
    setUiTheme,
    setUiAccentColor,
    setUiBackground,
    setUiCrtScanlines,
    setUiRgb565Preview,
    setButtonImage,
    setButtonLabel,
  } = useBuilderStore();

  const [bgRgb565Url, setBgRgb565Url] = useState<string | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [showCodePreview, setShowCodePreview] = useState(false);

  const uploadToServerIfAvailable = async (
    file: File,
    kind: 'background' | 'button'
  ): Promise<string> => {
    const fallbackId = `${kind}_${Date.now().toString(36)}`;
    if (!backendAvailable) return fallbackId;
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('kind', kind);
      const res = await fetch('/api/assets', { method: 'POST', body: form });
      if (!res.ok) return fallbackId;
      const data = await res.json();
      return data.image_id || fallbackId;
    } catch {
      return fallbackId;
    }
  };

  const handleBackgroundUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploadStatus('배경화면 320×240 리사이징 및 서버 업로드 중...');
      const processed = await processImageFile(file, 320, 240);
      const imageId = await uploadToServerIfAvailable(file, 'background');
      setBgRgb565Url(processed.rgb565DataUrl);
      setUiBackground(imageId, processed.dataUrl);
      setUploadStatus(`배경화면 적용 완료 (${processed.width}×${processed.height}, ID: ${imageId})`);
    } catch {
      setUploadStatus('이미지 처리 중 오류가 발생했습니다. PNG/JPG 파일을 확인해주세요.');
    }
  };

  const handleApplySampleBg = (preset: 'cybergrid' | 'sunset' | 'pixel_forest') => {
    const url = generateSampleWallpaper(preset);
    setBgRgb565Url(url);
    setUiBackground(`sample_bg_${preset}`, url);
    setUploadStatus(`샘플 배경화면(${preset}) 적용 완료!`);
  };

  const handleButtonPhotoUpload = async (
    key: ButtonKey,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const processed = await processImageFile(file, 96, 96);
      const imageId = await uploadToServerIfAvailable(file, 'button');
      setButtonImage(key, imageId, processed.dataUrl);
      setUploadStatus(`버튼 ${key} 사진 매핑 완료! 배선도와 런처 미리보기에 즉시 반영되었습니다.`);
    } catch {
      setUploadStatus(`버튼 ${key} 이미지 처리 실패`);
    }
  };

  const activeButtons = useMemo(() => getActiveButtonKeys(config), [config]);

  const handleFillAllSampleButtons = () => {
    for (const key of activeButtons) {
      const url = generateSampleButtonPhoto(key);
      setButtonImage(key, `sample_btn_${key.toLowerCase()}`, url);
    }
    setUploadStatus(`${activeButtons.length}개 필수 버튼에 샘플 하드웨어 캡 사진을 모두 매핑했습니다! 배선도 탭에서도 확인해보세요.`);
  };

  const handleClearAllButtons = () => {
    for (const key of activeButtons) {
      setButtonImage(key, null, null);
    }
    setUploadStatus('모든 버튼 사진을 초기화했습니다.');
  };

  const generatedAssetsCode = useMemo(() => generateUiAssetsHeader(config), [config]);
  const generatedTargetCode = useMemo(() => generateTargetConfigHeader(config), [config]);
  const mappedCount = activeButtons.filter((k) => Boolean(config.buttons[k].previewUrl)).length;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Live Launcher Preview (Sticky on large screens) */}
        <div className="xl:col-span-6 xl:sticky xl:top-20 space-y-4">
          <div className="rounded-2xl border border-[#2a2d36] bg-[#181a20] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-100">
                  메인화면 UI 실시간 미리보기
                </h2>
                <p className="text-xs text-slate-400">
                  에뮬레이터 탭을 클릭해보세요. 배경화면과 매핑된 버튼 사진이 실시간 합성됩니다.
                </p>
              </div>
              <button
                onClick={() => setShowCodePreview((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-slate-700 transition"
              >
                <Code2 className="h-3.5 w-3.5" />
                {showCodePreview ? '미리보기만 보기' : 'C 헤더 확인'}
              </button>
            </div>

            <LauncherPreview
              bgOverrideUrl={
                config.ui.rgb565Preview && bgRgb565Url
                  ? bgRgb565Url
                  : config.ui.backgroundPreviewUrl
              }
            />

            {/* Preview Display Toggles */}
            <div className="flex flex-wrap items-center justify-center gap-4 pt-1 text-xs text-slate-300">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(config.ui.crtScanlines)}
                  onChange={(e) => setUiCrtScanlines(e.target.checked)}
                  className="rounded border-slate-600 bg-slate-800 text-zinc-300 focus:ring-zinc-500"
                />
                CRT 스캔라인 효과
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(config.ui.rgb565Preview)}
                  onChange={(e) => setUiRgb565Preview(e.target.checked)}
                  className="rounded border-slate-600 bg-slate-800 text-zinc-300 focus:ring-zinc-500"
                />
                RGB565 (16-bit LCD) 색상 시뮬레이션
              </label>
            </div>

            {uploadStatus && (
              <div className="rounded-xl border border-zinc-500/40 bg-[#1e222b] px-3 py-2 text-xs text-zinc-200">
                {uploadStatus}
              </div>
            )}
          </div>

          {/* Optional C Header Asset Code Preview */}
          {showCodePreview && (
            <div className="rounded-2xl border border-[#2a2d36] bg-slate-950 p-4 space-y-3">
              <div className="text-xs font-bold text-zinc-200 font-mono">
                config/ui_assets.h (자동 생성 미리보기)
              </div>
              <pre className="max-h-56 overflow-auto rounded-lg bg-slate-900 p-3 text-[11px] font-mono text-slate-300 leading-relaxed">
                {generatedAssetsCode}
              </pre>
              <div className="text-xs font-bold text-emerald-300 font-mono">
                config/target_config.h
              </div>
              <pre className="max-h-48 overflow-auto rounded-lg bg-slate-900 p-3 text-[11px] font-mono text-slate-300 leading-relaxed">
                {generatedTargetCode}
              </pre>
            </div>
          )}
        </div>

        {/* Right: Background & Theme + Button Photo Mapping */}
        <div className="xl:col-span-6 space-y-5">
          {/* Background & Theme Card */}
          <div className="rounded-2xl border border-[#2a2d36] bg-[#181a20] p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
              <Palette className="h-4 w-4 text-zinc-300" />
              배경화면 & 런처 테마 설정
            </div>

            {/* Title input */}
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                메인화면 상단 타이틀
              </label>
              <input
                type="text"
                value={config.ui.title}
                onChange={(e) => setUiTitle(e.target.value)}
                maxLength={28}
                placeholder="예: 나만의 레트로 게임기"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-zinc-400 focus:outline-none"
              />
            </div>

            {/* Background Upload + Samples */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-slate-400">
                  배경화면 이미지 (자동 320×240 크롭/리사이즈)
                </label>
                {config.ui.backgroundPreviewUrl && (
                  <button
                    onClick={() => {
                      setUiBackground(null, null);
                      setBgRgb565Url(null);
                    }}
                    className="inline-flex items-center gap-1 text-xs text-rose-400 hover:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" />
                    배경 제거
                  </button>
                )}
              </div>

              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-700 bg-[#14161b] px-4 py-5 text-xs text-slate-300 hover:border-zinc-400/70 hover:bg-slate-900 transition">
                <Upload className="h-4 w-4 text-zinc-300" />
                <span>PNG / JPG 배경화면 업로드 (클릭하여 선택)</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleBackgroundUpload}
                  className="hidden"
                />
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-slate-500">샘플 배경:</span>
                <button
                  onClick={() => handleApplySampleBg('cybergrid')}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-slate-700"
                >
                  사이버 그리드
                </button>
                <button
                  onClick={() => handleApplySampleBg('sunset')}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] text-amber-200 hover:bg-slate-700"
                >
                  픽셀 선셋
                </button>
                <button
                  onClick={() => handleApplySampleBg('pixel_forest')}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] text-emerald-200 hover:bg-slate-700"
                >
                  레트로 숲
                </button>
              </div>
            </div>

            {/* Theme Presets */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-400">테마 프리셋</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {THEME_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setUiTheme(t.id)}
                    className={`flex items-center gap-2 rounded-xl border p-2.5 text-left transition ${
                      config.ui.theme === t.id
                        ? 'border-zinc-400 bg-[#252933]'
                        : 'border-[#2a2d36] bg-[#14161b] hover:border-slate-700'
                    }`}
                  >
                    <span
                      className="h-5 w-5 rounded-md border border-white/20 shrink-0"
                      style={{ backgroundColor: t.swatch }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-100 truncate">{t.label}</div>
                      <div className="text-[10px] text-slate-400 truncate">{t.desc}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Accent Color */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-xs font-medium text-slate-400">강조 색상 (Accent)</span>
              <div className="flex items-center gap-2">
                {ACCENT_PRESETS.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => setUiAccentColor(hex)}
                    className={`h-6 w-6 rounded-full border-2 transition ${
                      config.ui.accent_color.toUpperCase() === hex
                        ? 'border-white scale-110'
                        : 'border-transparent opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: hex }}
                    title={hex}
                  />
                ))}
                <input
                  type="color"
                  value={config.ui.accent_color}
                  onChange={(e) => setUiAccentColor(e.target.value)}
                  className="h-7 w-9 cursor-pointer rounded border border-slate-700 bg-slate-950 p-0.5"
                />
              </div>
            </div>
          </div>

          {/* Button Photo Mapping Card */}
          <div className="rounded-2xl border border-[#2a2d36] bg-[#181a20] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
                  <ImageIcon className="h-4 w-4 text-zinc-300" />
                  필수 버튼 사진 매핑 ({mappedCount}/{activeButtons.length})
                  {config.joystick.enabled && (
                    <span className="rounded bg-[#252933] px-1.5 py-0.5 text-[10px] font-medium text-zinc-300">
                      방향키: 조이스틱 사용 중
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  실제 조립할 버튼 사진이나 아이콘을 올리면 <strong>배선도 썸네일</strong>과{' '}
                  <strong>메인화면 가이드</strong>에 동시 반영됩니다.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={handleFillAllSampleButtons}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#232b27] border border-emerald-800/70 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-[#2a342f] transition"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  샘플 버튼 채우기
                </button>
                {mappedCount > 0 && (
                  <button
                    onClick={handleClearAllButtons}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-700"
                  >
                    전체 해제
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {activeButtons.map((key) => {
                const btn = config.buttons[key];
                return (
                  <div
                    key={key}
                    className="flex flex-col justify-between rounded-xl border border-[#2a2d36] bg-[#14161b] p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-zinc-200">{key}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono text-slate-300">
                        GPIO {btn.gpio}
                      </span>
                    </div>

                    {/* Photo Drop/Preview Box */}
                    <div className="flex items-center gap-2.5">
                      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full border-2 border-slate-700 bg-slate-900 flex items-center justify-center">
                        {btn.previewUrl ? (
                          <img
                            src={btn.previewUrl}
                            alt={key}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Sparkles className="h-4 w-4 text-slate-600" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <input
                          type="text"
                          value={btn.label}
                          onChange={(e) => setButtonLabel(key, e.target.value)}
                          maxLength={10}
                          placeholder="표시 이름"
                          className="w-full rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100 focus:border-zinc-400 focus:outline-none"
                        />
                        <div className="flex items-center gap-1">
                          <label className="flex-1 cursor-pointer rounded-md bg-slate-800 hover:bg-slate-700 px-2 py-1 text-center text-[10px] font-semibold text-slate-200 transition">
                            사진 선택
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={(e) => handleButtonPhotoUpload(key, e)}
                              className="hidden"
                            />
                          </label>
                          {btn.previewUrl && (
                            <button
                              onClick={() => setButtonImage(key, null, null)}
                              className="rounded-md bg-rose-950/60 p-1 text-rose-400 hover:bg-rose-900/60"
                              title="사진 제거"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
