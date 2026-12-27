const { app, BrowserWindow, ipcMain, shell, session, Notification, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const crypto = require('crypto');
const { autoUpdater } = require('electron-updater');

const isDev = !app.isPackaged;
let mainWindow = null;
let examWindow = null;
let examActive = false;
let allowExamClose = false;
let updateFeedUrl = '';

function sendUpdate(status, data = {}) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update:status', { status, ...data });
  }
}

function createWindow() {
  const iconPath = path.join(__dirname, '..', 'build', 'icon.png');
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    backgroundColor: '#070b1a',
    title: 'Exam With Me | Rynrie Studio',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: true,
    },
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());

  const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173';
  if (isDev) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const current = mainWindow.webContents.getURL();
    if (url !== current && /^https?:\/\//i.test(url) && !url.startsWith(devUrl)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  mainWindow.on('close', (event) => {
    if (examActive && !allowExamClose) event.preventDefault();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    // Cửa sổ chính đã đóng mà phòng thi còn sót lại: đóng luôn để không bị kẹt.
    if (examWindow && !examWindow.isDestroyed()) closeExamWindowAndRestore();
  });
}

/* ---------- Phòng thi riêng (terminal-like, khóa toàn màn hình) ---------- */
function examUrlFor(examId, random) {
  const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173';
  const hash = `exam-room=${encodeURIComponent(examId)}${random ? '&random=1' : ''}`;
  if (isDev) return `${devUrl}#${hash}`;
  return { file: path.join(__dirname, '..', 'dist', 'index.html'), hash };
}

function createExamWindow(examId, random) {
  allowExamClose = false;
  const win = new BrowserWindow({
    width: 1600,
    height: 1000,
    show: false,
    frame: false,
    fullscreen: true,
    kiosk: true,
    alwaysOnTop: true,
    minimizable: false,
    maximizable: false,
    closable: false,
    resizable: false,
    movable: false,
    skipTaskbar: false,
    backgroundColor: '#05070f',
    title: 'Phòng thi — Exam With Me | Rynrie Studio',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
      devTools: !app.isPackaged,
    },
  });
  examWindow = win;

  win.once('ready-to-show', () => {
    if (win.isDestroyed()) return;
    win.show();
    win.setFullScreen(true);
    win.setAlwaysOnTop(true, 'screen-saver');
    win.focus();
  });

  // Chặn mọi phím tắt thoát / thu nhỏ / mở công cụ trong phòng thi.
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' && input.type !== 'rawKeyDown') return;
    const key = String(input.key || '').toLowerCase();
    const combo = Boolean(input.control || input.meta || input.alt);
    const blockedKeys = ['f11', 'f12', 'escape', 'printscreen'];
    const blockedCombos = ['w', 'r', 'p', 's', 'f', 'u', 'c', 'x', 'v', 'a', 'n', 't', 'j', 'i', 'o', 'd', 'q', 'tab'];
    if (blockedKeys.includes(key)) {
      event.preventDefault();
      return;
    }
    if (input.alt && (key === 'f4' || key === 'tab' || key === 'escape')) {
      event.preventDefault();
      return;
    }
    if (combo && blockedCombos.includes(key)) {
      event.preventDefault();
      return;
    }
    if ((input.control || input.meta) && input.shift && ['i', 'j', 'c', 's', 'p'].includes(key)) {
      event.preventDefault();
    }
  });

  // Không cho phép menu chuột phải / kéo thả tệp ra ngoài trong phòng thi.
  win.webContents.on('context-menu', (event) => event.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    const current = win.webContents.getURL();
    if (url !== current) event.preventDefault();
  });

  // Không cho đóng cửa sổ thi bằng mọi cách trước khi nộp / rời phòng.
  win.on('close', (event) => {
    if (!allowExamClose) event.preventDefault();
  });
  win.on('leave-full-screen', () => {
    if (examWindow && !examWindow.isDestroyed() && !allowExamClose) {
      setTimeout(() => {
        if (examWindow && !examWindow.isDestroyed()) examWindow.setFullScreen(true);
      }, 120);
    }
  });
  win.on('minimize', (event) => {
    event.preventDefault();
  });
  // Renderer treo (ví dụ lúc lưu bài quá lâu): đóng phòng thi để không khóa ứng dụng.
  win.on('unresponsive', () => {
    if (examWindow === win && !win.isDestroyed()) {
      closeExamWindowAndRestore();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('exam:left', {});
      }
    }
  });

  win.on('closed', () => {
    if (examWindow === win) examWindow = null;
    allowExamClose = false;
    if (examActive) {
      examActive = false;
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.show();
        mainWindow.focus();
      }
    }
  });

  const target = examUrlFor(examId, random);
  if (typeof target === 'string') win.loadURL(target);
  else win.loadFile(target.file, { hash: target.hash });
  return win;
}

