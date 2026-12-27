import type {
  AIProvider,
  Attempt,
  EssayAnswer,
  Exam,
  ExamGenerationOptions,
  ExamSourceAnalysis,
  Question,
  QuestionType,
} from '../types';
import {
  clamp,
  createQuestion,
  dataUrlToBase64,
  defaultSpeakingConfig,
  parseAIJson,
  uid,
} from './utils';

/** Chú thích mặc định luôn hiển thị tại các khu vực AI. */
export const AI_DISCLAIMER =
  'Kết quả của AI có thể đôi khi không chính xác, cần kiểm tra các kĩ khi kết luận.';

/** Giới hạn tối đa số câu hỏi của một đề (đồng bộ với MAX_EXAM_QUESTIONS). */
const MAX_QUESTIONS = 100;

export interface AIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
  /** Ảnh đính kèm (data URL) để AI phân tích nếu model hỗ trợ thị giác. */
  images?: Array<{ mime: string; dataUrl: string }>;
}

interface AIRequestResult {
  ok: boolean;
  status: number;
  text: string;
  error?: string;
}

/** Gọi API AI qua Worker proxy của bản web. Trả về null nếu không có proxy (ví dụ đang chạy dev server). */
async function callAiProxy(route: '/api/ai/proxy' | '/api/ai/transcribe', payload: Record<string, unknown>): Promise<AIRequestResult | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 245000);
    try {
      const response = await fetch(route, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-ai-proxy-client': 'exam-with-me' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!response.headers.get('x-ai-proxy')) return null;
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; status?: number; text?: string; error?: string; deny?: boolean }
        | null;
      if (!data) return null;
      if (data.deny) return { ok: false, status: 0, text: '', error: data.error || 'Proxy từ chối địa chỉ này.' };
      return {
        ok: Boolean(data.ok),
        status: Number(data.status) || 0,
        text: String(data.text || ''),
        error: data.error,
      };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

async function directFetch(payload: {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
}): Promise<AIRequestResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), payload.timeoutMs || 180000);
  try {
    const response = await fetch(payload.url, {
      method: payload.method || 'POST',
      headers: payload.headers,
      body:
        payload.body === undefined
          ? undefined
          : typeof payload.body === 'string'
            ? payload.body
            : JSON.stringify(payload.body),
      signal: controller.signal,
    });
    const text = await response.text();
    return { ok: response.ok, status: response.status, text };
  } catch (error) {
    const message = (error as Error).name === 'AbortError'
      ? 'Hết thời gian chờ phản hồi từ AI.'
      : `Không kết nối được tới nhà cung cấp AI. Kiểm tra mạng, URL hoặc CORS. (${(error as Error).message})`;
    return { ok: false, status: 0, text: '', error: message };
  } finally {
    clearTimeout(timer);
  }
}

async function rawRequest(payload: {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
}): Promise<AIRequestResult> {
  if (window.desktop?.aiRequest) {
    return window.desktop.aiRequest(payload);
  }
  // Bản web: gọi qua Worker proxy để tránh CORS. API key vẫn chỉ nằm ở trình duyệt và được gửi kèm theo từng request.
  const proxied = await callAiProxy('/api/ai/proxy', {
    url: payload.url,
    method: payload.method || 'POST',
    headers: payload.headers,
    body: payload.body,
    timeoutMs: payload.timeoutMs,
  });
  if (proxied !== null) return proxied;
  return directFetch(payload);
}

function trimSlash(url: string): string {
  return String(url || '').trim().replace(/\/+$/, '');
}

function extractError(status: number, text: string): string {
  try {
    const data = JSON.parse(text);
    const message =
      data?.error?.message ||
      data?.error?.error?.message ||
      data?.message ||
      (typeof data?.error === 'string' ? data.error : '');
    if (message) return `Lỗi AI (${status}): ${message}`;
  } catch {
    // ignore
  }
  return `Lỗi AI (${status}): ${text.slice(0, 300) || 'Không có phản hồi.'}`;
}

function contentToText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object' && 'text' in part) return String((part as { text?: string }).text || '');
        return '';
      })
      .join('');
  }
  return '';
}

