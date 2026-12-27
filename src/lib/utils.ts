import type {
  AIProvider,
  AppData,
  AppSettings,
  Exam,
  ExamLanguage,
  Greeting,
  Question,
  QuestionType,
  SpeakingConfig,
  UserProfile,
} from '../types';

export function uid(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function formatDate(value?: string | number | Date, fallback = '—'): string {
  if (!value) return fallback;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
}

export function formatDateTime(value?: string | number | Date, fallback = '—'): string {
  if (!value) return fallback;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatTime(value?: string | number | Date): string {
  if (!value) return '--:--';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '--:--';
  return new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(date);
}

export function toDateTimeLocal(value?: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromDateTimeLocal(value: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toISOString();
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function relativeTime(value: string): string {
  const diff = Date.now() - new Date(value).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'vừa xong';
  if (mins < 60) return `${mins} phút trước`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} ngày trước`;
  return formatDate(value);
}

export function normalizeText(value: string): string {
  return value
    .normalize('NFC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^[\s.,;:!?]+|[\s.,;:!?]+$/g, '')
    .trim();
}

export function countWords(value: string): number {
  const trimmed = value.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function truncate(value: string, max = 120): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1)}…`;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function fileToDataUrl(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Không đọc được tệp.'));
    reader.readAsDataURL(file);
  });
}

export function dataUrlToBase64(dataUrl: string): { base64: string; mime: string } {
  const match = /^data:([^;,]+)?(?:;base64)?,(.*)$/s.exec(dataUrl);
  if (!match) return { base64: dataUrl, mime: 'application/octet-stream' };
  return { mime: match[1] || 'application/octet-stream', base64: match[2] || '' };
}

export function base64ToDataUrl(base64: string, mime: string): string {
  return `data:${mime};base64,${base64}`;
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const { base64, mime } = dataUrlToBase64(dataUrl);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export interface SaveResult {
  ok: boolean;
  path?: string;
  error?: string;
}

export async function saveFile(
  filename: string,
  data: string,
  options: { encoding?: 'utf8' | 'base64'; mime?: string } = {}
): Promise<SaveResult> {
  const encoding = options.encoding || 'utf8';
  if (window.desktop?.saveFile) {
    try {
      const result = await window.desktop.saveFile({ filename, data, encoding });
      return { ok: result.ok, path: result.path, error: result.error };
    } catch (error) {
      return { ok: false, error: String((error as Error).message || error) };
    }
  }
  try {
    let blob: Blob;
    if (encoding === 'base64') {
      const binary = atob(data);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      blob = new Blob([bytes], { type: options.mime || 'application/octet-stream' });
    } else {
      blob = new Blob([data], { type: options.mime || 'text/plain;charset=utf-8' });
    }
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 8000);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: String((error as Error).message || error) };
  }
}

export async function saveDataUrl(filename: string, dataUrl: string): Promise<SaveResult> {
  const { base64, mime } = dataUrlToBase64(dataUrl);
  return saveFile(filename, base64, { encoding: 'base64', mime });
}

export function sanitizeFilename(value: string): string {
  return (
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 80) || 'exam-with-me'
  );
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export function parseAIJson<T = unknown>(raw: string): T {
  let text = String(raw || '').trim();
  text = text.replace(/^```(?:json|JSON)?\s*/i, '').replace(/```\s*$/i, '').trim();
  const firstBrace = text.indexOf('{');
  const firstBracket = text.indexOf('[');
  let start = -1;
  if (firstBrace >= 0 && (firstBracket < 0 || firstBrace < firstBracket)) start = firstBrace;
  else if (firstBracket >= 0) start = firstBracket;
  if (start > 0) text = text.slice(start);
  const lastBrace = text.lastIndexOf('}');
  const lastBracket = text.lastIndexOf(']');
  const end = Math.max(lastBrace, lastBracket);
  if (end >= 0) text = text.slice(0, end + 1);
  try {
    return JSON.parse(text) as T;
  } catch {
    const repaired = text
      .replace(/,\s*([}\]])/g, '$1')
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2018\u2019]/g, "'");
    return JSON.parse(repaired) as T;
  }
}

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  mcq: 'Trắc nghiệm ABCD',
  listening: 'Nghe hiểu (audio)',
  truefalse: 'Đúng / Sai',
  short: 'Trả lời ngắn',
  fillblank: 'Điền chỗ trống / Kéo thả từ',
  essay: 'Tự luận / Viết',
  speaking: 'Speaking',
  coding: 'Tin học / Code',
};