function closeExamWindowAndRestore() {
  allowExamClose = true;
  examActive = false;
  const win = examWindow;
  examWindow = null;
  if (win && !win.isDestroyed()) {
    win.setAlwaysOnTop(false);
    // win.close() phát sự kiện 'close' bất đồng bộ, nên KHÔNG được đặt lại
    // allowExamClose = false ngay sau đây: làm vậy sẽ chặn luôn việc đóng cửa sổ thi.
    win.close();
    // Nếu cửa sổ vẫn chưa đóng (treo renderer), phá hủy cứng sau 1 giây.
    setTimeout(() => {
      if (win && !win.isDestroyed()) win.destroy();
    }, 1000);
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
  // allowExamClose được đặt lại trong sự kiện 'closed' của cửa sổ thi.
}

function friendlyUpdateError(err) {
  const raw = String(err && err.message ? err.message : err || '');
  if (/404|not found|no releases/i.test(raw)) {
    return (
      'Máy chủ cập nhật trả về 404 (không tìm thấy bản phát hành). ' +
      'Kho GitHub rynriestudiovn/Exam-With-Me chưa có Release công khai (hoặc Release thiếu tệp latest.yml). ' +
      'Cách sửa: chạy workflow "Release Windows app" trong tab Actions của kho để tạo Release, ' +
      'hoặc nhập URL máy chủ cập nhật riêng (thư mục chứa latest.yml) vào Cài đặt → Thông báo & cập nhật.'
    );
  }
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|network/i.test(raw)) {
    return `Không kết nối được máy chủ cập nhật. Hãy kiểm tra mạng hoặc URL máy chủ cập nhật trong Cài đặt. (${raw})`;
  }
  return raw;
}

function setupAutoUpdater() {
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;

  autoUpdater.on('checking-for-update', () => sendUpdate('checking'));
  autoUpdater.on('update-available', (info) =>
    sendUpdate('available', { version: info.version, notes: info.releaseNotes || '' })
  );
  autoUpdater.on('update-not-available', (info) =>
    sendUpdate('not-available', { version: info.version })
  );
  autoUpdater.on('download-progress', (p) =>
    sendUpdate('downloading', { percent: Math.round(p.percent || 0) })
  );
  autoUpdater.on('update-downloaded', (info) =>
    sendUpdate('downloaded', { version: info.version })
  );
  autoUpdater.on('error', (err) =>
    sendUpdate('error', { message: friendlyUpdateError(err) })
  );
}

function uniqueDownloadPath(filename) {
  const dir = app.getPath('downloads');
  fs.mkdirSync(dir, { recursive: true });
  const safe = String(filename || 'exam-with-me.txt')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\.\.+/g, '.')
    .slice(0, 180) || 'exam-with-me.txt';
  const ext = path.extname(safe);
  const base = path.basename(safe, ext);
  let target = path.join(dir, safe);
  let i = 1;
  while (fs.existsSync(target)) {
    target = path.join(dir, `${base} (${i})${ext}`);
    i += 1;
  }
  return target;
}