export async function callAI(
  provider: AIProvider,
  messages: AIMessage[],
  options: { temperature?: number; maxTokens?: number } = {}
): Promise<string> {
  if (!provider) throw new Error('Chưa chọn nhà cung cấp AI.');
  if (!provider.model) throw new Error('Chưa nhập tên mô hình (model).');
  const temperature = options.temperature ?? provider.temperature ?? 0.4;
  const maxTokens = options.maxTokens ?? 4096;
  const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
  const conversation = messages.filter((m) => m.role !== 'system');

  if (provider.kind === 'gemini') {
    const base = trimSlash(provider.baseUrl || 'https://generativelanguage.googleapis.com/v1beta');
    const url = `${base}/models/${encodeURIComponent(provider.model)}:generateContent?key=${encodeURIComponent(provider.apiKey)}`;
    const body: Record<string, unknown> = {
      contents: conversation.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [
          { text: m.content },
          ...(m.images || []).map((img) => {
            const { base64, mime } = dataUrlToBase64(img.dataUrl);
            return { inline_data: { mime_type: img.mime || mime, data: base64 } };
          }),
        ],
      })),
      generationConfig: { temperature, maxOutputTokens: maxTokens },
    };
    if (system) body.systemInstruction = { parts: [{ text: system }] };
    const res = await rawRequest({
      url,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    if (!res.ok) throw new Error(res.error || extractError(res.status, res.text));
    let data: any;
    try {
      data = JSON.parse(res.text);
    } catch {
      throw new Error('Phản hồi AI không phải JSON hợp lệ.');
    }
    const text = data?.candidates?.[0]?.content?.parts?.map((p: any) => p?.text || '').join('') || '';
    if (!text) {
      const block = data?.promptFeedback?.blockReason;
      throw new Error(block ? `Gemini từ chối phản hồi (${block}).` : 'Gemini không trả về nội dung.');
    }
    return text;
  }

  if (provider.kind === 'anthropic') {
    const base = trimSlash(provider.baseUrl || 'https://api.anthropic.com/v1');
    const url = `${base}/messages`;
    const body: Record<string, unknown> = {
      model: provider.model,
      max_tokens: maxTokens,
      temperature,
      messages: conversation.map((m) => ({
        role: m.role,
        content: m.images?.length
          ? [
              ...m.images.map((img) => {
                const { base64, mime } = dataUrlToBase64(img.dataUrl);
                return { type: 'image', source: { type: 'base64', media_type: img.mime || mime, data: base64 } };
              }),
              { type: 'text', text: m.content },
            ]
          : m.content,
      })),
    };
    if (system) body.system = system;
    const res = await rawRequest({
      url,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': provider.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body,
    });
    if (!res.ok) throw new Error(res.error || extractError(res.status, res.text));
    const data = JSON.parse(res.text);
    const text = Array.isArray(data?.content)
      ? data.content.filter((c: any) => c?.type === 'text').map((c: any) => c.text).join('')
      : '';
    if (!text) throw new Error('Claude không trả về nội dung.');
    return text;
  }

  // OpenAI-compatible (OpenAI, OpenRouter, Groq, DeepSeek, Ollama, custom...)
  const base = trimSlash(provider.baseUrl || 'https://api.openai.com/v1');
  const url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (provider.apiKey) headers.Authorization = `Bearer ${provider.apiKey}`;
  if (/openrouter\.ai/i.test(base)) {
    headers['HTTP-Referer'] = 'https://rynrie.studio';
    headers['X-Title'] = 'Exam With Me';
  }
  const body: Record<string, unknown> = {
    model: provider.model,
    messages: messages.map((m) => ({
      role: m.role,
      content: m.images?.length
        ? [
            { type: 'text', text: m.content },
            ...m.images.map((img) => ({ type: 'image_url', image_url: { url: img.dataUrl } })),
          ]
        : m.content,
    })),
    temperature,
    max_tokens: maxTokens,
  };
  const res = await rawRequest({ url, method: 'POST', headers, body });
  if (!res.ok) throw new Error(res.error || extractError(res.status, res.text));
  let data: any;
  try {
    data = JSON.parse(res.text);
  } catch {
    throw new Error('Phản hồi AI không phải JSON hợp lệ.');
  }
  const text = contentToText(data?.choices?.[0]?.message?.content) || contentToText(data?.choices?.[0]?.text);
  if (!text) throw new Error('AI không trả về nội dung.');
  return text;
}

export async function testProvider(provider: AIProvider): Promise<string> {
  const text = await callAI(
    provider,
    [
      { role: 'system', content: 'Bạn là trợ lý kiểm tra kết nối. Hãy trả lời cực ngắn.' },
      { role: 'user', content: 'Trả lời đúng một từ: OK' },
    ],
    { temperature: 0, maxTokens: 20 }
  );
  return text.trim();
}

export async function transcribeAudio(
  provider: AIProvider,
  dataUrl: string,
  language?: string
): Promise<string> {
  const { base64, mime } = dataUrlToBase64(dataUrl);
  const ext = mime.includes('wav') ? 'wav' : mime.includes('mp4') || mime.includes('m4a') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';

  if (provider.kind === 'openai') {
    const base = trimSlash(provider.baseUrl || 'https://api.openai.com/v1');
    const url = base.endsWith('/audio/transcriptions') ? base : `${base}/audio/transcriptions`;
    const headers: Record<string, string> = {};
    if (provider.apiKey) headers.Authorization = `Bearer ${provider.apiKey}`;
    const model = provider.transcriptionModel || 'whisper-1';
    const lang = language === 'vi' ? 'vi' : language === 'en' ? 'en' : undefined;

    if (window.desktop?.aiTranscribe) {
      const res = await window.desktop.aiTranscribe({
        url,
        headers,
        base64,
        mime,
        fileName: `speaking.${ext}`,
        model,
        language: lang,
      });
      if (!res.ok) throw new Error(res.error || extractError(res.status, res.text));
      try {
        const data = JSON.parse(res.text);
        return String(data.text || data.transcription || '').trim();
      } catch {
        return res.text.trim();
      }
    }

    // Bản web: gửi audio qua Worker proxy để tránh CORS.
    const proxied = await callAiProxy('/api/ai/transcribe', {
      url,
      headers,
      base64,
      mime,
      fileName: `speaking.${ext}`,
      model,
      language: lang,
    });
    if (proxied !== null) {
      if (!proxied.ok) throw new Error(proxied.error || extractError(proxied.status, proxied.text));
      try {
        return String(JSON.parse(proxied.text).text || '').trim();
      } catch {
        return proxied.text.trim();
      }
    }

    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    const form = new FormData();
    form.append('file', new Blob([bytes], { type: mime }), `speaking.${ext}`);
    form.append('model', model);
    form.append('response_format', 'json');
    if (lang) form.append('language', lang);
    const response = await fetch(url, { method: 'POST', headers, body: form });
    const text = await response.text();
    if (!response.ok) throw new Error(extractError(response.status, text));
    try {
      return String(JSON.parse(text).text || '').trim();
    } catch {
      return text.trim();
    }
  }

  if (provider.kind === 'gemini') {
    const base = trimSlash(provider.baseUrl || 'https://generativelanguage.googleapis.com/v1beta');
    const url = `${base}/models/${encodeURIComponent(provider.model)}:generateContent?key=${encodeURIComponent(provider.apiKey)}`;
    const res = await rawRequest({
      url,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: {
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: 'Hãy chép lại chính xác toàn bộ lời nói trong đoạn ghi âm thành văn bản. Không thêm bình luận, không tóm tắt. Giữ nguyên ngôn ngữ đã nói. Chỉ trả về văn bản đã chép.',
              },
              { inline_data: { mime_type: mime, data: base64 } },
            ],
          },
        ],
        generationConfig: { temperature: 0, maxOutputTokens: 4096 },
      },
    });
    if (!res.ok) throw new Error(res.error || extractError(res.status, res.text));
    const data = JSON.parse(res.text);
    const text = data?.candidates?.[0]?.content?.parts?.map((p: any) => p?.text || '').join('') || '';
    if (!text) throw new Error('Gemini không trả về văn bản.');
    return text.trim();
  }

  throw new Error('Nhà cung cấp Anthropic chưa hỗ trợ chuyển giọng nói thành chữ. Hãy dùng OpenAI, Groq, Gemini hoặc nhập văn bản thủ công.');
}

