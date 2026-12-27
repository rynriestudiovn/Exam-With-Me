import type { Announcement } from '../types';

const TEAM_TOKEN_KEY = 'ewm-team-token';

export function getTeamToken(): string {
  try {
    return sessionStorage.getItem(TEAM_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setTeamToken(token: string): void {
  try {
    if (token) sessionStorage.setItem(TEAM_TOKEN_KEY, token);
    else sessionStorage.removeItem(TEAM_TOKEN_KEY);
  } catch {
    // ignore
  }
}

async function requestJson<T>(url: string, init?: RequestInit, token?: string): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(init?.headers as Record<string, string> | undefined) };
  if (token) headers['x-team-token'] = token;
  const response = await fetch(url, { ...init, headers });
  const data = (await response.json().catch(() => null)) as (T & { ok?: boolean; error?: string }) | null;
  if (!response.ok || !data || data.ok === false) {
    throw new Error(data?.error || `Lỗi máy chủ (${response.status}).`);
  }
  return data;
}

export async function listAnnouncements(all = false): Promise<Announcement[]> {
  const token = getTeamToken();
  const url = `/api/announcements${all ? '?all=1' : ''}`;
  const data = await requestJson<{ announcements: Announcement[] }>(url, { method: 'GET' }, token);
  return data.announcements || [];
}

export async function saveAnnouncement(
  announcement: Partial<Announcement>,
  id?: string
): Promise<Announcement> {
  const token = getTeamToken();
  const data = await requestJson<{ announcement: Announcement }>(
    id ? `/api/announcements/${encodeURIComponent(id)}` : '/api/announcements',
    { method: id ? 'PUT' : 'POST', body: JSON.stringify(announcement) },
    token
  );
  return data.announcement;
}

export async function deleteAnnouncement(id: string): Promise<void> {
  await requestJson(`/api/announcements/${encodeURIComponent(id)}`, { method: 'DELETE' }, getTeamToken());
}

export async function teamStatus(): Promise<{ needsSetup: boolean; hasEnvToken: boolean; totpEnabled: boolean }> {
  const data = await requestJson<{ needsSetup: boolean; hasEnvToken: boolean; totpEnabled: boolean }>('/api/team/status', { method: 'GET' });
  return {
    needsSetup: Boolean(data.needsSetup),
    hasEnvToken: Boolean(data.hasEnvToken),
    totpEnabled: Boolean(data.totpEnabled),
  };
}

export async function setupTeamToken(token: string): Promise<void> {
  await requestJson('/api/team/setup', { method: 'POST', body: JSON.stringify({ token }) });
}

/** Đăng nhập App Dashboard bằng mật khẩu đội ngũ (máy chủ kiểm tra + giới hạn số lần sai). */
export async function loginWithTeamPassword(token: string): Promise<void> {
  await requestJson('/api/team/login', { method: 'POST', body: JSON.stringify({ token }) });
}

/** Đăng nhập App Dashboard bằng mã xác thực (TOTP) hoặc mã khôi phục; trả về mã phiên 12 giờ. */
export async function loginWithTeamCode(code: string): Promise<{ token: string; expiresAt: number }> {
  const data = await requestJson<{ token: string; expiresAt: number }>('/api/team/totp', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
  return { token: String(data.token || ''), expiresAt: Number(data.expiresAt) || 0 };
}

export async function logoutTeamSession(): Promise<void> {
  const token = getTeamToken();
  if (!token) return;
  try {
    await requestJson('/api/team/logout', { method: 'POST', body: '{}' }, token);
  } catch {
    // Bỏ qua lỗi mạng khi đăng xuất.
  }
}

export async function verifyTeamToken(token: string): Promise<boolean> {
  try {
    await requestJson('/api/team/session', { method: 'GET' }, token);
    return true;
  } catch {
    return false;
  }
}

/* ---------- Link preview helpers ---------- */

export interface VideoEmbed {
  provider: 'youtube' | 'tiktok';
  id: string;
  thumbnail: string;
  url: string;
}

export function parseVideoLink(url: string): VideoEmbed | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be' || host.endsWith('youtube.com')) {
      let id = '';
      if (host === 'youtu.be') id = parsed.pathname.slice(1).split('/')[0];
      else if (parsed.pathname.startsWith('/shorts/') || parsed.pathname.startsWith('/embed/')) id = parsed.pathname.split('/')[2] || '';
      else id = parsed.searchParams.get('v') || '';
      if (/^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
        return {
          provider: 'youtube',
          id,
          thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
          url,
        };
      }
    }
    if (host.endsWith('tiktok.com')) {
      const match = /\/video\/(\d+)/.exec(parsed.pathname);
      const id = match ? match[1] : '';
      if (id) {
        return {
          provider: 'tiktok',
          id,
          // TikTok không có ảnh thumbnail công khai ổn định; dùng ảnh động từ oEmbed nếu có, nếu không sẽ hiện logo.
          thumbnail: '',
          url,
        };
      }
    }
  } catch {
    return null;
  }
  return null;
}

/** Logo/ favicon cho link thường. */
export function linkLogo(url: string): string {
  try {
    const host = new URL(url).hostname;
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`;
  } catch {
    return '';
  }
}

export function linkHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export async function fetchTikTokThumbnail(url: string): Promise<string> {
  try {
    const endpoint = `https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`;
    const res = await fetch(endpoint);
    if (!res.ok) return '';
    const data = (await res.json()) as { thumbnail_url?: string };
    return String(data.thumbnail_url || '');
  } catch {
    return '';
  }
}

/** Nén ảnh người dùng tải lên thành data URL JPEG/PNG nhẹ hơn để lưu D1. */
export async function compressImageFile(file: File, maxSide = 1200, quality = 0.82): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không đọc được ảnh.'));
    reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Ảnh không hợp lệ.'));
    img.src = dataUrl;
  });
  if (/^data:image\/(gif|svg\+xml)/i.test(dataUrl) || dataUrl.length < 60_000) return dataUrl;
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const w = Math.max(1, Math.round(image.width * scale));
  const h = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.drawImage(image, 0, 0, w, h);
  let out = canvas.toDataURL('image/jpeg', quality);
  let q = quality;
  while (out.length > 900_000 && q > 0.4) {
    q -= 0.12;
    out = canvas.toDataURL('image/jpeg', q);
  }
  return out.length < dataUrl.length ? out : dataUrl;
}
