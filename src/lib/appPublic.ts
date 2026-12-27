import { COMMUNITY_SERVER_URL } from './community';

export interface PublicRelease {
  id: string;
  version: string;
  channel: string;
  title: string;
  notes: string;
  downloadUrl: string;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicEvent {
  id: string;
  title: string;
  description: string;
  date: string;
  endDate?: string;
  location?: string;
  type: string;
  link?: string;
  published?: boolean;
}

export interface PublicConfig {
  googleWebClientId: string;
  googleDesktopClientId: string;
  turnstileSiteKey: string;
  turnstileConfigured: boolean;
  captchaProvider: 'auto' | 'local' | 'turnstile';
  latestRelease: PublicRelease | null;
}

const EMPTY_CONFIG: PublicConfig = {
  googleWebClientId: '',
  googleDesktopClientId: '',
  turnstileSiteKey: '',
  turnstileConfigured: false,
  captchaProvider: 'auto',
  latestRelease: null,
};

function baseUrl(): string {
  try {
    if (window.desktop) return COMMUNITY_SERVER_URL;
    if (window.location.protocol === 'file:') return COMMUNITY_SERVER_URL;
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0') {
      // Dev server (Vite) chuyển tiếp /api sang máy chủ; nếu không có proxy thì gọi bản web chính thức.
      return '';
    }
    return '';
  } catch {
    return COMMUNITY_SERVER_URL;
  }
}