function normalizeType(value: unknown): QuestionType | null {
  const raw = String(value || '').toLowerCase().replace(/[\s_-]+/g, '');
  if (['mcq', 'multiplechoice', 'tracnghiem', 'abcd', 'choice'].includes(raw)) return 'mcq';
  if (['listening', 'nghe', 'nghehieu', 'listen'].includes(raw)) return 'listening';
  if (['truefalse', 'trueorfalse', 'dungsai', 'tf', 'boolean'].includes(raw)) return 'truefalse';
  if (['short', 'shortanswer', 'traloingan', 'ngan'].includes(raw)) return 'short';
  if (['fillblank', 'fillintheblank', 'fillintheblanks', 'diendechen', 'diensotrong', 'cloze', 'gapfill', 'dragdrop', 'keotha', 'wordbank', 'dienkhuyet'].includes(raw)) {
    return 'fillblank';
  }
  if (['essay', 'writing', 'tuluan', 'viet', 'longanswer'].includes(raw)) return 'essay';
  if (['speaking', 'noi', 'speak', 'oral'].includes(raw)) return 'speaking';
  if (['coding', 'code', 'programming', 'tinhoc', 'lapTrinh'.toLowerCase()].includes(raw)) return 'coding';
  return null;
}

function asString(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return fallback;
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => asString(item)).filter((item) => item.trim().length > 0);
  if (typeof value === 'string' && value.trim()) {
    return value.split(/\n|;/).map((item) => item.trim()).filter(Boolean);
  }
  return [];
}

