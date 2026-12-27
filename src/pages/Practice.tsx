import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  BookOpenCheck,
  Bot,
  Headphones,
  Languages,
  Check,
  ChevronRight,
  Copy,
  Download,
  GraduationCap,
  Mic,
  MicOff,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Settings as SettingsIcon,
  Sparkles,
  Square,
  Timer,
  Trash2,
  TriangleAlert,
  Volume2,
} from 'lucide-react';
import { useActiveProvider, useAppStore } from '../store';
import {
  evaluatePracticeTranscript,
  PRACTICE_TOPICS,
  partTitle,
  type PracticeTopic,
} from '../lib/speaking';
import { transcribeAudio } from '../lib/ai';
import { formatDuration, saveFile, uid } from '../lib/utils';
import { Badge, Button, Field, IconButton, Input, Modal, PageHead, RichText, Select, Tabs, Textarea, Toggle } from '../components/ui';
import { AiNote, VocabPanel } from '../components/Vocab';
import { PracticeReadingPanel } from './PracticeReading';
import { PracticeListeningPanel } from './PracticeListening';
import { SubjectHub } from '../components/SubjectHub';

/* ---------- Speech recognition types ---------- */
interface SpeechResultLike {
  isFinal: boolean;
  0?: { transcript?: string };
  length: number;
  [index: number]: { transcript?: string } | undefined;
}
interface SpeechEventLike {
  resultIndex: number;
  results: { length: number; [index: number]: SpeechResultLike | undefined };
}
interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

/* ---------- Prompt library ---------- */
interface PromptTemplate {
  id: string;
  title: string;
  description: string;
  prompt: string;
  builtin?: boolean;
}

const PROMPT_STORAGE_KEY = 'ewm-practice-prompts';

const BUILTIN_PROMPTS: PromptTemplate[] = [
  {
    id: 'builtin-examiner',
    title: 'IELTS Speaking Examiner — mô phỏng đủ 3 phần',
    description: 'AI đóng vai giám khảo, hỏi lần lượt Part 1, Part 2, Part 3 và chỉ trả nhận xét sau khi kết thúc.',
    builtin: true,
    prompt: `I want you to be my IELTS Speaking examiner. Do not give me feedback after my immediate response. Ask me a total of five Speaking Part 1 topics (start with greeting and introducing myself), one Speaking Part 2 topic (give me 1 minute to prepare, then let me speak for 2 minutes), and the following Speaking Part 3 topic: [điền chủ đề Part 3 của bạn]. Ask one question at a time and wait for my answer before asking the next question. Keep the conversation natural like a real examiner. After I finish the whole test, give me detailed feedback on these criteria: Fluency and Coherence, Lexical Resource, Grammatical Range and Accuracy, and Pronunciation. Also give me five topic-specific vocabulary items with example sentences to improve my answers, and 3–5 corrected versions of my sentences.

Trước khi bắt đầu, hãy hỏi tôi tên và mục tiêu band điểm IELTS Speaking của tôi.`,
  },
  {
    id: 'builtin-part1',
    title: 'Luyện Speaking Part 1 theo chủ đề',
    description: 'Hỏi 6 câu Part 1 xoay quanh một chủ đề đời sống, nhận xét ngắn sau mỗi câu.',
    builtin: true,
    prompt: `You are my IELTS Speaking coach. Practice Speaking Part 1 with me on the topic: [điền chủ đề, ví dụ: Hometown / Daily routine / Technology].
Ask me 6 questions one by one like a real examiner. After each of my answers, give me:
1. One thing I did well.
2. One grammar or vocabulary error with a corrected sentence.
3. A more natural band 7+ version of my answer.
Keep your feedback short and clear. At the end, list 5 useful phrases for this topic.`,
  },
  {
    id: 'builtin-speaking-coach',
    title: 'Speaking coach — nhận xét theo 4 tiêu chí',
    description: 'Dán bản chép lời bài nói của bạn, AI nhận xét chi tiết theo 4 tiêu chí và gợi ý từ vựng.',
    builtin: true,
    prompt: `I want you to be my speaking coach. Below is the transcript of my spoken answer on the topic [điền chủ đề]. Give me feedback on these criteria: Fluency and Coherence, Lexical Resource, Grammatical Range and Accuracy, and Pronunciation (based on the transcript, so note your estimate). Also give me five topic-specific vocabulary items to improve my answer, with examples, and rewrite my answer at band 7.5 level.

Transcript:
"""
[dán bản chép lời của bạn vào đây]
"""`,
  },
  {
    id: 'builtin-writing',
    title: 'Sửa Writing Task 2 theo 4 tiêu chí',
    description: 'Nhận xét Task Response, Coherence & Cohesion, Lexical Resource, Grammar kèm bản sửa.',
    builtin: true,
    prompt: `You are an IELTS Writing examiner. Here is my Writing Task 2 essay.
Topic: [điền đề bài]
Essay:
"""
[dán bài viết của bạn vào đây]
"""
Give me: (1) an estimated band score for Task Response, Coherence and Cohesion, Lexical Resource, and Grammatical Range and Accuracy; (2) 3 strengths; (3) the most important errors with corrections; (4) an improved version of two paragraphs at band 8 level. Use a table for the scores.`,
  },
  {
    id: 'builtin-vocab',
    title: 'Từ vựng theo chủ đề + ví dụ',
    description: 'Tạo 12 cụm từ band 7+ cho một chủ đề, kèm ví dụ và bài tập điền từ.',
    builtin: true,
    prompt: `Give me 12 useful band 7+ words and collocations for the topic [điền chủ đề]. For each item give: meaning in Vietnamese, a natural example sentence, and a common mistake to avoid. Then create a short gap-fill exercise with 6 sentences and give the answers at the end.`,
  },
  {
    id: 'builtin-math',
    title: 'Gia sư Toán/Lý/Hóa giải từng bước',
    description: 'Hướng dẫn giải bài tập theo từng bước, dùng kí hiệu toán học, không cho đáp án ngay.',
    builtin: true,
    prompt: `You are a patient tutor for [môn học, ví dụ: Vật lý 12]. Help me solve this problem step by step without giving the final answer immediately:
"""
[dán đề bài]
"""
Use clear mathematical notation (LaTeX). Ask me a guiding question at each step. After I answer, check my work, correct mistakes, and continue. At the end, summarize the method and give one similar practice problem.`,
  },
];