function registerIpc() {
  ipcMain.handle('exam:enter', async (_event, payload = {}) => {
    const examId = String(payload.examId || '');
    const random = Boolean(payload.random);
    if (!examId) return { ok: false, error: 'Thiếu mã đề thi.' };
    try {
      if (examWindow && !examWindow.isDestroyed()) {
        examWindow.focus();
        return { ok: true };
      }
      examActive = true;
      createExamWindow(examId, random);
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.hide();
      return { ok: true };
    } catch (error) {
      examActive = false;
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.show();
      return { ok: false, error: String((error && error.message) || error) };
    }
  });

  ipcMain.handle('exam:finish', async (_event, payload = {}) => {
    const attemptId = String(payload.attemptId || '');
    closeExamWindowAndRestore();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('exam:finished', { attemptId });
    }
    return true;
  });

  ipcMain.handle('exam:leave', async () => {
    closeExamWindowAndRestore();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('exam:left', {});
    }
    return true;
  });

  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    platform: process.platform,
    isPackaged: app.isPackaged,
    downloads: app.getPath('downloads'),
    name: app.getName(),
  }));

  ipcMain.handle('file:save', async (_event, payload = {}) => {
    try {
      const target = uniqueDownloadPath(payload.filename);
      const encoding = payload.encoding === 'base64' ? 'base64' : 'utf8';
      fs.writeFileSync(target, payload.data ?? '', { encoding });
      return { ok: true, path: target };
    } catch (error) {
      return { ok: false, error: String(error.message || error) };
    }
  });

  ipcMain.handle('file:show', async (_event, filePath) => {
    if (filePath && fs.existsSync(filePath)) shell.showItemInFolder(filePath);
    return true;
  });

  ipcMain.handle('open-external', async (_event, url) => {
    if (/^https?:\/\//i.test(String(url))) await shell.openExternal(String(url));
    return true;
  });

  ipcMain.handle('notify', async (_event, payload = {}) => {
    try {
      if (Notification.isSupported()) {
        new Notification({
          title: String(payload.title || 'Exam With Me'),
          body: String(payload.body || ''),
        }).show();
      }
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('ai:request', async (_event, payload = {}) => {
    const { url, method = 'POST', headers = {}, body, timeoutMs = 180000 } = payload;
    if (!/^https?:\/\//i.test(String(url || ''))) {
      return { ok: false, status: 0, text: '', error: 'URL không hợp lệ.' };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        method,
        headers,
        body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
        signal: controller.signal,
      });
      const text = await response.text();
      return { ok: response.ok, status: response.status, text };
    } catch (error) {
      return {
        ok: false,
        status: 0,
        text: '',
        error: error.name === 'AbortError' ? 'Hết thời gian chờ phản hồi từ AI.' : String(error.message || error),
      };
    } finally {
      clearTimeout(timer);
    }
  });

  /* Mở cửa sổ trình duyệt riêng trong app (Chromium thật, không bị chặn iframe/CAPTCHA). */
  ipcMain.handle('browser:open', async (_event, payload = {}) => {
    const rawUrl = String(payload.url || '');
    let target;
    try {
      target = new URL(rawUrl);
    } catch {
      return { ok: false, error: 'URL không hợp lệ.' };
    }
    if (!['http:', 'https:'].includes(target.protocol)) return { ok: false, error: 'Chỉ hỗ trợ địa chỉ http/https.' };
    try {
      const win = new BrowserWindow({
        width: 1320,
        height: 880,
        minWidth: 760,
        minHeight: 520,
        parent: mainWindow || undefined,
        autoHideMenuBar: true,
        backgroundColor: '#0b1020',
        title: String(payload.title || target.hostname || 'Trình duyệt') + ' — Exam With Me',
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          spellcheck: true,
        },
      });
      win.webContents.setWindowOpenHandler(({ url }) => {
        if (/^https?:\/\//i.test(url)) shell.openExternal(url);
        return { action: 'deny' };
      });
      win.loadURL(target.toString()).catch(() => undefined);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: String((error && error.message) || error) };
    }
  });

  /* Đăng nhập Google bằng OAuth 2.0 Authorization Code + PKCE qua loopback (Desktop app client). */
  ipcMain.handle('google:oauth', async (_event, payload = {}) => {
    const clientId = String(payload.clientId || '').trim();
    if (!clientId || !clientId.endsWith('.apps.googleusercontent.com')) {
      return { ok: false, error: 'Google Client ID không hợp lệ. Hãy nhập Client ID dạng xxxxx.apps.googleusercontent.com.' };
    }
    return await new Promise((resolve) => {
      let settled = false;
      let timer = null;
      let server = null;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        try {
          if (server) server.close();
        } catch {
          // ignore
        }
        resolve(result);
      };
      const verifier = crypto.randomBytes(48).toString('base64url');
      const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
      const state = crypto.randomBytes(20).toString('base64url');
      server = http.createServer((req, res) => {
        try {
          const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
          if (reqUrl.pathname !== '/callback') {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Not found');
            return;
          }
          const respond = (title, message, ok) => {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(
              `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${title}</title></head>` +
                `<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#070b1a;color:#eef2ff;font-family:Segoe UI,Arial,sans-serif">` +
                `<div style="max-width:460px;padding:28px;border-radius:20px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);text-align:center">` +
                `<h1 style="font-size:20px;color:${ok ? '#34d399' : '#fb7185'}">${title}</h1><p style="line-height:1.6;color:#b9c3dc">${message}</p>` +
                `<p style="font-size:13px;color:#8994b3">Bạn có thể đóng tab này và quay lại Exam With Me.</p></div>` +
                `<script>setTimeout(function(){window.close()},1200)</script></body></html>`
            );
          };
          if (reqUrl.searchParams.get('error')) {
            respond('Đăng nhập Google bị hủy', 'Bạn đã hủy hoặc từ chối quyền đăng nhập. Hãy quay lại ứng dụng và thử lại.', false);
            finish({ ok: false, error: 'Bạn đã hủy đăng nhập Google.' });
            return;
          }
          if (reqUrl.searchParams.get('state') !== state) {
            respond('Phiên không hợp lệ', 'Mã bảo vệ phiên đăng nhập không khớp. Hãy thử lại từ ứng dụng.', false);
            finish({ ok: false, error: 'Phiên đăng nhập Google không hợp lệ. Hãy thử lại.' });
            return;
          }
          const code = String(reqUrl.searchParams.get('code') || '');
          if (!code) {
            respond('Thiếu mã xác thực', 'Google không trả về mã xác thực. Hãy thử lại.', false);
            finish({ ok: false, error: 'Google không trả về mã xác thực.' });
            return;
          }
          respond('Đăng nhập Google thành công', 'Đang hoàn tất đăng nhập và quay về Exam With Me...', true);
          const redirectUri = `http://127.0.0.1:${server.address().port}/callback`;
          (async () => {
            try {
              const form = new URLSearchParams();
              form.append('client_id', clientId);
              form.append('code', code);
              form.append('code_verifier', verifier);
              form.append('grant_type', 'authorization_code');
              form.append('redirect_uri', redirectUri);
              const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: form.toString(),
              });
              const tokenData = await tokenRes.json().catch(() => ({}));
              if (!tokenRes.ok || !tokenData.access_token) {
                finish({
                  ok: false,
                  error: `Google từ chối đăng nhập: ${tokenData.error_description || tokenData.error || `lỗi ${tokenRes.status}`}. Hãy kiểm tra Client ID là loại Desktop app.`,
                });
                return;
              }
              const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                headers: { Authorization: `Bearer ${tokenData.access_token}` },
              });
              const info = await infoRes.json().catch(() => ({}));
              if (!infoRes.ok || !info.sub || !info.email) {
                finish({ ok: false, error: 'Không lấy được thông tin tài khoản Google.' });
                return;
              }
              finish({
                ok: true,
                profile: { sub: String(info.sub), email: String(info.email), name: info.name || '', picture: info.picture || '' },
              });
            } catch (error) {
              finish({ ok: false, error: `Không kết nối được Google: ${String((error && error.message) || error)}` });
            }
          })();
        } catch (error) {
          try {
            res.writeHead(500);
            res.end('Loi');
          } catch {
            // ignore
          }
          finish({ ok: false, error: String((error && error.message) || error) });
        }
      });
      server.on('error', (error) => finish({ ok: false, error: `Không mở được cổng đăng nhập cục bộ: ${String((error && error.message) || error)}` }));
      server.listen(0, '127.0.0.1', () => {
        try {
          const port = server.address().port;
          const redirectUri = `http://127.0.0.1:${port}/callback`;
          const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
          authUrl.searchParams.set('client_id', clientId);
          authUrl.searchParams.set('redirect_uri', redirectUri);
          authUrl.searchParams.set('response_type', 'code');
          authUrl.searchParams.set('scope', 'openid email profile');
          authUrl.searchParams.set('code_challenge', challenge);
          authUrl.searchParams.set('code_challenge_method', 'S256');
          authUrl.searchParams.set('state', state);
          authUrl.searchParams.set('prompt', 'select_account');
          void shell.openExternal(authUrl.toString());
        } catch (error) {
          finish({ ok: false, error: String((error && error.message) || error) });
        }
      });
      timer = setTimeout(() => {
        finish({ ok: false, error: 'Hết thời gian chờ đăng nhập Google (4 phút). Hãy thử lại.' });
      }, 240000);
    });
  });

  ipcMain.handle('community:request', async (_event, payload = {}) => {
    const { url, method = 'GET', headers = {}, body, timeoutMs = 15000 } = payload;
    let target;
    try {
      target = new URL(String(url || ''));
    } catch {
      return { ok: false, status: 0, text: '', contentType: '', error: 'URL không hợp lệ.' };
    }
    if (target.protocol !== 'https:' || !target.hostname.endsWith('.freebuff.site') || !target.pathname.startsWith('/api/')) {
      return { ok: false, status: 0, text: '', contentType: '', error: 'Chỉ gọi API kho đề trên máy chủ đã triển khai.' };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(target.toString(), {
        method,
        headers,
        body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
        signal: controller.signal,
      });
      const text = await response.text();
      return {
        ok: response.ok,
        status: response.status,
        text,
        contentType: response.headers.get('content-type') || '',
      };
    } catch (error) {
      const aborted = error?.name === 'AbortError';
      return {
        ok: false,
        status: 0,
        text: '',
        contentType: '',
        error: aborted
          ? 'Máy chủ kho đề cộng đồng phản hồi quá lâu.'
          : 'Không kết nối được kho đề cộng đồng. Hãy kiểm tra mạng rồi thử lại.',
      };
    } finally {
      clearTimeout(timer);
    }
  });

  ipcMain.handle('ai:transcribe', async (_event, payload = {}) => {
    const {
      url,
      headers = {},
      base64,
      mime = 'audio/webm',
      fileName = 'recording.webm',
      model = 'whisper-1',
      language,
      timeoutMs = 240000,
    } = payload;
    if (!/^https?:\/\//i.test(String(url || ''))) {
      return { ok: false, status: 0, text: '', error: 'URL không hợp lệ.' };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const buffer = Buffer.from(String(base64 || ''), 'base64');
      const form = new FormData();
      form.append('file', new Blob([buffer], { type: mime }), fileName);
      form.append('model', model);
      form.append('response_format', 'json');
      if (language) form.append('language', language);
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: form,
        signal: controller.signal,
      });
      const text = await response.text();
      return { ok: response.ok, status: response.status, text };
    } catch (error) {
      return {
        ok: false,
        status: 0,
        text: '',
        error: error.name === 'AbortError' ? 'Hết thời gian chờ khi chuyển giọng nói thành chữ.' : String(error.message || error),
      };
    } finally {
      clearTimeout(timer);
    }
  });

  ipcMain.handle('update:check', async (_event, options = {}) => {
    if (isDev) {
      return { status: 'dev', message: 'Tự động cập nhật chỉ hoạt động trong bản cài đặt đã đóng gói.' };
    }
    try {
      const nextFeed = String(options.feedUrl || '').trim();
      if (nextFeed !== updateFeedUrl) {
        updateFeedUrl = nextFeed;
        if (nextFeed) {
          autoUpdater.setFeedURL({ provider: 'generic', url: nextFeed });
        } else {
          autoUpdater.setFeedURL({
            provider: 'github',
            owner: 'rynriestudiovn',
            repo: 'Exam-With-Me',
          });
        }
      }
      await autoUpdater.checkForUpdates();
      return { status: 'checking' };
    } catch (error) {
      const message = friendlyUpdateError(error);
      sendUpdate('error', { message });
      return { status: 'error', message };
    }
  });

  ipcMain.handle('update:install', async () => {
    if (isDev) return false;
    try {
      autoUpdater.quitAndInstall(false, true);
      return true;
    } catch {
      return false;
    }
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    if (process.platform === 'win32') app.setAppUserModelId('studio.rynrie.examwithme');

    session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
      const allowed = ['media', 'microphone', 'audioCapture', 'notifications', 'clipboard-read', 'clipboard-sanitized-write'];
      callback(allowed.includes(permission));
    });
    session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
      return ['media', 'microphone', 'audioCapture', 'notifications', 'clipboard-read', 'clipboard-sanitized-write'].includes(permission);
    });

    /* YouTube trong iframe: bản desktop chạy từ file:// nên yêu cầu phát video có thể thiếu Referer
       (YouTube báo "Video player configuration error / Error 153"). Gắn Referer HTTPS của trang web chính thức. */
    const embedReferer = 'https://exam-with-me-rynrie-studio-qmtetn.freebuff.site/';
    session.defaultSession.webRequest.onBeforeSendHeaders(
      { urls: ['*://*.youtube.com/*', '*://*.youtube-nocookie.com/*'] },
      (details, callback) => {
        const headers = { ...(details.requestHeaders || {}) };
        const url = String(details.url || '');
        if (/^https:\/\/([^/]+\.)?youtube(-nocookie)?\.com\/(embed|iframe_api|youtubei|s\/player|watch)/i.test(url)) {
          const key = Object.keys(headers).find((name) => name.toLowerCase() === 'referer');
          const value = key ? String(headers[key] || '') : '';
          if (!value || !/^https?:\/\//i.test(value)) {
            if (key) delete headers[key];
            headers.Referer = embedReferer;
          }
        }
        callback({ requestHeaders: headers });
      }
    );

    Menu.setApplicationMenu(null);
    registerIpc();
    setupAutoUpdater();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('before-quit', (event) => {
    if (examActive && !allowExamClose) event.preventDefault();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
