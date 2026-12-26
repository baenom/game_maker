import React, { useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FileCode2,
  FolderOpen,
  GitBranch,
  HardDrive,
  KeyRound,
  Loader2,
  Play,
  RotateCcw,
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
import {
  buildWorkflowInputs,
  dispatchGithubBuild,
  fetchGithubRunDetails,
  fetchReleaseAssets,
  findGithubRunByBuildId,
  toBase64Utf8,
} from '../../utils/githubActions';

export const BuildPanelWorkspace: React.FC = () => {
  const {
    config,
    buildJob,
    githubSettings,
    setProjectName,
    toggleEmulator,
    autoFixConflicts,
    updateGithubSettings,
    setBuildJob,
    appendBuildLog,
    resetBuildJob,
  } = useBuilderStore();

  const [buildMode, setBuildMode] = useState<'github' | 'local'>('github');
  const [baudRate, setBaudRate] = useState<number>(460800);
  const [flashOffset, setFlashOffset] = useState<string>('0x0');
  const [flashing, setFlashing] = useState(false);
  const [flashProgress, setFlashProgress] = useState(0);
  const [flashLogs, setFlashLogs] = useState<string[]>([]);
  const [loadedBinName, setLoadedBinName] = useState<string | null>(null);
  const [showJsonModal, setShowJsonModal] = useState(false);
  const [copiedB64, setCopiedB64] = useState(false);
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

  const webSerialSupported = typeof navigator !== 'undefined' && 'serial' in navigator;
  const ghReady = Boolean(githubSettings.repo.trim() && githubSettings.token.trim());

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  const createLocalMockBinary = (): Uint8Array => {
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

  const runLocalPackageBuild = async () => {
    pollingAbortRef.current = true;
    resetBuildJob();
    const jobId = `local-${Date.now().toString(36)}`;
    setBuildJob({
      jobId,
      mode: 'local',
      status: 'building',
      step: '브라우저에서 헤더 및 패키지 생성 중...',
      progress: 25,
      startedAt: Date.now(),
      logs: [`[LOCAL] 브라우저 단독 코드 생성 시작 (${jobId})`],
    });

    await sleep(300);
    appendBuildLog(`[GEN] config/target_config.h 생성 완료 (${config.display.type}${config.joystick.enabled ? ' + 조이스틱' : ''})`);
    appendBuildLog(`[GEN] config/ui_assets.h 생성 완료`);
    appendBuildLog(`[GEN] sdkconfig.defaults 생성 완료 (코어: ${config.emulators.join(', ')})`);
    setBuildJob({ step: '로컬 프리뷰 .bin 패키징 중...', progress: 75 });

    await sleep(300);
    const bytes = createLocalMockBinary();
    builtBinaryRef.current = bytes;
    const fileName = `${config.project_name}-${config.display.type.toLowerCase()}-preview.bin`;
    setLoadedBinName(fileName);
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/octet-stream' });
    const blobUrl = URL.createObjectURL(blob);

    appendBuildLog(`[DONE] 생성 완료! 실제 ESP32 컴파일 .bin을 원하시면 'GitHub Actions 원격 빌드' 모드를 사용하세요.`);
    setBuildJob({
      status: 'done',
      step: '로컬 헤더 & 프리뷰 패키지 생성 완료',
      progress: 100,
      mockBinBlobUrl: blobUrl,
      finishedAt: Date.now(),
    });
  };

  const runGithubActionsBuild = async () => {
    if (!ghReady) {
      setBuildJob({
        status: 'failed',
        step: 'GitHub 설정 필요',
        errorMessage:
          'GitHub 저장소(owner/repo)와 Fine-grained PAT(Actions: Read and write 권한)를 먼저 입력해주세요.',
      });
      return;
    }

    pollingAbortRef.current = false;
    resetBuildJob();
    const buildId = `rg-${Date.now().toString(36)}`;

    setBuildJob({
      jobId: buildId,
      mode: 'github',
      status: 'queued',
      step: '설정 & UI 에셋 인코딩 중...',
      progress: 8,
      startedAt: Date.now(),
      logs: [`[GH] GitHub Actions 서버리스 빌드 준비 (Build ID: ${buildId})`],
    });

    try {
      const { inputs, assetsIncluded, assetsBytes } = await buildWorkflowInputs(config, buildId);
      appendBuildLog(
        assetsIncluded
          ? `[GH] 커스텀 이미지 에셋 포함됨 (${(assetsBytes / 1024).toFixed(1)} KB)`
          : '[GH] 기본 UI 에셋 모드로 전송'
      );
      appendBuildLog(
        `[GH] workflow_dispatch 요청 전송 → ${githubSettings.repo} (${githubSettings.branch})`
      );

      await dispatchGithubBuild(githubSettings, inputs);
      setBuildJob({
        status: 'queued',
        step: 'GitHub Actions 러너 배정 대기 중...',
        progress: 15,
      });
      appendBuildLog('[OK] 워크플로우 트리거 성공! 실행 ID를 추적합니다...');

      // Wait and locate the exact workflow run matched by buildId in run-name
      let matchedRun: { id: number; html_url: string } | null = null;
      for (let i = 0; i < 20; i++) {
        if (pollingAbortRef.current) return;
        await sleep(2500);
        const found = await findGithubRunByBuildId(githubSettings, buildId);
        if (found) {
          matchedRun = { id: found.id, html_url: found.html_url };
          setBuildJob({ runUrl: found.html_url });
          appendBuildLog(`[RUN] 워크플로우 실행 감지 (#${found.id})`);
          break;
        }
      }

      if (!matchedRun) {
        throw new Error(
          '워크플로우는 시작되었으나 실행 목록 조회가 지연되고 있습니다. GitHub Actions 탭에서 직접 확인해주세요.'
        );
      }

      // Poll run steps until completion (up to ~15 minutes)
      for (let poll = 0; poll < 180; poll++) {
        if (pollingAbortRef.current) return;
        const details = await fetchGithubRunDetails(githubSettings, matchedRun.id);

        const totalSteps = Math.max(details.steps.length, 6);
        const doneSteps = details.steps.filter((s) => s.status === 'completed').length;
        const runningStep = details.steps.find((s) => s.status === 'in_progress');
        const computedPct =
          details.status === 'completed'
            ? 100
            : Math.min(95, Math.max(20, Math.round((doneSteps / totalSteps) * 90) + 10));

        setBuildJob({
          status: details.status === 'completed' ? (details.conclusion === 'success' ? 'done' : 'failed') : 'building',
          step:
            details.status === 'completed'
              ? details.conclusion === 'success'
                ? 'GitHub Actions 펌웨어 빌드 완료!'
                : `빌드 실패 (${details.conclusion || 'error'})`
              : runningStep
              ? `실행 중: ${runningStep.name}`
              : 'ESP-IDF 빌드 진행 중...',
          progress: computedPct,
          githubSteps: details.steps,
          runUrl: details.htmlUrl,
        });

        if (details.status === 'completed') {
          if (details.conclusion === 'success') {
            appendBuildLog('[DONE] GitHub Actions ESP-IDF 빌드 성공! 릴리스 .bin 링크 조회 중...');
            const rel = await fetchReleaseAssets(githubSettings, buildId);
            setBuildJob({
              status: 'done',
              progress: 100,
              releaseUrl: rel?.releaseHtmlUrl ?? details.htmlUrl,
              downloadUrl: rel?.binDownloadUrl ?? null,
              sourcesUrl: rel?.sourcesDownloadUrl ?? null,
              finishedAt: Date.now(),
            });
            appendBuildLog(
              rel?.binDownloadUrl
                ? '[OK] .bin 다운로드 준비 완료! 아래에서 받아 Web Serial 플래셔에 불러오세요.'
                : '[OK] Actions 페이지의 Artifacts에서 .bin 파일을 다운로드할 수 있습니다.'
            );
          } else {
            setBuildJob({
              status: 'failed',
              errorMessage: `GitHub Actions 빌드가 '${details.conclusion}' 상태로 종료되었습니다. Actions 실행 로그 링크에서 상세 원인을 확인하세요.`,
              finishedAt: Date.now(),
            });
          }
          break;
        }

        await sleep(5000);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '알 수 없는 오류';
      appendBuildLog(`[ERR] ${msg}`);
      setBuildJob({
        status: 'failed',
        step: 'GitHub Actions 요청 실패',
        errorMessage: msg,
        finishedAt: Date.now(),
      });
    }
  };

  const handleStartBuild = () => {
    if (!validation.isValid) return;
    if (buildMode === 'github') {
      void runGithubActionsBuild();
    } else {
      void runLocalPackageBuild();
    }
  };

  const handleCopyManualConfigB64 = async () => {
    const b64 = toBase64Utf8(JSON.stringify(toBackendConfigPayload(config)));
    await navigator.clipboard.writeText(b64);
    setCopiedB64(true);
    setTimeout(() => setCopiedB64(false), 2000);
  };

  const handleLoadLocalBinFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    builtBinaryRef.current = new Uint8Array(buf);
    setLoadedBinName(`${file.name} (${(file.size / 1024).toFixed(1)} KB)`);
    setFlashLogs([`[READY] 로컬 펌웨어 파일 로드됨: ${file.name} (${file.size.toLocaleString()} bytes)`]);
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
    if (!webSerialSupported) return;
    if (!builtBinaryRef.current) {
      setFlashLogs([
        '[ERR] 플래싱할 .bin 파일이 아직 준비되지 않았습니다. GitHub Actions에서 받은 .bin 파일을 선택하거나 로컬 프리뷰를 생성하세요.',
      ]);
      return;
    }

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
        '[TIP] USB 데이터 케이블 여부, CP2102/CH340 드라이버, BOOT 버튼 누름 상태를 확인하세요.',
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

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Project, GitHub Actions Config, Emulator Core Selection, Validation */}
        <div className="xl:col-span-6 space-y-5">
          {/* Project Name & Build Mode */}
          <div className="rounded-xl border border-[#2a2d36] bg-[#181a20] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-zinc-100">
                <Cpu className="h-4 w-4 text-zinc-300" />
                서버리스 펌웨어 빌드 설정
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-[#303440] bg-[#14161b] px-2.5 py-0.5 text-[11px] font-medium text-zinc-300">
                <GitBranch className="h-3 w-3" />
                백엔드 서버 없음 · GitHub Actions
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
                  빌드 방식
                </label>
                <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#303440] bg-[#14161b] p-1 text-xs">
                  <button
                    onClick={() => setBuildMode('github')}
                    className={`rounded-md py-1.5 font-semibold transition ${
                      buildMode === 'github'
                        ? 'bg-[#2a2e38] text-zinc-100'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    GitHub Actions
                  </button>
                  <button
                    onClick={() => setBuildMode('local')}
                    className={`rounded-md py-1.5 font-semibold transition ${
                      buildMode === 'local'
                        ? 'bg-[#2a2e38] text-zinc-100'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    로컬 헤더 생성
                  </button>
                </div>
              </div>
            </div>

            {/* GitHub Actions Connection Settings */}
            {buildMode === 'github' && (
              <div className="rounded-lg border border-[#2c303b] bg-[#14161b] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-zinc-200 flex items-center gap-1.5">
                    <KeyRound className="h-3.5 w-3.5 text-zinc-400" />
                    GitHub 저장소 연결 (브라우저 localStorage에만 저장)
                  </span>
                  <button
                    onClick={handleCopyManualConfigB64}
                    className="inline-flex items-center gap-1 rounded border border-[#343844] bg-[#1e2129] px-2 py-1 text-[10px] font-semibold text-zinc-300 hover:bg-[#272b36]"
                    title="토큰 없이 GitHub 웹에서 직접 Run workflow 할 때 붙여넣을 config_b64 복사"
                  >
                    {copiedB64 ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    {copiedB64 ? '복사됨' : '수동 실행용 config_b64 복사'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] text-zinc-400 mb-1">
                      저장소 (owner/repo)
                    </label>
                    <input
                      type="text"
                      value={githubSettings.repo}
                      onChange={(e) => updateGithubSettings({ repo: e.target.value })}
                      placeholder="예: myid/esp32-retro-builder"
                      className="w-full rounded-md border border-[#323642] bg-[#181a20] px-2.5 py-1.5 text-xs font-mono text-zinc-100 focus:border-zinc-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-400 mb-1">브랜치</label>
                    <input
                      type="text"
                      value={githubSettings.branch}
                      onChange={(e) => updateGithubSettings({ branch: e.target.value })}
                      placeholder="main"
                      className="w-full rounded-md border border-[#323642] bg-[#181a20] px-2.5 py-1.5 text-xs font-mono text-zinc-100 focus:border-zinc-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] text-zinc-400 mb-1">
                    GitHub Fine-grained PAT (필요 권한: <span className="text-zinc-200">Actions: Read and write</span>, <span className="text-zinc-200">Contents: Read</span>)
                  </label>
                  <input
                    type="password"
                    value={githubSettings.token}
                    onChange={(e) => updateGithubSettings({ token: e.target.value })}
                    placeholder="github_pat_..."
                    className="w-full rounded-md border border-[#323642] bg-[#181a20] px-2.5 py-1.5 text-xs font-mono text-zinc-100 focus:border-zinc-400 focus:outline-none"
                  />
                </div>
              </div>
            )}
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

            {/* Flash Partition Gauge */}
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

        {/* Right: GitHub Actions Build Runner, Live Step Tracker, Download, Web Serial Flashing */}
        <div className="xl:col-span-6 space-y-5">
          {/* Build Runner Card */}
          <div className="rounded-xl border border-[#2a2d36] bg-[#181a20] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-zinc-100">
                  {buildMode === 'github'
                    ? 'GitHub Actions 원격 ESP-IDF 빌드'
                    : '브라우저 즉시 헤더 & 패키지 생성'}
                </h3>
                <p className="text-xs text-zinc-400">
                  {buildMode === 'github'
                    ? '무료 GitHub Actions 러너에서 실제 ESP-IDF Docker 컴파일 후 .bin을 배포합니다.'
                    : '서버 없이 target_config.h, ui_assets.h, sdkconfig.defaults를 즉시 생성합니다.'}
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
                    title="빌드 상태 초기화"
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
                      {buildMode === 'github' ? 'GitHub Actions 빌드 시작' : '헤더 패키지 생성'}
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

            {/* Live GitHub Actions Steps */}
            {buildJob.githubSteps.length > 0 && (
              <div className="rounded-lg border border-[#2a2d36] bg-[#14161b] p-3 space-y-1.5">
                <div className="text-[11px] font-semibold text-zinc-400">
                  GitHub Actions 실시간 단계
                </div>
                <div className="space-y-1">
                  {buildJob.githubSteps.map((s) => (
                    <div
                      key={s.number}
                      className="flex items-center justify-between text-[11px] text-zinc-300"
                    >
                      <span className="truncate">{s.name}</span>
                      <span
                        className={`font-mono text-[10px] shrink-0 ml-2 ${
                          s.conclusion === 'success'
                            ? 'text-emerald-400'
                            : s.conclusion === 'failure'
                            ? 'text-rose-400'
                            : s.status === 'in_progress'
                            ? 'text-amber-300'
                            : 'text-zinc-500'
                        }`}
                      >
                        {s.conclusion || s.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Error Box */}
            {buildJob.errorMessage && (
              <div className="rounded-lg border border-rose-800/70 bg-[#29171a] p-3.5 text-xs text-rose-200 flex items-start gap-2">
                <XCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-rose-300">오류 안내</div>
                  <p className="mt-0.5 leading-relaxed">{buildJob.errorMessage}</p>
                </div>
              </div>
            )}

            {/* Build Console Log */}
            <div className="rounded-lg border border-[#2a2d36] bg-[#14161b] p-3.5">
              <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <Terminal className="h-3.5 w-3.5 text-zinc-400" />
                  빌드 출력 로그
                </span>
                {buildJob.runUrl && (
                  <a
                    href={buildJob.runUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-zinc-200 hover:text-white underline underline-offset-2"
                  >
                    Actions 로그 열기
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
              <div className="h-40 overflow-y-auto font-mono text-[11px] leading-relaxed text-zinc-300 space-y-1">
                {buildJob.logs.length === 0 ? (
                  <div className="text-zinc-600">
                    &gt; GitHub 저장소와 토큰을 입력하고 빌드를 시작하거나, 로컬 헤더를 바로 다운로드하세요.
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

            {/* Download Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {(buildJob.downloadUrl || buildJob.mockBinBlobUrl) && (
                <a
                  href={buildJob.downloadUrl || buildJob.mockBinBlobUrl || '#'}
                  target={buildJob.downloadUrl ? '_blank' : undefined}
                  rel={buildJob.downloadUrl ? 'noreferrer' : undefined}
                  download={
                    buildJob.mockBinBlobUrl
                      ? `${config.project_name}-${config.display.type.toLowerCase()}-preview.bin`
                      : undefined
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1d2e26] border border-emerald-800/70 px-3.5 py-2 text-xs font-bold text-emerald-300 hover:bg-[#24382f] transition"
                >
                  <Download className="h-4 w-4" />
                  {buildJob.downloadUrl ? '완성 펌웨어 (.bin) 다운로드' : '로컬 프리뷰 (.bin)'}
                </a>
              )}

              {buildJob.releaseUrl && (
                <a
                  href={buildJob.releaseUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#343844] bg-[#22252d] px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-[#2b2f3a]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  GitHub 릴리스 열기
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
                {webSerialSupported ? 'Web Serial 지원 브라우저' : 'Chrome / Edge 필요'}
              </span>
            </div>

            {/* Load downloaded .bin from GitHub Actions */}
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-dashed border-[#3a3f4c] bg-[#14161b] px-3.5 py-3 text-xs hover:border-zinc-400 transition">
              <div className="flex items-center gap-2 min-w-0">
                <FolderOpen className="h-4 w-4 text-zinc-400 shrink-0" />
                <span className="truncate text-zinc-200">
                  {loadedBinName
                    ? `선택된 파일: ${loadedBinName}`
                    : 'GitHub Actions에서 내려받은 .bin 파일 불러오기 (클릭)'}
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