export const   QUESTION_TYPE_SHORT: Record<QuestionType, string> = {
  mcq: 'ABCD',
  listening: 'Nghe',
  truefalse: 'Đúng/Sai',
  short: 'Ngắn',
  fillblank: 'Điền/Kéo thả',
  essay: 'Tự luận',
  speaking: 'Speaking',
  coding: 'Code',
};

export const QUESTION_TYPE_COLOR: Record<QuestionType, string> = {
  mcq: 'violet',
  listening: 'cyan',
  truefalse: 'emerald',
  short: 'amber',
  fillblank: 'emerald',
  essay: 'rose',
  speaking: 'blue',
  coding: 'slate',
};

export const DEFAULT_GREETINGS: Greeting[] = [
  {
    id: 'greet_warm',
    label: 'Chào thân thiện',
    text: 'Good morning! My name is ... It is really nice to meet you today. I am very excited to share my thoughts about this topic with you.',
  },
  {
    id: 'greet_formal',
    label: 'Chào trang trọng',
    text: 'Good afternoon, examiner. Thank you for giving me the opportunity to take this speaking test. Let me begin with the topic I have received.',
  },
  {
    id: 'greet_ielts',
    label: 'Mở đầu IELTS',
    text: 'Well, I would like to start by saying that this is quite an interesting topic for me. I have been thinking about it for a while, so I am glad to talk about it today.',
  },
  {
    id: 'greet_close',
    label: 'Kết thúc',
    text: 'That is all I would like to share. Thank you very much for listening. I hope my answer has given you a clear picture of my point of view.',
  },
];

export function defaultVocabSettings(): import('../types').VocabSettings {
  return {
    showLevel: true,
    showIpa: true,
    autoSpeak: false,
    voice: '',
    rate: 1,
    underlineWords: true,
    webTools: true,
  };
}

export function defaultSettings(): AppSettings {
  return {
    displayName: 'Học viên',
    theme: 'dark',
    accent: 'violet',
    grading: {
      defaultPoints: {
        mcq: 1,
        listening: 1,
        truefalse: 1,
        short: 1,
        fillblank: 1,
        essay: 5,
        speaking: 10,
        coding: 5,
      },
      negativeMarking: 0,
      passPercent: 50,
      scoreScale: 10,
      autoDownloadOnSubmit: true,
    },
    notificationsEnabled: true,
    autoCheckUpdates: true,
    updateFeedUrl: '',
    greetings: DEFAULT_GREETINGS,
    aiCorrection: true,
    vocab: defaultVocabSettings(),
    integrations: {
      googleWebClientId: '',
      googleDesktopClientId: '',
      turnstileSiteKey: '',
      youtubeApiKey: '',
    },
  };
}

export function defaultLearner(): import('../types').LearnerProfile {
  return {
    role: '',
    schoolName: '',
    schoolAddress: '',
    schoolMapUrl: '',
    schoolType: '',
    grade: '',
    year: '',
    favoriteSubjects: [],
    examPrep: { hasExam: false, examName: '', examDate: '' },
  };
}

export function defaultProfile(): UserProfile {
  return {
    displayName: 'Học viên',
    bio: '',
    tagline: 'Hồ sơ học tập',
    links: [],
    avatar: { type: 'preset', preset: 'aurora' },
    cover: { type: 'color', color: '#7c5cff', color2: '#22d3ee' },
  };
}

export function defaultSpeakingConfig(): SpeakingConfig {
  return {
    enabled: true,
    intro:
      'Good morning. My name is Rynrie Studio and I will be your examiner today. Could you tell me your full name and where you are from?',
    part1: [
      {
        id: uid('p1'),
        topic: 'Hometown',
        questions: ['Where is your hometown?', 'What do you like most about your hometown?'],
      },
      {
        id: uid('p1'),
        topic: 'Daily routine',
        questions: ['What do you usually do in the morning?', 'Do you prefer mornings or evenings? Why?'],
      },
    ],
    part2: {
      topic: 'Describe a book that you enjoyed reading.',
      cuePoints: [
        'What the book is about',
        'Who wrote it / how you found it',
        'Why you enjoyed reading it',
        'And explain how it influenced you',
      ],
      prepSeconds: 60,
      speakSeconds: 120,
      sampleTalk: '',
    },
    part3: [
      'Why do you think reading is important for young people today?',
      'Do you think printed books will disappear in the future? Why or why not?',
      'How has the internet changed the way people read?',
    ],
    documents: [],
    closing: 'That is the end of the speaking test. Thank you very much for your time.',
    examinerMode: 'offline',
    voice: 'en-US',
  };
}

