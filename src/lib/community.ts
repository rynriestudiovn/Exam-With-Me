import type {
  CommunityExamDetail,
  CommunityExamSummary,
  LeaderboardEntry,
} from '../types';

const CLIENT_KEY = 'ewm-community-client-id';

/** Máy chủ web đã triển khai (Worker + D1), dùng khi chạy app desktop hoặc dev local. */
export const COMMUNITY_SERVER_URL = 'https://exam-with-me-rynrie-studio-qmtetn.freebuff.site';

function communityBase(): string {
  try {
    const protocol = window.location.protocol;
    if (window.desktop) return COMMUNITY_SERVER_URL;
    if (protocol === 'file:') return COMMUNITY_SERVER_URL;
    // Trình duyệt dùng cùng origin (bản web đã triển khai; dev local đi qua proxy Vite).
    return '';
  } catch {
    return COMMUNITY_SERVER_URL;
  }
}

function apiUrl(path: string): string {
  const base = communityBase();
  return base ? `${base}${path}` : path;
}

export function getClientId(): string {
  try {
    let id = localStorage.getItem(CLIENT_KEY);
    if (!id) {
      id = `client_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
      localStorage.setItem(CLIENT_KEY, id);
    }
    return id;
  } catch {
    return 'client_anonymous';
  }
}

interface ApiResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  unavailable?: boolean;
  status?: number;
}

function parseApiResponse<T>(status: number, ok: boolean, rawText: string): ApiResult<T> {
  let data: (T & { ok?: boolean; error?: string }) | null = null;
  try {
    data = JSON.parse(rawText) as T & { ok?: boolean; error?: string };
  } catch {
    data = null;
  }
  if (!data) return { ok: false, error: `Máy chủ trả về dữ liệu không hợp lệ (${status}).`, status };
  if (!ok || data.ok === false) {
    return { ok: false, data, error: data.error || `Lỗi máy chủ (${status}).`, status };
  }
  return { ok: true, data, status };
}

async function api<T>(path: string, init?: RequestInit, timeoutMs = 15000): Promise<ApiResult<T>> {
  const url = apiUrl(path);
  const method = init?.method || 'GET';
  const headers: Record<string, string> = {
    ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
    ...((init?.headers as Record<string, string> | undefined) || {}),
  };
  const body = init?.body === undefined || init?.body === null ? undefined : String(init.body);

  // Ứng dụng desktop gọi qua tiến trình chính để không bị CORS khi chạy từ file://.
  if (window.desktop?.communityRequest) {
    try {
      const res = await window.desktop.communityRequest({ url, method, headers, body, timeoutMs });
      if (!res || res.error) {
        return {
          ok: false,
          error: res?.error || `Không kết nối được kho đề cộng đồng. Hãy kiểm tra mạng rồi thử lại (${COMMUNITY_SERVER_URL}).`,
        };
      }
      if (!(res.contentType || '').includes('application/json')) {
        return {
          ok: false,
          unavailable: true,
          error: `Kho đề cộng đồng chưa kết nối được. Hãy kiểm tra mạng hoặc thử lại sau (${COMMUNITY_SERVER_URL}).`,
        };
      }
      return parseApiResponse<T>(res.status, res.ok, res.text);
    } catch (error) {
      return { ok: false, error: `Không kết nối được kho đề cộng đồng: ${String((error as Error).message || error)}` };
    }
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers,
    });
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      // Không có Worker (ví dụ đang chạy dev server Vite).
      return {
        ok: false,
        unavailable: true,
        error: `Kho đề cộng đồng chưa kết nối được. Hãy kiểm tra mạng hoặc thử lại sau (${COMMUNITY_SERVER_URL}).`,
      };
    }
    return parseApiResponse<T>(response.status, response.ok, await response.text());
  } catch (error) {
    const aborted = (error as Error)?.name === 'AbortError';
    return {
      ok: false,
      error: aborted
        ? 'Máy chủ kho đề cộng đồng phản hồi quá lâu.'
        : `Không kết nối được kho đề cộng đồng. Hãy kiểm tra mạng rồi thử lại (${COMMUNITY_SERVER_URL}).`,
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export function listCommunityExams(search = ''): Promise<ApiResult<{ exams: CommunityExamSummary[] }>> {
  const query = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
  return api(`/api/community${query}`);
}

export function getCommunityExam(id: string): Promise<ApiResult<{ exam: CommunityExamDetail }>> {
  return api(`/api/community/${encodeURIComponent(id)}`);
}

export function shareCommunityExam(payload: {
  exam: unknown;
  author: string;
  maxAttempts: number | null;
  leaderboard: boolean;
  leaderboardMetric: 'score' | 'time' | 'accuracy';
}): Promise<ApiResult<{ exam: CommunityExamSummary }>> {
  return api('/api/community', { method: 'POST', body: JSON.stringify(payload) });
}

export function getCommunityLeaderboard(
  id: string,
  metric: 'score' | 'time' | 'accuracy'
): Promise<ApiResult<{ leaderboard: LeaderboardEntry[]; metric: string }>> {
  return api(`/api/community/${encodeURIComponent(id)}/results?metric=${encodeURIComponent(metric)}`);
}

export function getCommunityAttempts(
  id: string
): Promise<ApiResult<{ used: number; maxAttempts: number | null; remaining: number | null }>> {
  return api(`/api/community/${encodeURIComponent(id)}/attempts?clientId=${encodeURIComponent(getClientId())}`);
}

export function submitCommunityResult(
  id: string,
  payload: {
    candidateName: string;
    score: number;
    maxScore: number;
    timeSpentSec: number;
  }
): Promise<ApiResult<{ entry: LeaderboardEntry; used: number; maxAttempts: number | null }>> {
  return api(
    `/api/community/${encodeURIComponent(id)}/results`,
    {
      method: 'POST',
      body: JSON.stringify({ ...payload, clientId: getClientId() }),
    },
    6000
  );
}

export function createPhotoSession(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `ph_${Date.now().toString(36)}_${rand}`;
}

export async function pollPhoto(sessionId: string): Promise<string | null> {
  const url = apiUrl(`/api/photo/${encodeURIComponent(sessionId)}`);
  if (window.desktop?.communityRequest) {
    try {
      const res = await window.desktop.communityRequest({ url, method: 'GET', timeoutMs: 8000 });
      if (!res || res.error || !(res.contentType || '').includes('application/json')) return null;
      const data = JSON.parse(res.text) as { ok?: boolean; dataUrl?: string };
      return res.ok && data?.ok && data.dataUrl ? data.dataUrl : null;
    } catch {
      return null;
    }
  }
  try {
    const response = await fetch(url);
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return null;
    const data = (await response.json().catch(() => null)) as { ok?: boolean; dataUrl?: string } | null;
    if (response.ok && data?.ok && data.dataUrl) return data.dataUrl;
    return null;
  } catch {
    return null;
  }
}

export function photoPageUrl(sessionId: string): string {
  let base = communityBase();
  if (!base) {
    const host = window.location.hostname;
    base = host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0' ? COMMUNITY_SERVER_URL : window.location.origin;
  }
  return `${base}/photo?session=${encodeURIComponent(sessionId)}`;
}
