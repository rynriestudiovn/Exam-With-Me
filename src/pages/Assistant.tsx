import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bot,
  Code2,
  Download,
  FileText,
  Languages,
  Lightbulb,
  ListChecks,
  MessageSquare,
  Paperclip,
  Send,
  Settings as SettingsIcon,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type { ChatAttachment, ChatMessage } from '../types';
import { useActiveProvider, useAppStore } from '../store';
import { sanitizeFilename, saveFile, uid } from '../lib/utils';
import { extractTextFromFile, fileExtension, isTextLike } from '../lib/files';
import { callAI, tutorSystemPrompt, type AIMessage } from '../lib/ai';
import { AiNote } from '../components/Vocab';
import {
  Badge,
  Button,
  ConfirmDialog,
  IconButton,
  LogoMark,
  PageHead,
  RichText,
} from '../components/ui';

const SUGGESTIONS = [
  {
    icon: <Lightbulb />,
    title: 'Giải thích khó hiểu',
    prompt: 'Hãy giải thích công thức nghiệm của phương trình bậc hai bằng ví dụ cụ thể, dễ hiểu cho học sinh lớp 10.',
  },
  {
    icon: <ListChecks />,
    title: 'Lập lộ trình ôn thi',
    prompt: 'Hãy giúp mình lập lộ trình ôn thi THPT Quốc gia trong 30 ngày cho 3 môn Toán, Lý, Anh. Gợi ý thời gian biểu mỗi ngày.',
  },
  {
    icon: <BookOpen />,
    title: 'Tạo câu hỏi luyện tập',
    prompt: 'Cho mình 5 câu hỏi trắc nghiệm kèm đáp án và giải thích về chủ đề Este – Lipit (Hóa học 12).',
  },
  {
    icon: <Languages />,
    title: 'Sửa tiếng Anh',
    prompt: 'Hãy sửa lỗi ngữ pháp và diễn đạt cho câu sau, giải thích ngắn gọn: "I have went to Ha Noi last summer and I really enjoy it."',
  },
  {
    icon: <Code2 />,
    title: 'Hướng dẫn lập trình',
    prompt: 'Giải thích cách dùng vòng lặp trong Python để tính tổng các số chẵn từ 1 đến n. Cho ví dụ code và giải thích từng dòng.',
  },
  {
    icon: <Sparkles />,
    title: 'Tóm tắt kiến thức',
    prompt: 'Tóm tắt kiến thức trọng tâm chương Dao động điều hòa (Vật lý 12) thành các ý ngắn gọn, dễ nhớ.',
  },
];

const MAX_IMAGE_BYTES = 1400; // cạnh dài tối đa của ảnh gửi AI
const TEXT_EXT_BLOCK = new Set(['pdf', 'docx', 'doc', 'txt', 'md', 'markdown', 'csv', 'json', 'xml', 'html', 'htm', 'tex', 'log', 'yml', 'yaml', 'srt', 'vtt']);

async function compressChatImage(file: File): Promise<{ dataUrl: string; mime: string }> {
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không đọc được ảnh.'));
    reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Ảnh không hợp lệ.'));
    img.src = raw;
  });
  if (/^data:image\/(gif|webp)/i.test(raw) && raw.length < 500_000) return { dataUrl: raw, mime: file.type || 'image/png' };
  const scale = Math.min(1, MAX_IMAGE_BYTES / Math.max(image.width, image.height));
  const w = Math.max(1, Math.round(image.width * scale));
  const h = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { dataUrl: raw, mime: file.type || 'image/png' };
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(image, 0, 0, w, h);
  let quality = 0.85;
  let out = canvas.toDataURL('image/jpeg', quality);
  while (out.length > 1_100_000 && quality > 0.45) {
    quality -= 0.12;
    out = canvas.toDataURL('image/jpeg', quality);
  }
  return { dataUrl: out, mime: 'image/jpeg' };
}