export function emptyAppData(): AppData {
  return {
    settings: defaultSettings(),
    profile: defaultProfile(),
    providers: [],
    activeProviderId: null,
    exams: [],
    attempts: [],
    roadmaps: [],
    mindmaps: [],
    tasks: [],
    goals: [],
    documents: [],
    notifications: [],
    chat: [],
    vocabulary: [],
    events: [],
    examFolders: [],
    learner: defaultLearner(),
    onboardingDone: false,
  };
}

export function createQuestion(type: QuestionType, points = 1): Question {
  const base = { id: uid('q'), prompt: '', points, explanation: '', media: [] };
  switch (type) {
    case 'mcq':
      return { ...base, type: 'mcq', options: ['', '', '', ''], correctIndex: 0 };
    case 'listening':
      return { ...base, type: 'listening', options: ['', '', '', ''], correctIndex: 0 };
    case 'truefalse':
      return {
        ...base,
        type: 'truefalse',
        statements: [
          { id: uid('st'), text: '', correct: true },
          { id: uid('st'), text: '', correct: false },
        ],
      };
    case 'short':
      return { ...base, type: 'short', acceptedAnswers: [''] };
    case 'fillblank':
      return {
        ...base,
        type: 'fillblank',
        prompt: 'Điền từ còn thiếu: The capital of France is [[1]] and it is famous for the Eiffel Tower.',
        blanks: [{ id: uid('bl'), accepted: ['Paris'] }],
        wordBank: [],
      };
    case 'essay':
      return { ...base, type: 'essay', sampleAnswer: '', minWords: 0, requireImage: false };
    case 'speaking':
      return {
        ...base,
        type: 'speaking',
        topic: '',
        cuePoints: [''],
        prepSeconds: 30,
        speakSeconds: 120,
        followUps: [''],
        greetingId: '',
        sampleAnswer: '',
        speakingConfig: defaultSpeakingConfig(),
      };
    case 'coding':
      return {
        ...base,
        type: 'coding',
        language: 'python',
        starterCode: '',
        expectedOutput: '',
      };
    default:
      return { ...base, type: 'mcq', options: ['', '', '', ''], correctIndex: 0 };
  }
}

export function createEmptyExam(language: ExamLanguage = 'vi'): Exam {
  const now = new Date().toISOString();
  return {
    id: uid('exam'),
    title: 'Đề thi mới',
    subject: 'Tổng hợp',
    description: '',
    language,
    examCode: '',
    shuffleQuestions: true,
    shuffleOptions: true,
    durationMinutes: 45,
    timeMode: 'duration',
    deadline: undefined,
    questions: [createQuestion('mcq', 1)],
    tags: [],
    format: {},
    sections: [],
    preExam: { enabled: false, requireName: true, requireId: false, requireCode: false, requireSbd: false, requireExamCode: false, code: '', instructions: '' },
    access: { maxAttempts: null, leaderboard: false, leaderboardMetric: 'score' },
    createdAt: now,
    updatedAt: now,
  };
}

export const FONT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '', label: 'Mặc định' },
  { value: "'Be Vietnam Pro', sans-serif", label: 'Be Vietnam Pro' },
  { value: "'Sora', sans-serif", label: 'Sora' },
  { value: 'Arial, sans-serif', label: 'Arial' },
  { value: "'Times New Roman', serif", label: 'Times New Roman' },
  { value: "'Courier New', monospace", label: 'Courier New' },
  { value: "'Lexend', sans-serif", label: 'Lexend' },
  { value: 'Georgia, serif', label: 'Georgia' },
  { value: "'Comic Sans MS', cursive", label: 'Comic Sans MS' },
];

export function textStyleToCss(style?: import('../types').TextStyle, baseFontSize = 15): React.CSSProperties {
  const css: React.CSSProperties = {};
  if (!style) return css;
  if (style.fontFamily) css.fontFamily = style.fontFamily;
  if (style.fontSize) css.fontSize = `${Math.max(9, Math.min(72, style.fontSize))}px`;
  else css.fontSize = baseFontSize;
  if (style.color) css.color = style.color;
  if (style.bold) css.fontWeight = 700;
  if (style.italic) css.fontStyle = 'italic';
  if (style.underline) css.textDecoration = 'underline';
  return css;
}

export const PAPER_LABELS: Record<import('../types').PaperKind, string> = {
  a4: 'Giấy A4 trắng',
  lined: 'Giấy kẻ ngang',
  grid: 'Giấy ô ly',
  exam: 'Giấy thi',
  note: 'Giấy note',
};

