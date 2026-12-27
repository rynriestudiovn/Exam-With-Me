import { useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  ExternalLink,
  HelpCircle,
  RefreshCw,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { Question, QuestionType } from '../types';
import { useActiveProvider, useAppStore } from '../store';
import { generatePracticeQuestions } from '../lib/ai';
import {
  READING_TOPICS,
  dailyReadingTopic,
  dayOfYear,
  fetchDailyReading,
  type ReadingPassage,
  type ReadingTopic,
} from '../lib/practice';
import { Badge, Button, Field, Modal, PageHead, Select } from '../components/ui';
import { AiNote, VocabPanel, VocabText } from '../components/Vocab';
import { PracticeQuestions } from '../components/PracticeQuestions';

const QUESTION_TYPE_CHOICES: Array<{ id: QuestionType; label: string }> = [
  { id: 'mcq', label: 'Trắc nghiệm ABCD' },
  { id: 'truefalse', label: 'True / False' },
  { id: 'short', label: 'Trả lời ngắn' },
  { id: 'fillblank', label: 'Điền chỗ trống' },
];

export function PracticeReadingPanel() {
  const activeProvider = useActiveProvider();
  const navigate = useAppStore((state) => state.navigate);
  const toast = useAppStore((state) => state.toast);

  const [topic, setTopic] = useState<ReadingTopic>(() => dailyReadingTopic());
  const [passage, setPassage] = useState<ReadingPassage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [questionTypes, setQuestionTypes] = useState<QuestionType[]>(['mcq', 'truefalse']);
  const [questionCount, setQuestionCount] = useState(5);
  const [generating, setGenerating] = useState(false);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [lookupWord, setLookupWord] = useState('');
  const [lookupOpen, setLookupOpen] = useState(false);

  const loadPassage = async (nextTopic: ReadingTopic) => {
    setLoading(true);
    setError('');
    setQuestions([]);
    try {
      const result = await fetchDailyReading(nextTopic);
      setPassage(result);
    } catch (err) {
      setError(String((err as Error).message || err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPassage(topic);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changeTopic = (next: ReadingTopic) => {
    setTopic(next);
    void loadPassage(next);
  };

  const toggleType = (type: QuestionType) => {
    setQuestionTypes((current) => (current.includes(type) ? current.filter((item) => item !== type) : [...current, type]));
  };

  const generateQuestions = async () => {
    if (!passage) return;
    if (!activeProvider) {
      toast('Hãy cấu hình nhà cung cấp AI trong Cài đặt để tạo câu hỏi ôn tập.', 'info');
      navigate('settings');
      return;
    }
    if (!questionTypes.length) {
      toast('Hãy chọn ít nhất một dạng câu hỏi.', 'info');
      return;
    }
    setGenerating(true);
    setError('');
    try {
      const list = await generatePracticeQuestions(activeProvider, `${passage.title}\n\n${passage.passage}`, {
        types: questionTypes,
        count: Math.min(15, Math.max(1, questionCount)),
        language: 'en',
        title: passage.title,
        sourceLabel: passage.source,
      });
      setQuestions(list);
      toast(`AI đã tạo ${list.length} câu hỏi ôn tập cho bài đọc.`, 'success');
    } catch (err) {
      const message = String((err as Error).message || err);
      setError(message);
      toast(message, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const openLookup = (word: string) => {
    const clean = word.replace(/[^A-Za-z'-]/g, '');
    if (!clean) return;
    setLookupWord(clean);
    setLookupOpen(true);
  };

  const today = dailyReadingTopic();

  return (
    <div className="stack">
      <PageHead
        eyebrow="Luyện Reading mỗi ngày"
        title="Bài đọc ngẫu nhiên từ nguồn mở"
        description="Mỗi ngày một chủ đề và một bài đọc mới (bài báo, khoa học, truyện ngắn...) từ Wikipedia và các nguồn mở. Tạo câu hỏi ABCD, True/False, trả lời ngắn để ôn tập."
      />

      <div className="card card-pad stack" style={{ gap: 12 }}>
        <div className="between wrap">
          <div className="row wrap" style={{ gap: 8 }}>
            <Badge tone="emerald" icon={<CalendarDays />}>Chủ đề hôm nay: {today.label}</Badge>
            <Badge tone="violet">Tự động đổi chủ đề mỗi ngày</Badge>
            <Badge tone="slate">Ngày thứ {dayOfYear() % READING_TOPICS.length + 1} trong vòng xoay chủ đề</Badge>
          </div>
          <Button variant="secondary" size="sm" icon={<RefreshCw />} onClick={() => void loadPassage(topic)} disabled={loading}>
            {loading ? 'Đang tải bài...' : 'Tải lại bài khác'}
          </Button>
        </div>
        <div className="row wrap" style={{ gap: 6 }}>
          {READING_TOPICS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`chip-btn ${topic.id === item.id ? 'active' : ''}`}
              onClick={() => changeTopic(item)}
              disabled={loading}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="pill-note danger"><span>{error}</span></div>}

      {passage && (
        <div className="reading-layout">
          <article className="card card-pad stack reading-passage">
            <div className="between wrap">
              <div>
                <div className="eyebrow">Reading · {passage.topic} · {passage.kind}</div>
                <h3 style={{ fontSize: 21, marginTop: 3 }}>{passage.title}</h3>
              </div>
              <Badge tone="cyan">{passage.wordCount} từ</Badge>
            </div>
            <div className="reading-text">
              <VocabText text={passage.passage} onWordClick={openLookup} />
            </div>
            <div className="between wrap">
              <span className="tiny muted">
                Nguồn: {passage.source} · Bấm vào từ gạch chân để tra nghĩa và lưu từ.
              </span>
              <a className="vocab-source-link" href={passage.url} target="_blank" rel="noreferrer">
                <ExternalLink size={13} /> Đọc bài gốc
              </a>
            </div>
          </article>

          <aside className="card card-pad stack">
            <div>
              <div className="eyebrow">Câu hỏi ôn tập</div>
              <h3 style={{ fontSize: 18, marginTop: 3 }}>Tạo câu hỏi bằng AI</h3>
              <p className="small muted" style={{ marginTop: 4 }}>
                Chọn dạng câu hỏi và số câu. AI sẽ tạo câu hỏi bám sát đoạn văn (ABCD, True/False, trả lời ngắn, điền chỗ trống).
              </p>
            </div>
            <div className="row wrap" style={{ gap: 6 }}>
              {QUESTION_TYPE_CHOICES.map((item) => {
                const active = questionTypes.includes(item.id);
                return (
                  <button key={item.id} type="button" className={`chip-btn ${active ? 'active' : ''}`} onClick={() => toggleType(item.id)}>
                    {active ? '✓ ' : '+ '}{item.label}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-2" style={{ gap: 10 }}>
              <Field label="Số câu hỏi">
                <Select value={String(questionCount)} onChange={(event) => setQuestionCount(Number(event.target.value) || 5)}>
                  {[3, 4, 5, 6, 8, 10, 12, 15].map((count) => (
                    <option key={count} value={count}>{count} câu</option>
                  ))}
                </Select>
              </Field>
              <Field label="Trạng thái AI">
                <div className="pill-note" style={{ margin: 0 }}>
                  <Sparkles size={14} />
                  <span className="small">{activeProvider ? `${activeProvider.name}` : 'Chưa cấu hình AI'}</span>
                </div>
              </Field>
            </div>
            <div className="row wrap" style={{ gap: 8 }}>
              <Button variant="primary" icon={generating ? undefined : <Wand2 />} onClick={() => void generateQuestions()} disabled={generating}>
                {generating ? <><span className="spinner" /> AI đang tạo câu hỏi...</> : 'Tạo câu hỏi ôn tập'}
              </Button>
              {!activeProvider && (
                <Button variant="ghost" icon={<HelpCircle />} onClick={() => navigate('settings')}>Cấu hình AI</Button>
              )}
            </div>
            {!activeProvider && (
              <div className="pill-note">
                <BookOpen size={14} />
                <span>Bạn vẫn đọc bài và tra từ vựng khi chưa có AI. Cần AI để tạo câu hỏi tự động.</span>
              </div>
            )}
            <AiNote compact />
          </aside>
        </div>
      )}

      {questions.length > 0 && (
        <section className="card card-pad stack">
          <div className="between wrap">
            <div>
              <div className="eyebrow">Luyện tập bài đọc</div>
              <h3 style={{ fontSize: 19, marginTop: 3 }}>{questions.length} câu hỏi ôn tập</h3>
            </div>
            <Button variant="ghost" size="sm" icon={<Sparkles />} onClick={() => void generateQuestions()} disabled={generating}>
              Tạo bộ câu hỏi khác
            </Button>
          </div>
          <PracticeQuestions key={questions.map((q) => q.id).join(',')} questions={questions} onWordClick={openLookup} />
        </section>
      )}

      <Modal open={lookupOpen} onClose={() => setLookupOpen(false)} title={`Tra từ: ${lookupWord}`} size="xl">
        <VocabPanel compact initialWord={lookupWord} />
      </Modal>
    </div>
  );
}
