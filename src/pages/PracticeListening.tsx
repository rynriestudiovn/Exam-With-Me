import { useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  ExternalLink,
  Headphones,
  Play,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Wand2,
  Youtube,
} from 'lucide-react';
import type { Question, QuestionType } from '../types';
import { useActiveProvider, useAppStore } from '../store';
import { extractVocabularyFromText, generatePracticeQuestions, type PracticeVocabItem } from '../lib/ai';
import {
  LISTENING_TOPICS,
  dailyListeningTopic,
  parseYouTubeId,
  youtubeSearchUrl,
  type ListeningTopic,
} from '../lib/practice';
import { speakText, vocabEntryFromLookup } from '../lib/vocab';
import { youtubeEmbedSrc } from '../lib/youtubeEmbed';
import { Badge, Button, Field, Input, PageHead, Textarea } from '../components/ui';
import { AiNote } from '../components/Vocab';
import { PracticeQuestions } from '../components/PracticeQuestions';

const LISTENING_TYPES: Array<{ id: QuestionType; label: string }> = [
  { id: 'mcq', label: 'Trắc nghiệm ABCD' },
  { id: 'truefalse', label: 'True / False' },
  { id: 'short', label: 'Trả lời ngắn' },
  { id: 'fillblank', label: 'Điền chỗ trống' },
];

const OFFICIAL_SOURCES: Array<{ label: string; query: string }> = [
  { label: 'BBC Learning English', query: 'BBC Learning English' },
  { label: 'VOA Learning English', query: 'VOA Learning English' },
  { label: 'TED-Ed', query: 'TED-Ed' },
  { label: 'British Council', query: 'British Council LearnEnglish listening' },
];