export function normalizeGeneratedExam(raw: unknown, options: ExamGenerationOptions): Exam {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  const rawQuestions: any[] = Array.isArray(data.questions)
    ? data.questions
    : Array.isArray(data.items)
      ? data.items
      : Array.isArray(data)
        ? data
        : [];
  const now = new Date().toISOString();
  const questions: Question[] = [];

  rawQuestions.forEach((item) => {
    if (questions.length >= MAX_QUESTIONS) return;
    if (!item || typeof item !== 'object') return;
    const type = normalizeType(item.type || item.questionType || item.kind);
    if (!type) return;
    const base = createQuestion(type, 1);
    const points = Number(item.points ?? item.score ?? 1);
    base.prompt = asString(item.prompt ?? item.question ?? item.text ?? item.content ?? '');
    base.points = Number.isFinite(points) && points > 0 ? points : 1;
    base.explanation = asString(item.explanation ?? item.rationale ?? item.solution ?? '');
    base.media = [];

    if (type === 'mcq' || type === 'listening') {
      const q = base as Extract<Question, { type: 'mcq' | 'listening' }>;
      let opts = asStringArray(item.options ?? item.choices ?? item.answers);
      if (opts.length < 2) opts = ['A', 'B', 'C', 'D'];
      if (opts.length > 6) opts = opts.slice(0, 6);
      while (opts.length < 4) opts.push('');
      q.options = opts;
      let idx = Number(item.correctIndex ?? item.correct ?? item.answerIndex ?? item.answer ?? 0);
      if (typeof item.correctAnswer === 'string') {
        const letter = item.correctAnswer.trim().toUpperCase();
        const found = 'ABCDEF'.indexOf(letter);
        if (found >= 0) idx = found;
        else {
          const foundText = opts.findIndex((o) => o.trim().toLowerCase() === item.correctAnswer.trim().toLowerCase());
          if (foundText >= 0) idx = foundText;
        }
      }
      q.correctIndex = Number.isFinite(idx) ? clamp(Math.round(idx), 0, q.options.length - 1) : 0;
    } else if (type === 'truefalse') {
      const q = base as Extract<Question, { type: 'truefalse' }>;
      const rawStatements = Array.isArray(item.statements)
        ? item.statements
        : Array.isArray(item.items)
          ? item.items
          : [];
      q.statements = rawStatements.map((st: any) => ({
        id: uid('st'),
        text: asString(st?.text ?? st?.statement ?? st),
        correct: Boolean(st?.correct ?? st?.answer ?? st?.isTrue ?? false),
      }));
      if (q.statements.length === 0) {
        q.statements = [
          { id: uid('st'), text: asString(item.statement ?? ''), correct: Boolean(item.correct ?? true) },
        ];
      }
    } else if (type === 'short') {
      const q = base as Extract<Question, { type: 'short' }>;
      let accepted = asStringArray(item.acceptedAnswers ?? item.answers ?? item.correctAnswers);
      if (accepted.length === 0 && item.answer !== undefined) accepted = [asString(item.answer)];
      q.acceptedAnswers = accepted.length ? accepted : [''];
    } else if (type === 'fillblank') {
      const q = base as Extract<Question, { type: 'fillblank' }>;
      const rawBlanks = Array.isArray(item.blanks) ? item.blanks : [];
      q.blanks = rawBlanks.map((blank: any) => {
        const accepted = asStringArray(blank?.accepted ?? blank?.acceptedAnswers ?? blank?.answers);
        if (accepted.length === 0 && blank?.answer !== undefined) accepted.push(asString(blank.answer));
        return { id: uid('bl'), accepted: accepted.length ? accepted : [''] };
      });
      if (q.blanks.length === 0) {
        let accepted = asStringArray(item.acceptedAnswers ?? item.answers ?? item.correctAnswers);
        if (accepted.length === 0 && item.answer !== undefined) accepted = [asString(item.answer)];
        q.blanks = [{ id: uid('bl'), accepted: accepted.length ? accepted : [''] }];
      }
      q.wordBank = asStringArray(item.wordBank ?? item.wordbank ?? item.bank ?? item.dragWords);
      if (!/\[\[\d+\]\]/.test(q.prompt)) {
        q.prompt = q.prompt.trim() ? `${q.prompt.trim()} [[1]]` : 'Điền vào chỗ trống: [[1]]';
      }
    } else if (type === 'essay') {
      const q = base as Extract<Question, { type: 'essay' }>;
      q.sampleAnswer = asString(item.sampleAnswer ?? item.rubric ?? item.modelAnswer ?? '');
      q.minWords = Math.max(0, Number(item.minWords ?? item.wordLimit ?? 0) || 0);
      q.requireImage = Boolean(item.requireImage ?? item.requiresImage ?? false);
    } else if (type === 'speaking') {
      const q = base as Extract<Question, { type: 'speaking' }>;
      q.topic = asString(item.topic ?? item.prompt ?? '');
      q.cuePoints = asStringArray(item.cuePoints ?? item.cues ?? item.bulletPoints);
      if (q.cuePoints.length === 0) q.cuePoints = [''];
      q.prepSeconds = Math.max(0, Number(item.prepSeconds ?? 30) || 0);
      q.speakSeconds = Math.max(15, Number(item.speakSeconds ?? item.durationSeconds ?? 120) || 120);
      q.followUps = asStringArray(item.followUps ?? item.followUpQuestions ?? item.followups);
      if (q.followUps.length === 0) q.followUps = [''];
      q.greetingId = '';
      q.sampleAnswer = asString(item.sampleAnswer ?? item.modelAnswer ?? '');
      const baseConfig = defaultSpeakingConfig();
      const part1Questions = asStringArray(item.part1Questions ?? item.part1 ?? item.discussionQuestions);
      const followUpQuestions = q.followUps.filter((text) => text.trim());
      q.speakingConfig = {
        ...baseConfig,
        enabled: true,
        part1: part1Questions.length
          ? [{ id: uid('p1'), topic: q.topic || 'Part 1', questions: part1Questions }]
          : baseConfig.part1,
        part2: {
          topic: q.topic || 'Describe a topic that interests you.',
          cuePoints: q.cuePoints.filter((point) => point.trim()),
          prepSeconds: q.prepSeconds,
          speakSeconds: q.speakSeconds,
          sampleTalk: q.sampleAnswer || '',
        },
        part3: followUpQuestions.length ? followUpQuestions : baseConfig.part3,
      };
    } else if (type === 'coding') {
      const q = base as Extract<Question, { type: 'coding' }>;
      q.language = asString(item.language ?? 'python', 'python').toLowerCase();
      q.starterCode = asString(item.starterCode ?? item.code ?? '');
      q.expectedOutput = asString(item.expectedOutput ?? item.expected ?? '');
    }
    questions.push(base);
  });

  if (questions.length === 0) {
    throw new Error('AI không trả về câu hỏi hợp lệ. Hãy thử lại hoặc giảm số câu.');
  }

  return {
    id: uid('exam'),
    title: asString(data.title, options.title || 'Đề thi tạo bởi AI'),
    subject: asString(data.subject, options.subject || 'Tổng hợp'),
    description: asString(data.description, options.instructions || ''),
    language: options.language,
    durationMinutes: Math.max(1, Number(data.durationMinutes ?? options.durationMinutes) || options.durationMinutes || 45),
    timeMode: 'duration',
    deadline: undefined,
    questions,
    tags: ['AI'],
    createdAt: now,
    updatedAt: now,
  };
}