/** Gọi API công khai (không cần đăng nhập). Trả về null nếu lỗi mạng/API. */
async function publicRequest<T>(path: string, init?: RequestInit, timeoutMs = 9000): Promise<T | null> {
  const url = `${baseUrl()}${path}`;
  const method = init?.method || 'GET';
  const headers: Record<string, string> = {
    ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
    ...((init?.headers as Record<string, string> | undefined) || {}),
  };
  const body = init?.body === undefined || init?.body === null ? undefined : String(init.body);
  try {
    if (window.desktop?.communityRequest) {
      const res = await window.desktop.communityRequest({ url, method, headers, body, timeoutMs });
      if (!res || res.error || !(res.contentType || '').includes('application/json')) return null;
      const data = JSON.parse(res.text) as T & { ok?: boolean };
      if (!res.ok || data?.ok === false) return null;
      return data;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { ...init, method, headers, body, signal: controller.signal });
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return null;
      const data = (await response.json().catch(() => null)) as (T & { ok?: boolean }) | null;
      if (!response.ok || !data || data.ok === false) return null;
      return data;
    } finally {
      window.clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

let cachedConfig: { value: PublicConfig; at: number } | null = null;
let configPromise: Promise<PublicConfig> | null = null;

/** Cấu hình công khai do App Dashboard quản lý: Google Client ID, Turnstile, bản phát hành mới nhất. */
export async function getPublicConfig(force = false): Promise<PublicConfig> {
  if (!force && cachedConfig && Date.now() - cachedConfig.at < 5 * 60 * 1000) return cachedConfig.value;
  if (!force && configPromise) return configPromise;
  configPromise = (async () => {
    const data = await publicRequest<Partial<PublicConfig>>('/api/public-config');
    const value: PublicConfig = {
      ...EMPTY_CONFIG,
      ...(data || {}),
      latestRelease: data?.latestRelease || null,
    };
    cachedConfig = { value, at: Date.now() };
    return value;
  })().finally(() => {
    configPromise = null;
  });
  return configPromise;
}

export async function listPublicEvents(): Promise<PublicEvent[]> {
  const data = await publicRequest<{ events: PublicEvent[] }>('/api/events');
  return Array.isArray(data?.events) ? data!.events : [];
}

export async function submitBugReport(input: {
  title: string;
  description: string;
  category: string;
  severity: string;
  page: string;
  platform: string;
  appVersion: string;
  reporterRef: string;
}): Promise<{ ok: boolean; error?: string }> {
  const data = await publicRequest<{ id?: string }>('/api/bug-reports', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  if (data) return { ok: true };
  return { ok: false, error: 'Không gửi được báo lỗi. Hãy kiểm tra mạng rồi thử lại.' };
}

/* ---------- Theo dõi hoạt động ẩn danh (không gửi email, tên hay mã tài khoản) ---------- */

const SALT_KEY = 'ewm-telemetry-salt-v1';

function safeLocal(key: string): string {
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function getTelemetrySalt(): string {
  let salt = safeLocal(SALT_KEY);
  if (!salt) {
    salt = `s_${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`;
    try {
      localStorage.setItem(SALT_KEY, salt);
    } catch {
      // ignore
    }
  }
  return salt;
}

function fnv64(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/** Mã theo dõi ẩn danh, không thể đảo ngược thành email/tên/mã tài khoản. */
export function accountTelemetryId(accountId: string, provider: string): string {
  return `act_${fnv64(`${getTelemetrySalt()}:${provider}:${accountId}`)}`;
}

export function accountReporterRef(accountId: string, provider: string): string {
  return `#${accountTelemetryId(accountId, provider).slice(-6).toUpperCase()}`;
}

let runtimeInfoPromise: Promise<{ version: string; platform: string }> | null = null;

function getRuntimeInfo(): Promise<{ version: string; platform: string }> {
  if (!window.desktop?.getInfo) return Promise.resolve({ version: '', platform: 'web' });
  if (!runtimeInfoPromise) {
    runtimeInfoPromise = window.desktop
      .getInfo()
      .then((info) => ({ version: String(info?.version || ''), platform: String(info?.platform || 'desktop') }))
      .catch(() => ({ version: '', platform: 'desktop' }));
  }
  return runtimeInfoPromise;
}

let activityChain: Promise<void> = Promise.resolve();

/** Gửi nhịp hoạt động ẩn danh (xếp hàng tuần tự để không trùng dữ liệu). Không bao giờ chặn giao diện và không ném lỗi. */
export function trackActivity(input: {
  accountId: string;
  provider: string;
  event?: 'session' | 'page' | 'action';
  page?: string;
}): void {
  if (!input.accountId) return;
  const id = accountTelemetryId(input.accountId, input.provider);
  const base = {
    id,
    provider: input.provider,
    platform: window.desktop ? 'desktop' : 'web',
    event: input.event || 'session',
    page: input.page || '',
  };
  activityChain = activityChain
    .then(async () => {
      try {
        const info = await getRuntimeInfo();
        await publicRequest('/api/telemetry/activity', {
          method: 'POST',
          body: JSON.stringify({ ...base, appVersion: info.version }),
        });
      } catch {
        // Bỏ qua: theo dõi không được làm phiền người dùng.
      }
    })
    .catch(() => undefined);
}

/** Ghi nhận kết quả CAPTCHA nội bộ (Turnstile đã được máy chủ tự ghi). */
export function trackLocalCaptcha(success: boolean): void {
  void publicRequest('/api/captcha/local', {
    method: 'POST',
    body: JSON.stringify({ success }),
  });
}

/* ---------- Đồng bộ thời gian thực với App Dashboard ---------- */

export interface AppBroadcast {
  id: string;
  message: string;
  level: 'info' | 'success' | 'warning';
  active: boolean;
  updatedAt: number;
}

/**
 * Gửi nhịp hiện diện (ẩn danh) và nhận thông báo trực tiếp từ App Dashboard.
 * Gọi định kỳ khi ứng dụng đang mở. Không bao giờ ném lỗi.
 */
export async function syncApp(input: {
  accountId: string;
  provider: string;
  page?: string;
}): Promise<{ now: number; broadcast: AppBroadcast | null } | null> {
  if (!input.accountId) return null;
  try {
    const info = await getRuntimeInfo();
    const data = await publicRequest<{ now?: number; broadcast?: AppBroadcast | null }>('/api/app/sync', {
      method: 'POST',
      body: JSON.stringify({
        id: accountTelemetryId(input.accountId, input.provider),
        provider: input.provider,
        platform: window.desktop ? 'desktop' : 'web',
        appVersion: info.version,
        page: input.page || '',
      }),
    });
    if (!data) return null;
    return { now: Number(data.now) || Date.now(), broadcast: data.broadcast || null };
  } catch {
    return null;
  }
}
