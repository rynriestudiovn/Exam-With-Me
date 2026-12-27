import { useAppStore } from '../store';
import type { GoogleProfile } from './accounts';
import { getPublicConfig } from './appPublic';

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrides?: { prompt?: string }) => void;
}

interface GoogleAccountsLike {
  oauth2?: {
    initTokenClient: (config: {
      client_id: string;
      scope: string;
      callback: (response: GoogleTokenResponse) => void;
      error_callback?: (error: { type?: string; message?: string }) => void;
    }) => GoogleTokenClient;
  };
}

declare global {
  interface Window {
    google?: GoogleAccountsLike;
    __ewmGoogleScript?: Promise<void>;
  }
}

function loadGoogleScript(): Promise<void> {
  if (window.google?.oauth2) return Promise.resolve();
  if (window.__ewmGoogleScript) return window.__ewmGoogleScript;
  window.__ewmGoogleScript = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-ewm-google-gsi]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Không tải được Google Identity Services.')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.ewmGoogleGsi = '1';
    script.onload = () => resolve();
    script.onerror = () => {
      window.__ewmGoogleScript = undefined;
      reject(new Error('Không tải được Google Identity Services. Hãy kiểm tra mạng rồi thử lại.'));
    };
    document.head.appendChild(script);
  });
  return window.__ewmGoogleScript;
}

async function fetchGoogleProfile(accessToken: string): Promise<GoogleProfile> {
  const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) throw new Error('Không lấy được thông tin tài khoản Google.');
  const data = (await response.json()) as { sub?: string; email?: string; name?: string; picture?: string };
  if (!data.sub || !data.email) throw new Error('Google không trả về email hoặc mã tài khoản.');
  return { sub: data.sub, email: data.email, name: data.name, picture: data.picture };
}

async function signInGoogleWeb(clientId: string): Promise<GoogleProfile> {
  await loadGoogleScript();
  const oauth2 = window.google?.oauth2;
  if (!oauth2) throw new Error('Google Identity Services chưa sẵn sàng.');
  return new Promise<GoogleProfile>((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      fn();
    };
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: 'openid email profile',
      callback: (response) => {
        if (response.error || !response.access_token) {
          finish(() =>
            reject(
              new Error(
                response.error === 'popup_closed'
                  ? 'Bạn đã đóng cửa sổ Google.'
                  : response.error_description || response.error || 'Đăng nhập Google thất bại.'
              )
            )
          );
          return;
        }
        fetchGoogleProfile(response.access_token)
          .then((profile) => finish(() => resolve(profile)))
          .catch((error) => finish(() => reject(error)));
      },
      error_callback: (error) => {
        finish(() =>
          reject(
            new Error(
              error?.message ||
                'Không mở được cửa sổ đăng nhập Google. Hãy thử lại, hoặc dùng Email / vào với tư cách khách.'
            )
          )
        );
      },
    });
    client.requestAccessToken({ prompt: 'select_account' });
  });
}

/** Đăng nhập Google: bản web dùng Google Identity Services, bản desktop dùng OAuth PKCE loopback. */
export async function signInWithGoogle(): Promise<GoogleProfile> {
  const integrations = useAppStore.getState().settings.integrations;
  if (window.desktop?.googleOAuth) {
    let clientId = integrations.googleDesktopClientId.trim() || integrations.googleWebClientId.trim();
    if (!clientId) {
      const config = await getPublicConfig();
      clientId = (config.googleDesktopClientId || config.googleWebClientId || '').trim();
    }
    if (!clientId) {
      throw new Error('Đăng nhập Google chưa được đội ngũ bật trong App Dashboard. Hãy dùng Email hoặc vào với tư cách khách.');
    }
    const result = await window.desktop.googleOAuth({ clientId });
    if (!result.ok || !result.profile) {
      throw new Error(result.error || 'Đăng nhập Google thất bại.');
    }
    return result.profile;
  }
  let clientId = integrations.googleWebClientId.trim();
  if (!clientId) {
    const config = await getPublicConfig();
    clientId = (config.googleWebClientId || '').trim();
  }
  if (!clientId) {
    throw new Error('Đăng nhập Google chưa được đội ngũ bật trong App Dashboard. Hãy dùng Email hoặc vào với tư cách khách.');
  }
  return signInGoogleWeb(clientId);
}