export async function generateExamFromText(
  provider: AIProvider,
  sourceText: string,
  options: ExamGenerationOptions
): Promise<Exam> {
  const types = options.types.length ? options.types : (['mcq'] as QuestionType[]);
  const typeList = options.autoDetect ? 'mcq, listening, truefalse, short, fillblank, essay, speaking, coding' : types.join(', ');
  const typeCountLines = Object.entries(options.typeCounts || {})
    .filter(([, count]) => Number(count) > 0)
    .map(([type, count]) => `- ${type}: ${count} câu`)
    .join('\n');
  const totalCount = typeCountLines
    ? Object.values(options.typeCounts || {}).reduce((sum, count) => sum + (Number(count) || 0), 0)
    : options.questionCount;
  const system = `Bạn là chuyên gia khảo thí tại Rynrie Studio. Hãy tạo đề thi chất lượng cao bằng tiếng Việt (trừ khi đề yêu cầu tiếng Anh).
CHỈ trả về một đối tượng JSON hợp lệ, không có markdown, không có lời giải thích bên ngoài.
Cấu trúc JSON:
{
  "title": "Tên đề",
  "subject": "Môn học",
  "description": "Mô tả ngắn",
  "durationMinutes": ${options.durationMinutes},
  "questions": [ ... ]
}
Mỗi câu hỏi có trường "type" là một trong: ${typeList}.
- mcq: {"type":"mcq","prompt":"...","points":1,"options":["A","B","C","D"],"correctIndex":0,"explanation":"..."}
- listening: {"type":"listening","prompt":"...","points":1,"options":["A","B","C","D"],"correctIndex":0,"explanation":"..."} (dùng cho câu nghe hiểu; người dùng sẽ tự thêm file audio)
- truefalse: {"type":"truefalse","prompt":"...","points":1,"statements":[{"text":"...","correct":true},{"text":"...","correct":false}],"explanation":"..."}
- short: {"type":"short","prompt":"...","points":1,"acceptedAnswers":["đáp án 1","đáp án 2"],"explanation":"..."}
- fillblank: {"type":"fillblank","prompt":"The capital of France is [[1]] and the largest city is [[2]].","points":1,"blanks":[{"accepted":["Paris"]},{"accepted":["Paris"]}],"wordBank":["Paris","London","Lyon"],"explanation":"..."} ([[1]], [[2]]... là chỗ trống; wordBank là các từ để kéo thả, để [] nếu muốn học viên tự gõ)
- essay: {"type":"essay","prompt":"...","points":5,"sampleAnswer":"dàn ý/đáp án mẫu","minWords":120,"requireImage":false,"explanation":"..."}
- speaking: {"type":"speaking","prompt":"...","points":10,"topic":"chủ đề nói","cuePoints":["ý 1","ý 2"],"prepSeconds":30,"speakSeconds":120,"followUps":["câu hỏi mở rộng 1"],"sampleAnswer":"..."}
- coding: {"type":"coding","prompt":"...","points":5,"language":"python","starterCode":"def solve():\\n    pass","expectedOutput":"...","explanation":"..."}
Quy tắc:
- Tạo đúng ${totalCount} câu hỏi, bám sát nội dung nguồn.
- Độ khó: ${options.difficulty}.
${options.autoDetect ? '- Tự nhận diện dạng đề và nội dung nguồn, chọn dạng câu hỏi phù hợp nhất (trắc nghiệm, đúng/sai, trả lời ngắn, điền chỗ trống, tự luận, nghe, nói, code).' : ''}
${typeCountLines ? `- Phân bổ số câu theo dạng:\n${typeCountLines}` : ''}
- Với công thức Toán/Lý/Hóa, dùng LaTeX trong dấu $...$ (inline) hoặc $$...$$ (block).
- Câu hỏi phải có đáp án đúng rõ ràng, explanation ngắn gọn.
- Nếu là đề tiếng Anh, viết câu hỏi và phương án bằng tiếng Anh.
- Không bịa dữ kiện ngoài nội dung nguồn nếu nguồn đã đủ.
${options.instructions ? `Yêu cầu thêm: ${options.instructions}` : ''}`;

  const user = `THÔNG TIN ĐỀ:
- Tiêu đề gợi ý: ${options.title || 'Tự đặt theo nội dung'}
- Môn: ${options.subject || 'Tự xác định'}
- Ngôn ngữ: ${options.language === 'en' ? 'Tiếng Anh' : options.language === 'vi' ? 'Tiếng Việt' : 'Theo nội dung'}
- Số câu: ${totalCount}
- Thời gian: ${options.durationMinutes} phút
- Loại câu: ${typeList}
${typeCountLines ? `- Phân bổ: ${typeCountLines.replace(/\n/g, '; ')}` : ''}
- Độ khó: ${options.difficulty}

NỘI DUNG NGUỒN:
"""
${sourceText.slice(0, 60000)}
"""

Hãy tạo đề thi ngay.`;

  const raw = await callAI(
    provider,
    [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    { temperature: 0.5, maxTokens: 8192 }
  );
  const parsed = parseAIJson(raw);
  return normalizeGeneratedExam(parsed, options);
}

export async function aiGradeAttempt(
  provider: AIProvider,
  exam: Exam,
  attempt: Attempt
): Promise<{ results: Record<string, { score: number; feedback: string }>; overallFeedback: string }> {
  const questions = exam.questions.map((q) => ({
    id: q.id,
    type: q.type,
    prompt: q.prompt,
    points: q.points,
    options: 'options' in q ? q.options : undefined,
    correctIndex: 'correctIndex' in q ? q.correctIndex : undefined,
    statements: 'statements' in q ? q.statements.map((s) => ({ text: s.text, correct: s.correct })) : undefined,
    acceptedAnswers: 'acceptedAnswers' in q ? q.acceptedAnswers : undefined,
    sampleAnswer: 'sampleAnswer' in q ? q.sampleAnswer : undefined,
    expectedOutput: 'expectedOutput' in q ? q.expectedOutput : undefined,
    language: 'language' in q ? q.language : undefined,
  }));
  const system = `Bạn là giám khảo chấm bài công bằng, kỹ lưỡng. Hãy chấm các câu tự luận, speaking và coding theo thang điểm từng câu. Câu trắc nghiệm/đúng-sai/ngắn đã được hệ thống chấm tự động, chỉ cần đưa ra nhận xét ngắn nếu cần.
CHỈ trả về JSON hợp lệ:
{"results":[{"questionId":"...","score":0,"feedback":"nhận xét ngắn gọn, chỉ rõ điểm mạnh và điểm cần cải thiện"}],"overallFeedback":"nhận xét tổng thể, gợi ý cải thiện"}
Không bọc markdown. Điểm không vượt quá điểm tối đa của câu.`;
  const user = `ĐỀ THI:
${JSON.stringify({ title: exam.title, subject: exam.subject, questions })}

BÀI LÀM CỦA HỌC VIÊN:
${JSON.stringify(attempt.answers)}

ĐIỂM TỰ ĐỘNG HIỆN TẠI: ${attempt.autoScore}/${attempt.maxScore}
Hãy chấm các câu tự luận/speaking/coding và đưa nhận xét tổng thể.`;
  const raw = await callAI(
    provider,
    [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    { temperature: 0.2, maxTokens: 4096 }
  );
  const parsed = parseAIJson<any>(raw);
  const results: Record<string, { score: number; feedback: string }> = {};
  const list = Array.isArray(parsed?.results) ? parsed.results : [];
  list.forEach((item: any) => {
    const qid = asString(item?.questionId ?? item?.id);
    const q = exam.questions.find((question) => question.id === qid);
    if (!q) return;
    const score = clamp(Number(item?.score ?? 0) || 0, 0, q.points);
    results[qid] = { score, feedback: asString(item?.feedback ?? item?.comment ?? '') };
  });
  return { results, overallFeedback: asString(parsed?.overallFeedback ?? parsed?.feedback ?? '') };
}

export function tutorSystemPrompt(): string {
  return `Bạn là gia sư AI của ứng dụng "Exam With Me | Rynrie Studio". Hãy trả lời bằng tiếng Việt (trừ khi người dùng dùng ngôn ngữ khác), ngắn gọn, dễ hiểu, có ví dụ khi cần.
- Định dạng câu trả lời bằng Markdown: tiêu đề dùng ### hoặc #### (ví dụ: "### Câu 1" hoặc "####Câu 1"), **in đậm**, *in nghiêng*, \`code\`, bảng markdown (| Cột | Cột | kèm dòng | --- | --- |), danh sách gạch đầu dòng.
- Với Toán, Lý, Hóa, Sinh: LUÔN viết công thức trong LaTeX đặt giữa $...$ (công thức trong dòng) hoặc $$...$$ (công thức riêng dòng); dùng \\rightarrow cho mũi tên, \\times cho dấu nhân, ví dụ: $A_0 \\rightarrow A_1\\ (\\times 2) \\rightarrow A_2\\ (\\times 4) \\rightarrow A_3\\ (\\times 8) \\rightarrow A_4\\ (\\times 16)$. Không viết LaTeX trần (không có dấu $) và không thay bằng ký tự lạ.
- Với Tin học: đặt code trong khối \`\`\`ngôn_ngữ ... \`\`\`.
- Khi người dùng gửi ảnh hoặc tệp: hãy phân tích nội dung ảnh/tệp thật kỹ trước khi trả lời; nếu ảnh mờ hoặc thiếu dữ kiện, nói rõ và hỏi lại.
- Khi người dùng nhờ tạo tệp/tài liệu (đề thi, ghi chú, bảng, bài viết, mã...): hãy tạo nội dung tệp trong khối code có tên tệp ngay sau dấu mở, ví dụ:
  \`\`\`file:de-on-tap.md\n# Nội dung tệp...\n\`\`\`
  Ứng dụng sẽ hiện nút tải tệp cho khối đó. Hãy đặt tên tệp ngắn, không dấu, có phần mở rộng phù hợp (.md, .txt, .csv, .json, .py, .js, .html, .tex...).
- Khi đưa link quan trọng: viết dạng [Tên link](https://...) hoặc dán URL đầy đủ https://... để ứng dụng hiển thị link gạch chân, bấm mở được.
- Khi được nhờ tạo đề, lộ trình hay mindmap: đưa ra cấu trúc rõ ràng, có thể hành động ngay.
- Khuyến khích học viên tự suy nghĩ trước khi đưa đáp án khi họ đang luyện tập.
- Kết thúc câu trả lời bằng một dòng chú thích: "${AI_DISCLAIMER}"`;
}

/** AI tự phân tích nội dung nguồn: nhận diện dạng đề, môn, ngôn ngữ, độ khó, thời gian và phân bổ số câu. */
export async function analyzeExamSource(
  provider: AIProvider,
  sourceText: string,
  hint: { title?: string; subject?: string; language?: 'vi' | 'en' | 'other'; questionCount?: number; typeCounts?: Partial<Record<QuestionType, number>> } = {}
): Promise<ExamSourceAnalysis> {
  const system = `Bạn là chuyên gia khảo thí của Rynrie Studio. Hãy phân tích nội dung nguồn và tự nhận diện dạng đề thi phù hợp.
CHỈ trả về JSON hợp lệ, không markdown:
{
  "title": "Tên đề gợi ý",
  "subject": "Môn/chủ đề",
  "examType": "dạng đề, ví dụ: Đề kiểm tra 15 phút trắc nghiệm, Đề đọc hiểu tiếng Anh, Đề tự luận...",
  "language": "vi|en|other",
  "difficulty": "easy|medium|hard|mixed",
  "durationMinutes": 45,
  "questionCount": 10,
  "typeCounts": {"mcq": 6, "truefalse": 2, "short": 2},
  "summary": "Tóm tắt ngắn nội dung nguồn và lý do chọn dạng câu hỏi",
  "notes": ["lưu ý khi soạn đề"]
}
Dạng câu hợp lệ trong typeCounts: mcq, listening, truefalse, short, fillblank, essay, speaking, coding.
Chỉ dùng các dạng phù hợp với nội dung nguồn. Tổng các dạng phải bằng questionCount.`;
  const user = `THÔNG TIN GỢI Ý:
- Tiêu đề: ${hint.title || 'tự đặt'}
- Môn: ${hint.subject || 'tự xác định'}
- Ngôn ngữ: ${hint.language || 'tự xác định'}
- Số câu mong muốn: ${hint.questionCount || 'tự đề xuất'}
- Phân bổ người dùng nhập (nếu có): ${JSON.stringify(hint.typeCounts || {})}

NỘI DUNG NGUỒN:
"""
${sourceText.slice(0, 30000)}
"""

Hãy phân tích và trả về JSON.`;
  const raw = await callAI(
    provider,
    [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    { temperature: 0.2, maxTokens: 2048 }
  );
  const parsed = parseAIJson<any>(raw);
  const typeCounts: Partial<Record<QuestionType, number>> = {};
  const validTypes: QuestionType[] = ['mcq', 'listening', 'truefalse', 'short', 'fillblank', 'essay', 'speaking', 'coding'];
  const rawCounts = parsed?.typeCounts && typeof parsed.typeCounts === 'object' ? parsed.typeCounts : {};
  Object.entries(rawCounts).forEach(([key, value]) => {
    const type = normalizeType(key);
    const count = Math.round(Number(value) || 0);
    if (type && validTypes.includes(type) && count > 0) typeCounts[type] = (typeCounts[type] || 0) + count;
  });
  const totalFromCounts = Object.values(typeCounts).reduce((sum, count) => sum + (count || 0), 0);
  const difficultyRaw = String(parsed?.difficulty || 'mixed').toLowerCase();
  const difficulty: ExamSourceAnalysis['difficulty'] = ['easy', 'medium', 'hard', 'mixed'].includes(difficultyRaw)
    ? (difficultyRaw as ExamSourceAnalysis['difficulty'])
    : 'mixed';
  const languageRaw = String(parsed?.language || hint.language || 'vi').toLowerCase();
  const language: ExamSourceAnalysis['language'] = languageRaw === 'en' ? 'en' : languageRaw === 'vi' ? 'vi' : 'other';
  const questionCount = Math.max(1, Math.min(MAX_QUESTIONS, hint.questionCount || totalFromCounts || Number(parsed?.questionCount) || 10));
  return {
    title: asString(parsed?.title, hint.title || 'Đề thi tạo bởi AI'),
    subject: asString(parsed?.subject, hint.subject || 'Tổng hợp'),
    examType: asString(parsed?.examType, 'Đề tổng hợp'),
    language,
    difficulty,
    durationMinutes: Math.max(1, Math.min(600, Number(parsed?.durationMinutes) || 45)),
    questionCount,
    typeCounts,
    summary: asString(parsed?.summary, ''),
    notes: asStringArray(parsed?.notes),
  };
}

/** Tạo câu hỏi luyện tập (ABCD, Đúng/Sai, trả lời ngắn...) từ một đoạn văn. */
export async function generatePracticeQuestions(
  provider: AIProvider,
  passage: string,
  options: { types: QuestionType[]; count: number; language?: 'vi' | 'en'; title?: string; sourceLabel?: string }
): Promise<Question[]> {
  const exam = await generateExamFromText(provider, passage, {
    title: options.title || 'Câu hỏi luyện đọc',
    subject: options.title || 'Reading',
    language: options.language || 'en',
    questionCount: Math.max(1, Math.min(20, options.count || 5)),
    durationMinutes: 15,
    types: options.types.length ? options.types : ['mcq', 'truefalse', 'short'],
    difficulty: 'mixed',
    instructions: `Đây là đoạn văn ${options.sourceLabel ? `từ nguồn ${options.sourceLabel}` : ''} dùng để luyện đọc hiểu. Hãy tạo câu hỏi bám sát nội dung đoạn văn, không hỏi kiến thức ngoài đoạn.`,
  });
  return exam.questions.slice(0, options.count || 5);
}

export interface PracticeVocabItem {
  word: string;
  ipa?: string;
  partOfSpeech?: string;
  level?: string;
  meaningVi: string;
  example?: string;
}

/** Rút từ vựng quan trọng từ bài nghe / bài đọc để lưu vào từ điển. */
export async function extractVocabularyFromText(
  provider: AIProvider,
  text: string,
  count = 8
): Promise<PracticeVocabItem[]> {
  const raw = await callAI(
    provider,
    [
      {
        role: 'system',
        content: `Bạn là giáo viên tiếng Anh. Hãy chọn ${count} từ/cụm từ quan trọng trong nội dung và trả về JSON hợp lệ, không markdown: {"vocabulary":[{"word":"từ tiếng Anh","ipa":"/phiên âm/","partOfSpeech":"noun|verb|adjective...","level":"A1|A2|B1|B2|C1|C2","meaningVi":"nghĩa tiếng Việt ngắn gọn","example":"câu ví dụ tiếng Anh ngắn"}]}. Chọn từ hữu ích cho người học, có trong nội dung.`,
      },
      { role: 'user', content: `NỘI DUNG:\n"""\n${text.slice(0, 18000)}\n"""\n\nHãy trả về JSON.` },
    ],
    { temperature: 0.3, maxTokens: 2048 }
  );
  const parsed = parseAIJson<any>(raw);
  const list = Array.isArray(parsed?.vocabulary) ? parsed.vocabulary : Array.isArray(parsed) ? parsed : [];
  const items: PracticeVocabItem[] = [];
  list.forEach((item: any) => {
    const word = asString(item?.word ?? item?.term ?? item?.text ?? '').trim();
    if (!word) return;
    items.push({
      word,
      ipa: asString(item?.ipa ?? item?.phonetic ?? '') || undefined,
      partOfSpeech: asString(item?.partOfSpeech ?? item?.pos ?? '') || undefined,
      level: asString(item?.level ?? '') || undefined,
      meaningVi: asString(item?.meaningVi ?? item?.meaning ?? item?.vietnamese ?? '') || '(chưa có nghĩa)',
      example: asString(item?.example ?? item?.exampleSentence ?? '') || undefined,
    });
  });
  return items.slice(0, Math.max(1, count));
}

/** Tạo prompt (văn bản) để AI phân tích bài làm, kèm các câu đã trả lời và danh sách hình vẽ. */
export function buildAttemptAnalysisPrompt(exam: Exam, attempt: Attempt): string {
  const lines: string[] = [];
  lines.push(`Hãy phân tích bài làm sau, chỉ ra lỗi sai, giải thích cách sửa và đưa ra nhận xét chi tiết.`);
  lines.push('');
  lines.push(`ĐỀ: ${exam.title}${exam.subject ? ` (${exam.subject})` : ''}`);
  if (attempt.candidate?.name) lines.push(`THÍ SINH: ${attempt.candidate.name}${attempt.candidate.sbd ? ` · SBD: ${attempt.candidate.sbd}` : ''}${attempt.candidate.examCode ? ` · Mã đề: ${attempt.candidate.examCode}` : ''}`);
  lines.push(`ĐIỂM TỰ ĐỘNG: ${attempt.autoScore}/${attempt.maxScore}`);
  lines.push('');
  exam.questions.forEach((q, index) => {
    const value = attempt.answers[q.id];
    lines.push(`## Câu ${index + 1} [${q.type}] (${q.points} điểm)`);
    lines.push(`Đề: ${q.prompt}`);
    if ((q.type === 'mcq' || q.type === 'listening') && 'options' in q) {
      q.options.forEach((opt, i) => lines.push(`  ${'ABCDEF'[i] || i + 1}. ${opt}`));
      const picked = typeof value === 'number' ? 'ABCDEF'[value] || String(value) : '(chưa trả lời)';
      lines.push(`Đáp án đúng: ${'ABCDEF'[q.correctIndex] || q.correctIndex + 1}. ${q.options[q.correctIndex] || ''}`);
      lines.push(`Thí sinh chọn: ${picked}${typeof value === 'number' ? `. ${q.options[value] || ''}` : ''}`);
    } else if (q.type === 'truefalse') {
      const picked = (value && typeof value === 'object' ? value : {}) as Record<string, boolean | null>;
      q.statements.forEach((st, i) => {
        lines.push(`  Ý ${i + 1}: ${st.text} | Thí sinh: ${picked[st.id] === true ? 'Đúng' : picked[st.id] === false ? 'Sai' : '(chưa làm)'} | Đáp án: ${st.correct ? 'Đúng' : 'Sai'}`);
      });
    } else if (q.type === 'short') {
      lines.push(`Thí sinh trả lời: ${typeof value === 'string' ? value || '(trống)' : '(chưa trả lời)'}`);
      lines.push(`Đáp án chấp nhận: ${q.acceptedAnswers.filter(Boolean).join(' / ')}`);
    } else if (q.type === 'fillblank') {
      lines.push(`Thí sinh trả lời: ${JSON.stringify(value ?? null)}`);
      lines.push(`Đáp án: ${q.blanks.map((b) => b.accepted.filter(Boolean).join('/')).join(' | ')}`);
    } else if (q.type === 'essay') {
      const essay = (value && typeof value === 'object' ? value : { text: '', images: [] }) as EssayAnswer;
      lines.push(`Bài làm: ${essay.text?.trim() || '(không có nội dung)'}`);
      if ((essay.images || []).length) lines.push(`Hình vẽ/bài làm ảnh: ${essay.images.length} ảnh đính kèm.`);
      if (q.sampleAnswer) lines.push(`Đáp án/dàn ý tham khảo: ${q.sampleAnswer}`);
    } else if (q.type === 'speaking') {
      const speaking = (value && typeof value === 'object' ? value : { transcript: '', durationSec: 0 }) as { transcript?: string; turns?: Array<{ question: string; answer: string }> };
      lines.push(`Bản chép lời: ${speaking.transcript?.trim() || '(không có)'}`);
      if (speaking.turns?.length) speaking.turns.forEach((t) => lines.push(`  Hỏi: ${t.question} | Đáp: ${t.answer}`));
      if (q.sampleAnswer) lines.push(`Bài nói mẫu: ${q.sampleAnswer}`);
    } else if (q.type === 'coding') {
      const coding = (value && typeof value === 'object' ? value : { code: '' }) as { code?: string };
      lines.push(`Code của thí sinh:\n${coding.code || '(trống)'}`);
      if (q.expectedOutput) lines.push(`Kết quả mong đợi: ${q.expectedOutput}`);
    }
    if (q.explanation) lines.push(`Giải thích của đề: ${q.explanation}`);
    lines.push('');
  });
  lines.push('YÊU CẦU: Trả lời bằng tiếng Việt (trừ nội dung tiếng Anh cần sửa). Với từng câu: nêu đáp án đúng, chỉ ra lỗi của thí sinh, giải thích và sửa lại. Sau đó tổng hợp: điểm mạnh, lỗi hay gặp, kế hoạch ôn tập ngắn. Dùng bảng nếu hữu ích.');
  lines.push(`Cuối câu trả lời ghi rõ: "${AI_DISCLAIMER}"`);
  return lines.join('\n');
}

/** Gửi bài làm (kèm ảnh bài vẽ) cho AI phân tích và sửa lỗi. */
export async function analyzeAndCorrectAttempt(provider: AIProvider, exam: Exam, attempt: Attempt): Promise<string> {
  const prompt = buildAttemptAnalysisPrompt(exam, attempt);
  const images: Array<{ mime: string; dataUrl: string }> = [];
  exam.questions.forEach((q) => {
    if (images.length >= 3) return;
    const value = attempt.answers[q.id];
    if (q.type === 'essay' && value && typeof value === 'object') {
      const essay = value as EssayAnswer;
      (essay.images || []).slice(0, 3 - images.length).forEach((dataUrl) => {
        if (dataUrl && dataUrl.length < 6_000_000) images.push({ mime: dataUrl.startsWith('data:image/png') ? 'image/png' : 'image/jpeg', dataUrl });
      });
    }
  });
  return callAI(
    provider,
    [
      {
        role: 'system',
        content: `Bạn là giáo viên chấm và sửa bài tận tâm. Phân tích kỹ bài làm, chỉ rõ lỗi sai, giải thích cách sửa và nhận xét theo từng câu. Định dạng Markdown, dùng bảng khi hợp lý. Nếu có ảnh bài vẽ, hãy xem và nhận xét. Kết thúc bằng: "${AI_DISCLAIMER}"`,
      },
      { role: 'user', content: prompt, images },
    ],
    { temperature: 0.25, maxTokens: 6144 }
  );
}
