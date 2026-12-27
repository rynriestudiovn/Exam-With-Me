import { COMMUNITY_SERVER_URL } from './community';

/**
 * URL iframe phát YouTube trong app.
 * Bản desktop tải trang từ file:// nên không có Referer hợp lệ (YouTube báo lỗi 153).
 * Vì vậy app nhúng một trang trung gian HTTPS do máy chủ phục vụ (/embed/youtube/:id);
 * trang đó mới nhúng trình phát YouTube và có Referer HTTPS hợp lệ.
 */
export function youtubeEmbedSrc(videoId: string): string {
  const id = String(videoId || '').trim();
  if (!/^[A-Za-z0-9_-]{6,20}$/.test(id)) return '';
  let useServer = true;
  try {
    const protocol = window.location.protocol;
    const host = window.location.hostname;
    const local = protocol === 'file:' || host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0' || !host;
    useServer = Boolean(window.desktop) || local;
  } catch {
    useServer = true;
  }
  return `${useServer ? COMMUNITY_SERVER_URL : ''}/embed/youtube/${encodeURIComponent(id)}`;
}