export function essayPaperDefaults(paper?: import('../types').EssayPaper): import('../types').EssayPaper {
  return {
    kind: paper?.kind || 'lined',
    background: paper?.background || (paper?.kind === 'note' ? '#fff9c4' : '#ffffff'),
    fontFamily: paper?.fontFamily || "'Times New Roman', serif",
    fontSize: paper?.fontSize || 18,
    textColor: paper?.textColor || '#1a2233',
  };
}

/** Làm sạch HTML từ trình soạn thảo giấy viết trước khi hiển thị/xuất. */
export function sanitizeRichHtml(html: string): string {
  const source = String(html || '');
  if (typeof document === 'undefined') return escapeHtml(source);
  const template = document.createElement('template');
  template.innerHTML = source;
  const allowedTags = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'BR', 'DIV', 'P', 'SPAN', 'FONT', 'UL', 'OL', 'LI']);
  const walk = (node: Node) => {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      const tag = el.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT') {
        el.remove();
        return;
      }
      if (!allowedTags.has(tag)) {
        const parent = el.parentNode;
        if (parent) {
          while (el.firstChild) parent.insertBefore(el.firstChild, el);
          parent.removeChild(el);
        }
        return;
      }
      Array.from(el.attributes).forEach((attr) => {
        const name = attr.name.toLowerCase();
        const value = attr.value || '';
        const isStyle = name === 'style' && !/url\s*\(|expression\s*\(|javascript:/i.test(value);
        if (!isStyle) el.removeAttribute(attr.name);
      });
      Array.from(el.childNodes).forEach(walk);
    }
  };
  Array.from(template.content.childNodes).forEach(walk);
  return template.innerHTML;
}

export function htmlToPlainText(html: string): string {
  if (typeof document === 'undefined') return String(html || '').replace(/<[^>]+>/g, ' ');
  const template = document.createElement('template');
  template.innerHTML = String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(div|p|li)>/gi, '\n');
  return String(template.content.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
}

export function sectionForQuestion(exam: Exam, questionId: string): import('../types').ExamSection | undefined {
  return (exam.sections || []).find((section) => section.questionIds.includes(questionId));
}

/** Các câu hỏi chưa thuộc phần nào (câu riêng lẻ). */
export function getAllQuestionIdsInSections(exam: Exam): Set<string> {
  const ids = new Set<string>();
  (exam.sections || []).forEach((section) => section.questionIds.forEach((id) => ids.add(id)));
  return ids;
}

export function providerPresets(): Array<Omit<AIProvider, 'id' | 'createdAt'>> {
  return [
    {
      name: 'OpenAI',
      kind: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: '',
      model: 'gpt-4o-mini',
      transcriptionModel: 'whisper-1',
    },
    {
      name: 'Google Gemini',
      kind: 'gemini',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      apiKey: '',
      model: 'gemini-2.0-flash',
      transcriptionModel: '',
    },
    {
      name: 'Anthropic Claude',
      kind: 'anthropic',
      baseUrl: 'https://api.anthropic.com/v1',
      apiKey: '',
      model: 'claude-3-5-sonnet-latest',
      transcriptionModel: '',
    },
    {
      name: 'OpenRouter',
      kind: 'openai',
      baseUrl: 'https://openrouter.ai/api/v1',
      apiKey: '',
      model: 'openai/gpt-4o-mini',
      transcriptionModel: '',
    },
    {
      name: 'Groq',
      kind: 'openai',
      baseUrl: 'https://api.groq.com/openai/v1',
      apiKey: '',
      model: 'llama-3.3-70b-versatile',
      transcriptionModel: 'whisper-large-v3',
    },
    {
      name: 'DeepSeek',
      kind: 'openai',
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: '',
      model: 'deepseek-chat',
      transcriptionModel: '',
    },
    {
      name: 'Ollama (local)',
      kind: 'openai',
      baseUrl: 'http://localhost:11434/v1',
      apiKey: 'ollama',
      model: 'llama3.1',
      transcriptionModel: '',
    },
  ];
}

export function getGreeting(settings: AppSettings, id?: string): Greeting | undefined {
  if (!id) return undefined;
  return settings.greetings.find((item) => item.id === id);
}

export function languageLabel(language: ExamLanguage): string {
  if (language === 'en') return 'Tiếng Anh';
  if (language === 'vi') return 'Tiếng Việt';
  return 'Khác';
}