function parseFileBlock(info: string, body: string): { filename: string; code: string } | null {
  const match = /^(?:file|filename)\s*[:=]\s*(.+)$/i.exec(info);
  if (!match) return null;
  const rawName = match[1].trim().replace(/^["']|["']$/g, '');
  const filename = sanitizeFilename(rawName || 'tai-lieu.txt') || 'tai-lieu.txt';
  return { filename, code: body.replace(/^\n+/, '').replace(/\n+$/, '') };
}

function ChatFileCard({ filename, code }: { filename: string; code: string }) {
  const toast = useAppStore((state) => state.toast);
  const [saved, setSaved] = useState(false);
  const bytes = new Blob([code]).size;
  const download = async () => {
    const res = await saveFile(filename, code, { encoding: 'utf8', mime: 'text/plain;charset=utf-8' });
    if (res.ok) {
      setSaved(true);
      toast(`Đã tạo và tải tệp ${filename}.`, 'success');
      setTimeout(() => setSaved(false), 2000);
    } else {
      toast(`Không tạo được tệp: ${res.error || 'lỗi không xác định'}`, 'error');
    }
  };
  return (
    <div className="chat-file-card">
      <div className="chat-file-head">
        <span className="chat-file-icon"><FileText size={18} /></span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="strong" style={{ wordBreak: 'break-all' }}>{filename}</div>
          <div className="tiny muted">
            {code.split('\n').length} dòng · {bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`} · Tệp do AI tạo
          </div>
        </div>
        <Button size="sm" variant="primary" icon={saved ? undefined : <Download />} onClick={() => void download()}>
          {saved ? 'Đã tải' : 'Tải tệp'}
        </Button>
      </div>
      <details className="chat-file-preview">
        <summary className="tiny muted">Xem trước nội dung tệp</summary>
        <pre><code>{code.length > 6000 ? `${code.slice(0, 6000)}\n...` : code}</code></pre>
      </details>
    </div>
  );
}

function MessageContent({ message }: { message: ChatMessage }) {
  if (message.role === 'user') {
    return (
      <div className="stack-sm">
        {message.content && <div style={{ whiteSpace: 'pre-wrap' }}>{message.content}</div>}
        {message.attachments && message.attachments.length > 0 && (
          <div className="chat-attachments">
            {message.attachments.map((item) =>
              item.kind === 'image' && item.dataUrl ? (
                <div key={item.id} className="chat-att-img">
                  <img src={item.dataUrl} alt={item.name} />
                  <span className="tiny">{item.name}</span>
                </div>
              ) : (
                <div key={item.id} className="chat-att-file">
                  <FileText size={14} />
                  <span className="line-clamp-1">{item.name}</span>
                  {item.text ? <span className="tiny muted">· {item.text.length.toLocaleString('vi-VN')} kí tự</span> : null}
                </div>
              )
            )}
          </div>
        )}
      </div>
    );
  }
  const parts = message.content.split('```');
  return (
    <div className="stack-sm" style={{ gap: 8 }}>
      {parts.map((part, index) => {
        if (index % 2 === 1) {
          const lines = part.split('\n');
          const first = (lines[0] || '').trim();
          const body = lines.slice(1).join('\n');
          const fileBlock = parseFileBlock(first, body);
          if (fileBlock) return <ChatFileCard key={index} filename={fileBlock.filename} code={fileBlock.code} />;
          const hasLang = first.length > 0 && first.length < 24 && !first.includes(' ');
          const code = hasLang ? body : part;
          return (
            <div key={index} className="code-shell" style={{ borderRadius: 12 }}>
              <div className="code-head" style={{ padding: '6px 10px' }}>
                <span className="code-dots"><i /><i /><i /></span>
                <span>{hasLang ? first : 'code'}</span>
              </div>
              <pre style={{ margin: 0, padding: '12px 14px', overflowX: 'auto', color: '#e2e8f0', fontSize: 12.5, lineHeight: 1.65, fontFamily: 'JetBrains Mono, Consolas, monospace' }}>
                <code>{code}</code>
              </pre>
            </div>
          );
        }
        return part.trim() ? <RichText key={index} text={part.trim()} /> : null;
      })}
    </div>
  );
}

export function Assistant() {
  const activeProvider = useActiveProvider();
  const chat = useAppStore((state) => state.chat);
  const addChatMessage = useAppStore((state) => state.addChatMessage);
  const clearChat = useAppStore((state) => state.clearChat);
  const navigate = useAppStore((state) => state.navigate);
  const toast = useAppStore((state) => state.toast);

  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [clearOpen, setClearOpen] = useState(false);
  const messagesRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pagePrompt = useAppStore((state) => (state.page.name === 'assistant' ? state.page.prompt : undefined));

  useEffect(() => {
    if (!pagePrompt) return;
    setInput(pagePrompt);
    useAppStore.getState().navigate('assistant');
    window.setTimeout(() => fileRef.current?.focus(), 50);
  }, [pagePrompt]);

  useEffect(() => {
    const el = messagesRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.length, sending]);

  const addFiles = async (files: FileList | File[] | null) => {
    if (!files) return;
    const list = Array.from(files);
    if (!list.length) return;
    const accepted: ChatAttachment[] = [];
    for (const file of list) {
      try {
        if (file.type.startsWith('image/')) {
          if (file.size > 15 * 1024 * 1024) throw new Error('Ảnh quá lớn (tối đa 15 MB).');
          const { dataUrl, mime } = await compressChatImage(file);
          accepted.push({ id: uid('att'), name: file.name, mime, size: file.size, kind: 'image', dataUrl });
        } else {
          const ext = fileExtension(file.name);
          if (!isTextLike(file.name, file.type) && !TEXT_EXT_BLOCK.has(ext)) {
            throw new Error(`Chưa hỗ trợ tệp .${ext || 'này'}. Hỗ trợ: ảnh, PDF, DOCX, TXT, MD, CSV, JSON, mã nguồn...`);
          }
          if (file.size > 25 * 1024 * 1024) throw new Error('Tệp quá lớn (tối đa 25 MB).');
          const text = await extractTextFromFile(file);
          if (!text.trim()) throw new Error('Tệp không có nội dung văn bản để phân tích.');
          accepted.push({ id: uid('att'), name: file.name, mime: file.type || 'text/plain', size: file.size, kind: 'file', text: text.slice(0, 60000) });
        }
      } catch (err) {
        toast(`${file.name}: ${String((err as Error).message || err)}`, 'error');
      }
    }
    if (accepted.length) setAttachments((prev) => [...prev, ...accepted].slice(0, 8));
  };

  const send = async (rawText?: string) => {
    const text = (rawText ?? input).trim();
    const currentAttachments = rawText ? [] : attachments;
    if ((!text && currentAttachments.length === 0) || sending) return;
    if (!activeProvider) {
      toast('Hãy cấu hình nhà cung cấp AI trước khi trò chuyện.', 'info');
      navigate('settings');
      return;
    }
    setError('');
    setInput('');
    setAttachments([]);
    const userMessage: ChatMessage = {
      id: uid('msg'),
      role: 'user',
      content: text || '(Đã gửi tệp đính kèm)',
      createdAt: new Date().toISOString(),
      attachments: currentAttachments.length ? currentAttachments : undefined,
    };
    addChatMessage(userMessage);
    setSending(true);
    try {
      const history = useAppStore.getState().chat.slice(-18);
      const apiMessages: AIMessage[] = [
        { role: 'system', content: tutorSystemPrompt() },
        ...history.map((message, index) => {
          const isRecent = index >= history.length - 6;
          const images = isRecent
            ? (message.attachments || [])
                .filter((item) => item.kind === 'image' && item.dataUrl)
                .map((item) => ({ mime: item.mime, dataUrl: item.dataUrl as string }))
            : [];
          const fileTexts = (message.attachments || [])
            .filter((item) => item.kind === 'file' && item.text)
            .map((item) => `\n\n--- TỆP ĐÍNH KÈM: ${item.name} ---\n${(item.text || '').slice(0, 40000)}`)
            .join('');
          return { role: message.role, content: message.content + fileTexts, images: images.length ? images : undefined };
        }),
      ];
      const answer = await callAI(activeProvider, apiMessages, { temperature: 0.5, maxTokens: 8192 });
      addChatMessage({
        id: uid('msg'),
        role: 'assistant',
        content: answer.trim(),
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      const message = String((err as Error).message || err);
      setError(message);
      toast(message, 'error');
    } finally {
      setSending(false);
    }
  };

  if (!activeProvider) {
    return (
      <div>
        <PageHead
          eyebrow="Trợ lý học tập"
          title="Gia sư AI"
          description="Hỏi đáp kiến thức, giải thích bài tập, luyện phản xạ và nhận lộ trình học tập cá nhân hóa."
        />
        <div className="card card-pad stack" style={{ alignItems: 'center', textAlign: 'center', padding: '42px 28px' }}>
          <LogoMark size={64} />
          <h2 style={{ fontSize: 24 }}>Kết nối AI để bắt đầu học cùng gia sư</h2>
          <p className="muted" style={{ maxWidth: 620 }}>
            Exam With Me không khóa bạn vào một nhà cung cấp AI. Bạn tự thêm API key của OpenAI, Gemini, Claude, Groq,
            OpenRouter, DeepSeek hoặc bất kỳ dịch vụ tương thích OpenAI nào.
          </p>
          <div className="grid grid-3" style={{ width: '100%', maxWidth: 860, textAlign: 'left', marginTop: 8 }}>
            {[
              { step: '1', title: 'Thêm nhà cung cấp', desc: 'Chọn mẫu có sẵn hoặc nhập tên, URL, model và API key của riêng bạn.' },
              { step: '2', title: 'Kiểm tra kết nối', desc: 'Bấm "Kiểm tra" để chắc chắn API key và model hoạt động.' },
              { step: '3', title: 'Bắt đầu trò chuyện', desc: 'Dùng gia sư AI, tạo đề từ tài liệu, chấm bài và chuyển speaking thành chữ.' },
            ].map((item) => (
              <div key={item.step} className="card card-pad" style={{ boxShadow: 'none', background: 'var(--surface)' }}>
                <span className="builder-qnum" style={{ width: 30, height: 30, display: 'grid', placeItems: 'center', borderRadius: 10, background: 'var(--accent-soft)', color: 'var(--accent-2)', fontWeight: 700, marginBottom: 8 }}>
                  {item.step}
                </span>
                <div className="strong">{item.title}</div>
                <div className="small muted" style={{ marginTop: 4 }}>{item.desc}</div>
              </div>
            ))}
          </div>
          <Button variant="primary" size="lg" icon={<SettingsIcon />} onClick={() => navigate('settings')} style={{ marginTop: 10 }}>
            Cấu hình nhà cung cấp AI
          </Button>
          <span className="tiny muted">API key được lưu trên thiết bị của bạn, không gửi tới máy chủ nào khác ngoài nhà cung cấp bạn chọn.</span>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHead
        eyebrow="Trợ lý học tập"
        title="Gia sư AI"
        description="Hỏi đáp kiến thức, gửi ảnh/tệp để phân tích, nhờ tạo tệp và nhận lộ trình học tập cá nhân hóa."
        actions={
          <>
            <Badge tone="cyan" icon={<Sparkles />}>{activeProvider.name} · {activeProvider.model}</Badge>
            <Button variant="ghost" icon={<SettingsIcon />} onClick={() => navigate('settings')}>
              Đổi AI
            </Button>
            {chat.length > 0 && (
              <Button variant="secondary" icon={<Trash2 />} onClick={() => setClearOpen(true)}>
                Xóa hội thoại
              </Button>
            )}
          </>
        }
      />

      <div className="card chat-shell" style={{ height: 'calc(100vh - var(--topbar-h) - 200px)', minHeight: 480 }}>
        <div className="chat-messages" ref={messagesRef}>
          {chat.length === 0 && (
            <div className="stack" style={{ alignItems: 'center', justifyContent: 'center', minHeight: '100%', textAlign: 'center', padding: '12px 0' }}>
              <div className="empty-icon" style={{ width: 64, height: 64, borderRadius: 20 }}>
                <Bot size={30} />
              </div>
              <div>
                <h2 style={{ fontSize: 22 }}>Xin chào! Mình có thể giúp gì cho bạn?</h2>
                <p className="muted" style={{ maxWidth: 560, marginTop: 6 }}>
                  Hỏi mình về bài học, gửi ảnh đề bài hoặc tệp PDF/DOCX để phân tích, nhờ tạo bảng, công thức, tệp tải về hay lên kế hoạch ôn thi. Bạn cũng có thể chọn một gợi ý bên dưới.
                </p>
              </div>
              <div className="grid grid-2" style={{ width: '100%', maxWidth: 760, textAlign: 'left', marginTop: 6 }}>
                {SUGGESTIONS.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    className="quick-action"
                    onClick={() => void send(item.prompt)}
                    style={{ alignItems: 'flex-start', height: '100%' }}
                  >
                    <span className="qi">{item.icon}</span>
                    <span>
                      <strong>{item.title}</strong>
                      <span className="line-clamp-2" style={{ display: '-webkit-box' }}>{item.prompt}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {chat.map((message) => (
            <div key={message.id} className={`chat-msg ${message.role}`}>
              <div className="chat-avatar">
                {message.role === 'user' ? <User size={16} /> : <Sparkles size={16} />}
              </div>
              <div className="chat-bubble">
                <MessageContent message={message} />
              </div>
            </div>
          ))}

          {sending && (
            <div className="chat-msg assistant">
              <div className="chat-avatar"><Sparkles size={16} /></div>
              <div className="chat-bubble">
                <span className="typing-dots"><i /><i /><i /></span>
                <span className="tiny muted" style={{ marginLeft: 8 }}>Gia sư AI đang suy nghĩ...</span>
              </div>
            </div>
          )}
        </div>

        <div style={{ padding: '0 16px 10px' }}>
          {error && (
            <div className="pill-note danger" style={{ marginBottom: 8 }}>
              <MessageSquare />
              <span>{error}</span>
            </div>
          )}

          {attachments.length > 0 && (
            <div className="chat-att-queue">
              {attachments.map((item) => (
                <div key={item.id} className="chat-att-chip">
                  {item.kind === 'image' && item.dataUrl ? (
                    <img src={item.dataUrl} alt={item.name} />
                  ) : (
                    <span className="chat-att-chip-icon"><FileText size={15} /></span>
                  )}
                  <span className="line-clamp-1">{item.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((att) => att.id !== item.id))}
                    aria-label={`Bỏ ${item.name}`}
                    title="Bỏ tệp"
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="chat-input-row" style={{ margin: '0 -16px', borderTop: 'none', background: 'transparent', padding: '6px 0 0' }}>
            <input
              ref={fileRef}
              type="file"
              multiple
              accept="image/*,.pdf,.docx,.txt,.md,.csv,.json,.xml,.html,.tex,.py,.js,.ts,.tsx,.css,.c,.cpp,.java,.sql,.yml,.yaml"
              style={{ display: 'none' }}
              onChange={(event) => {
                void addFiles(event.target.files);
                event.target.value = '';
              }}
            />
            <IconButton label="Gửi ảnh hoặc tệp để AI phân tích" onClick={() => fileRef.current?.click()} style={{ height: 48, width: 48 }}>
              <Paperclip />
            </IconButton>
            <textarea
              className="textarea"
              rows={1}
              placeholder="Hỏi gia sư AI bất cứ điều gì... (Enter để gửi, Shift+Enter để xuống dòng)"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onPaste={(event) => {
                const files = Array.from(event.clipboardData?.files || []);
                if (files.length) {
                  event.preventDefault();
                  void addFiles(files);
                }
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  void send();
                }
              }}
              style={{ minHeight: 48, maxHeight: 150, resize: 'none', flex: 1 }}
            />
            <Button
              variant="primary"
              icon={sending ? undefined : <Send />}
              onClick={() => void send()}
              disabled={sending || (!input.trim() && attachments.length === 0)}
              style={{ height: 48 }}
            >
              {sending ? <span className="spinner" /> : 'Gửi'}
            </Button>
          </div>
          <AiNote compact />
          <div className="row wrap between" style={{ marginTop: 8 }}>
            <span className="tiny muted">
              Enter để gửi · Shift+Enter xuống dòng · Đính kèm ảnh, PDF, DOCX, TXT... để phân tích
            </span>
            <button
              type="button"
              onClick={() => navigate('exams')}
              className="tiny text-accent"
              style={{ border: 'none', background: 'transparent', display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600, cursor: 'pointer' }}
            >
              Tạo đề thi <ArrowRight size={12} />
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={clearOpen}
        title="Xóa hội thoại?"
        message="Toàn bộ tin nhắn trong cuộc trò chuyện này sẽ bị xóa khỏi thiết bị."
        confirmLabel="Xóa hội thoại"
        tone="danger"
        onCancel={() => setClearOpen(false)}
        onConfirm={() => {
          clearChat();
          setClearOpen(false);
          toast('Đã xóa hội thoại.', 'success');
        }}
      />
    </div>
  );
}
