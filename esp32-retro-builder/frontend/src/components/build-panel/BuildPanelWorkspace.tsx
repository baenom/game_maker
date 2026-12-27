import React, { useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  FileCode2,
  FolderOpen,
  HardDrive,
  Loader2,
  Play,
  RotateCcw,
  Server,
  Sparkles,
  Terminal,
  Usb,
  XCircle,
} from 'lucide-react';
import { ESPLoader, Transport } from 'esptool-js';
import { useBuilderStore } from '../../store/useBuilderStore';
import {
  BASE_FIRMWARE_KB,
  EMULATOR_CATALOG,
  getActiveButtonKeys,
  toBackendConfigPayload,
  validateBuilderConfig,
} from '../../utils/gpioRules';
import {
  generateSdkConfigDefaults,
  generateTargetConfigHeader,
  generateUiAssetsHeader,
} from '../../utils/codePreview';
import { generateWokwiDiagramJson } from '../../utils/wokwiDiagram';

export const BuildPanelWorkspace: React.FC = () => {
  const {
    config,
    buildJob,
    backendAvailable,
    dockerAvailable,
    setProjectName,
    setWokwiCompat,
    toggleEmulator,
    autoFixConflicts,
    setBuildJob,
    appendBuildLog,
    resetBuildJob,
  } = useBuilderStore();

  const [preferLocal, setPreferLocal] = useState(false);
  const [baudRate, setBaudRate] = useState<number>(460800);
  const [flashOffset, setFlashOffset] = useState<string>('0x0');
  const [flashing, setFlashing] = useState(false);
  const [flashProgress, setFlashProgress] = useState(0);
  const [flashLogs, setFlashLogs] = useState<string[]>([]);
  const [loadedBinName, setLoadedBinName] = useState<string | null>(null);
  const [showJsonModal, setShowJsonModal] = useState(false);
  const [copiedWokwi, setCopiedWokwi] = useState(false);
  const builtBinaryRef = useRef<Uint8Array | null>(null);
  const pollingAbortRef = useRef(false);

  const validation = useMemo(() => validateBuilderConfig(config), [config]);
  const activeButtons = useMemo(() => getActiveButtonKeys(config), [config]);

  const flashStats = useMemo(() => {
    const coreKB = EMULATOR_CATALOG.filter((e) => config.emulators.includes(e.id)).reduce(
      (acc, cur) => acc + cur.flashKB,
      0
    );
    const bgKB = config.ui.backgroundPreviewUrl || config.ui.background_image_id ? 150 : 0;
    const btnImgKB =
      activeButtons.filter((k) => Boolean(config.buttons[k].previewUrl || config.buttons[k].image_id))
        .length * 4;
    const totalKB = BASE_FIRMWARE_KB + coreKB + bgKB + btnImgKB;
    const maxKB = 3840;
    const pct = Math.min(100, Math.round((totalKB / maxKB) * 100));
    return { totalKB, maxKB, pct, overflow: totalKB > maxKB };
  }, [config, activeButtons]);

  const useServer = Boolean(backendAvailable) && !preferLocal;
  const webSerialSupported = typeof navigator !== 'undefined' && 'serial' in navigator;

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  const createLocalPreviewBinary = (): Uint8Array => {
    const payload = JSON.stringify(toBackendConfigPayload(config), null, 2);
    const headerC = generateTargetConfigHeader(config);
    const marker = `ESP32-RETRO-GO-LOCAL-PREVIEW\n${payload}\n---HEADER---\n${headerC}\n`;
    const enc = new TextEncoder().encode(marker);
    const size = Math.max(4096, Math.ceil(enc.length / 4096) * 4096);
    const buf = new Uint8Array(size);
    buf[0] = 0xe9;
    buf.set(enc, 16);
    return buf;
  };

  const runLocalPreviewBuild = async () => {
    pollingAbortRef.current = true;
    resetBuildJob();
    const jobId = `local-${Date.now().toString(36)}`;
    setBuildJob({
      jobId,
      mode: 'local',
      status: 'building',
      step: '로컬 헤더 & 프리뷰 생성 중...',
      progress: 35,
      startedAt: Date.now(),
      logs: [`[LOCAL] 브라우저 단독 코드 생성 (${jobId})`],
    });

    await sleep(300);
    appendBuildLog(`[GEN] config/target_config.h 생성 완료`);
    appendBuildLog(`[GEN] config/ui_assets.h 생성 완료`);
    const bytes = createLocalPreviewBinary();
    builtBinaryRef.current = bytes;
    const fname = `${config.project_name}-${config.display.type.toLowerCase()}-preview.bin`;
    setLoadedBinName(fname);
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/octet-stream' });
    const blobUrl = URL.createObjectURL(blob);

    appendBuildLog('[DONE] 로컬 프리뷰 생성 완료 (실제 컴파일은 Ubuntu 서버 모드에서 진행됩니다)');
    setBuildJob({
      status: 'done',
      step: '로컬 프리뷰 생성 완료',
      progress: 100,
      mockBinBlobUrl: blobUrl,
      finishedAt: Date.now(),
    });
  };

  const runUbuntuServerBuild = async () => {
    pollingAbortRef.current = false;
    resetBuildJob();
    const payload = toBackendConfigPayload(config);

    setBuildJob({
      mode: 'server',
      status: 'queued',
      step: '우분투 서버 검증 요청 중...',
      progress: 8,
      startedAt: Date.now(),
      logs: ['[API] POST /api/validate 호출 중...'],
    });

    try {
      const valRes = await fetch('/api/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!valRes.ok) throw new Error(`검증 API 오류 (${valRes.status})`);
      const valData = await valRes.json();
      if (!valData.is_valid) {
        const msg = valData.errors?.[0]?.message || '설정 검증 실패';
        setBuildJob({
          status: 'failed',
          step: '검증 실패',
          errorMessage: msg,
          logs: [...useBuilderStore.getState().buildJob.logs, `[ERR] ${msg}`],
        });
        return;
      }

      appendBuildLog('[API] 검증 통과! 우분투 빌드 큐에 작업 등록 중...');
      const buildRes = await fetch('/api/build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!buildRes.ok) throw new Error(`빌드 등록 실패 (${buildRes.status})`);
      const { job_id } = await buildRes.json();

      setBuildJob({
        jobId: job_id,
        status: 'queued',
        step: '우분투 ESP-IDF 워커 대기 중...',
        progress: 15,
      });

      // Poll up to 15 minutes for first-time full ESP-IDF build
      for (let i = 0; i < 600; i++) {
        if (pollingAbortRef.current) return;
        await sleep(1500);
        const pollRes = await fetch(`/api/build/${job_id}`);
        if (!pollRes.ok) throw new Error('빌드 상태 조회 실패');
        const data = await pollRes.json();

        setBuildJob({
          status: data.status,
          step: data.step || data.status,
          progress: data.progress ?? 50,
          logs: data.logs ?? [],
          errorMessage: data.friendly_error || null,
          downloadUrl: data.status === 'done' ? `/api/download/${job_id}` : null,
          sourcesUrl: data.status === 'done' ? `/api/download/${job_id}/sources` : null,
          finishedAt: data.status === 'done' || data.status === 'failed' ? Date.now() : null,
        });

        if (data.status === 'done') {
          const binRes = await fetch(`/api/download/${job_id}`);
          if (binRes.ok) {
            const arr = await binRes.arrayBuffer();
            builtBinaryRef.current = new Uint8Array(arr);
            setLoadedBinName(
              `${config.project_name}-${config.display.type.toLowerCase()}.bin (${(arr.byteLength / 1024).toFixed(1)} KB)`
            );
          }
          break;
        }
        if (data.status === 'failed') break;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '알 수 없는 서버 오류';
      appendBuildLog(`[ERR] ${msg}`);
      setBuildJob({
        status: 'failed',
        step: '서버 빌드 요청 실패',
        errorMessage: msg,
        finishedAt: Date.now(),
      });
    }
  };

  const handleStartBuild = () => {
    if (!validation.isValid) return;
    if (useServer) {
      void runUbuntuServerBuild();
    } else {
      void runLocalPreviewBuild();
    }
  };

  const handleLoadLocalBinFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    builtBinaryRef.current = new Uint8Array(buf);
    setLoadedBinName(`${file.name} (${(file.size / 1024).toFixed(1)} KB)`);
    setFlashLogs([`[READY] 로컬 펌웨어 로드됨: ${file.name} (${file.size.toLocaleString()} bytes)`]);
  };

  const handleCopyWokwiDiagram = async () => {
    const json = generateWokwiDiagramJson(config);
    await navigator.clipboard.writeText(json);
    setCopiedWokwi(true);
    setTimeout(() => setCopiedWokwi(false), 2000);
  };

  const handleDownloadGeneratedHeader = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleWebSerialFlash = async () => {
    if (!webSerialSupported || !builtBinaryRef.current) return;
    setFlashing(true);
    setFlashProgress(0);
    setFlashLogs(['[USB] 시리얼 포트 선택 창을 여는 중...']);

    let transport: Transport | null = null;
    try {
      const serialApi = (navigator as unknown as { serial: { requestPort: () => Promise<unknown> } }).serial;
      const port = await serialApi.requestPort();
      transport = new Transport(port as never, true);

      const terminal = {
        clean: () => setFlashLogs([]),
        writeLine: (line: string) => setFlashLogs((prev) => [...prev.slice(-40), line]),
        write: (chunk: string) =>
          setFlashLogs((prev) => {
            if (prev.length === 0) return [chunk];
            const copy = [...prev];
            copy[copy.length - 1] += chunk;
            return copy;
          }),
      };

      const loader = new ESPLoader({
        transport,
        baudrate: baudRate,
        romBaudrate: 115200,
        terminal,
      });

      setFlashLogs((prev) => [
        ...prev,
        '[USB] ESP32 칩 연결 중... (연결이 지연되면 보드의 BOOT 버튼을 길게 눌러주세요)',
      ]);
      await loader.main();

      const bytes = builtBinaryRef.current;
      let binaryStr = '';
      for (let i = 0; i < bytes.length; i++) {
        binaryStr += String.fromCharCode(bytes[i]);
      }

      const address = parseInt(flashOffset, 16) || 0;
      setFlashLogs((prev) => [
        ...prev,
        `[FLASH] ${bytes.length.toLocaleString()} bytes → 0x${address.toString(16)} 기록 시작...`,
      ]);

      await loader.writeFlash({
        fileArray: [{ data: binaryStr, address }],
        flashSize: 'keep',
        flashMode: 'keep',
        flashFreq: 'keep',
        eraseAll: false,
        compress: true,
        reportProgress: (_fileIndex: number, written: number, total: number) => {
          setFlashProgress(Math.round((written / Math.max(total, 1)) * 100));
        },
      });

      await loader.hardReset();
      setFlashProgress(100);
      setFlashLogs((prev) => [...prev, '[DONE] 펌웨어 플래싱 및 ESP32 리셋 완료!']);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setFlashLogs((prev) => [
        ...prev,
        `[ERR] 플래싱 중단: ${msg}`,
        '[TIP] USB 데이터 케이블, CP2102/CH340 드라이버, BOOT 버튼 상태를 확인하세요.',
      ]);
    } finally {
      if (transport) {
        try {
          await transport.disconnect();
        } catch {
          // ignore
        }
      }
      setFlashing(false);
    }
  };

  const binaryDownloadUrl = buildJob.downloadUrl || buildJob.mockBinBlobUrl;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Project, Emulator Core Selection, Validation */}
        <div className="xl:col-span-6 space-y-5">
          <div className="rounded-xl border border-[#2a2d36] bg-[#181a20] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-zinc-100">
                <Cpu className="h-4 w-4 text-zinc-300" />
                우분투 통합 서버 빌드 설정 (:8090)
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-[11px] font-medium ${
                  backendAvailable
                    ? 'border-emerald-800/70 bg-[#17231e] text-emerald-300'
                    : 'border-amber-800/70 bg-[#231d16] text-amber-300'
                }`}
              >
                <Server className="h-3 w-3" />
                {backendAvailable
                  ? dockerAvailable
                    ? 'ESP-IDF Docker 준비됨'
                    : 'FastAPI 온라인 (시뮬레이션)'
                  : '서버 미연결 (로컬 모드)'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  프로젝트 이름 (영문/숫자/하이픈)
                </label>
                <input
                  type="text"
                  value={config.project_name}
                  onChange={(e) =>
                    setProjectName(e.target.value.replace(/[^a-zA-Z0-9-_]/g, '').slice(0, 32))
                  }
                  className="w-full rounded-lg border border-[#323642] bg-[#14161b] px-3 py-2 text-sm font-mono text-zinc-100 focus:border-zinc-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  실행 모드
                </label>
                <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#303440] bg-[#14161b] p-1 text-xs">
                  <button
                    onClick={() => setPreferLocal(false)}
                    disabled={!backendAvailable}
                    className={`rounded-md py-1.5 font-semibold transition ${
                      useServer
                        ? 'bg-[#2a2e38] text-zinc-100'
                        : 'text-zinc-500 disabled:opacity-40'
                    }`}
                  >
                    Ubuntu 서버 빌드
                  </button>
                  <button
                    onClick={() => setPreferLocal(true)}
                    className={`rounded-md py-1.5 font-semibold transition ${
                      !useServer
                        ? 'bg-[#2a2e38] text-zinc-100'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    로컬 프리뷰
                  </button>
                </div>
              </div>
            </div>

            {/* Wokwi Simulation Compatibility Mode */}
            <div className="rounded-lg border border-[#2c303b] bg-[#14161b] p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.wokwi_compat}
                    onChange={(e) => setWokwiCompat(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-800"
                  />
                  Wokwi 시뮬레이션 호환 모드 (Non-DMA 폴링 SPI)
                </label>
                <button
                  onClick={handleCopyWokwiDiagram}
                  className="inline-flex items-center gap-1 rounded border border-[#343844] bg-[#20242d] px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-[#2a2f3b] transition"
                  title="현재 핀맵 그대로 Wokwi diagram.json 탭에 붙여넣을 수 있게 복사합니다"
                >
                  {copiedWokwi ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  {copiedWokwi ? 'diagram.json 복사됨!' : 'Wokwi diagram.json 복사'}
                </button>
              </div>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                Wokwi에서 `.bin`을 직접 시뮬레이션할 때 체크하세요 (SPI DMA 인터럽트 대신 안전한 동기 폴링 SPI를 사용해 워치독 재부팅을 방지합니다). 실제 ESP32 보드용 최고 성능 빌드 시에는 해제하세요.
              </p>
            </div>
          </div>

          {/* Emulator Core Selection */}
          <div className="rounded-xl border border-[#2a2d36] bg-[#181a20] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-zinc-100">포함할 에뮬레이터 코어 선택</h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  선택한 코어만 컴파일 플래그와 런처 메뉴에 포함됩니다.
                </p>
              </div>
              <span className="rounded-md bg-[#252933] px-2.5 py-1 text-xs font-bold text-zinc-200">
                {config.emulators.length}개 선택
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {EMULATOR_CATALOG.map((emu) => {
                const active = config.emulators.includes(emu.id);
                return (
                  <button
                    key={emu.id}
                    onClick={() => toggleEmulator(emu.id)}
                    className={`flex items-center justify-between rounded-lg border p-3 text-left transition ${
                      active
                        ? 'border-zinc-400 bg-[#252933]'
                        : 'border-[#2a2d36] bg-[#14161b] hover:border-[#3a3f4c]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-3 w-3 rounded-full shrink-0"
                        style={{ backgroundColor: emu.badgeColor }}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-zinc-100">{emu.name}</div>
                        <div className="text-[10px] text-zinc-400 truncate">{emu.fullName}</div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono text-zinc-400 shrink-0 ml-2">
                      +{emu.flashKB}KB
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="rounded-lg border border-[#2a2d36] bg-[#14161b] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-300">
                  <HardDrive className="h-3.5 w-3.5 text-zinc-400" />
                  예상 플래시 사용량 (ESP32 4MB 기준)
                </span>
                <span
                  className={`font-mono font-bold ${
                    flashStats.overflow ? 'text-rose-400' : 'text-zinc-200'
                  }`}
                >
                  {(flashStats.totalKB / 1024).toFixed(2)} MB / {(flashStats.maxKB / 1024).toFixed(2)} MB ({flashStats.pct}%)
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#242730]">
                <div
                  className={`h-full transition-all duration-300 ${
                    flashStats.overflow
                      ? 'bg-[#c46b74]'
                      : flashStats.pct > 80
                      ? 'bg-[#c29b5b]'
                      : 'bg-[#5c8f73]'
                  }`}
                  style={{ width: `${flashStats.pct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Pre-build Safety Verification */}
          <div className="rounded-xl border border-[#2a2d36] bg-[#181a20] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-100">빌드 전 최종 안전 검증</h3>
              <button
                onClick={() => setShowJsonModal((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-zinc-300 hover:text-white"
              >
                <FileCode2 className="h-3.5 w-3.5" />
                {showJsonModal ? 'JSON 숨기기' : 'BuilderConfig JSON 보기'}
              </button>
            </div>

            {validation.isValid ? (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-800/60 bg-[#17231e] px-3.5 py-2.5 text-xs text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                모든 GPIO 충돌 및 필수 설정 검증을 통과했습니다. 지금 바로 빌드할 수 있습니다!
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between rounded-lg border border-rose-800/70 bg-[#29171a] px-3.5 py-2.5 text-xs text-rose-200">
                  <span className="inline-flex items-center gap-2 font-semibold">
                    <AlertOctagon className="h-4 w-4 text-rose-400 shrink-0" />
                    치명적 오류 {validation.errors.length}건으로 빌드가 차단되었습니다.
                  </span>
                  <button
                    onClick={autoFixConflicts}
                    className="inline-flex items-center gap-1 rounded-md bg-rose-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-600"
                  >
                    <Sparkles className="h-3 w-3" />
                    자동 해결
                  </button>
                </div>
                {validation.errors.map((e) => (
                  <div key={e.id} className="text-xs text-rose-300 pl-2">
                    • {e.title}: {e.message}
                  </div>
                ))}
              </div>
            )}

            {validation.warnings.length > 0 && (
              <div className="rounded-lg border border-amber-700/50 bg-[#211c16] px-3.5 py-2.5 text-xs text-amber-200 space-y-1">
                <div className="font-semibold flex items-center gap-1.5 text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  참고 경고 ({validation.warnings.length}건 — 빌드는 가능합니다)
                </div>
                {validation.warnings.map((w) => (
                  <div key={w.id} className="text-[11px] text-amber-200/80 pl-1">
                    • {w.title}
                  </div>
                ))}
              </div>
            )}

            {showJsonModal && (
              <pre className="max-h-64 overflow-auto rounded-lg border border-[#2a2d36] bg-[#14161b] p-3 text-[11px] font-mono text-zinc-200">
                {JSON.stringify(toBackendConfigPayload(config), null, 2)}
              </pre>
            )}
          </div>
        </div>

        {/* Right: Ubuntu Build Runner, Logs, Download, Web Serial Flashing */}
        <div className="xl:col-span-6 space-y-5">
          <div className="rounded-xl border border-[#2a2d36] bg-[#181a20] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-zinc-100">펌웨어 재빌드 파이프라인</h3>
                <p className="text-xs text-zinc-400">
                  우분투 서버의 ESP-IDF Docker + ccache 워커에서 `.bin`을 직접 컴파일합니다.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {buildJob.status !== 'idle' && (
                  <button
                    onClick={() => {
                      pollingAbortRef.current = true;
                      resetBuildJob();
                    }}
                    className="rounded-lg border border-[#343844] bg-[#22252d] p-2.5 text-zinc-300 hover:bg-[#2b2f3a]"
                    title="빌드 로그 초기화"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                )}
                <button
                  onClick={handleStartBuild}
                  disabled={!validation.isValid || buildJob.status === 'building' || buildJob.status === 'queued'}
                  className="inline-flex items-center gap-2 rounded-lg bg-zinc-100 px-5 py-2.5 text-sm font-bold text-zinc-950 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  {buildJob.status === 'building' || buildJob.status === 'queued' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      빌드 진행 중...
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 fill-current" />
                      펌웨어 빌드 시작
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-zinc-200">{buildJob.step}</span>
                <span className="font-mono text-zinc-300">{buildJob.progress}%</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#242730]">
                <div
                  className={`h-full transition-all duration-300 ${
                    buildJob.status === 'failed'
                      ? 'bg-[#c46b74]'
                      : buildJob.status === 'done'
                      ? 'bg-[#5c8f73]'
                      : 'bg-zinc-300'
                  }`}
                  style={{ width: `${buildJob.progress}%` }}
                />
              </div>
            </div>

            {buildJob.errorMessage && (
              <div className="rounded-lg border border-rose-800/70 bg-[#29171a] p-3.5 text-xs text-rose-200 flex items-start gap-2">
                <XCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-rose-300">초보자 친화 에러 분석</div>
                  <p className="mt-0.5 leading-relaxed">{buildJob.errorMessage}</p>
                </div>
              </div>
            )}

            <div className="rounded-lg border border-[#2a2d36] bg-[#14161b] p-3.5">
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-zinc-400">
                <Terminal className="h-3.5 w-3.5 text-zinc-400" />
                서버 빌드 출력 로그
              </div>
              <div className="h-48 overflow-y-auto font-mono text-[11px] leading-relaxed text-zinc-300 space-y-1">
                {buildJob.logs.length === 0 ? (
                  <div className="text-zinc-600">
                    &gt; '펌웨어 빌드 시작'을 누르면 우분투 서버에서 retro-go 빌드가 시작됩니다...
                  </div>
                ) : (
                  buildJob.logs.map((line, i) => (
                    <div
                      key={i}
                      className={
                        line.includes('[ERR]')
                          ? 'text-rose-400'
                          : line.includes('[DONE]') || line.includes('[OK]')
                          ? 'text-emerald-400'
                          : 'text-zinc-300'
                      }
                    >
                      {line}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {binaryDownloadUrl && (
                <a
                  href={binaryDownloadUrl}
                  download={`${config.project_name}-${config.display.type.toLowerCase()}.bin`}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1d2e26] border border-emerald-800/70 px-3.5 py-2 text-xs font-bold text-emerald-300 hover:bg-[#24382f] transition"
                >
                  <Download className="h-4 w-4" />
                  통합 펌웨어 (.bin) 다운로드
                </a>
              )}

              {buildJob.sourcesUrl && (
                <a
                  href={buildJob.sourcesUrl}
                  download={`${config.project_name}-generated-sources.zip`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#343844] bg-[#22252d] px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-[#2b2f3a]"
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  생성 소스 (.zip)
                </a>
              )}

              <button
                onClick={() =>
                  handleDownloadGeneratedHeader(
                    'target_config.h',
                    generateTargetConfigHeader(config)
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#323642] bg-[#1f222a] px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-[#282c36]"
              >
                target_config.h
              </button>
              <button
                onClick={() =>
                  handleDownloadGeneratedHeader('ui_assets.h', generateUiAssetsHeader(config))
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#323642] bg-[#1f222a] px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-[#282c36]"
              >
                ui_assets.h
              </button>
              <button
                onClick={() =>
                  handleDownloadGeneratedHeader(
                    'sdkconfig.defaults',
                    generateSdkConfigDefaults(config)
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#323642] bg-[#1f222a] px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-[#282c36]"
              >
                sdkconfig.defaults
              </button>
            </div>
          </div>

          {/* Web Serial USB Flasher */}
          <div className="rounded-xl border border-[#2a2d36] bg-[#181a20] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-zinc-100">
                <Usb className="h-4 w-4 text-zinc-300" />
                브라우저 직접 플래싱 (Web Serial · esptool-js)
              </div>
              <span className="rounded-md bg-[#232730] px-2.5 py-0.5 text-[10px] font-semibold text-zinc-300">
                {webSerialSupported ? 'Web Serial 지원 브라우저' : 'Chrome / Edge + HTTPS 필요'}
              </span>
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-dashed border-[#3a3f4c] bg-[#14161b] px-3.5 py-2.5 text-xs hover:border-zinc-400 transition">
              <div className="flex items-center gap-2 min-w-0">
                <FolderOpen className="h-4 w-4 text-zinc-400 shrink-0" />
                <span className="truncate text-zinc-200">
                  {loadedBinName
                    ? `준비된 펌웨어: ${loadedBinName}`
                    : '빌드 완료 시 자동 로드됨 (또는 로컬 .bin 직접 선택)'}
                </span>
              </div>
              <span className="rounded bg-[#252933] px-2 py-1 text-[10px] font-semibold text-zinc-200 shrink-0">
                .bin 선택
              </span>
              <input
                type="file"
                accept=".bin,application/octet-stream"
                onChange={handleLoadLocalBinFile}
                className="hidden"
              />
            </label>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-zinc-400 mb-1">전송 속도 (Baud Rate)</label>
                <select
                  value={baudRate}
                  onChange={(e) => setBaudRate(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#323642] bg-[#14161b] px-2.5 py-1.5 font-mono text-zinc-100"
                >
                  <option value={115200}>115200 (안정)</option>
                  <option value={460800}>460800 (권장)</option>
                  <option value={921600}>921600 (고속)</option>
                </select>
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">플래시 시작 주소</label>
                <select
                  value={flashOffset}
                  onChange={(e) => setFlashOffset(e.target.value)}
                  className="w-full rounded-lg border border-[#323642] bg-[#14161b] px-2.5 py-1.5 font-mono text-zinc-100"
                >
                  <option value="0x0">0x0 (통합 merged .bin)</option>
                  <option value="0x10000">0x10000 (App 파티션)</option>
                </select>
              </div>
            </div>

            <button
              onClick={handleWebSerialFlash}
              disabled={!webSerialSupported || flashing || !loadedBinName}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#3a3f4c] bg-[#242832] py-2.5 text-sm font-bold text-zinc-100 hover:bg-[#2d323e] disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              {flashing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  ESP32 플래싱 중... ({flashProgress}%)
                </>
              ) : (
                <>
                  <Usb className="h-4 w-4" />
                  USB 연결 후 ESP32에 바로 굽기
                </>
              )}
            </button>

            {flashProgress > 0 && (
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#242730]">
                <div
                  className="h-full bg-zinc-300 transition-all"
                  style={{ width: `${flashProgress}%` }}
                />
              </div>
            )}

            {flashLogs.length > 0 && (
              <div className="max-h-32 overflow-y-auto rounded-lg border border-[#2a2d36] bg-[#14161b] p-3 font-mono text-[11px] text-zinc-300 space-y-0.5">
                {flashLogs.map((l, idx) => (
                  <div key={idx}>{l}</div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
