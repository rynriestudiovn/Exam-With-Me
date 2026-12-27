import { COMMUNITY_SERVER_URL } from './community';

interface ApiResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

async function publicApi<T>(path: string, init?: RequestInit, timeoutMs = 20000): Promise<ApiResult<T>> {
  const method = init?.method || 'GET';
  const headers: Record<string, string> = {
    ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
    ...((init?.headers as Record<string, string> | undefined) || {}),
  };
  const body = init?.body === undefined || init?.body === null ? undefined : String(init.body);
  const base = window.desktop ? COMMUNITY_SERVER_URL : '';
  const url = `${base}${path}`;

  if (window.desktop?.communityRequest) {
    try {
      const res = await window.desktop.communityRequest({ url, method, headers, body, timeoutMs });
      if (!res || res.error) return { ok: false, error: res?.error || 'Không kết nối được máy chủ.' };
      let data: (T & { ok?: boolean; error?: string }) | null = null;
      try {
        data = JSON.parse(res.text) as T & { ok?: boolean; error?: string };
      } catch {
        data = null;
      }
      if (!data) return { ok: false, error: `Máy chủ trả về dữ liệu không hợp lệ (${res.status}).` };
      if (!res.ok || data.ok === false) return { ok: false, data, error: data.error || `Lỗi máy chủ (${res.status}).` };
      return { ok: true, data };
    } catch (error) {
      return { ok: false, error: String((error as Error).message || error) };
    }
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...init, method, headers, body, signal: controller.signal });
    const data = (await response.json().catch(() => null)) as (T & { ok?: boolean; error?: string }) | null;
    if (!data) return { ok: false, error: `Máy chủ trả về dữ liệu không hợp lệ (${response.status}).` };
    if (!response.ok || data.ok === false) return { ok: false, data, error: data.error || `Lỗi máy chủ (${response.status}).` };
    return { ok: true, data };
  } catch (error) {
    const aborted = (error as Error)?.name === 'AbortError';
    return { ok: false, error: aborted ? 'Máy chủ phản hồi quá lâu. Hãy thử lại.' : 'Không kết nối được máy chủ. Hãy kiểm tra mạng.' };
  } finally {
    window.clearTimeout(timer);
  }
}

export interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
  site?: string;
}

export async function searchWeb(query: string): Promise<WebSearchResult[]> {
  const res = await publicApi<{ results: WebSearchResult[] }>(`/api/web/search?q=${encodeURIComponent(query)}`);
  if (!res.ok || !res.data) throw new Error(res.error || 'Không tìm kiếm được.');
  return Array.isArray(res.data.results) ? res.data.results : [];
}

export interface WebReadResult {
  url: string;
  title: string;
  siteName: string;
  description?: string;
  text: string;
}

export async function readWebPage(url: string): Promise<WebReadResult> {
  const res = await publicApi<WebReadResult>(`/api/web/read?url=${encodeURIComponent(url)}`, undefined, 25000);
  if (!res.ok || !res.data) throw new Error(res.error || 'Không đọc được trang web.');
  return res.data;
}

export interface YouTubeSearchItem {
  videoId: string;
  title: string;
  channel: string;
  duration?: string;
  thumbnail?: string;
  url?: string;
}

export async function searchYouTube(query: string): Promise<YouTubeSearchItem[]> {
  const res = await publicApi<{ results: YouTubeSearchItem[] }>(`/api/youtube/search?q=${encodeURIComponent(query)}`, undefined, 25000);
  if (!res.ok || !res.data) throw new Error(res.error || 'Không tìm kiếm được YouTube.');
  return Array.isArray(res.data.results) ? res.data.results : [];
}

export async function verifyTurnstileToken(token: string): Promise<{ ok: boolean; configured: boolean; error?: string }> {
  const res = await publicApi<{ configured?: boolean }>('/api/captcha/verify', {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
  if (res.ok) return { ok: true, configured: true };
  const data = (res.data || {}) as { configured?: boolean };
  return { ok: false, configured: data.configured !== false, error: res.error || 'Xác thực CAPTCHA thất bại.' };
}
