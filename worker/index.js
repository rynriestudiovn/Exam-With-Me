/**
 * Exam With Me | Rynrie Studio — Worker
 * - Phục vụ tệp tĩnh của bản web (env.ASSETS)
 * - Proxy gọi API AI (API key do trình duyệt gửi kèm, KHÔNG lưu, KHÔNG ghi log)
 * - Cầu nối ảnh từ điện thoại (mã QR, lưu tạm trong D1 rồi xóa sau khi máy tính nhận)
 * - Kho đề cộng đồng + bảng xếp hạng (D1)
 */

const PHOTO_TTL_MS = 15 * 60 * 1000;
const MAX_PHOTO_BYTES = 1_600_000;
const MAX_EXAM_BYTES = 1_200_000;

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS photos (id TEXT PRIMARY KEY, data TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS community_exams (id TEXT PRIMARY KEY, title TEXT NOT NULL, subject TEXT, description TEXT, language TEXT, duration_minutes INTEGER, question_count INTEGER, author TEXT, max_attempts INTEGER, leaderboard INTEGER DEFAULT 1, leaderboard_metric TEXT DEFAULT 'score', exam_json TEXT NOT NULL, created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS community_results (id TEXT PRIMARY KEY, exam_id TEXT NOT NULL, client_id TEXT, candidate_name TEXT, score REAL DEFAULT 0, max_score REAL DEFAULT 0, time_spent_sec INTEGER DEFAULT 0, submitted_at TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_results_exam ON community_results(exam_id)`,
  `CREATE INDEX IF NOT EXISTS idx_results_client ON community_results(exam_id, client_id)`,
  `CREATE TABLE IF NOT EXISTS announcements (id TEXT PRIMARY KEY, title TEXT NOT NULL, category TEXT, summary TEXT, body TEXT, data_json TEXT NOT NULL, published INTEGER DEFAULT 1, pinned INTEGER DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS team_config (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS email_sends (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL, purpose TEXT, sent_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_email_sends ON email_sends(email, sent_at)`,
  `CREATE TABLE IF NOT EXISTS account_activity (id TEXT PRIMARY KEY, provider TEXT NOT NULL DEFAULT 'local', status TEXT NOT NULL DEFAULT 'active', platform TEXT NOT NULL DEFAULT 'web', app_version TEXT NOT NULL DEFAULT '', first_seen INTEGER NOT NULL, last_seen INTEGER NOT NULL, sessions INTEGER NOT NULL DEFAULT 0, events INTEGER NOT NULL DEFAULT 0, usage_json TEXT NOT NULL DEFAULT '{}', last_page TEXT DEFAULT '')`,
  `CREATE TABLE IF NOT EXISTS app_events (id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT, event_date TEXT NOT NULL, end_date TEXT, location TEXT, type TEXT DEFAULT 'event', link TEXT, published INTEGER DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS oauth_clients (id TEXT PRIMARY KEY, name TEXT NOT NULL, platform TEXT NOT NULL DEFAULT 'web', client_id TEXT NOT NULL, note TEXT DEFAULT '', enabled INTEGER DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS app_releases (id TEXT PRIMARY KEY, version TEXT NOT NULL, channel TEXT DEFAULT 'stable', title TEXT, notes TEXT, download_url TEXT, published INTEGER DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS bug_reports (id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, category TEXT DEFAULT 'bug', severity TEXT DEFAULT 'medium', page TEXT DEFAULT '', platform TEXT DEFAULT '', app_version TEXT DEFAULT '', reporter_ref TEXT DEFAULT '', status TEXT DEFAULT 'new', admin_note TEXT DEFAULT '', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_bug_reports_created ON bug_reports(created_at)`,
  `CREATE TABLE IF NOT EXISTS captcha_stats (day TEXT NOT NULL, provider TEXT NOT NULL, success INTEGER DEFAULT 0, fail INTEGER DEFAULT 0, PRIMARY KEY (day, provider))`,
  `CREATE TABLE IF NOT EXISTS team_sessions (id TEXT PRIMARY KEY, token_hash TEXT NOT NULL, label TEXT DEFAULT '', expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_team_sessions_hash ON team_sessions(token_hash)`,
  `CREATE TABLE IF NOT EXISTS team_guard (key TEXT PRIMARY KEY, fails INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0)`,
];

let schemaReady = false;
let schemaPromise = null;

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

function html(body, status = 200) {
  return new Response(body, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

async function ensureSchema(env) {
  if (!env.DB) return false;
  if (schemaReady) return true;
  if (!schemaPromise) {
    schemaPromise = (async () => {
      for (const sql of SCHEMA_STATEMENTS) {
        await env.DB.prepare(sql).run();
      }
      schemaReady = true;
    })().catch((error) => {
      schemaPromise = null;
      throw error;
    });
  }
  await schemaPromise;
  return true;
}

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '0.0.0.0'];

function isSameOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  // Ứng dụng desktop (file://) và bản dev local được phép gọi kho đề cộng đồng.
  if (origin === 'null' || origin.startsWith('file://')) return true;
  try {
    const parsed = new URL(origin);
    if (LOCAL_HOSTS.includes(parsed.hostname)) return true;
    return parsed.host === new URL(request.url).host;
  } catch {
    return false;
  }
}

function isAllowedCorsOrigin(origin, request) {
  if (!origin) return false;
  if (origin === 'null' || origin.startsWith('file://')) return true;
  try {
    const parsed = new URL(origin);
    if (LOCAL_HOSTS.includes(parsed.hostname)) return true;
    return parsed.host === new URL(request.url).host;
  } catch {
    return false;
  }
}

function withCors(request, response) {
  const origin = request.headers.get('Origin') || '';
  const headers = new Headers(response.headers);
  if (isAllowedCorsOrigin(origin, request)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Vary', 'Origin');
  }
  headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type, x-team-token, x-ai-proxy-client');
  return new Response(response.body, { status: response.status, headers });
}

function isPrivateHost(hostname) {
  const host = String(hostname || '').toLowerCase();
  if (!host) return true;
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return true;
  if (host === '0.0.0.0' || host === '::1' || host === '[::1]') return true;
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
  return false;
}

const FORWARD_HEADERS = [
  'authorization',
  'x-api-key',
  'anthropic-version',
  'anthropic-beta',
  'anthropic-dangerous-direct-browser-access',
  'http-referer',
  'x-title',
  'openai-organization',
  'openai-project',
  'api-key',
];

function pickHeaders(source) {
  const out = { 'Content-Type': 'application/json' };
  if (source && typeof source === 'object') {
    for (const [key, value] of Object.entries(source)) {
      if (FORWARD_HEADERS.includes(key.toLowerCase()) && typeof value === 'string') {
        out[key] = value;
      }
    }
  }
  return out;
}

function validateTarget(rawUrl) {
  let target;
  try {
    target = new URL(String(rawUrl || ''));
  } catch {
    return { error: 'URL không hợp lệ.' };
  }
  if (target.protocol !== 'https:') {
    return { deny: true, error: 'Proxy chỉ gọi API qua https://. Với Ollama nội bộ, hãy dùng bản .exe.' };
  }
  if (isPrivateHost(target.hostname)) {
    return { deny: true, error: 'Proxy không gọi địa chỉ nội bộ. Hãy dùng bản .exe cho Ollama/localhost.' };
  }
  return { target };
}

async function fetchWithTimeout(url, init, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(240000, Math.max(5000, Number(timeoutMs) || 180000)));
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/* ---------- AI proxy ---------- */
async function handleAiRequest(request) {
  if (request.method !== 'POST') return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
  if (!isSameOrigin(request)) return json({ ok: false, error: 'Origin không hợp lệ.' }, 403);
  if (request.headers.get('x-ai-proxy-client') !== 'exam-with-me') {
    return json({ ok: false, error: 'Thiếu mã ứng dụng.' }, 403);
  }
  let payload;
  try {
    payload = await request.json();
  } catch {
    return json({ ok: false, error: 'Dữ liệu JSON không hợp lệ.' }, 400);
  }
  const check = validateTarget(payload?.url);
  if (check.error) return json({ ok: false, ...(check.deny ? { deny: true } : {}), error: check.error }, 400);

  const method = String(payload?.method || 'POST').toUpperCase();
  if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    return json({ ok: false, error: 'Phương thức không hợp lệ.' }, 400);
  }
  let body;
  if (payload?.body !== undefined) {
    body = typeof payload.body === 'string' ? payload.body : JSON.stringify(payload.body);
  }
  try {
    const response = await fetchWithTimeout(
      check.target.toString(),
      { method, headers: pickHeaders(payload.headers), body: method === 'GET' ? undefined : body },
      payload.timeoutMs
    );
    const text = await response.text();
    return json({ ok: response.ok, status: response.status, text }, 200, { 'x-ai-proxy': '1' });
  } catch (error) {
    const message =
      error && error.name === 'AbortError'
        ? 'Hết thời gian chờ phản hồi từ AI.'
        : `Không kết nối được tới nhà cung cấp AI. (${String((error && error.message) || error)})`;
    return json({ ok: false, status: 0, text: '', error: message }, 200, { 'x-ai-proxy': '1' });
  }
}

async function handleAiTranscribe(request) {
  if (request.method !== 'POST') return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
  if (!isSameOrigin(request)) return json({ ok: false, error: 'Origin không hợp lệ.' }, 403);
  if (request.headers.get('x-ai-proxy-client') !== 'exam-with-me') {
    return json({ ok: false, error: 'Thiếu mã ứng dụng.' }, 403);
  }
  let payload;
  try {
    payload = await request.json();
  } catch {
    return json({ ok: false, error: 'Dữ liệu JSON không hợp lệ.' }, 400);
  }
  const check = validateTarget(payload?.url);
  if (check.error) return json({ ok: false, ...(check.deny ? { deny: true } : {}), error: check.error }, 400);
  const base64 = String(payload.base64 || '');
  if (!base64 || base64.length > 35_000_000) {
    return json({ ok: false, error: 'Bản ghi âm trống hoặc quá lớn.' }, 400);
  }
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    const form = new FormData();
    form.append('file', new Blob([bytes], { type: String(payload.mime || 'audio/webm') }), String(payload.fileName || 'speaking.webm'));
    form.append('model', String(payload.model || 'whisper-1'));
    form.append('response_format', 'json');
    if (payload.language) form.append('language', String(payload.language));
    const headers = {};
    if (payload.headers && typeof payload.headers === 'object') {
      for (const [key, value] of Object.entries(payload.headers)) {
        if (FORWARD_HEADERS.includes(key.toLowerCase()) && typeof value === 'string') headers[key] = value;
      }
    }
    const response = await fetchWithTimeout(
      check.target.toString(),
      { method: 'POST', headers, body: form },
      payload.timeoutMs || 240000
    );
    const text = await response.text();
    return json({ ok: response.ok, status: response.status, text }, 200, { 'x-ai-proxy': '1' });
  } catch (error) {
    const message =
      error && error.name === 'AbortError'
        ? 'Hết thời gian chờ khi chuyển giọng nói thành chữ.'
        : `Không kết nối được tới dịch vụ chuyển giọng nói. (${String((error && error.message) || error)})`;
    return json({ ok: false, status: 0, text: '', error: message }, 200, { 'x-ai-proxy': '1' });
  }
}

/* ---------- Photo relay (điện thoại → máy tính) ---------- */
async function handlePhoto(request, env, id, url) {
  if (!(await ensureSchema(env))) return json({ ok: false, error: 'Chưa cấu hình lưu trữ.' }, 503);
  if (request.method === 'POST') {
    if (!isSameOrigin(request)) return json({ ok: false, error: 'Origin không hợp lệ.' }, 403);
    let payload;
    try {
      payload = await request.json();
    } catch {
      return json({ ok: false, error: 'Dữ liệu không hợp lệ.' }, 400);
    }
    const dataUrl = String(payload?.dataUrl || '');
    if (!/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(dataUrl)) {
      return json({ ok: false, error: 'Chỉ nhận ảnh PNG/JPEG/WEBP.' }, 400);
    }
    if (dataUrl.length > MAX_PHOTO_BYTES) {
      return json({ ok: false, error: 'Ảnh quá lớn. Hãy chụp lại hoặc giảm chất lượng.' }, 413);
    }
    const now = Date.now();
    await env.DB.prepare('DELETE FROM photos WHERE created_at < ?').bind(now - PHOTO_TTL_MS).run();
    await env.DB.prepare('INSERT OR REPLACE INTO photos (id, data, created_at) VALUES (?, ?, ?)').bind(id, dataUrl, now).run();
    return json({ ok: true });
  }
  if (request.method === 'GET') {
    const row = await env.DB.prepare('SELECT data FROM photos WHERE id = ?').bind(id).first();
    if (!row) return json({ ok: false, pending: true }, 404);
    await env.DB.prepare('DELETE FROM photos WHERE id = ?').bind(id).run();
    return json({ ok: true, dataUrl: row.data });
  }
  return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
}

function phonePage() {
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
<title>Chụp ảnh bài làm — Exam With Me</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, 'Segoe UI', Roboto, sans-serif; background: #070b1a; color: #eef2ff; min-height: 100vh; display: flex; flex-direction: column; align-items: center; padding: 22px 16px; }
  .card { width: 100%; max-width: 460px; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.12); border-radius: 22px; padding: 20px; box-shadow: 0 18px 50px rgba(0,0,0,.35); }
  h1 { font-size: 19px; margin: 0 0 6px; }
  p { color: #a9b4d0; font-size: 13.5px; line-height: 1.6; margin: 0 0 14px; }
  .badge { display: inline-block; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: #a78bfa; font-weight: 700; margin-bottom: 8px; }
  label.btn { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; padding: 14px 16px; border-radius: 14px; font-weight: 700; font-size: 15px; cursor: pointer; margin-bottom: 10px; }
  .primary { background: linear-gradient(135deg, #7c5cff, #22d3ee); color: #061124; border: none; }
  .secondary { background: rgba(255,255,255,.08); color: #eef2ff; border: 1px solid rgba(255,255,255,.16); }
  input[type=file] { display: none; }
  #preview { width: 100%; border-radius: 14px; margin-top: 10px; display: none; border: 1px solid rgba(255,255,255,.14); }
  button.send { width: 100%; padding: 14px; border-radius: 14px; border: none; font-weight: 800; font-size: 15px; background: linear-gradient(135deg, #34d399, #22d3ee); color: #04231c; margin-top: 12px; display: none; cursor: pointer; }
  .status { margin-top: 14px; font-size: 13.5px; text-align: center; min-height: 20px; }
  .ok { color: #34d399; } .err { color: #fb7185; }
</style>
</head>
<body>
<div class="card">
  <div class="badge">Exam With Me · Rynrie Studio</div>
  <h1>Chụp ảnh bài làm</h1>
  <p>Chụp hoặc chọn ảnh bài vẽ/ bài viết trên điện thoại. Ảnh sẽ được gửi ngay về cửa sổ làm bài trên máy tính. Ảnh chỉ lưu tạm và tự xóa sau khi máy tính nhận.</p>
  <label class="btn primary" for="camera">Chụp ảnh</label>
  <input id="camera" type="file" accept="image/*" capture="environment" />
  <label class="btn secondary" for="gallery">Chọn ảnh từ thư viện</label>
  <input id="gallery" type="file" accept="image/*" />
  <img id="preview" alt="Ảnh xem trước" />
  <button id="send" class="send">Gửi về máy tính</button>
  <div id="status" class="status"></div>
</div>
<script>
(function () {
  var params = new URLSearchParams(location.search);
  var session = params.get('session') || params.get('room') || '';
  var statusEl = document.getElementById('status');
  var preview = document.getElementById('preview');
  var sendBtn = document.getElementById('send');
  var currentDataUrl = '';
  function setStatus(text, cls) { statusEl.textContent = text; statusEl.className = 'status ' + (cls || ''); }
  if (!session) { setStatus('Thiếu mã phiên. Hãy quét lại mã QR trên máy tính.', 'err'); return; }
  async function compress(file) {
    var dataUrl = await new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.onerror = function () { reject(new Error('Không đọc được ảnh.')); };
      reader.readAsDataURL(file);
    });
    var img = await new Promise(function (resolve, reject) {
      var image = new Image();
      image.onload = function () { resolve(image); };
      image.onerror = function () { reject(new Error('Ảnh không hợp lệ.')); };
      image.src = dataUrl;
    });
    var maxSide = 1400;
    var scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    var w = Math.max(1, Math.round(img.width * scale));
    var h = Math.max(1, Math.round(img.height * scale));
    var canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    var quality = 0.82;
    var out = canvas.toDataURL('image/jpeg', quality);
    while (out.length > 1500000 && quality > 0.4) { quality -= 0.12; out = canvas.toDataURL('image/jpeg', quality); }
    return out;
  }
  function onPick(event) {
    var file = event.target.files && event.target.files[0];
    if (!file) return;
    setStatus('Đang xử lý ảnh...', '');
    compress(file).then(function (dataUrl) {
      currentDataUrl = dataUrl;
      preview.src = dataUrl;
      preview.style.display = 'block';
      sendBtn.style.display = 'block';
      setStatus('Ảnh đã sẵn sàng. Bấm "Gửi về máy tính".', '');
    }).catch(function (error) { setStatus(String(error.message || error), 'err'); });
  }
  document.getElementById('camera').addEventListener('change', onPick);
  document.getElementById('gallery').addEventListener('change', onPick);
  sendBtn.addEventListener('click', function () {
    if (!currentDataUrl) return;
    sendBtn.disabled = true;
    setStatus('Đang gửi ảnh về máy tính...', '');
    fetch('/api/photo/' + encodeURIComponent(session), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl: currentDataUrl })
    }).then(function (res) { return res.json().then(function (data) { return { ok: res.ok, data: data }; }); })
      .then(function (result) {
        if (!result.ok || !result.data.ok) throw new Error((result.data && result.data.error) || 'Gửi ảnh thất bại.');
        setStatus('Đã gửi ảnh về máy tính! Bạn có thể chụp thêm ảnh khác hoặc quay lại máy tính.', 'ok');
        sendBtn.style.display = 'none';
      })
      .catch(function (error) { sendBtn.disabled = false; setStatus(String(error.message || error), 'err'); });
  });
})();
</script>
</body>
</html>`;
}

/* ---------- Community ---------- */
const METRICS = ['score', 'time', 'accuracy'];

function normalizeMetric(value) {
  return METRICS.includes(value) ? value : 'score';
}

function mapSummary(row) {
  return {
    id: row.id,
    title: row.title,
    subject: row.subject || '',
    description: row.description || '',
    language: row.language || 'vi',
    durationMinutes: Number(row.duration_minutes) || 45,
    questionCount: Number(row.question_count) || 0,
    author: row.author || 'Ẩn danh',
    maxAttempts: row.max_attempts === null || row.max_attempts === undefined ? null : Number(row.max_attempts),
    leaderboard: Boolean(row.leaderboard),
    leaderboardMetric: normalizeMetric(row.leaderboard_metric),
    createdAt: row.created_at,
    attemptCount: Number(row.attempt_count) || 0,
  };
}

async function handleCommunity(request, env, url, segments) {
  if (!(await ensureSchema(env))) return json({ ok: false, error: 'Chưa cấu hình lưu trữ cộng đồng.' }, 503);

  // /api/community
  if (segments.length === 0) {
    if (request.method === 'GET') {
      const search = String(url.searchParams.get('search') || '').trim().toLowerCase();
      const result = await env.DB.prepare(
        `SELECT e.*, (SELECT COUNT(*) FROM community_results r WHERE r.exam_id = e.id) AS attempt_count
         FROM community_exams e ORDER BY e.created_at DESC LIMIT 120`
      ).all();
      let list = (result.results || []).map(mapSummary);
      if (search) {
        list = list.filter((item) =>
          [item.title, item.subject, item.author, item.description].some((value) => String(value || '').toLowerCase().includes(search))
        );
      }
      return json({ ok: true, exams: list });
    }
    if (request.method === 'POST') {
      if (!isSameOrigin(request)) return json({ ok: false, error: 'Origin không hợp lệ.' }, 403);
      let payload;
      try {
        payload = await request.json();
      } catch {
        return json({ ok: false, error: 'Dữ liệu không hợp lệ.' }, 400);
      }
      const exam = payload && payload.exam;
      if (!exam || typeof exam !== 'object' || !Array.isArray(exam.questions) || !exam.questions.length) {
        return json({ ok: false, error: 'Đề thi không hợp lệ.' }, 400);
      }
      const title = String(exam.title || '').trim().slice(0, 160);
      if (!title) return json({ ok: false, error: 'Đề thi cần có tiêu đề.' }, 400);
      // Không lưu ID nội bộ của người chia sẻ.
      const cleanExam = {
        ...exam,
        id: 'community-exam',
        communityId: undefined,
        questions: exam.questions.slice(0, 100),
      };
      let examJson = JSON.stringify(cleanExam);
      if (examJson.length > MAX_EXAM_BYTES) {
        return json(
          { ok: false, error: 'Đề quá lớn để chia sẻ (giới hạn khoảng 1,2 MB, thường do ảnh/audio nhúng). Hãy bớt tệp lớn hoặc dùng URL.' },
          413
        );
      }
      const id = crypto.randomUUID();
      const author = String(payload.author || '').trim().slice(0, 60) || 'Ẩn danh';
      const rawMax = Number(payload.maxAttempts);
      const maxAttempts = Number.isFinite(rawMax) && rawMax > 0 ? Math.min(10000, Math.floor(rawMax)) : null;
      const leaderboard = payload.leaderboard === false ? 0 : 1;
      const metric = normalizeMetric(payload.leaderboardMetric);
      const now = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO community_exams
         (id, title, subject, description, language, duration_minutes, question_count, author, max_attempts, leaderboard, leaderboard_metric, exam_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          id,
          title,
          String(exam.subject || '').slice(0, 100),
          String(exam.description || '').slice(0, 500),
          ['vi', 'en', 'other'].includes(exam.language) ? exam.language : 'vi',
          Number(exam.durationMinutes) || 45,
          exam.questions.length,
          author,
          maxAttempts,
          leaderboard,
          metric,
          examJson,
          now
        )
        .run();
      const row = await env.DB.prepare('SELECT e.*, 0 AS attempt_count FROM community_exams e WHERE e.id = ?').bind(id).first();
      return json({ ok: true, exam: mapSummary(row) }, 201);
    }
    return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
  }

  const examId = segments[0];
  if (!/^[a-zA-Z0-9-]{4,64}$/.test(examId)) return json({ ok: false, error: 'Mã đề không hợp lệ.' }, 400);
  const row = await env.DB.prepare(
    `SELECT e.*, (SELECT COUNT(*) FROM community_results r WHERE r.exam_id = e.id) AS attempt_count
     FROM community_exams e WHERE e.id = ?`
  )
    .bind(examId)
    .first();
  if (!row) return json({ ok: false, error: 'Không tìm thấy đề trong kho cộng đồng.' }, 404);

  // /api/community/:id
  if (segments.length === 1) {
    if (request.method !== 'GET') return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
    let exam = null;
    try {
      exam = JSON.parse(row.exam_json);
    } catch {
      exam = null;
    }
    if (!exam) return json({ ok: false, error: 'Đề trong kho bị lỗi dữ liệu.' }, 500);
    return json({ ok: true, exam: { ...mapSummary(row), exam } });
  }

  // /api/community/:id/results — GET: bảng xếp hạng, POST: ghi kết quả
  if (segments[1] === 'results') {
    if (request.method === 'GET') {
      const metric = normalizeMetric(url.searchParams.get('metric') || row.leaderboard_metric);
      const orderBy =
        metric === 'time'
          ? 'time_spent_sec ASC, (score / CASE WHEN max_score > 0 THEN max_score ELSE 1 END) DESC'
          : '(score / CASE WHEN max_score > 0 THEN max_score ELSE 1 END) DESC, time_spent_sec ASC';
      const result = await env.DB.prepare(
        `SELECT id, candidate_name, score, max_score, time_spent_sec, submitted_at FROM community_results
         WHERE exam_id = ? ORDER BY ${orderBy} LIMIT 100`
      )
        .bind(examId)
        .all();
      return json({
        ok: true,
        metric,
        leaderboard: (result.results || []).map((item) => ({
          id: item.id,
          candidateName: item.candidate_name || 'Ẩn danh',
          score: Number(item.score) || 0,
          maxScore: Number(item.max_score) || 0,
          timeSpentSec: Number(item.time_spent_sec) || 0,
          submittedAt: item.submitted_at,
        })),
      });
    }
    if (request.method === 'POST') {
      if (!isSameOrigin(request)) return json({ ok: false, error: 'Origin không hợp lệ.' }, 403);
      let payload;
      try {
        payload = await request.json();
      } catch {
        return json({ ok: false, error: 'Dữ liệu không hợp lệ.' }, 400);
      }
      if (!row.leaderboard && row.max_attempts === null) {
        return json({ ok: false, error: 'Đề này không nhận kết quả công khai.' }, 403);
      }
      const clientId = String(payload.clientId || '').slice(0, 80);
      const maxAttempts = row.max_attempts === null || row.max_attempts === undefined ? null : Number(row.max_attempts);
      if (maxAttempts && maxAttempts > 0) {
        const usedRow = await env.DB.prepare(
          'SELECT COUNT(*) AS used FROM community_results WHERE exam_id = ? AND client_id = ?'
        )
          .bind(examId, clientId)
          .first();
        const used = Number(usedRow?.used) || 0;
        if (!clientId || used >= maxAttempts) {
          return json({ ok: false, error: 'Bạn đã dùng hết số lần làm bài cho đề này.', used, maxAttempts }, 429);
        }
      }
      const score = Math.max(0, Number(payload.score) || 0);
      const maxScore = Math.max(0, Number(payload.maxScore) || 0);
      const timeSpentSec = Math.max(0, Math.round(Number(payload.timeSpentSec) || 0));
      const candidateName = String(payload.candidateName || '').trim().slice(0, 60) || 'Ẩn danh';
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO community_results (id, exam_id, client_id, candidate_name, score, max_score, time_spent_sec, submitted_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(id, examId, clientId, candidateName, score, maxScore, timeSpentSec, now, Date.now())
        .run();
      const usedRow = await env.DB.prepare('SELECT COUNT(*) AS used FROM community_results WHERE exam_id = ? AND client_id = ?')
        .bind(examId, clientId)
        .first();
      return json(
        {
          ok: true,
          entry: { id, candidateName, score, maxScore, timeSpentSec, submittedAt: now },
          used: Number(usedRow?.used) || 1,
          maxAttempts,
        },
        201
      );
    }
    return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
  }

  // /api/community/:id/attempts?clientId=...
  if (segments[1] === 'attempts') {
    if (request.method !== 'GET') return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
    const clientId = String(url.searchParams.get('clientId') || '').slice(0, 80);
    const maxAttempts = row.max_attempts === null || row.max_attempts === undefined ? null : Number(row.max_attempts);
    let used = 0;
    if (clientId) {
      const usedRow = await env.DB.prepare(
        'SELECT COUNT(*) AS used FROM community_results WHERE exam_id = ? AND client_id = ?'
      )
        .bind(examId, clientId)
        .first();
      used = Number(usedRow?.used) || 0;
    }
    return json({ ok: true, used, maxAttempts, remaining: maxAttempts ? Math.max(0, maxAttempts - used) : null });
  }

  return json({ ok: false, error: 'Không tìm thấy đường dẫn.' }, 404);
}

/* ---------- Team announcements ---------- */
async function sha256Hex(text) {
  const data = new TextEncoder().encode(String(text));
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function getAdminHash(env) {
  const row = await env.DB.prepare("SELECT value FROM team_config WHERE key = 'admin_hash'").first();
  return row ? String(row.value || '') : '';
}

async function isTeamToken(env, request) {
  const token = String(request.headers.get('x-team-token') || '').trim();
  if (!token) return false;
  if (env.ADMIN_TOKEN && token === String(env.ADMIN_TOKEN)) return true;
  const hash = await getAdminHash(env);
  if (hash && (await sha256Hex(token)) === hash) return true;
  // Phiên đăng nhập bằng mã xác thực (TOTP) hoặc mã khôi phục.
  try {
    const session = await env.DB.prepare('SELECT id FROM team_sessions WHERE token_hash = ? AND expires_at > ?')
      .bind(await sha256Hex(token), Date.now())
      .first();
    return Boolean(session);
  } catch {
    return false;
  }
}

/* ---------- Xác thực App Dashboard: mã xác thực (TOTP) + phiên đăng nhập ---------- */
const TEAM_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const TEAM_GUARD_MAX = 8;
const TEAM_GUARD_LOCK_MS = 5 * 60 * 1000;
const TOTP_BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function bytesToBase32(bytes) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += TOTP_BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += TOTP_BASE32[(value << (5 - bits)) & 31];
  return out;
}

function base32ToBytes(secret) {
  const clean = String(secret || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  const out = [];
  let bits = 0;
  let value = 0;
  for (const char of clean) {
    const idx = TOTP_BASE32.indexOf(char);
    if (idx < 0) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

async function generateTotpCode(secret, offset = 0) {
  const counter = Math.floor(Date.now() / 1000 / 30) + offset;
  const msg = new Uint8Array(8);
  const view = new DataView(msg.buffer);
  view.setUint32(0, Math.floor(counter / 0x100000000), false);
  view.setUint32(4, counter >>> 0, false);
  const key = await crypto.subtle.importKey('raw', base32ToBytes(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg));
  const index = (digest[digest.length - 1] & 0x0f) % digest.length;
  const code =
    ((digest[index] & 0x7f) << 24) |
    ((digest[index + 1] & 0xff) << 16) |
    ((digest[index + 2] & 0xff) << 8) |
    (digest[index + 3] & 0xff);
  return String(code % 1000000).padStart(6, '0');
}

async function verifyTotpCode(secret, codeInput) {
  const code = String(codeInput || '').replace(/\s+/g, '');
  if (!secret || !/^\d{6}$/.test(code)) return false;
  for (const offset of [-1, 0, 1]) {
    if ((await generateTotpCode(secret, offset)) === code) return true;
  }
  return false;
}

function normalizeRecoveryCode(input) {
  return String(input || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function generateRecoveryCodes(count = 8) {
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const bytes = crypto.getRandomValues(new Uint8Array(5));
    const raw = bytesToBase32(bytes).slice(0, 8);
    out.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
  }
  return out;
}

function parseRecoveryHashes(config) {
  try {
    const list = JSON.parse((config && config.admin_recovery_hashes) || '[]');
    return Array.isArray(list) ? list.filter((item) => typeof item === 'string' && item) : [];
  } catch {
    return [];
  }
}

async function consumeRecoveryCode(env, codeInput) {
  const config = await readTeamConfig(env);
  const hashes = parseRecoveryHashes(config);
  const normalized = normalizeRecoveryCode(codeInput);
  if (normalized.length < 6) return false;
  const hash = await sha256Hex(normalized);
  if (!hashes.includes(hash)) return false;
  await writeTeamConfig(env, 'admin_recovery_hashes', JSON.stringify(hashes.filter((item) => item !== hash)));
  return true;
}

function adminTotpUri(secret) {
  const issuer = 'Exam With Me';
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent('App Dashboard')}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

async function createTeamSession(env, label) {
  const now = Date.now();
  const token = `${crypto.randomUUID().replace(/-/g, '')}${crypto.randomUUID().replace(/-/g, '')}`;
  await env.DB.prepare('DELETE FROM team_sessions WHERE expires_at < ?').bind(now).run();
  await env.DB.prepare('INSERT INTO team_sessions (id, token_hash, label, expires_at, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), await sha256Hex(token), String(label || '').slice(0, 40), now + TEAM_SESSION_TTL_MS, now)
    .run();
  return { token, expiresAt: now + TEAM_SESSION_TTL_MS };
}

async function checkTeamGuard(env, key) {
  const row = await env.DB.prepare('SELECT fails, locked_until FROM team_guard WHERE key = ?').bind(key).first();
  if (!row) return null;
  const lockedUntil = Number(row.locked_until) || 0;
  if (lockedUntil > Date.now()) {
    const minutes = Math.max(1, Math.ceil((lockedUntil - Date.now()) / 60000));
    return { error: `Sai quá nhiều lần. Hãy thử lại sau ${minutes} phút.`, status: 429 };
  }
  return null;
}

async function teamGuardClear(env, key) {
  await env.DB.prepare('DELETE FROM team_guard WHERE key = ?').bind(key).run();
}

async function failTeamGuard(env, key) {
  const row = await env.DB.prepare('SELECT fails FROM team_guard WHERE key = ?').bind(key).first();
  const fails = (Number(row && row.fails) || 0) + 1;
  const locked = fails >= TEAM_GUARD_MAX;
  const lockedUntil = locked ? Date.now() + TEAM_GUARD_LOCK_MS : 0;
  await env.DB.prepare(
    'INSERT INTO team_guard (key, fails, locked_until) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET fails = excluded.fails, locked_until = excluded.locked_until'
  )
    .bind(key, locked ? 0 : fails, lockedUntil)
    .run();
  return locked
    ? `Sai quá nhiều lần. Tạm khóa đăng nhập trong ${Math.round(TEAM_GUARD_LOCK_MS / 60000)} phút.`
    : `Thông tin xác thực không đúng. Còn ${TEAM_GUARD_MAX - fails} lần thử.`;
}

function mapAnnouncement(row) {
  let data = {};
  try {
    data = JSON.parse(row.data_json);
  } catch {
    data = {};
  }
  return {
    ...data,
    id: row.id,
    title: row.title,
    category: row.category || 'announcement',
    summary: row.summary || '',
    body: row.body || '',
    published: Boolean(row.published),
    pinned: Boolean(row.pinned),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const ANNOUNCEMENT_CATEGORIES = ['update', 'tournament', 'bugfix', 'announcement'];
const MAX_ANNOUNCEMENT_BYTES = 3_600_000;

function sanitizeAnnouncement(payload, existing) {
  const base = existing || {};
  const src = payload && typeof payload === 'object' ? payload : {};
  const pick = (key, fallback) => (src[key] !== undefined ? src[key] : fallback);
  const clean = {
    title: String(pick('title', base.title || '')).trim().slice(0, 200),
    category: ANNOUNCEMENT_CATEGORIES.includes(pick('category', base.category)) ? pick('category', base.category) : 'announcement',
    summary: String(pick('summary', base.summary || '')).slice(0, 400),
    body: String(pick('body', base.body || '')).slice(0, 30000),
    author: String(pick('author', base.author || 'Rynrie Studio | VN')).slice(0, 80),
    published: Boolean(pick('published', base.published ?? true)),
    pinned: Boolean(pick('pinned', base.pinned ?? false)),
    accentColor: String(pick('accentColor', base.accentColor || '')).slice(0, 32),
    backgroundColor: String(pick('backgroundColor', base.backgroundColor || '')).slice(0, 32),
    backgroundImage: String(pick('backgroundImage', base.backgroundImage || '')).slice(0, 1_400_000),
    logoUrl: String(pick('logoUrl', base.logoUrl || '')).slice(0, 1_400_000),
    imageUrl: String(pick('imageUrl', base.imageUrl || '')).slice(0, 1_400_000),
    videoUrl: String(pick('videoUrl', base.videoUrl || '')).slice(0, 500),
    links: (Array.isArray(pick('links', base.links)) ? pick('links', base.links) : [])
      .slice(0, 12)
      .map((item) => ({ id: String(item?.id || crypto.randomUUID()), url: String(item?.url || '').slice(0, 500) }))
      .filter((item) => /^https?:\/\//i.test(item.url)),
    titleStyle: pick('titleStyle', base.titleStyle) || {},
    bodyStyle: pick('bodyStyle', base.bodyStyle) || {},
  };
  return clean;
}

async function handleTeam(request, env, segments) {
  if (!(await ensureSchema(env))) return json({ ok: false, error: 'Chưa cấu hình lưu trữ.' }, 503);
  const action = segments[0] || '';
  if (request.method === 'GET' && action === 'status') {
    const [hash, config] = await Promise.all([getAdminHash(env), readTeamConfig(env)]);
    return json({
      ok: true,
      needsSetup: !env.ADMIN_TOKEN && !hash,
      hasEnvToken: Boolean(env.ADMIN_TOKEN),
      totpEnabled: config.admin_totp_enabled === '1' && Boolean(config.admin_totp_secret),
    });
  }
  if (request.method === 'POST' && action === 'setup') {
    if (!isSameOrigin(request)) return json({ ok: false, error: 'Origin không hợp lệ.' }, 403);
    if (env.ADMIN_TOKEN) return json({ ok: false, error: 'Đội ngũ đã dùng mã bí mật ADMIN_TOKEN. Hãy đăng nhập bằng mã đó.' }, 400);
    if (await getAdminHash(env)) return json({ ok: false, error: 'Mật khẩu đội ngũ đã được tạo trước đó.' }, 409);
    const payload = await safeJson(request);
    if (!payload) return json({ ok: false, error: 'Dữ liệu không hợp lệ.' }, 400);
    const token = String(payload?.token || '').trim();
    if (token.length < 6) return json({ ok: false, error: 'Mật khẩu cần ít nhất 6 kí tự.' }, 400);
    await env.DB.prepare("INSERT INTO team_config (key, value) VALUES ('admin_hash', ?)").bind(await sha256Hex(token)).run();
    return json({ ok: true });
  }
  if (request.method === 'POST' && action === 'login') {
    if (!isSameOrigin(request)) return json({ ok: false, error: 'Origin không hợp lệ.' }, 403);
    const locked = await checkTeamGuard(env, 'password');
    if (locked) return json({ ok: false, error: locked.error }, locked.status);
    const payload = await safeJson(request);
    const token = String(payload?.token || '').trim();
    if (!token) return json({ ok: false, error: 'Hãy nhập mật khẩu đội ngũ.' }, 400);
    let ok = false;
    if (env.ADMIN_TOKEN && token === String(env.ADMIN_TOKEN)) ok = true;
    else {
      const hash = await getAdminHash(env);
      if (hash && (await sha256Hex(token)) === hash) ok = true;
    }
    if (!ok) return json({ ok: false, error: await failTeamGuard(env, 'password') }, 401);
    await teamGuardClear(env, 'password');
    return json({ ok: true });
  }
  if (request.method === 'POST' && action === 'totp') {
    if (!isSameOrigin(request)) return json({ ok: false, error: 'Origin không hợp lệ.' }, 403);
    const config = await readTeamConfig(env);
    const enabled = config.admin_totp_enabled === '1' && Boolean(config.admin_totp_secret);
    if (!enabled) {
      return json({ ok: false, error: 'Chưa bật xác minh bằng mã xác thực. Hãy đăng nhập bằng mật khẩu và bật trong mục Bảo mật.' }, 400);
    }
    const locked = await checkTeamGuard(env, 'totp');
    if (locked) return json({ ok: false, error: locked.error }, locked.status);
    const payload = await safeJson(request);
    const code = String(payload?.code || '').trim();
    if (!code) return json({ ok: false, error: 'Hãy nhập mã xác thực 6 chữ số hoặc mã khôi phục.' }, 400);
    let ok = await verifyTotpCode(config.admin_totp_secret, code);
    if (!ok) ok = await consumeRecoveryCode(env, code);
    if (!ok) return json({ ok: false, error: await failTeamGuard(env, 'totp') }, 401);
    await teamGuardClear(env, 'totp');
    const session = await createTeamSession(env, 'totp');
    return json({ ok: true, token: session.token, expiresAt: session.expiresAt });
  }
  if (request.method === 'POST' && action === 'logout') {
    if (!isSameOrigin(request)) return json({ ok: false, error: 'Origin không hợp lệ.' }, 403);
    const token = String(request.headers.get('x-team-token') || '').trim();
    if (token.length > 20) {
      await env.DB.prepare('DELETE FROM team_sessions WHERE token_hash = ?').bind(await sha256Hex(token)).run();
    }
    return json({ ok: true });
  }
  if (request.method === 'GET' && action === 'session') {
    if (!(await isTeamToken(env, request))) return json({ ok: false, error: 'Cần mật khẩu đội ngũ hợp lệ.' }, 401);
    const config = await readTeamConfig(env);
    return json({
      ok: true,
      totpEnabled: config.admin_totp_enabled === '1' && Boolean(config.admin_totp_secret),
      recoveryCodesLeft: parseRecoveryHashes(config).length,
    });
  }
  return json({ ok: false, error: 'Không tìm thấy đường dẫn.' }, 404);
}

async function handleAnnouncements(request, env, url, segments) {
  if (!(await ensureSchema(env))) return json({ ok: false, error: 'Chưa cấu hình lưu trữ thông báo.' }, 503);

  if (segments.length === 0) {
    if (request.method === 'GET') {
      const admin = await isTeamToken(env, request);
      const wantAll = admin && url.searchParams.get('all') === '1';
      const result = await env.DB.prepare(
        `SELECT * FROM announcements ${wantAll ? '' : 'WHERE published = 1'} ORDER BY pinned DESC, updated_at DESC LIMIT 100`
      ).all();
      return json({ ok: true, admin, announcements: (result.results || []).map(mapAnnouncement) });
    }
    if (request.method === 'POST') {
      if (!isSameOrigin(request)) return json({ ok: false, error: 'Origin không hợp lệ.' }, 403);
      if (!(await isTeamToken(env, request))) return json({ ok: false, error: 'Cần mật khẩu đội ngũ hợp lệ.' }, 401);
      let payload;
      try {
        payload = await request.json();
      } catch {
        return json({ ok: false, error: 'Dữ liệu không hợp lệ.' }, 400);
      }
      const clean = sanitizeAnnouncement(payload, null);
      if (!clean.title) return json({ ok: false, error: 'Thông báo cần có tiêu đề.' }, 400);
      const dataJson = JSON.stringify(clean);
      if (dataJson.length > MAX_ANNOUNCEMENT_BYTES) {
        return json({ ok: false, error: 'Thông báo quá lớn (ảnh/logo/background quá nặng). Hãy dùng ảnh nhẹ hơn.' }, 413);
      }
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const item = { ...clean, id, createdAt: now, updatedAt: now };
      await env.DB.prepare(
        'INSERT INTO announcements (id, title, category, summary, body, data_json, published, pinned, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      )
        .bind(id, item.title, item.category, item.summary, item.body, JSON.stringify(item), item.published ? 1 : 0, item.pinned ? 1 : 0, now, now)
        .run();
      return json({ ok: true, announcement: item }, 201);
    }
    return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
  }

  const id = segments[0];
  if (!/^[a-zA-Z0-9-]{4,64}$/.test(id)) return json({ ok: false, error: 'Mã thông báo không hợp lệ.' }, 400);
  const row = await env.DB.prepare('SELECT * FROM announcements WHERE id = ?').bind(id).first();
  if (!row) return json({ ok: false, error: 'Không tìm thấy thông báo.' }, 404);

  if (request.method === 'GET') {
    const admin = await isTeamToken(env, request);
    if (!row.published && !admin) return json({ ok: false, error: 'Không tìm thấy thông báo.' }, 404);
    return json({ ok: true, announcement: mapAnnouncement(row) });
  }
  if (request.method === 'PUT' || request.method === 'PATCH') {
    if (!isSameOrigin(request)) return json({ ok: false, error: 'Origin không hợp lệ.' }, 403);
    if (!(await isTeamToken(env, request))) return json({ ok: false, error: 'Cần mật khẩu đội ngũ hợp lệ.' }, 401);
    let payload;
    try {
      payload = await request.json();
    } catch {
      return json({ ok: false, error: 'Dữ liệu không hợp lệ.' }, 400);
    }
    const existing = mapAnnouncement(row);
    const clean = sanitizeAnnouncement(payload, existing);
    if (!clean.title) return json({ ok: false, error: 'Thông báo cần có tiêu đề.' }, 400);
    const now = new Date().toISOString();
    const item = { ...clean, id, createdAt: existing.createdAt, updatedAt: now };
    const dataJson = JSON.stringify(item);
    if (dataJson.length > MAX_ANNOUNCEMENT_BYTES) {
      return json({ ok: false, error: 'Thông báo quá lớn (ảnh/logo/background quá nặng). Hãy dùng ảnh nhẹ hơn.' }, 413);
    }
    await env.DB.prepare(
      'UPDATE announcements SET title = ?, category = ?, summary = ?, body = ?, data_json = ?, published = ?, pinned = ?, updated_at = ? WHERE id = ?'
    )
      .bind(item.title, item.category, item.summary, item.body, dataJson, item.published ? 1 : 0, item.pinned ? 1 : 0, now, id)
      .run();
    return json({ ok: true, announcement: item });
  }
  if (request.method === 'DELETE') {
    if (!isSameOrigin(request)) return json({ ok: false, error: 'Origin không hợp lệ.' }, 403);
    if (!(await isTeamToken(env, request))) return json({ ok: false, error: 'Cần mật khẩu đội ngũ hợp lệ.' }, 401);
    await env.DB.prepare('DELETE FROM announcements WHERE id = ?').bind(id).run();
    return json({ ok: true });
  }
  return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
}

/* ---------- Trình duyệt học tập: tìm kiếm Web / YouTube / đọc trang ---------- */
function decodeEntities(input) {
  return String(input || '')
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, num) => String.fromCodePoint(Number(num)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&hellip;/gi, '…')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–');
}

function stripTags(html) {
  return decodeEntities(String(html || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function decodeJsString(value) {
  try {
    return JSON.parse(`"${String(value || '')}"`);
  } catch {
    return String(value || '');
  }
}

function safeBase64UrlDecode(value) {
  try {
    const normalized = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    return atob(padded);
  } catch {
    return '';
  }
}

function decodeBingUrl(raw) {
  let url = decodeEntities(raw || '');
  try {
    const parsed = new URL(url);
    const u = parsed.searchParams.get('u');
    if (parsed.hostname.endsWith('bing.com') && u) {
      const decoded = u.startsWith('a1') ? safeBase64UrlDecode(u.slice(2)) : safeBase64UrlDecode(u);
      if (/^https?:\/\//i.test(decoded)) url = decoded;
    }
  } catch {
    // giữ URL gốc
  }
  return url;
}

async function handleWebSearch(request, url) {
  if (request.method !== 'GET') return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
  const query = String(url.searchParams.get('q') || '').trim().slice(0, 200);
  if (!query) return json({ ok: false, error: 'Hãy nhập nội dung cần tìm.' }, 400);
  try {
    const response = await fetchWithTimeout(
      `https://www.bing.com/search?q=${encodeURIComponent(query)}&setlang=vi&count=12`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
          'Accept-Language': 'vi,en;q=0.8',
          Accept: 'text/html,application/xhtml+xml',
        },
      },
      15000
    );
    if (!response.ok) return json({ ok: false, error: `Máy tìm kiếm trả về lỗi ${response.status}.` }, 502);
    const html = await response.text();
    const results = [];
    const blocks = html.match(/<li class="b_algo"[\s\S]*?<\/li>/g) || [];
    for (const block of blocks) {
      const link = /<h2[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(block);
      if (!link) continue;
      const target = decodeBingUrl(link[1]);
      if (!/^https?:\/\//i.test(target)) continue;
      const title = stripTags(link[2]);
      if (!title) continue;
      const para = /<p[^>]*>([\s\S]*?)<\/p>/.exec(block);
      const snippet = para ? stripTags(para[1]) : '';
      let site = '';
      try {
        site = new URL(target).hostname.replace(/^www\./, '');
      } catch {
        site = '';
      }
      if (!results.some((item) => item.url === target)) results.push({ title, url: target, snippet, site });
      if (results.length >= 12) break;
    }
    return json({ ok: true, query, results });
  } catch (error) {
    return json({ ok: false, error: `Không tìm kiếm được: ${String((error && error.message) || error)}` }, 502);
  }
}

async function handleWebRead(request, url) {
  if (request.method !== 'GET') return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
  let target;
  try {
    target = new URL(String(url.searchParams.get('url') || ''));
  } catch {
    return json({ ok: false, error: 'URL không hợp lệ.' }, 400);
  }
  if (!['http:', 'https:'].includes(target.protocol)) return json({ ok: false, error: 'Chỉ hỗ trợ địa chỉ http/https.' }, 400);
  if (isPrivateHost(target.hostname)) return json({ ok: false, error: 'Không đọc địa chỉ nội bộ.' }, 400);
  try {
    const response = await fetchWithTimeout(
      target.toString(),
      {
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
          'Accept-Language': 'vi,en;q=0.8',
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5',
        },
      },
      18000
    );
    if (!response.ok) return json({ ok: false, error: `Trang trả về lỗi ${response.status}.` }, 502);
    const contentType = String(response.headers.get('content-type') || '').toLowerCase();
    if (!/text\/html|application\/xhtml|text\/plain/.test(contentType)) {
      return json({ ok: false, error: 'Trang này không phải văn bản HTML để đọc. Hãy mở trong cửa sổ trình duyệt.' }, 415);
    }
    const raw = (await response.text()).slice(0, 1_800_000);
    const finalUrl = response.url || target.toString();
    let siteName = target.hostname.replace(/^www\./, '');
    try {
      siteName = new URL(finalUrl).hostname.replace(/^www\./, '');
    } catch {
      // giữ hostname gốc
    }
    if (/text\/plain/.test(contentType)) {
      const text = decodeEntities(raw).replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 18000);
      return json({ ok: true, url: finalUrl, title: siteName, siteName, text });
    }
    const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(raw);
    const ogTitle = /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i.exec(raw);
    const descMatch =
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i.exec(raw) ||
      /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']*)["']/i.exec(raw);
    const title = stripTags(ogTitle?.[1] || titleMatch?.[1] || siteName).slice(0, 200);
    const description = descMatch ? decodeEntities(descMatch[1]).slice(0, 400) : '';
    const articleMatch = /<article[^>]*>([\s\S]*?)<\/article>/i.exec(raw) || /<main[^>]*>([\s\S]*?)<\/main>/i.exec(raw);
    const bodyMatch = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(raw);
    let content = (articleMatch && articleMatch[1].length > 300 ? articleMatch[1] : bodyMatch?.[1] || raw);
    content = content
      .replace(/<(script|style|noscript|svg|nav|header|footer|aside|form|iframe|canvas|template)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|section|article|h[1-6]|li|tr|blockquote)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ');
    let text = decodeEntities(content)
      .replace(/[ \t\f\v]+/g, ' ')
      .replace(/ *\n */g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (text.length < 80 && description) text = description;
    text = text.slice(0, 18000);
    return json({ ok: true, url: finalUrl, title, siteName, description, text });
  } catch (error) {
    return json({ ok: false, error: `Không đọc được trang: ${String((error && error.message) || error)}` }, 502);
  }
}

async function handleYouTubeSearch(request, url) {
  if (request.method !== 'GET') return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
  const query = String(url.searchParams.get('q') || '').trim().slice(0, 160);
  if (!query) return json({ ok: false, error: 'Hãy nhập nội dung cần tìm trên YouTube.' }, 400);
  try {
    const response = await fetchWithTimeout(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=vi&gl=VN`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
          'Accept-Language': 'vi,en;q=0.8',
        },
      },
      18000
    );
    if (!response.ok) return json({ ok: false, error: `YouTube trả về lỗi ${response.status}.` }, 502);
    const html = await response.text();
    const matches = Array.from(html.matchAll(/"videoRenderer":\{"videoId":"([\w-]{11})"/g));
    const results = [];
    for (let i = 0; i < matches.length && results.length < 14; i += 1) {
      const match = matches[i];
      const start = match.index || 0;
      const end = i + 1 < matches.length ? matches[i + 1].index || start + 6000 : start + 6000;
      const slice = html.slice(start, Math.min(end, start + 9000));
      const titleMatch = /"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/.exec(slice);
      if (!titleMatch) continue;
      const ownerMatch = /"ownerText":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/.exec(slice);
      const lengthMatch =
        /"lengthText":\{"accessibility":\{"accessibilityData":\{"label":"((?:[^"\\]|\\.)*)"/.exec(slice) ||
        /"lengthText":\{"simpleText":"([^"]+)"/.exec(slice);
      const videoId = match[1];
      results.push({
        videoId,
        title: decodeJsString(titleMatch[1]),
        channel: ownerMatch ? decodeJsString(ownerMatch[1]) : 'YouTube',
        duration: lengthMatch ? decodeJsString(lengthMatch[1]).replace(/^\d+:\d+\s*[·-]?\s*/, '') : '',
        thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${videoId}`,
      });
    }
    return json({ ok: true, query, results });
  } catch (error) {
    return json({ ok: false, error: `Không tìm được video YouTube: ${String((error && error.message) || error)}` }, 502);
  }
}

/* ---------- CAPTCHA (Cloudflare Turnstile) ---------- */
async function handleCaptchaVerify(request, env) {
  if (request.method !== 'POST') return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
  let payload;
  try {
    payload = await request.json();
  } catch {
    return json({ ok: false, error: 'Dữ liệu không hợp lệ.' }, 400);
  }
  const token = String(payload?.token || '').trim();
  if (!token) return json({ ok: false, error: 'Thiếu mã xác thực CAPTCHA.' }, 400);
  const secret = String(env.TURNSTILE_SECRET_KEY || '').trim();
  if (!secret) {
    return json({
      ok: false,
      configured: false,
      error: 'Chưa cấu hình TURNSTILE_SECRET_KEY trên máy chủ. Ứng dụng sẽ tự chuyển sang mã xác thực nội bộ.',
    });
  }
  try {
    const form = new URLSearchParams();
    form.append('secret', secret);
    form.append('response', token);
    const ip = request.headers.get('CF-Connecting-IP');
    if (ip) form.append('remoteip', ip);
    const response = await fetchWithTimeout(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form.toString() },
      12000
    );
    const data = await response.json().catch(() => ({}));
    if (data && data.success) {
      await bumpCaptchaStat(env, 'turnstile', true);
      return json({ ok: true, configured: true });
    }
    await bumpCaptchaStat(env, 'turnstile', false);
    return json({ ok: false, configured: true, error: 'CAPTCHA không hợp lệ hoặc đã hết hạn. Hãy thử lại.', codes: data?.['error-codes'] || [] }, 400);
  } catch (error) {
    return json({
      ok: false,
      configured: true,
      error: `Không xác minh được CAPTCHA: ${String((error && error.message) || error)}`,
    }, 502);
  }
}

/* ---------- Gửi mã xác minh qua email (Resend, tùy chọn) ---------- */
const CODE_PURPOSE_LABEL = {
  register: 'đăng ký tài khoản',
  reset: 'đặt lại mật khẩu',
  verify: 'xác minh email',
  '2fa': 'xác minh 2 lớp',
};

async function handleAuthSendCode(request, env) {
  if (request.method !== 'POST') return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
  if (!isSameOrigin(request)) return json({ ok: false, error: 'Origin không hợp lệ.' }, 403);
  let payload;
  try {
    payload = await request.json();
  } catch {
    return json({ ok: false, error: 'Dữ liệu không hợp lệ.' }, 400);
  }
  const email = String(payload?.email || '').trim().toLowerCase().slice(0, 180);
  const code = String(payload?.code || '').trim();
  const purpose = ['register', 'reset', 'verify', '2fa'].includes(payload?.purpose) ? payload.purpose : 'verify';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ ok: false, error: 'Email không hợp lệ.' }, 400);
  if (!/^\d{6}$/.test(code)) return json({ ok: false, error: 'Mã xác minh phải gồm 6 chữ số.' }, 400);

  const apiKey = String(env.RESEND_API_KEY || '').trim();
  if (!apiKey) {
    return json({
      ok: false,
      configured: false,
      sent: false,
      message: 'Chưa cấu hình dịch vụ gửi mail (RESEND_API_KEY). Mã xác minh đang hiển thị ngay trong ứng dụng để bạn dùng.',
    });
  }

  try {
    if (await ensureSchema(env)) {
      const cutoff = Date.now() - 10 * 60 * 1000;
      const row = await env.DB.prepare('SELECT COUNT(*) AS used FROM email_sends WHERE email = ? AND sent_at >= ?').bind(email, cutoff).first();
      if (Number(row?.used) > 5) {
        return json({ ok: false, configured: true, sent: false, message: 'Bạn đã yêu cầu gửi mã quá nhiều lần. Hãy đợi ít phút rồi thử lại.' }, 429);
      }
      await env.DB.prepare('DELETE FROM email_sends WHERE sent_at < ?').bind(Date.now() - 24 * 60 * 60 * 1000).run();
      await env.DB.prepare('INSERT INTO email_sends (email, purpose, sent_at) VALUES (?, ?, ?)').bind(email, purpose, Date.now()).run();
    }
    const label = CODE_PURPOSE_LABEL[purpose] || 'xác minh';
    const from = String(env.MAIL_FROM || 'Exam With Me <onboarding@resend.dev>').trim();
    const response = await fetchWithTimeout(
      'https://api.resend.com/emails',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from,
          to: [email],
          subject: `Mã xác minh Exam With Me: ${code}`,
          html: `<div style="font-family:Arial,sans-serif;line-height:1.6"><h2>Exam With Me · Rynrie Studio</h2><p>Mã xác minh để ${label} của bạn là:</p><p style="font-size:30px;font-weight:800;letter-spacing:8px">${code}</p><p>Mã có hiệu lực trong 10 phút. Nếu bạn không yêu cầu mã này, hãy bỏ qua email.</p></div>`,
        }),
      },
      15000
    );
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return json({ ok: false, configured: true, sent: false, message: `Không gửi được email: ${data?.message || data?.error || `lỗi ${response.status}`}` });
    }
    return json({ ok: true, configured: true, sent: true, message: 'Đã gửi mã xác minh tới email của bạn.' });
  } catch (error) {
    return json({ ok: false, configured: true, sent: false, message: `Không gửi được email: ${String((error && error.message) || error)}` });
  }
}

/* ---------- App Dashboard: hoạt động tài khoản (ẩn danh), sự kiện, clients, cập nhật, báo lỗi, CAPTCHA ---------- */
const ACTIVITY_PROVIDERS = ['google', 'email', 'local'];
const EVENT_TYPES = ['event', 'exam', 'tournament', 'workshop', 'other'];
const BUG_STATUSES = ['new', 'investigating', 'fixed', 'closed'];
const BUG_CATEGORIES = ['bug', 'ui', 'feature', 'other'];
const BUG_SEVERITIES = ['low', 'medium', 'high', 'critical'];
const CAPTCHA_PROVIDERS = ['auto', 'local', 'turnstile'];
const RELEASE_CHANNELS = ['stable', 'beta'];

function clampText(value, max) {
  return String(value ?? '').trim().slice(0, max);
}

function clampLine(value, max) {
  return String(value ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, max);
}

async function safeJson(request) {
  try {
    const data = await request.json();
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}

async function readTeamConfig(env) {
  const result = await env.DB.prepare('SELECT key, value FROM team_config').all();
  const out = {};
  for (const row of result.results || []) out[row.key] = String(row.value ?? '');
  return out;
}

async function writeTeamConfig(env, key, value) {
  await env.DB.prepare('INSERT INTO team_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .bind(key, String(value ?? ''))
    .run();
}

const ONLINE_WINDOW_MS = 90 * 1000;

function accountStatus(lastSeen, now) {
  const diff = now - Number(lastSeen || 0);
  if (diff <= ONLINE_WINDOW_MS) return 'online';
  if (diff <= 7 * 24 * 60 * 60 * 1000) return 'active';
  if (diff <= 30 * 24 * 60 * 60 * 1000) return 'idle';
  return 'inactive';
}

function accountRef(id) {
  return `#${String(id || '').slice(-6).toUpperCase()}`;
}

function mapAccount(row, now) {
  let usage = {};
  try {
    usage = JSON.parse(row.usage_json || '{}') || {};
  } catch {
    usage = {};
  }
  const topUsage = Object.entries(usage)
    .map(([key, count]) => ({ key, count: Number(count) || 0 }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);
  return {
    id: row.id,
    ref: accountRef(row.id),
    provider: ACTIVITY_PROVIDERS.includes(row.provider) ? row.provider : 'local',
    status: accountStatus(row.last_seen, now),
    platform: row.platform === 'desktop' ? 'desktop' : 'web',
    appVersion: row.app_version || '',
    firstSeen: Number(row.first_seen) || 0,
    lastSeen: Number(row.last_seen) || 0,
    sessions: Number(row.sessions) || 0,
    events: Number(row.events) || 0,
    lastPage: row.last_page || '',
    topUsage,
  };
}

function mapAppEvent(row) {
  return {
    id: row.id,
    title: row.title || '',
    description: row.description || '',
    date: row.event_date || '',
    endDate: row.end_date || '',
    location: row.location || '',
    type: EVENT_TYPES.includes(row.type) ? row.type : 'event',
    link: row.link || '',
    published: Boolean(row.published),
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
  };
}

function mapClient(row) {
  return {
    id: row.id,
    name: row.name || '',
    platform: row.platform === 'desktop' ? 'desktop' : 'web',
    clientId: row.client_id || '',
    note: row.note || '',
    enabled: Boolean(row.enabled),
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
  };
}

function mapRelease(row) {
  return {
    id: row.id,
    version: row.version || '',
    channel: RELEASE_CHANNELS.includes(row.channel) ? row.channel : 'stable',
    title: row.title || '',
    notes: row.notes || '',
    downloadUrl: row.download_url || '',
    published: Boolean(row.published),
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
  };
}

function mapBug(row) {
  return {
    id: row.id,
    title: row.title || '',
    description: row.description || '',
    category: BUG_CATEGORIES.includes(row.category) ? row.category : 'bug',
    severity: BUG_SEVERITIES.includes(row.severity) ? row.severity : 'medium',
    page: row.page || '',
    platform: row.platform || '',
    appVersion: row.app_version || '',
    reporterRef: row.reporter_ref || '',
    status: BUG_STATUSES.includes(row.status) ? row.status : 'new',
    adminNote: row.admin_note || '',
    createdAt: Number(row.created_at) || 0,
    updatedAt: Number(row.updated_at) || 0,
  };
}

async function bumpCaptchaStat(env, provider, success) {
  try {
    if (!(await ensureSchema(env))) return;
    const day = new Date().toISOString().slice(0, 10);
    const field = success ? 'success' : 'fail';
    await env.DB.prepare(
      `INSERT INTO captcha_stats (day, provider, success, fail) VALUES (?, ?, ?, ?) ON CONFLICT(day, provider) DO UPDATE SET ${field} = ${field} + 1`
    )
      .bind(day, provider, success ? 1 : 0, success ? 0 : 1)
      .run();
  } catch {
    // Không để thống kê làm hỏng CAPTCHA.
  }
}

/* Ẩn danh: chỉ nhận mã theo dõi ngẫu nhiên, KHÔNG nhận email/tên/mật khẩu/mã tài khoản. */
async function handleActivityTrack(request, env) {
  if (request.method !== 'POST') return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
  if (!isSameOrigin(request)) return json({ ok: false, error: 'Origin không hợp lệ.' }, 403);
  if (!(await ensureSchema(env))) return json({ ok: false, error: 'Chưa cấu hình lưu trữ.' }, 503);
  const payload = await safeJson(request);
  if (!payload) return json({ ok: false, error: 'Dữ liệu không hợp lệ.' }, 400);
  const id = String(payload.id || '').trim();
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(id)) return json({ ok: false, error: 'Mã theo dõi không hợp lệ.' }, 400);
  const provider = ACTIVITY_PROVIDERS.includes(payload.provider) ? payload.provider : 'local';
  const platform = payload.platform === 'desktop' ? 'desktop' : 'web';
  const appVersion = clampLine(payload.appVersion, 24);
  const event = clampLine(payload.event, 32) || 'session';
  const page = clampLine(payload.page, 40);
  const now = Date.now();
  const isSession = event === 'session';
  // Nhịp hiện diện (heartbeat) chỉ cập nhật thời điểm hoạt động, không tăng bộ đếm sử dụng.
  const isHeartbeat = event === 'heartbeat';
  const usageKey = page ? `page:${page}` : isSession || isHeartbeat ? '' : `event:${event}`;
  const initialUsage = usageKey ? { [usageKey]: 1 } : {};
  // INSERT OR IGNORE + UPDATE để hai yêu cầu đồng thời không gây lỗi khóa trùng.
  await env.DB.prepare(
    'INSERT OR IGNORE INTO account_activity (id, provider, status, platform, app_version, first_seen, last_seen, sessions, events, usage_json, last_page) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  )
    .bind(id, provider, 'active', platform, appVersion, now, now, isSession ? 1 : 0, isHeartbeat ? 0 : 1, JSON.stringify(initialUsage), page)
    .run();
  const row = await env.DB.prepare('SELECT * FROM account_activity WHERE id = ?').bind(id).first();
  if (row && Number(row.first_seen) !== now) {
    let usage = {};
    try {
      usage = JSON.parse(row.usage_json || '{}') || {};
    } catch {
      usage = {};
    }
    if (usageKey) {
      usage[usageKey] = (Number(usage[usageKey]) || 0) + 1;
      const keys = Object.keys(usage);
      if (keys.length > 80) {
        keys.sort((a, b) => (Number(usage[a]) || 0) - (Number(usage[b]) || 0));
        delete usage[keys[0]];
      }
    }
    await env.DB.prepare(
      'UPDATE account_activity SET provider = ?, platform = ?, app_version = ?, last_seen = ?, sessions = sessions + ?, events = events + ?, usage_json = ?, last_page = ? WHERE id = ?'
    )
      .bind(provider, platform, appVersion || row.app_version || '', Math.max(now, Number(row.last_seen) || 0), isSession ? 1 : 0, isHeartbeat ? 0 : 1, JSON.stringify(usage), page || row.last_page || '', id)
      .run();
  }
  return json({ ok: true });
}

async function readAppBroadcast(env) {
  const config = await readTeamConfig(env);
  try {
    const parsed = JSON.parse(config.app_broadcast || 'null');
    if (parsed && typeof parsed === 'object' && parsed.active && parsed.message) {
      return {
        id: String(parsed.id || ''),
        message: String(parsed.message || ''),
        level: ['info', 'success', 'warning'].includes(parsed.level) ? parsed.level : 'info',
        active: true,
        updatedAt: Number(parsed.updatedAt) || 0,
      };
    }
  } catch {
    // bỏ qua cấu hình hỏng
  }
  return null;
}

/* Đồng bộ hai chiều thời gian thực giữa ứng dụng và App Dashboard:
   - ứng dụng gửi nhịp hiện diện (đang mở, trang đang xem) để dashboard thấy ngay
   - máy chủ trả thông báo trực tiếp (broadcast) mà quản trị viên đang bật, nếu có. */
async function handleAppSync(request, env) {
  if (request.method !== 'POST') return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
  if (!isSameOrigin(request)) return json({ ok: false, error: 'Origin không hợp lệ.' }, 403);
  if (!(await ensureSchema(env))) return json({ ok: false, error: 'Chưa cấu hình lưu trữ.' }, 503);
  const payload = await safeJson(request);
  if (!payload) return json({ ok: false, error: 'Dữ liệu không hợp lệ.' }, 400);
  const id = String(payload.id || '').trim();
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(id)) return json({ ok: false, error: 'Mã theo dõi không hợp lệ.' }, 400);
  const provider = ACTIVITY_PROVIDERS.includes(payload.provider) ? payload.provider : 'local';
  const platform = payload.platform === 'desktop' ? 'desktop' : 'web';
  const appVersion = clampLine(payload.appVersion, 24);
  const page = clampLine(payload.page, 40);
  const now = Date.now();
  await env.DB.prepare(
    'INSERT OR IGNORE INTO account_activity (id, provider, status, platform, app_version, first_seen, last_seen, sessions, events, usage_json, last_page) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)'
  )
    .bind(id, provider, 'active', platform, appVersion, now, now, '{}', page)
    .run();
  await env.DB.prepare(
    'UPDATE account_activity SET provider = ?, platform = ?, app_version = CASE WHEN ? = \'\' THEN app_version ELSE ? END, last_seen = ?, last_page = CASE WHEN ? = \'\' THEN last_page ELSE ? END WHERE id = ?'
  )
    .bind(provider, platform, appVersion, appVersion, now, page, page, id)
    .run();
  const broadcast = await readAppBroadcast(env);
  return json({ ok: true, now, broadcast });
}

async function handleCaptchaLocalLog(request, env) {
  if (request.method !== 'POST') return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
  if (!isSameOrigin(request)) return json({ ok: false, error: 'Origin không hợp lệ.' }, 403);
  const payload = await safeJson(request);
  if (!payload) return json({ ok: false, error: 'Dữ liệu không hợp lệ.' }, 400);
  await bumpCaptchaStat(env, 'local', Boolean(payload.success));
  return json({ ok: true });
}

async function handleBugReportCreate(request, env) {
  if (request.method !== 'POST') return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
  if (!isSameOrigin(request)) return json({ ok: false, error: 'Origin không hợp lệ.' }, 403);
  if (!(await ensureSchema(env))) return json({ ok: false, error: 'Chưa cấu hình lưu trữ.' }, 503);
  const payload = await safeJson(request);
  if (!payload) return json({ ok: false, error: 'Dữ liệu không hợp lệ.' }, 400);
  const title = clampLine(payload.title, 160);
  const description = clampText(payload.description, 4000);
  if (title.length < 3) return json({ ok: false, error: 'Hãy nhập tiêu đề lỗi (ít nhất 3 kí tự).' }, 400);
  if (description.length < 5) return json({ ok: false, error: 'Hãy mô tả lỗi (ít nhất 5 kí tự).' }, 400);
  const category = BUG_CATEGORIES.includes(payload.category) ? payload.category : 'bug';
  const severity = BUG_SEVERITIES.includes(payload.severity) ? payload.severity : 'medium';
  const page = clampLine(payload.page, 40);
  const platform = clampLine(payload.platform, 24);
  const appVersion = clampLine(payload.appVersion, 24);
  const reporterRef = clampLine(payload.reporterRef, 24);
  const id = crypto.randomUUID();
  const now = Date.now();
  await env.DB.prepare(
    'INSERT INTO bug_reports (id, title, description, category, severity, page, platform, app_version, reporter_ref, status, admin_note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  )
    .bind(id, title, description, category, severity, page, platform, appVersion, reporterRef, 'new', '', now, now)
    .run();
  return json({ ok: true, id }, 201);
}

async function handlePublicEvents(request, env) {
  if (!(await ensureSchema(env))) return json({ ok: true, events: [] });
  if (request.method !== 'GET') return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
  const result = await env.DB.prepare('SELECT * FROM app_events WHERE published = 1 ORDER BY event_date ASC LIMIT 100').all();
  return json({ ok: true, events: (result.results || []).map(mapAppEvent) });
}

/* ---------- Trang nhúng YouTube (Referer HTTPS hợp lệ cho bản desktop) ---------- */
function handleYoutubeEmbedPage(path) {
  const match = /^\/embed\/youtube\/([A-Za-z0-9_-]{6,20})\/?$/.exec(path);
  if (!match) {
    return new Response(
      '<!doctype html><html lang="vi"><meta charset="utf-8"><body style="margin:0;background:#000;color:#fff;font-family:system-ui;display:grid;place-items:center;height:100vh">Video không hợp lệ.</body></html>',
      { status: 400, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
    );
  }
  const id = match[1];
  const src = `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1`;
  const page = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="referrer" content="strict-origin-when-cross-origin" />
<title>Exam With Me · YouTube</title>
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}iframe{position:absolute;inset:0;width:100%;height:100%;border:0}</style>
</head>
<body>
<iframe src="${src}" title="YouTube" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
</body>
</html>`;
  return new Response(page, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-src https://www.youtube-nocookie.com https://www.youtube.com",
    },
  });
}

async function handlePublicConfig(request, env) {
  if (request.method !== 'GET') return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
  const turnstileConfigured = Boolean(String(env.TURNSTILE_SECRET_KEY || '').trim());
  const empty = {
    ok: true,
    googleWebClientId: '',
    googleDesktopClientId: '',
    turnstileSiteKey: '',
    turnstileConfigured,
    captchaProvider: 'auto',
    latestRelease: null,
  };
  if (!(await ensureSchema(env))) return json(empty);
  const [config, clientsRes, relRow] = await Promise.all([
    readTeamConfig(env),
    env.DB.prepare('SELECT name, platform, client_id FROM oauth_clients WHERE enabled = 1 ORDER BY created_at ASC').all(),
    env.DB.prepare('SELECT * FROM app_releases WHERE published = 1 ORDER BY created_at DESC LIMIT 1').first(),
  ]);
  // Không trả tên client ra công khai — ứng dụng chỉ cần Client ID để đăng nhập Google.
  const clients = (clientsRes.results || [])
    .map((row) => ({ platform: row.platform === 'desktop' ? 'desktop' : 'web', clientId: row.client_id || '' }))
    .filter((item) => item.clientId);
  const web = clients.find((item) => item.platform === 'web');
  const desktop = clients.find((item) => item.platform === 'desktop');
  return json({
    ok: true,
    googleWebClientId: web ? web.clientId : '',
    googleDesktopClientId: desktop ? desktop.clientId : '',
    turnstileSiteKey: String(config.turnstile_site_key || ''),
    turnstileConfigured,
    captchaProvider: CAPTCHA_PROVIDERS.includes(config.captcha_provider) ? config.captcha_provider : 'auto',
    latestRelease: relRow ? mapRelease(relRow) : null,
  });
}

async function handleAdminOverview(env) {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const [accRes, bugsRes, relRes, clientsRes, eventsRes, annCount, capRes, config] = await Promise.all([
    env.DB.prepare('SELECT * FROM account_activity ORDER BY last_seen DESC LIMIT 5000').all(),
    env.DB.prepare('SELECT status, COUNT(*) AS c FROM bug_reports GROUP BY status').all(),
    env.DB.prepare('SELECT * FROM app_releases ORDER BY created_at DESC LIMIT 100').all(),
    env.DB.prepare('SELECT platform, enabled, COUNT(*) AS c FROM oauth_clients GROUP BY platform, enabled').all(),
    env.DB.prepare('SELECT * FROM app_events ORDER BY event_date ASC LIMIT 500').all(),
    env.DB.prepare('SELECT COUNT(*) AS c FROM announcements').first(),
    env.DB.prepare('SELECT provider, SUM(success) AS s, SUM(fail) AS f FROM captcha_stats WHERE day >= ? GROUP BY provider')
      .bind(new Date(now - 7 * day).toISOString().slice(0, 10))
      .all(),
    readTeamConfig(env),
  ]);
  const accounts = (accRes.results || []).map((row) => mapAccount(row, now));
  const byProvider = { google: 0, email: 0, local: 0 };
  let active7 = 0;
  let active24 = 0;
  let new7 = 0;
  let sessions = 0;
  let usageEvents = 0;
  let online = 0;
  for (const item of accounts) {
    if (byProvider[item.provider] !== undefined) byProvider[item.provider] += 1;
    if (item.lastSeen >= now - 7 * day) active7 += 1;
    if (item.lastSeen >= now - day) active24 += 1;
    if (item.firstSeen >= now - 7 * day) new7 += 1;
    if (item.status === 'online') online += 1;
    sessions += item.sessions;
    usageEvents += item.events;
  }
  const bugCounts = { new: 0, investigating: 0, fixed: 0, closed: 0 };
  for (const row of bugsRes.results || []) {
    if (bugCounts[row.status] !== undefined) bugCounts[row.status] = Number(row.c) || 0;
  }
  const releases = (relRes.results || []).map(mapRelease);
  const clientCounts = { total: 0, enabled: 0, web: 0, desktop: 0 };
  for (const row of clientsRes.results || []) {
    const count = Number(row.c) || 0;
    clientCounts.total += count;
    if (Number(row.enabled) === 1) {
      clientCounts.enabled += count;
      if (row.platform === 'desktop') clientCounts.desktop += count;
      else clientCounts.web += count;
    }
  }
  const allEvents = (eventsRes.results || []).map(mapAppEvent);
  const upcoming = allEvents.filter((item) => item.published && new Date(item.date).getTime() >= now - day);
  const captcha7 = { turnstile: { success: 0, fail: 0 }, local: { success: 0, fail: 0 } };
  for (const row of capRes.results || []) {
    if (captcha7[row.provider]) {
      captcha7[row.provider].success = Number(row.s) || 0;
      captcha7[row.provider].fail = Number(row.f) || 0;
    }
  }
  return {
    now,
    accounts: { total: accounts.length, online, active24, active7, new7, sessions, events: usageEvents, byProvider },
    bugs: { total: Object.values(bugCounts).reduce((a, b) => a + b, 0), ...bugCounts },
    releases: { total: releases.length, latest: releases.find((item) => item.published) || null },
    clients: clientCounts,
    events: { total: allEvents.length, upcoming: upcoming.length, next: upcoming[0] || null },
    announcements: Number(annCount?.c) || 0,
    captcha: {
      turnstileConfigured: Boolean(String(env.TURNSTILE_SECRET_KEY || '').trim()),
      provider: CAPTCHA_PROVIDERS.includes(config.captcha_provider) ? config.captcha_provider : 'auto',
      siteKey: String(config.turnstile_site_key || ''),
      last7: captcha7,
    },
    recent: accounts.slice(0, 8),
  };
}

function sanitizeAppEvent(payload, existing) {
  const base = existing || {};
  const src = payload && typeof payload === 'object' ? payload : {};
  const pick = (key, fallback) => (src[key] !== undefined ? src[key] : fallback);
  const title = clampLine(pick('title', base.title || ''), 160);
  if (title.length < 2) return { error: 'Hãy nhập tên sự kiện.' };
  const rawDate = clampLine(pick('date', base.date || ''), 40);
  const parsed = new Date(rawDate);
  if (!rawDate || Number.isNaN(parsed.getTime())) return { error: 'Ngày sự kiện không hợp lệ.' };
  let endDate = clampLine(pick('endDate', base.endDate || ''), 40);
  if (endDate) {
    const endParsed = new Date(endDate);
    endDate = Number.isNaN(endParsed.getTime()) ? '' : endParsed.toISOString();
  }
  const link = clampLine(pick('link', base.link || ''), 500);
  const type = EVENT_TYPES.includes(pick('type', base.type)) ? pick('type', base.type) : 'event';
  return {
    value: {
      title,
      description: clampText(pick('description', base.description || ''), 2000),
      date: parsed.toISOString(),
      endDate,
      location: clampLine(pick('location', base.location || ''), 160),
      type,
      link: /^https?:\/\//i.test(link) ? link : '',
      published: Boolean(pick('published', base.published ?? true)),
    },
  };
}

function sanitizeClient(payload, existing) {
  const base = existing || {};
  const src = payload && typeof payload === 'object' ? payload : {};
  const pick = (key, fallback) => (src[key] !== undefined ? src[key] : fallback);
  const name = clampLine(pick('name', base.name || ''), 80);
  if (!name) return { error: 'Hãy nhập tên client.' };
  const clientId = clampLine(pick('clientId', base.clientId || ''), 240);
  if (clientId.length < 12 || /\s/.test(clientId)) return { error: 'Client ID không hợp lệ (cần ít nhất 12 kí tự, không có dấu cách).' };
  const platform = ['web', 'desktop'].includes(pick('platform', base.platform)) ? pick('platform', base.platform) : 'web';
  return {
    value: {
      name,
      platform,
      clientId,
      note: clampText(pick('note', base.note || ''), 500),
      enabled: Boolean(pick('enabled', base.enabled ?? true)),
    },
  };
}

function sanitizeRelease(payload, existing) {
  const base = existing || {};
  const src = payload && typeof payload === 'object' ? payload : {};
  const pick = (key, fallback) => (src[key] !== undefined ? src[key] : fallback);
  const version = clampLine(pick('version', base.version || ''), 40).replace(/^v/i, '');
  if (!version) return { error: 'Hãy nhập số phiên bản (ví dụ 1.1.0).' };
  const channel = RELEASE_CHANNELS.includes(pick('channel', base.channel)) ? pick('channel', base.channel) : 'stable';
  const title = clampLine(pick('title', base.title || ''), 160) || `Bản cập nhật ${version}`;
  const downloadUrl = clampLine(pick('downloadUrl', base.downloadUrl || ''), 500);
  return {
    value: {
      version,
      channel,
      title,
      notes: clampText(pick('notes', base.notes || ''), 8000),
      downloadUrl: /^https?:\/\//i.test(downloadUrl) ? downloadUrl : '',
      published: Boolean(pick('published', base.published ?? true)),
    },
  };
}

async function handleAdmin(request, env, segments) {
  if (!(await ensureSchema(env))) return json({ ok: false, error: 'Chưa cấu hình lưu trữ.' }, 503);
  if (!(await isTeamToken(env, request))) return json({ ok: false, error: 'Cần mật khẩu đội ngũ hợp lệ.' }, 401);
  const method = request.method;
  if (method !== 'GET' && !isSameOrigin(request)) return json({ ok: false, error: 'Origin không hợp lệ.' }, 403);
  const resource = segments[0] || '';
  const id = segments[1] || '';

  if (resource === 'overview' && method === 'GET') {
    return json({ ok: true, overview: await handleAdminOverview(env) });
  }

  /* Dữ liệu thời gian thực: ai đang mở ứng dụng, đang ở trang nào, thông báo trực tiếp đang bật. */
  if (resource === 'live' && method === 'GET') {
    const now = Date.now();
    const result = await env.DB.prepare('SELECT * FROM account_activity WHERE last_seen >= ? ORDER BY last_seen DESC LIMIT 300')
      .bind(now - ONLINE_WINDOW_MS)
      .all();
    const online = (result.results || []).map((row) => mapAccount(row, now));
    const counts = { online: online.length, desktop: 0, web: 0, google: 0, email: 0, local: 0 };
    for (const item of online) {
      if (item.platform === 'desktop') counts.desktop += 1;
      else counts.web += 1;
      if (counts[item.provider] !== undefined) counts[item.provider] += 1;
    }
    return json({ ok: true, now, online, counts, broadcast: await readAppBroadcast(env) });
  }

  /* Gửi / tắt thông báo trực tiếp hiển thị ngay trong các ứng dụng đang mở. */
  if (resource === 'broadcast') {
    if (method !== 'POST') return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
    const payload = await safeJson(request);
    if (!payload) return json({ ok: false, error: 'Dữ liệu không hợp lệ.' }, 400);
    if (payload.active === false) {
      await writeTeamConfig(
        env,
        'app_broadcast',
        JSON.stringify({ id: '', message: '', level: 'info', active: false, updatedAt: Date.now() })
      );
      return json({ ok: true, broadcast: null });
    }
    const message = clampText(payload.message, 300).trim();
    if (message.length < 3) return json({ ok: false, error: 'Hãy nhập nội dung thông báo (ít nhất 3 kí tự).' }, 400);
    const level = ['info', 'success', 'warning'].includes(payload.level) ? payload.level : 'info';
    const broadcast = { id: crypto.randomUUID(), message, level, active: true, updatedAt: Date.now() };
    await writeTeamConfig(env, 'app_broadcast', JSON.stringify(broadcast));
    return json({ ok: true, broadcast });
  }

  if (resource === 'accounts') {
    if (!id && method === 'GET') {
      const now = Date.now();
      const result = await env.DB.prepare('SELECT * FROM account_activity ORDER BY last_seen DESC LIMIT 2000').all();
      return json({ ok: true, accounts: (result.results || []).map((row) => mapAccount(row, now)) });
    }
    if (id && method === 'DELETE') {
      await env.DB.prepare('DELETE FROM account_activity WHERE id = ?').bind(id).run();
      return json({ ok: true });
    }
    return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
  }

  if (resource === 'events') {
    if (!id) {
      if (method === 'GET') {
        const result = await env.DB.prepare('SELECT * FROM app_events ORDER BY event_date DESC LIMIT 200').all();
        return json({ ok: true, events: (result.results || []).map(mapAppEvent) });
      }
      if (method === 'POST') {
        const payload = await safeJson(request);
        if (!payload) return json({ ok: false, error: 'Dữ liệu không hợp lệ.' }, 400);
        const clean = sanitizeAppEvent(payload, null);
        if (clean.error) return json({ ok: false, error: clean.error }, 400);
        const now = new Date().toISOString();
        const item = { ...clean.value, id: crypto.randomUUID(), createdAt: now, updatedAt: now };
        await env.DB.prepare(
          'INSERT INTO app_events (id, title, description, event_date, end_date, location, type, link, published, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
          .bind(item.id, item.title, item.description, item.date, item.endDate, item.location, item.type, item.link, item.published ? 1 : 0, now, now)
          .run();
        return json({ ok: true, event: item }, 201);
      }
      return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
    }
    const row = await env.DB.prepare('SELECT * FROM app_events WHERE id = ?').bind(id).first();
    if (!row) return json({ ok: false, error: 'Không tìm thấy sự kiện.' }, 404);
    if (method === 'PUT' || method === 'PATCH') {
      const payload = await safeJson(request);
      if (!payload) return json({ ok: false, error: 'Dữ liệu không hợp lệ.' }, 400);
      const clean = sanitizeAppEvent(payload, mapAppEvent(row));
      if (clean.error) return json({ ok: false, error: clean.error }, 400);
      const now = new Date().toISOString();
      const item = { ...clean.value, id, createdAt: row.created_at, updatedAt: now };
      await env.DB.prepare(
        'UPDATE app_events SET title = ?, description = ?, event_date = ?, end_date = ?, location = ?, type = ?, link = ?, published = ?, updated_at = ? WHERE id = ?'
      )
        .bind(item.title, item.description, item.date, item.endDate, item.location, item.type, item.link, item.published ? 1 : 0, now, id)
        .run();
      return json({ ok: true, event: item });
    }
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM app_events WHERE id = ?').bind(id).run();
      return json({ ok: true });
    }
    return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
  }

  if (resource === 'clients') {
    if (!id) {
      if (method === 'GET') {
        const result = await env.DB.prepare('SELECT * FROM oauth_clients ORDER BY created_at DESC LIMIT 200').all();
        return json({ ok: true, clients: (result.results || []).map(mapClient) });
      }
      if (method === 'POST') {
        const payload = await safeJson(request);
        if (!payload) return json({ ok: false, error: 'Dữ liệu không hợp lệ.' }, 400);
        const clean = sanitizeClient(payload, null);
        if (clean.error) return json({ ok: false, error: clean.error }, 400);
        const now = new Date().toISOString();
        const item = { ...clean.value, id: crypto.randomUUID(), createdAt: now, updatedAt: now };
        await env.DB.prepare(
          'INSERT INTO oauth_clients (id, name, platform, client_id, note, enabled, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        )
          .bind(item.id, item.name, item.platform, item.clientId, item.note, item.enabled ? 1 : 0, now, now)
          .run();
        return json({ ok: true, client: item }, 201);
      }
      return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
    }
    const row = await env.DB.prepare('SELECT * FROM oauth_clients WHERE id = ?').bind(id).first();
    if (!row) return json({ ok: false, error: 'Không tìm thấy client.' }, 404);
    if (method === 'PUT' || method === 'PATCH') {
      const payload = await safeJson(request);
      if (!payload) return json({ ok: false, error: 'Dữ liệu không hợp lệ.' }, 400);
      const clean = sanitizeClient(payload, mapClient(row));
      if (clean.error) return json({ ok: false, error: clean.error }, 400);
      const now = new Date().toISOString();
      const item = { ...clean.value, id, createdAt: row.created_at, updatedAt: now };
      await env.DB.prepare(
        'UPDATE oauth_clients SET name = ?, platform = ?, client_id = ?, note = ?, enabled = ?, updated_at = ? WHERE id = ?'
      )
        .bind(item.name, item.platform, item.clientId, item.note, item.enabled ? 1 : 0, now, id)
        .run();
      return json({ ok: true, client: item });
    }
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM oauth_clients WHERE id = ?').bind(id).run();
      return json({ ok: true });
    }
    return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
  }

  if (resource === 'releases') {
    if (!id) {
      if (method === 'GET') {
        const result = await env.DB.prepare('SELECT * FROM app_releases ORDER BY created_at DESC LIMIT 200').all();
        return json({ ok: true, releases: (result.results || []).map(mapRelease) });
      }
      if (method === 'POST') {
        const payload = await safeJson(request);
        if (!payload) return json({ ok: false, error: 'Dữ liệu không hợp lệ.' }, 400);
        const clean = sanitizeRelease(payload, null);
        if (clean.error) return json({ ok: false, error: clean.error }, 400);
        const now = new Date().toISOString();
        const item = { ...clean.value, id: crypto.randomUUID(), createdAt: now, updatedAt: now };
        await env.DB.prepare(
          'INSERT INTO app_releases (id, version, channel, title, notes, download_url, published, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
          .bind(item.id, item.version, item.channel, item.title, item.notes, item.downloadUrl, item.published ? 1 : 0, now, now)
          .run();
        return json({ ok: true, release: item }, 201);
      }
      return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
    }
    const row = await env.DB.prepare('SELECT * FROM app_releases WHERE id = ?').bind(id).first();
    if (!row) return json({ ok: false, error: 'Không tìm thấy bản phát hành.' }, 404);
    if (method === 'PUT' || method === 'PATCH') {
      const payload = await safeJson(request);
      if (!payload) return json({ ok: false, error: 'Dữ liệu không hợp lệ.' }, 400);
      const clean = sanitizeRelease(payload, mapRelease(row));
      if (clean.error) return json({ ok: false, error: clean.error }, 400);
      const now = new Date().toISOString();
      const item = { ...clean.value, id, createdAt: row.created_at, updatedAt: now };
      await env.DB.prepare(
        'UPDATE app_releases SET version = ?, channel = ?, title = ?, notes = ?, download_url = ?, published = ?, updated_at = ? WHERE id = ?'
      )
        .bind(item.version, item.channel, item.title, item.notes, item.downloadUrl, item.published ? 1 : 0, now, id)
        .run();
      return json({ ok: true, release: item });
    }
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM app_releases WHERE id = ?').bind(id).run();
      return json({ ok: true });
    }
    return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
  }

  if (resource === 'bugs') {
    if (!id && method === 'GET') {
      const result = await env.DB.prepare('SELECT * FROM bug_reports ORDER BY created_at DESC LIMIT 300').all();
      return json({ ok: true, bugs: (result.results || []).map(mapBug) });
    }
    if (id) {
      const row = await env.DB.prepare('SELECT * FROM bug_reports WHERE id = ?').bind(id).first();
      if (!row) return json({ ok: false, error: 'Không tìm thấy báo lỗi.' }, 404);
      if (method === 'PATCH' || method === 'PUT') {
        const payload = await safeJson(request);
        if (!payload) return json({ ok: false, error: 'Dữ liệu không hợp lệ.' }, 400);
        const status = BUG_STATUSES.includes(payload.status) ? payload.status : row.status;
        const adminNote = payload.adminNote !== undefined ? clampText(payload.adminNote, 2000) : row.admin_note || '';
        const now = Date.now();
        await env.DB.prepare('UPDATE bug_reports SET status = ?, admin_note = ?, updated_at = ? WHERE id = ?')
          .bind(status, adminNote, now, id)
          .run();
        return json({ ok: true, bug: mapBug({ ...row, status, admin_note: adminNote, updated_at: now }) });
      }
      if (method === 'DELETE') {
        await env.DB.prepare('DELETE FROM bug_reports WHERE id = ?').bind(id).run();
        return json({ ok: true });
      }
    }
    return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
  }

  if (resource === 'security') {
    const config = await readTeamConfig(env);
    const totpEnabled = config.admin_totp_enabled === '1' && Boolean(config.admin_totp_secret);
    if (method === 'GET' && !id) {
      return json({
        ok: true,
        security: {
          totpEnabled,
          recoveryCodesLeft: parseRecoveryHashes(config).length,
          hasPassword: Boolean(config.admin_hash || env.ADMIN_TOKEN),
        },
      });
    }
    if (method === 'POST' && id === 'totp' && segments[2] === 'setup') {
      if (totpEnabled) return json({ ok: false, error: 'Xác thực bằng mã đang bật. Hãy tắt trước khi tạo mã mới.' }, 409);
      const secret = bytesToBase32(crypto.getRandomValues(new Uint8Array(20)));
      await writeTeamConfig(env, 'admin_totp_pending', secret);
      return json({ ok: true, secret, uri: adminTotpUri(secret) });
    }
    if (method === 'POST' && id === 'totp' && segments[2] === 'enable') {
      const payload = await safeJson(request);
      const pending = config.admin_totp_pending || '';
      if (!pending) return json({ ok: false, error: 'Hãy bắt đầu thiết lập mã xác thực trước.' }, 400);
      if (!(await verifyTotpCode(pending, payload?.code))) {
        return json({ ok: false, error: 'Mã xác thực không đúng. Hãy kiểm tra đồng hồ thiết bị và nhập lại mã 6 chữ số.' }, 400);
      }
      const recoveryCodes = generateRecoveryCodes(8);
      const hashes = [];
      for (const code of recoveryCodes) hashes.push(await sha256Hex(normalizeRecoveryCode(code)));
      await writeTeamConfig(env, 'admin_totp_secret', pending);
      await writeTeamConfig(env, 'admin_totp_enabled', '1');
      await writeTeamConfig(env, 'admin_recovery_hashes', JSON.stringify(hashes));
      await env.DB.prepare("DELETE FROM team_config WHERE key = 'admin_totp_pending'").run();
      return json({ ok: true, recoveryCodes });
    }
    if (method === 'POST' && id === 'totp' && segments[2] === 'disable') {
      const payload = await safeJson(request);
      if (!totpEnabled) return json({ ok: true });
      let ok = await verifyTotpCode(config.admin_totp_secret, payload?.code);
      if (!ok) ok = await consumeRecoveryCode(env, payload?.code);
      if (!ok) return json({ ok: false, error: 'Mã xác thực hoặc mã khôi phục không đúng.' }, 401);
      await env.DB.prepare("DELETE FROM team_config WHERE key IN ('admin_totp_secret', 'admin_totp_enabled', 'admin_recovery_hashes', 'admin_totp_pending')").run();
      return json({ ok: true });
    }
    return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
  }

  if (resource === 'captcha') {
    if (method === 'GET') {
      const config = await readTeamConfig(env);
      const result = await env.DB.prepare('SELECT day, provider, success, fail FROM captcha_stats ORDER BY day DESC LIMIT 140').all();
      return json({
        ok: true,
        captcha: {
          turnstileConfigured: Boolean(String(env.TURNSTILE_SECRET_KEY || '').trim()),
          siteKey: String(config.turnstile_site_key || ''),
          provider: CAPTCHA_PROVIDERS.includes(config.captcha_provider) ? config.captcha_provider : 'auto',
          stats: (result.results || []).map((row) => ({
            day: row.day,
            provider: row.provider,
            success: Number(row.success) || 0,
            fail: Number(row.fail) || 0,
          })),
        },
      });
    }
    if (method === 'PUT' || method === 'POST') {
      const payload = await safeJson(request);
      if (!payload) return json({ ok: false, error: 'Dữ liệu không hợp lệ.' }, 400);
      const provider = CAPTCHA_PROVIDERS.includes(payload.provider) ? payload.provider : 'auto';
      const siteKey = clampLine(payload.siteKey, 160);
      await writeTeamConfig(env, 'captcha_provider', provider);
      await writeTeamConfig(env, 'turnstile_site_key', siteKey);
      return json({ ok: true });
    }
    return json({ ok: false, error: 'Phương thức không hỗ trợ.' }, 405);
  }

  return json({ ok: false, error: 'Không tìm thấy đường dẫn quản trị.' }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const wrap = (response) => (path.startsWith('/api/') ? withCors(request, response) : response);
    try {
      if (request.method === 'OPTIONS' && path.startsWith('/api/')) {
        return withCors(request, new Response(null, { status: 204 }));
      }
      if (path === '/api/ai/proxy') return wrap(await handleAiRequest(request));
      if (path === '/api/ai/transcribe') return wrap(await handleAiTranscribe(request));
      if (path === '/api/captcha/verify') return wrap(await handleCaptchaVerify(request, env));
      if (path === '/api/captcha/local') return wrap(await handleCaptchaLocalLog(request, env));
      if (path === '/api/public-config') return wrap(await handlePublicConfig(request, env));
      if (path === '/api/telemetry/activity') return wrap(await handleActivityTrack(request, env));
      if (path === '/api/app/sync') return wrap(await handleAppSync(request, env));
      if (path === '/api/bug-reports' || path === '/api/bug-reports/') return wrap(await handleBugReportCreate(request, env));
      if (path === '/api/events' || path === '/api/events/') return wrap(await handlePublicEvents(request, env));
      if (path === '/api/admin' || path.startsWith('/api/admin/')) {
        const segments = path.replace(/^\/api\/admin\/?/, '').split('/').filter(Boolean);
        return wrap(await handleAdmin(request, env, segments));
      }
      if (path === '/api/auth/send-code') return wrap(await handleAuthSendCode(request, env));
      if (path === '/api/web/search') return wrap(await handleWebSearch(request, url));
      if (path === '/api/web/read') return wrap(await handleWebRead(request, url));
      if (path === '/api/youtube/search') return wrap(await handleYouTubeSearch(request, url));
      if (path === '/api/announcements' || path.startsWith('/api/announcements/')) {
        const segments = path.replace(/^\/api\/announcements\/?/, '').split('/').filter(Boolean);
        return wrap(await handleAnnouncements(request, env, url, segments));
      }
      if (path === '/api/team' || path.startsWith('/api/team/')) {
        const segments = path.replace(/^\/api\/team\/?/, '').split('/').filter(Boolean);
        return wrap(await handleTeam(request, env, segments));
      }
      if (path.startsWith('/embed/youtube/')) return handleYoutubeEmbedPage(path);
      if (path === '/photo' || path === '/photo/') return html(phonePage());
      if (path.startsWith('/api/photo/')) {
        const id = decodeURIComponent(path.slice('/api/photo/'.length));
        if (!/^[a-zA-Z0-9_-]{8,64}$/.test(id)) return wrap(json({ ok: false, error: 'Mã phiên không hợp lệ.' }, 400));
        return wrap(await handlePhoto(request, env, id, url));
      }
      if (path === '/api/community' || path.startsWith('/api/community/')) {
        const segments = path.replace(/^\/api\/community\/?/, '').split('/').filter(Boolean);
        return wrap(await handleCommunity(request, env, url, segments));
      }
      if (path.startsWith('/api/')) return wrap(json({ ok: false, error: 'Không tìm thấy API.' }, 404));
      return env.ASSETS.fetch(request);
    } catch (error) {
      return wrap(json({ ok: false, error: String((error && error.message) || error) }, 500));
    }
  },
};