function loadCustomPrompts(): PromptTemplate[] {
  try {
    const raw = localStorage.getItem(PROMPT_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as PromptTemplate[]) : [];
  } catch {
    return [];
  }
}

/* ---------- Speaking practice panel ---------- */
function SpeakingPracticePanel() {
  const activeProvider = useActiveProvider();
  const navigate = useAppStore((state) => state.navigate);
  const toast = useAppStore((state) => state.toast);

  const [partFilter, setPartFilter] = useState<'all' | 1 | 2 | 3>('all');
  const [topicId, setTopicId] = useState(PRACTICE_TOPICS[0].id);
  const topics = useMemo(() => PRACTICE_TOPICS.filter((t) => partFilter === 'all' || t.part === partFilter), [partFilter]);
  const topic: PracticeTopic = topics.find((t) => t.id === topicId) || topics[0] || PRACTICE_TOPICS[0];

  const [lang, setLang] = useState('en-US');
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [finalText, setFinalText] = useState('');
  const [interim, setInterim] = useState('');
  const [transcript, setTranscript] = useState('');
  const [prepLeft, setPrepLeft] = useState<number | null>(null);
  const [prepRunning, setPrepRunning] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [feedback, setFeedback] = useState('');
  const [speaking, setSpeaking] = useState(false);

  const finalRef = useRef('');
  const recordingRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startTimeRef = useRef(0);
  const maxSecondsRef = useRef(topic.speakSeconds || 60);
  const stopRef = useRef<() => void>(() => {});

  useEffect(() => {
    maxSecondsRef.current = topic.speakSeconds || 60;
  }, [topic]);

  const stopRecognition = () => {
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) {
      recognition.onend = null;
      recognition.onresult = null;
      recognition.onerror = null;
      try {
        recognition.stop();
      } catch {
        // ignore
      }
    }
  };

  const startRecognition = () => {
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      setNote('Thiết bị/trình duyệt không hỗ trợ nhận dạng giọng nói trực tiếp. Hệ thống vẫn ghi âm và sẽ chuyển thành chữ bằng AI sau khi dừng (nếu đã cấu hình AI), hoặc bạn gõ tay bên dưới.');
      return;
    }
    try {
      const recognition = new Ctor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = lang;
      recognition.onresult = (event) => {
        let interimText = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          if (!result) continue;
          const text = result[0]?.transcript || '';
          if (result.isFinal) finalRef.current = `${finalRef.current} ${text}`.replace(/\s+/g, ' ').trim();
          else interimText += text;
        }
        setFinalText(finalRef.current);
        setInterim(interimText);
      };
      recognition.onerror = (event) => {
        if (event.error === 'no-speech' || event.error === 'aborted') return;
        setNote('Nhận dạng trực tiếp tạm thời không khả dụng. Hệ thống vẫn ghi âm để chuyển thành chữ bằng AI sau khi dừng.');
      };
      recognition.onend = () => {
        if (recordingRef.current) {
          try {
            recognition.start();
          } catch {
            // ignore
          }
        }
      };
      recognition.start();
      recognitionRef.current = recognition;
    } catch {
      setNote('Không bật được nhận dạng trực tiếp. Hệ thống vẫn ghi âm để chuyển thành chữ bằng AI.');
    }
  };

  const stopRecording = async () => {
    if (!recordingRef.current) return;
    recordingRef.current = false;
    stopRecognition();
    const recorder = mediaRecorderRef.current;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setRecording(false);
    setInterim('');

    const audioDataUrl = await new Promise<string>((resolve) => {
      if (!recorder || recorder.state === 'inactive') {
        resolve('');
        return;
      }
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => resolve('');
        reader.readAsDataURL(blob);
      };
      try {
        recorder.stop();
      } catch {
        resolve('');
      }
    });

    let text = finalRef.current.trim();
    if (!text && audioDataUrl && activeProvider) {
      setBusy('transcribe');
      try {
        const aiText = await transcribeAudio(activeProvider, audioDataUrl, lang.startsWith('vi') ? 'vi' : 'en');
        if (aiText) text = aiText;
      } catch (err) {
        setError(String((err as Error).message || err));
      } finally {
        setBusy('');
      }
    } else if (!text && !audioDataUrl) {
      setError('Không ghi được âm thanh. Hãy kiểm tra micro và thử lại, hoặc gõ câu trả lời vào ô bản chép lời.');
    }
    if (text) setTranscript((prev) => (prev ? `${prev} ${text}` : text).trim());
    else if (!audioDataUrl) {
      // để trống cho người dùng gõ tay
    }
  };
  stopRef.current = () => void stopRecording();

  const startRecording = async () => {
    if (recordingRef.current || busy) return;
    setError('');
    setNote('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Trình duyệt không hỗ trợ ghi âm. Bạn có thể gõ câu trả lời vào ô bản chép lời bên dưới.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      streamRef.current = stream;
      const preferred = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      const mimeType = preferred.find((type) => MediaRecorder.isTypeSupported?.(type)) || '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };
      mediaRecorderRef.current = recorder;
      recorder.start(1000);
      finalRef.current = '';
      setFinalText('');
      setInterim('');
      startTimeRef.current = Date.now();
      setElapsed(0);
      recordingRef.current = true;
      setRecording(true);
      startRecognition();
    } catch (err) {
      const name = (err as Error)?.name || '';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        setError('Quyền truy cập micro bị từ chối. Hãy cho phép micro trong cài đặt trình duyệt/hệ thống rồi thử lại.');
      } else if (name === 'NotFoundError') {
        setError('Không tìm thấy micro. Hãy kết nối micro và thử lại.');
      } else {
        setError(`Không mở được micro: ${(err as Error)?.message || 'lỗi không xác định'}`);
      }
    }
  };

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      const seconds = Math.floor((Date.now() - startTimeRef.current) / 1000);
      setElapsed(seconds);
      if (seconds >= maxSecondsRef.current) stopRef.current();
    }, 250);
    return () => window.clearInterval(timer);
  }, [recording]);

  useEffect(() => {
    if (!prepRunning || prepLeft === null) return;
    if (prepLeft <= 0) {
      setPrepRunning(false);
      return;
    }
    const timer = window.setTimeout(() => setPrepLeft((prev) => (prev === null ? prev : prev - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [prepRunning, prepLeft]);

  useEffect(() => {
    return () => {
      recordingRef.current = false;
      stopRecognition();
      streamRef.current?.getTracks().forEach((track) => track.stop());
      window.speechSynthesis?.cancel();
    };
  }, []);

  const selectTopic = (next: PracticeTopic) => {
    if (recording) return;
    setTopicId(next.id);
    setTranscript('');
    setFeedback('');
    setFinalText('');
    setInterim('');
    setError('');
    setNote('');
    setPrepLeft(null);
    setPrepRunning(false);
  };

  const startPrep = () => {
    setPrepLeft(topic.prepSeconds || 60);
    setPrepRunning(true);
  };

  const speakQuestion = () => {
    if (!window.speechSynthesis) {
      toast('Trình duyệt không hỗ trợ đọc câu hỏi.', 'info');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(`${topic.prompt}`);
    utter.lang = lang;
    utter.rate = 0.95;
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const askFeedback = async () => {
    if (!transcript.trim()) {
      toast('Hãy nói hoặc nhập câu trả lời trước khi nhờ AI nhận xét.', 'info');
      return;
    }
    if (!activeProvider) {
      toast('Hãy cấu hình nhà cung cấp AI trước khi chấm bài.', 'info');
      navigate('settings');
      return;
    }
    setBusy('feedback');
    setError('');
    try {
      const result = await evaluatePracticeTranscript(activeProvider, topic, transcript);
      setFeedback(result);
    } catch (err) {
      setError(String((err as Error).message || err));
    } finally {
      setBusy('');
    }
  };

  const downloadPractice = async () => {
    if (!transcript.trim() && !feedback.trim()) {
      toast('Chưa có nội dung để tải.', 'info');
      return;
    }
    const md = [
      `# Luyện Speaking — ${topic.title}`,
      '',
      `- Part ${topic.part}`,
      `- Đề bài: ${topic.prompt}`,
      topic.cuePoints?.length ? `- Gợi ý: ${topic.cuePoints.join('; ')}` : '',
      '',
      '## Bản chép lời (Speech to Text)',
      '',
      transcript || '(chưa có)',
      '',
      feedback ? '## Nhận xét của AI\n' : '',
      feedback || '',
    ]
      .filter((line) => line !== null)
      .join('\n');
    const res = await saveFile(`luyen-speaking-${Date.now()}.md`, md, { encoding: 'utf8', mime: 'text/markdown' });
    if (res.ok) toast('Đã tải bản luyện speaking.', 'success');
    else toast(`Không tải được tệp: ${res.error || 'lỗi'}`, 'error');
  };

  return (
    <div className="stack">
      <div className="card card-pad stack" style={{ gap: 12 }}>
        <div className="between wrap">
          <div>
            <div className="eyebrow">Chọn dạng luyện</div>
            <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
              {([
                { id: 'all' as const, label: 'Tất cả' },
                { id: 1 as const, label: 'Part 1 · Đời sống' },
                { id: 2 as const, label: 'Part 2 · Nói chủ đề' },
                { id: 3 as const, label: 'Part 3 · Thảo luận' },
              ]).map((item) => (
                <button
                  key={String(item.id)}
                  type="button"
                  className={`chip-btn ${partFilter === item.id ? 'active' : ''}`}
                  onClick={() => {
                    setPartFilter(item.id);
                    const next = PRACTICE_TOPICS.find((t) => item.id === 'all' || t.part === item.id);
                    if (next) selectTopic(next);
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <div className="row wrap" style={{ gap: 8 }}>
            <Field label="Ngôn ngữ nhận dạng">
              <Select value={lang} onChange={(event) => setLang(event.target.value)} disabled={recording}>
                <option value="en-US">English (US)</option>
                <option value="en-GB">English (UK)</option>
                <option value="vi-VN">Tiếng Việt</option>
              </Select>
            </Field>
          </div>
        </div>
        <div className="practice-topic-grid">
          {topics.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`practice-topic ${item.id === topic.id ? 'active' : ''}`}
              onClick={() => selectTopic(item)}
              disabled={recording}
            >
              <Badge tone={item.part === 1 ? 'cyan' : item.part === 2 ? 'violet' : 'amber'}>Part {item.part}</Badge>
              <span className="strong">{item.title}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="practice-stage card card-pad stack">
        <div className="between wrap">
          <div>
            <div className="eyebrow">{partTitle(topic.part)}</div>
            <h3 className="practice-prompt">{topic.prompt}</h3>
          </div>
          <Button variant="secondary" icon={<Volume2 />} onClick={speakQuestion}>
            {speaking ? 'Đang đọc...' : 'Nghe đề'}
          </Button>
        </div>
        {topic.cuePoints && topic.cuePoints.length > 0 && (
          <div className="practice-cue">
            <div className="label">Gợi ý nội dung</div>
            <ul>
              {topic.cuePoints.map((point, index) => (
                <li key={index}>{point}</li>
              ))}
            </ul>
          </div>
        )}

        {topic.part === 2 && (topic.prepSeconds || 0) > 0 && (
          <div className="practice-prep card">
            <div className="row wrap" style={{ gap: 10 }}>
              <span className="stat-icon"><Timer /></span>
              <div className="grow">
                <div className="strong">
                  {prepLeft === null ? `Chuẩn bị ${topic.prepSeconds} giây` : prepLeft > 0 ? `Đang chuẩn bị: ${formatDuration(prepLeft)}` : 'Hết giờ chuẩn bị — bắt đầu nói!'}
                </div>
                <div className="tiny muted">Ghi ý chính ra giấy, sau đó bấm “Bắt đầu nói”.</div>
              </div>
              <Button variant="secondary" icon={<Timer />} onClick={startPrep} disabled={prepRunning}>
                {prepLeft === null ? 'Bắt đầu tính giờ chuẩn bị' : 'Đặt lại'}
              </Button>
              {prepLeft !== null && (
                <Button variant="ghost" icon={<RotateCcw />} onClick={() => { setPrepLeft(null); setPrepRunning(false); }}>
                  Hủy
                </Button>
              )}
            </div>
          </div>
        )}

        <div className={`recorder ${recording ? 'recording' : ''}`}>
          <div className="rec-top">
            <span className={`rec-dot ${recording ? 'live' : ''}`} />
            <div>
              <div className="strong">
                {recording ? 'Đang nghe và chuyển thành chữ...' : busy === 'transcribe' ? 'Đang chuyển giọng nói thành chữ...' : 'Sẵn sàng luyện nói'}
              </div>
              <div className="tiny muted">
                {recording
                  ? 'Nói liên tục. Bản chép lời xuất hiện theo thời gian thực.'
                  : `Thời gian nói tối đa ${formatDuration(topic.speakSeconds || 60)} · bản chép lời có thể sửa lại`}
              </div>
            </div>
            <div className="rec-time" style={{ marginLeft: 'auto' }}>
              {formatDuration(elapsed)} <span className="muted" style={{ fontSize: 12, fontWeight: 500 }}>/ {formatDuration(topic.speakSeconds || 60)}</span>
            </div>
          </div>
          <div className="row wrap">
            {!recording ? (
              <Button variant="primary" icon={busy === 'transcribe' ? undefined : <Mic />} onClick={() => void startRecording()} disabled={Boolean(busy)}>
                {busy === 'transcribe' ? <><span className="spinner" /> Đang chuyển thành chữ...</> : 'Bắt đầu nói'}
              </Button>
            ) : (
              <>
                <Button variant="danger" icon={<Square />} onClick={() => void stopRecording()}>
                  Dừng lại
                </Button>
                <Button variant="secondary" icon={<MicOff />} onClick={() => void stopRecording()}>
                  Tắt mic
                </Button>
              </>
            )}
            {transcript && !recording && (
              <Button variant="ghost" icon={<Trash2 />} onClick={() => setTranscript('')} disabled={Boolean(busy)}>
                Xóa bản chép lời
              </Button>
            )}
          </div>
          {recording && (
            <div className="transcript-box">
              {finalText || <span className="muted">Đang nghe... Hãy bắt đầu nói.</span>}
              {interim && <span className="muted"> {interim}</span>}
            </div>
          )}
          {note && <div className="hint">{note}</div>}
          {error && <div className="pill-note warning"><TriangleAlert size={14} /><span>{error}</span></div>}
        </div>

        <Field label="Bản chép lời bài luyện (có thể chỉnh sửa hoặc tự gõ)">
          <Textarea
            rows={6}
            value={transcript}
            onChange={(event) => setTranscript(event.target.value)}
            placeholder="Bản chép lời từ Speech to Text sẽ hiện ở đây. Bạn cũng có thể gõ tay nếu chưa dùng micro."
          />
        </Field>

        <div className="row wrap between">
          <span className="tiny muted">Bản chép lời được lưu trong phiên làm việc này. Tải tệp .md để giữ lại.</span>
          <div className="row wrap" style={{ gap: 8 }}>
            <Button variant="secondary" icon={<Download />} onClick={() => void downloadPractice()} disabled={busy === 'feedback'}>
              Tải bài luyện (.md)
            </Button>
            <Button variant="primary" icon={<Sparkles />} onClick={() => void askFeedback()} disabled={Boolean(busy) || !transcript.trim()}>
              {busy === 'feedback' ? <><span className="spinner" /> AI đang nhận xét...</> : 'AI nhận xét theo 4 tiêu chí'}
            </Button>
          </div>
        </div>

        {!activeProvider && (
          <div className="pill-note">
            <Bot size={14} />
            <span>
              Chưa có AI trong ứng dụng: bạn vẫn dùng được Speech to Text và tải bản chép lời, hoặc mang bản chép lời sang AI khác với prompt mẫu ở tab “Prompt cho AI khác”.{' '}
              <button type="button" className="text-accent" style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontWeight: 600, padding: 0 }} onClick={() => navigate('settings')}>
                Cấu hình AI <SettingsIcon size={12} style={{ verticalAlign: -1 }} />
              </button>
            </span>
          </div>
        )}

        {feedback && (
          <div className="practice-feedback card card-pad stack">
            <div className="between wrap">
              <div className="row" style={{ gap: 8 }}>
                <span className="stat-icon"><GraduationCap /></span>
                <div>
                  <div className="eyebrow">Nhận xét của AI</div>
                  <h3 style={{ fontSize: 18, marginTop: 2 }}>Theo 4 tiêu chí IELTS Speaking</h3>
                </div>
              </div>
              <Button size="sm" variant="ghost" icon={<Download />} onClick={() => void downloadPractice()}>Lưu kèm nhận xét</Button>
            </div>
            <RichText text={feedback} />
            <AiNote compact />
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Prompt library panel ---------- */
function PromptLibraryPanel() {
  const toast = useAppStore((state) => state.toast);
  const [custom, setCustom] = useState<PromptTemplate[]>(() => loadCustomPrompts());
  const [copiedId, setCopiedId] = useState('');
  const [editing, setEditing] = useState<PromptTemplate | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const [draftPrompt, setDraftPrompt] = useState('');
  const [viewing, setViewing] = useState<PromptTemplate | null>(null);

  const persist = (next: PromptTemplate[]) => {
    setCustom(next);
    try {
      localStorage.setItem(PROMPT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      toast('Không lưu được prompt trên trình duyệt này.', 'error');
    }
  };

  const copyPrompt = async (item: PromptTemplate) => {
    try {
      await navigator.clipboard.writeText(item.prompt);
      setCopiedId(item.id);
      toast('Đã sao chép prompt. Hãy dán vào ChatGPT, Gemini, Claude... kèm câu trả lời của bạn.', 'success');
      setTimeout(() => setCopiedId(''), 2000);
    } catch {
      setViewing(item);
      toast('Trình duyệt chặn sao chép tự động. Hãy bôi đen nội dung trong hộp thoại và sao chép thủ công.', 'info');
    }
  };

  const openNew = () => {
    setEditing(null);
    setDraftTitle('');
    setDraftDesc('');
    setDraftPrompt('');
  };

  const openEdit = (item: PromptTemplate) => {
    setEditing(item);
    setDraftTitle(item.title);
    setDraftDesc(item.description);
    setDraftPrompt(item.prompt);
  };

  const saveCustom = () => {
    if (!draftTitle.trim() || !draftPrompt.trim()) {
      toast('Hãy nhập tên và nội dung prompt.', 'error');
      return;
    }
    const item: PromptTemplate = {
      id: editing?.id || uid('prompt'),
      title: draftTitle.trim(),
      description: draftDesc.trim(),
      prompt: draftPrompt.trim(),
    };
    persist(editing ? custom.map((p) => (p.id === editing.id ? item : p)) : [item, ...custom]);
    setEditing(null);
    setDraftTitle('');
    setDraftDesc('');
    setDraftPrompt('');
    toast('Đã lưu prompt của bạn.', 'success');
  };

  return (
    <div className="stack">
      <div className="pill-note warning">
        <TriangleAlert size={15} />
        <span>
          Các prompt mẫu chỉ mang tính tham khảo và có thể còn sai sót hoặc chưa phù hợp với trình độ của bạn. Hãy đọc lại, sửa các chỗ trong dấu [ ] cho đúng mục tiêu rồi mới dùng. AI bên ngoài có thể trả lời sai — hãy kiểm chứng thông tin quan trọng.
        </span>
      </div>

      <div className="between wrap">
        <div>
          <div className="eyebrow">Prompt mẫu</div>
          <h3 style={{ fontSize: 19, marginTop: 3 }}>Dùng với ChatGPT, Gemini, Claude, Grok...</h3>
          <p className="small muted" style={{ marginTop: 4 }}>
            Bấm “Xem prompt”, sửa nội dung trong [ ] cho phù hợp, sao chép rồi dán vào AI khác. Với AI có chế độ thoại (voice mode), bạn có thể nói trực tiếp như đang thi.
          </p>
        </div>
        <Button variant="primary" icon={<Plus />} onClick={openNew}>Thêm prompt của tôi</Button>
      </div>

      <div className="grid grid-2" style={{ gap: 14 }}>
        {BUILTIN_PROMPTS.map((item) => (
          <article key={item.id} className="card card-pad stack prompt-card">
            <div className="between" style={{ alignItems: 'flex-start', gap: 8 }}>
              <div>
                <Badge tone="violet">Mẫu có sẵn</Badge>
                <h4 style={{ fontSize: 16, marginTop: 8 }}>{item.title}</h4>
              </div>
              <span className="stat-icon"><Bot /></span>
            </div>
            <p className="small muted">{item.description}</p>
            <div className="prompt-preview">{item.prompt.slice(0, 180)}...</div>
            <div className="row wrap" style={{ gap: 8 }}>
              <Button size="sm" variant="secondary" icon={<BookOpenCheck />} onClick={() => setViewing(item)}>Xem prompt</Button>
              <Button size="sm" variant="primary" icon={copiedId === item.id ? <Check /> : <Copy />} onClick={() => void copyPrompt(item)}>
                {copiedId === item.id ? 'Đã chép' : 'Sao chép'}
              </Button>
            </div>
          </article>
        ))}

        {custom.map((item) => (
          <article key={item.id} className="card card-pad stack prompt-card">
            <div className="between" style={{ alignItems: 'flex-start', gap: 8 }}>
              <div>
                <Badge tone="cyan">Prompt của tôi</Badge>
                <h4 style={{ fontSize: 16, marginTop: 8 }}>{item.title}</h4>
              </div>
              <div className="row" style={{ gap: 2 }}>
                <IconButton label="Sửa prompt" onClick={() => openEdit(item)}><Pencil size={15} /></IconButton>
                <IconButton label="Xóa prompt" onClick={() => persist(custom.filter((p) => p.id !== item.id))}><Trash2 size={15} /></IconButton>
              </div>
            </div>
            {item.description && <p className="small muted">{item.description}</p>}
            <div className="prompt-preview">{item.prompt.slice(0, 180)}...</div>
            <div className="row wrap" style={{ gap: 8 }}>
              <Button size="sm" variant="secondary" icon={<BookOpenCheck />} onClick={() => setViewing(item)}>Xem prompt</Button>
              <Button size="sm" variant="primary" icon={copiedId === item.id ? <Check /> : <Copy />} onClick={() => void copyPrompt(item)}>
                {copiedId === item.id ? 'Đã chép' : 'Sao chép'}
              </Button>
            </div>
          </article>
        ))}
      </div>

      {(editing || draftTitle || draftPrompt) && (
        <div className="card card-pad stack">
          <div className="eyebrow">{editing ? 'Sửa prompt của tôi' : 'Thêm prompt của tôi'}</div>
          <div className="grid grid-2" style={{ gap: 12 }}>
            <Field label="Tên prompt" required>
              <Input value={draftTitle} onChange={(event) => setDraftTitle(event.target.value)} placeholder="Ví dụ: Luyện Part 2 chủ đề du lịch" />
            </Field>
            <Field label="Mô tả ngắn">
              <Input value={draftDesc} onChange={(event) => setDraftDesc(event.target.value)} placeholder="Prompt này dùng để làm gì?" />
            </Field>
          </div>
          <Field label="Nội dung prompt" required hint="Dùng [ ] để đánh dấu chỗ bạn sẽ điền sau.">
            <Textarea rows={6} value={draftPrompt} onChange={(event) => setDraftPrompt(event.target.value)} placeholder="You are my IELTS Speaking coach..." />
          </Field>
          <div className="row" style={{ gap: 8 }}>
            <Button variant="primary" icon={<Save />} onClick={saveCustom}>Lưu prompt</Button>
            {(editing || draftTitle || draftPrompt) && (
              <Button variant="ghost" onClick={() => { setEditing(null); setDraftTitle(''); setDraftDesc(''); setDraftPrompt(''); }}>Hủy</Button>
            )}
          </div>
        </div>
      )}

      <Modal open={Boolean(viewing)} onClose={() => setViewing(null)} title={viewing?.title} subtitle="Bôi đen, sao chép và dán vào AI khác. Sửa các chỗ trong [ ] trước khi dùng." size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setViewing(null)}>Đóng</Button>
            {viewing && (
              <Button variant="primary" icon={<Copy />} onClick={() => void copyPrompt(viewing)}>Sao chép prompt</Button>
            )}
          </>
        }
      >
        <Textarea rows={14} readOnly value={viewing?.prompt || ''} onFocus={(event) => event.currentTarget.select()} style={{ fontFamily: '"Noto Sans", sans-serif', lineHeight: 1.7 }} />
      </Modal>
    </div>
  );
}

/* ---------- External AI guide ---------- */
function ExternalGuidePanel() {
  const steps = [
    {
      title: '1. Chọn prompt phù hợp',
      desc: 'Mở tab “Prompt cho AI khác”, chọn prompt mẫu hoặc prompt của bạn. Đọc kỹ và sửa các chỗ trong dấu [ ] cho đúng mục tiêu (band điểm, chủ đề, trình độ).',
    },
    {
      title: '2. Dán prompt vào AI khác',
      desc: 'Mở ChatGPT, Gemini, Claude, Grok hoặc AI bạn thích, dán prompt vào ô chat rồi gửi. Nếu AI có chế độ thoại (voice mode / live voice), hãy bật để nói trực tiếp như thi thật.',
    },
    {
      title: '3. Trả lời từng câu như thi thật',
      desc: 'Với Part 1: trả lời 2–3 câu cho mỗi câu hỏi. Với Part 2: chuẩn bị 1 phút, nói 1–2 phút theo cue card. Với Part 3: đưa ra quan điểm, lý do và ví dụ. Không xem đáp án trước khi trả lời.',
    },
    {
      title: '4. Nhận nhận xét và ghi chú',
      desc: 'Sau khi kết thúc, AI sẽ nhận xét theo tiêu chí và đưa từ vựng, câu sửa. Ghi lại 3–5 lỗi hay gặp vào sổ tay hoặc mục Nhiệm vụ để luyện lại. Có thể sao chép nhận xét vào Gia sư AI trong ứng dụng để hỏi sâu hơn.',
    },
    {
      title: '5. Luyện lại bằng Speech to Text trong ứng dụng',
      desc: 'Quay lại tab “Luyện Speaking”, nói lại cùng chủ đề và so sánh bản chép lời mới với nhận xét cũ. Lặp lại sau 1–2 ngày để nhớ lâu.',
    },
  ];
  const tips = [
    'Không dán thông tin cá nhân nhạy cảm (mật khẩu, số CCCD, địa chỉ nhà...) vào AI bên ngoài.',
    'AI có thể bịa từ vựng hoặc sửa câu chưa chuẩn. Hãy kiểm tra lại từ điển và ngữ pháp trước khi áp dụng.',
    'Với tiêu chí Pronunciation, AI chỉ nghe được giọng nói của bạn khi bạn dùng chế độ thoại; bản chép lời không đủ để chấm phát âm chính xác.',
    'Ghi âm lại bài nói của mình để nghe lại tốc độ, ngắt nghỉ và âm cuối.',
    'Mỗi ngày luyện 15–20 phút đều đặn hiệu quả hơn học dồn cả tuần.',
  ];
  return (
    <div className="stack">
      <div className="card card-pad stack">
        <div className="row" style={{ gap: 10 }}>
          <span className="stat-icon"><Sparkles /></span>
          <div>
            <div className="eyebrow">Hướng dẫn</div>
            <h3 style={{ fontSize: 19, marginTop: 2 }}>Luyện Speaking cùng AI bên ngoài</h3>
          </div>
        </div>
        <p className="muted small" style={{ lineHeight: 1.7 }}>
          Bạn không có AI trong ứng dụng? Bạn vẫn có thể luyện thi nói hiệu quả bằng cách dùng prompt mẫu với AI khác, kết hợp với công cụ Speech to Text trong ứng dụng để ghi lại bản chép lời.
        </p>
        <div className="practice-steps">
          {steps.map((step) => (
            <div key={step.title} className="practice-step">
              <div className="strong">{step.title}</div>
              <p className="small muted" style={{ marginTop: 4, lineHeight: 1.65 }}>{step.desc}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="card card-pad stack">
        <div className="row" style={{ gap: 8 }}>
          <TriangleAlert size={16} />
          <h3 style={{ fontSize: 17 }}>Lưu ý khi dùng AI bên ngoài</h3>
        </div>
        <ul className="practice-tips">
          {tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ---------- Practice page ---------- */
export function Practice() {
  const pageSubject = useAppStore((state) => (state.page.name === 'practice' ? state.page.subject : undefined));
  const [tab, setTab] = useState('subjects');
  return (
    <div>
      <PageHead
        eyebrow="Luyện tập"
        title="Phòng luyện tập"
        description="Chọn môn học trong các box môn, luyện Speaking, Reading hằng ngày, Listening qua YouTube, tra cứu từ vựng và dùng prompt mẫu với AI."
      />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'subjects', label: 'Môn học', icon: <GraduationCap size={15} /> },
          { id: 'speaking', label: 'Luyện Speaking (Speech to Text)', icon: <Mic size={15} /> },
          { id: 'reading', label: 'Reading hằng ngày', icon: <BookOpen size={15} /> },
          { id: 'listening', label: 'Listening + YouTube', icon: <Headphones size={15} /> },
          { id: 'vocab', label: 'Tra cứu từ vựng', icon: <Languages size={15} /> },
          { id: 'prompts', label: 'Prompt cho AI khác', icon: <Bot size={15} /> },
          { id: 'guide', label: 'Hướng dẫn luyện với AI khác', icon: <BookOpenCheck size={15} /> },
        ]}
      />
      <div style={{ marginTop: 16 }}>
        {tab === 'subjects' && <SubjectHub initialSubject={pageSubject} />}
        {tab === 'speaking' && <SpeakingPracticePanel />}
        {tab === 'reading' && <PracticeReadingPanel />}
        {tab === 'listening' && <PracticeListeningPanel />}
        {tab === 'vocab' && <VocabPanel />}
        {tab === 'prompts' && <PromptLibraryPanel />}
        {tab === 'guide' && <ExternalGuidePanel />}
      </div>
      <div className="card card-pad row wrap" style={{ marginTop: 16, gap: 10 }}>
        <Mic size={16} />
        <span className="small muted grow">
          Muốn làm đề thi nói đủ 3 phần (Part 1 → Part 2 → Part 3) với giám khảo AI? Tạo đề trong mục Đề thi, thêm câu hỏi Speaking rồi bấm làm bài.
        </span>
        <ChevronRight size={16} className="muted" />
      </div>
    </div>
  );
}
