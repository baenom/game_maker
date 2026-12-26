import { BuilderConfig, GithubStepInfo } from '../types/builder';
import { getActiveButtonKeys, toBackendConfigPayload } from './gpioRules';

export interface GithubRepoSettings {
  repo: string; // e.g. "username/esp32-retro-builder"
  branch: string; // e.g. "main"
  workflowFile: string; // default "build-firmware.yml"
  token: string; // Fine-grained PAT (Actions: Read and write)
}

const STORAGE_KEY = 'esp32_retro_github_settings_v1';

export function loadGithubSettings(): GithubRepoSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        repo: parsed.repo || '',
        branch: parsed.branch || 'main',
        workflowFile: parsed.workflowFile || 'build-firmware.yml',
        token: parsed.token || '',
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    repo: '',
    branch: 'main',
    workflowFile: 'build-firmware.yml',
    token: '',
  };
}

export function saveGithubSettings(settings: GithubRepoSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function toBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Downscales custom background / button images to compact JPEG/PNG payloads
 * so they fit comfortably under GitHub workflow_dispatch input limits (~60KB).
 */
async function shrinkDataUrl(
  dataUrl: string,
  width: number,
  height: number,
  mime: 'image/jpeg' | 'image/png',
  quality = 0.72
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas unavailable'));
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL(mime, quality));
    };
    img.onerror = reject;
    img.src = dataUrl;
  });
}

export async function buildWorkflowInputs(
  config: BuilderConfig,
  buildId: string
): Promise<{
  inputs: Record<string, string>;
  assetsIncluded: boolean;
  assetsBytes: number;
}> {
  const payloadJson = JSON.stringify(toBackendConfigPayload(config));
  const configB64 = toBase64Utf8(payloadJson);

  const assetsObj: { background?: string; buttons?: Record<string, string> } = {};
  if (config.ui.backgroundPreviewUrl) {
    try {
      assetsObj.background = await shrinkDataUrl(
        config.ui.backgroundPreviewUrl,
        160,
        120,
        'image/jpeg',
        0.65
      );
    } catch {
      // skip if failed
    }
  }

  const activeBtns = getActiveButtonKeys(config);
  const btnMap: Record<string, string> = {};
  for (const key of activeBtns) {
    const url = config.buttons[key].previewUrl;
    if (url) {
      try {
        btnMap[key] = await shrinkDataUrl(url, 32, 32, 'image/jpeg', 0.7);
      } catch {
        // skip
      }
    }
  }
  if (Object.keys(btnMap).length > 0) {
    assetsObj.buttons = btnMap;
  }

  let assetsB64 = '';
  let assetsIncluded = false;
  if (assetsObj.background || assetsObj.buttons) {
    const candidate = toBase64Utf8(JSON.stringify(assetsObj));
    if (candidate.length <= 55000) {
      assetsB64 = candidate;
      assetsIncluded = true;
    }
  }

  return {
    inputs: {
      build_id: buildId,
      display_type: config.display.type,
      project_name: config.project_name,
      config_b64: configB64,
      assets_b64: assetsB64,
    },
    assetsIncluded,
    assetsBytes: assetsB64.length,
  };
}

function ghHeaders(token: string) {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token.trim()}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
  };
}

export async function dispatchGithubBuild(
  settings: GithubRepoSettings,
  inputs: Record<string, string>
): Promise<void> {
  const repo = settings.repo.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, '');
  const url = `https://api.github.com/repos/${repo}/actions/workflows/${settings.workflowFile}/dispatches`;
  const res = await fetch(url, {
    method: 'POST',
    headers: ghHeaders(settings.token),
    body: JSON.stringify({
      ref: settings.branch.trim() || 'main',
      inputs,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    let msg = `GitHub API 오류 (${res.status})`;
    if (res.status === 401) msg = 'GitHub 토큰(PAT) 인증에 실패했습니다. 토큰을 다시 확인해주세요.';
    else if (res.status === 403) msg = '토큰에 Actions 쓰기(Actions: Read and write) 권한이 없습니다.';
    else if (res.status === 404)
      msg = `저장소(${repo}) 또는 워크플로우(.github/workflows/${settings.workflowFile})를 찾을 수 없습니다.`;
    else if (text) msg = `${msg}: ${text.slice(0, 160)}`;
    throw new Error(msg);
  }
}

export async function findGithubRunByBuildId(
  settings: GithubRepoSettings,
  buildId: string
): Promise<{ id: number; html_url: string; status: string; conclusion: string | null } | null> {
  const repo = settings.repo.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, '');
  const url = `https://api.github.com/repos/${repo}/actions/workflows/${settings.workflowFile}/runs?per_page=10`;
  const res = await fetch(url, { headers: ghHeaders(settings.token) });
  if (!res.ok) return null;
  const data = await res.json();
  const runs: Array<{
    id: number;
    name?: string;
    display_title?: string;
    html_url: string;
    status: string;
    conclusion: string | null;
  }> = data.workflow_runs || [];

  const matched = runs.find(
    (r) => (r.display_title || r.name || '').includes(buildId)
  );
  return matched || null;
}

export async function fetchGithubRunDetails(
  settings: GithubRepoSettings,
  runId: number
): Promise<{
  status: string;
  conclusion: string | null;
  htmlUrl: string;
  steps: GithubStepInfo[];
}> {
  const repo = settings.repo.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, '');
  const [runRes, jobsRes] = await Promise.all([
    fetch(`https://api.github.com/repos/${repo}/actions/runs/${runId}`, {
      headers: ghHeaders(settings.token),
    }),
    fetch(`https://api.github.com/repos/${repo}/actions/runs/${runId}/jobs`, {
      headers: ghHeaders(settings.token),
    }),
  ]);

  if (!runRes.ok) {
    throw new Error(`실행 상태 조회 실패 (${runRes.status})`);
  }
  const runData = await runRes.json();
  const jobsData = jobsRes.ok ? await jobsRes.json() : { jobs: [] };
  const firstJob = (jobsData.jobs || [])[0];
  const steps: GithubStepInfo[] = (firstJob?.steps || []).map(
    (s: { name: string; status: string; conclusion: string | null; number: number }) => ({
      name: s.name,
      status: s.status,
      conclusion: s.conclusion,
      number: s.number,
    })
  );

  return {
    status: runData.status,
    conclusion: runData.conclusion,
    htmlUrl: runData.html_url,
    steps,
  };
}

export async function fetchReleaseAssets(
  settings: GithubRepoSettings,
  buildId: string
): Promise<{
  releaseHtmlUrl: string;
  binDownloadUrl: string | null;
  sourcesDownloadUrl: string | null;
} | null> {
  const repo = settings.repo.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, '');
  const url = `https://api.github.com/repos/${repo}/releases/tags/build-${buildId}`;
  const res = await fetch(url, { headers: ghHeaders(settings.token) });
  if (!res.ok) return null;
  const data = await res.json();
  const assets: Array<{ name: string; browser_download_url: string }> = data.assets || [];
  const binAsset = assets.find((a) => a.name.endsWith('.bin'));
  const zipAsset = assets.find((a) => a.name.endsWith('.zip'));
  return {
    releaseHtmlUrl: data.html_url,
    binDownloadUrl: binAsset?.browser_download_url ?? null,
    sourcesDownloadUrl: zipAsset?.browser_download_url ?? null,
  };
}