export function PracticeListeningPanel() {
  const activeProvider = useActiveProvider();
  const settings = useAppStore((state) => state.settings);
  const vocabulary = useAppStore((state) => state.vocabulary);
  const addVocabEntry = useAppStore((state) => state.addVocabEntry);
  const navigate = useAppStore((state) => state.navigate);
  const toast = useAppStore((state) => state.toast);

  const [topic, setTopic] = useState<ListeningTopic>(() => dailyListeningTopic());
  const [searchQuery, setSearchQuery] = useState(topic.query);
  const [videoInput, setVideoInput] = useState('');
  const [videoId, setVideoId] = useState<string | null>(null);
  const [transcript, setTranscript] = useState('');
  const [questionTypes, setQuestionTypes] = useState<QuestionType[]>(['mcq', 'truefalse']);
  const [questionCount, setQuestionCount] = useState(5);
  const [generating, setGenerating] = useState(false);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [vocabBusy, setVocabBusy] = useState(false);
  const [vocabItems, setVocabItems] = useState<PracticeVocabItem[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    setSearchQuery(topic.query);
  }, [topic]);

  const changeTopic = (next: ListeningTopic) => {
    if (generating || vocabBusy) return;
    setTopic(next);
    setQuestions([]);
    setVocabItems([]);
    setError('');
  };

  const rotateTopic = () => {
    const index = LISTENING_TOPICS.findIndex((item) => item.id === topic.id);
    changeTopic(LISTENING_TOPICS[(index + 1) % LISTENING_TOPICS.length]);
  };

  const openSearch = (query: string) => {
    if (!query.trim()) return;
    window.open(youtubeSearchUrl(query.trim()), '_blank', 'noopener,noreferrer');
  };

  const applyVideo = () => {
    const id = parseYouTubeId(videoInput);
    if (!id) {
      toast('Không nhận diện được link YouTube. Hãy dán link video hoặc 11 ký tự ID.', 'error');
      return;
    }
    setVideoId(id);
    toast('Đã nhận diện video YouTube. Bấm phát để nghe.', 'success');
  };

  const toggleType = (type: QuestionType) => {
    setQuestionTypes((current) => (current.includes(type) ? current.filter((item) => item !== type) : [...current, type]));
  };

  const sourceText = () => {
    if (transcript.trim()) return transcript.trim();
    return `Chủ đề bài nghe tiếng Anh: ${topic.label} (${topic.description}). Nguồn gợi ý: ${topic.source}.${videoId ? ` Video YouTube ID: ${videoId}.` : ''}`;
  };

  const generateExercise = async () => {
    if (!activeProvider) {
      toast('Hãy cấu hình nhà cung cấp AI trong Cài đặt để tạo bài tập nghe.', 'info');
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
      const list = await generatePracticeQuestions(activeProvider, sourceText(), {
        types: questionTypes,
        count: Math.min(15, Math.max(1, questionCount)),
        language: 'en',
        title: `Listening — ${topic.label}`,
        sourceLabel: topic.source,
      });
      setQuestions(list);
      toast(`AI đã tạo ${list.length} câu hỏi luyện nghe.`, 'success');
    } catch (err) {
      const message = String((err as Error).message || err);
      setError(message);
      toast(message, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const generateVocabulary = async () => {
    if (!activeProvider) {
      toast('Hãy cấu hình nhà cung cấp AI để rút từ vựng từ bài nghe.', 'info');
      navigate('settings');
      return;
    }
    setVocabBusy(true);
    setError('');
    try {
      const items = await extractVocabularyFromText(activeProvider, sourceText(), 8);
      if (!items.length) {
        toast('AI không tìm thấy từ vựng phù hợp. Hãy dán transcript bài nghe rồi thử lại.', 'info');
        return;
      }
      setVocabItems(items);
      toast(`AI đã chọn ${items.length} từ vựng quan trọng trong bài nghe.`, 'success');
    } catch (err) {
      const message = String((err as Error) || err);
      setError(message);
      toast(message, 'error');
    } finally {
      setVocabBusy(false);
    }
  };

  const saveVocabItem = (item: PracticeVocabItem, silent = false) => {
    addVocabEntry(vocabEntryFromLookup(item.word, {
      word: item.word,
      phonetic: item.ipa,
      partOfSpeech: item.partOfSpeech,
      level: item.level,
      meaningVi: item.meaningVi,
      examples: item.example ? [item.example] : [],
    }, 'new'));
    if (!silent) toast(`Đã lưu "${item.word}" vào từ điển.`, 'success');
  };

  const saveAllVocab = () => {
    vocabItems.forEach((item) => saveVocabItem(item, true));
    toast(`Đã lưu ${vocabItems.length} từ vựng vào từ điển của bạn.`, 'success');
  };

  const isSaved = (word: string) => vocabulary.some((entry) => entry.word.toLowerCase() === word.toLowerCase());
  const today = dailyListeningTopic();

  return (
    <div className="stack">
      <PageHead
        eyebrow="Luyện Listening"
        title="Nghe YouTube theo chủ đề, tự tìm kiếm mỗi ngày"
        description="Chủ đề nghe tự đổi mỗi ngày (podcast, news, khoa học, IELTS...). Tìm video trên YouTube, nghe trực tiếp trong ứng dụng, tạo bài tập và học từ vựng trong bài nghe."
      />

      <div className="card card-pad stack" style={{ gap: 12 }}>
        <div className="between wrap">
          <div className="row wrap" style={{ gap: 8 }}>
            <Badge tone="rose" icon={<CalendarDays />}>Chủ đề hôm nay: {today.label}</Badge>
            <Badge tone="violet">Tự động đổi chủ đề mỗi ngày</Badge>
            <Badge tone="slate">{topic.source}</Badge>
          </div>
          <Button variant="secondary" size="sm" icon={<RefreshCw />} onClick={rotateTopic} disabled={generating || vocabBusy}>
            Chủ đề khác
          </Button>
        </div>
        <div className="row wrap" style={{ gap: 6 }}>
          {LISTENING_TOPICS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`chip-btn ${topic.id === item.id ? 'active' : ''}`}
              onClick={() => changeTopic(item)}
              disabled={generating || vocabBusy}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="row wrap" style={{ gap: 8, alignItems: 'flex-end' }}>
          <div className="input-icon grow" style={{ minWidth: 240 }}>
            <Search />
            <Input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') openSearch(searchQuery);
              }}
              placeholder="Tìm video YouTube theo chủ đề, ví dụ: English news listening..."
            />
          </div>
          <Button variant="primary" icon={<Youtube />} onClick={() => openSearch(searchQuery)}>
            Tìm tự động trên YouTube
          </Button>
        </div>
        <div className="row wrap" style={{ gap: 6 }}>
          <span className="tiny muted">Nguồn chính thống gợi ý:</span>
          {OFFICIAL_SOURCES.map((source) => (
            <button key={source.label} type="button" className="chip-btn" onClick={() => openSearch(source.query)}>
              {source.label}
            </button>
          ))}
        </div>
        <div className="tiny muted">{topic.description}</div>
      </div>

      {error && <div className="pill-note danger"><span>{error}</span></div>}

      <div className="reading-layout">
        <section className="card card-pad stack">
          <div>
            <div className="eyebrow">Nghe trong ứng dụng</div>
            <h3 style={{ fontSize: 19, marginTop: 3 }}>Video YouTube</h3>
          </div>
          <div className="row wrap" style={{ gap: 8, alignItems: 'flex-end' }}>
            <div className="grow" style={{ minWidth: 220 }}>
              <Field label="Dán link YouTube hoặc ID video" hint="Ví dụ: https://www.youtube.com/watch?v=... hoặc ID 11 ký tự.">
                <Input value={videoInput} onChange={(event) => setVideoInput(event.target.value)} placeholder="https://www.youtube.com/watch?v=..." />
              </Field>
            </div>
            <Button variant="secondary" icon={<Play />} onClick={applyVideo} disabled={!videoInput.trim()}>
              Phát video
            </Button>
          </div>
          {videoId ? (
            <div className="youtube-embed">
              <iframe
                key={videoId}
                src={youtubeEmbedSrc(videoId)}
                title="YouTube listening practice"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
          ) : (
            <div className="pill-note">
              <Headphones size={14} />
              <span>
                Chưa chọn video. Bấm “Tìm tự động trên YouTube” để mở kết quả tìm kiếm, rồi dán link video vào đây để nghe ngay trong ứng dụng.
                {settings.vocab.webTools ? ' Công cụ web trong ứng dụng đang bật.' : ' Bạn có thể bật công cụ web trong Cài đặt → Từ vựng.'}
              </span>
            </div>
          )}
          {videoId && (
            <a className="vocab-source-link" href={`https://www.youtube.com/watch?v=${videoId}`} target="_blank" rel="noreferrer">
              <ExternalLink size={13} /> Mở trên YouTube
            </a>
          )}

          <div className="divider" />
          <div>
            <div className="eyebrow">Tạo bài tập nghe</div>
            <h3 style={{ fontSize: 18, marginTop: 3 }}>Câu hỏi &amp; từ vựng cho bài nghe</h3>
            <p className="small muted" style={{ marginTop: 4 }}>
              Dán transcript hoặc nội dung bài nghe (khuyến khích) để AI tạo câu hỏi và chọn từ vựng bám sát video. Nếu để trống, AI sẽ tạo theo chủ đề đang chọn.
            </p>
          </div>
          <Field label="Transcript / nội dung bài nghe (tùy chọn)">
            <Textarea
              rows={5}
              value={transcript}
              onChange={(event) => setTranscript(event.target.value)}
              placeholder="Dán lời thoại, phụ đề hoặc đoạn văn của video vào đây..."
            />
          </Field>
          <div className="row wrap" style={{ gap: 6 }}>
            {LISTENING_TYPES.map((item) => {
              const active = questionTypes.includes(item.id);
              return (
                <button key={item.id} type="button" className={`chip-btn ${active ? 'active' : ''}`} onClick={() => toggleType(item.id)}>
                  {active ? '✓ ' : '+ '}{item.label}
                </button>
              );
            })}
          </div>
          <div className="row wrap" style={{ gap: 10, alignItems: 'flex-end' }}>
            <Field label="Số câu hỏi">
              <Input
                type="number"
                min={1}
                max={15}
                value={questionCount}
                onChange={(event) => setQuestionCount(Math.min(15, Math.max(1, Number(event.target.value) || 5)))}
                style={{ width: 96 }}
              />
            </Field>
            <Button variant="primary" icon={generating ? undefined : <Wand2 />} onClick={() => void generateExercise()} disabled={generating || vocabBusy}>
              {generating ? <><span className="spinner" /> AI đang tạo bài tập...</> : 'Tạo bài tập nghe'}
            </Button>
            <Button variant="secondary" icon={vocabBusy ? undefined : <BookOpen />} onClick={() => void generateVocabulary()} disabled={generating || vocabBusy}>
              {vocabBusy ? <><span className="spinner" /> Đang chọn từ...</> : 'Rút từ vựng trong bài nghe'}
            </Button>
          </div>
          {!activeProvider && (
            <div className="pill-note">
              <Sparkles size={14} />
              <span>
                Chưa có AI trong ứng dụng. Bạn vẫn xem video YouTube để luyện nghe.{' '}
                <button type="button" className="text-accent" style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontWeight: 600, padding: 0 }} onClick={() => navigate('settings')}>
                  Cấu hình AI
                </button>
              </span>
            </div>
          )}
          <AiNote compact />
        </section>

        <aside className="card card-pad stack">
          <div className="between wrap">
            <div>
              <div className="eyebrow">Từ vựng bài nghe</div>
              <h3 style={{ fontSize: 18, marginTop: 3 }}>{vocabItems.length} từ/cụm từ quan trọng</h3>
            </div>
            {vocabItems.length > 0 && (
              <Button size="sm" variant="secondary" icon={<Save />} onClick={saveAllVocab}>Lưu tất cả</Button>
            )}
          </div>
          {vocabItems.length === 0 ? (
            <div className="hint">
              Bấm “Rút từ vựng trong bài nghe” để AI chọn từ quan trọng kèm IPA, nghĩa tiếng Việt và ví dụ. Từ đã lưu sẽ được gạch chân khi luyện tập.
            </div>
          ) : (
            <div className="vocab-saved-list">
              {vocabItems.map((item) => (
                <div key={item.word} className="vocab-saved-item">
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="row wrap" style={{ gap: 6 }}>
                      <strong>{item.word}</strong>
                      {item.ipa && <span className="tiny muted">/{item.ipa.replace(/^\/|\/$/g, '')}/</span>}
                      {item.level && <Badge tone="emerald">{item.level}</Badge>}
                      {item.partOfSpeech && <Badge tone="slate">{item.partOfSpeech}</Badge>}
                    </div>
                    <div className="small muted">{item.meaningVi}</div>
                    {item.example && <div className="tiny muted">{item.example}</div>}
                  </div>
                  <div className="row" style={{ gap: 4, flex: '0 0 auto' }}>
                    <Button size="sm" variant="ghost" icon={<Play />} onClick={() => speakText(item.word, settings.vocab)}>Nghe</Button>
                    <Button size="sm" variant={isSaved(item.word) ? 'ghost' : 'secondary'} icon={<Save />} onClick={() => saveVocabItem(item)} disabled={isSaved(item.word)}>
                      {isSaved(item.word) ? 'Đã lưu' : 'Lưu'}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>

      {questions.length > 0 && (
        <section className="card card-pad stack">
          <div className="between wrap">
            <div>
              <div className="eyebrow">Luyện tập bài nghe</div>
              <h3 style={{ fontSize: 19, marginTop: 3 }}>{questions.length} câu hỏi luyện nghe</h3>
            </div>
            <Button variant="ghost" size="sm" icon={<Sparkles />} onClick={() => void generateExercise()} disabled={generating}>
              Tạo bộ câu hỏi khác
            </Button>
          </div>
          <PracticeQuestions key={questions.map((q) => q.id).join(',')} questions={questions} />
        </section>
      )}
    </div>
  );
}
