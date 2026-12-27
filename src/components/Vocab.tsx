import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookMarked,
  Check,
  ExternalLink,
  Globe2,
  Loader2,
  Play,
  Save,
  Search,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useActiveProvider, useAppStore } from '../store';
import type { VocabEntry } from '../types';
import { AI_DISCLAIMER } from '../lib/ai';
import { lookupVocabulary, speakText, vocabEntryFromLookup } from '../lib/vocab';
import { googleSearchUrl, youtubeSearchUrl } from '../lib/practice';
import { Badge, Button, IconButton, Input } from './ui';

const HISTORY_KEY = 'ewm-vocab-history';

function loadHistory(): string[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as string[]).slice(0, 40) : [];
  } catch {
    return [];
  }
}

function saveHistory(words: string[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(words.slice(0, 40)));
  } catch {
    // ignore
  }
}

const STATUS_LABEL: Record<VocabEntry['status'], string> = {
  new: 'Từ mới',
  learning: 'Đang học',
  known: 'Đã biết',
};

/** Văn bản có tự động gạch chân các từ đã lưu (mới / đang học). KHÔNG dùng trong phòng thi. */
export function VocabText({
  text,
  className,
  onWordClick,
}: {
  text: string;
  className?: string;
  onWordClick?: (word: string) => void;
}) {
  const vocabulary = useAppStore((state) => state.vocabulary);
  const underline = useAppStore((state) => state.settings.vocab.underlineWords);
  const words = useMemo(
    () => new Set(vocabulary.filter((item) => item.status !== 'known').map((item) => item.word.trim().toLowerCase())),
    [vocabulary]
  );
  if (!underline || !words.size) {
    return <span className={className} style={{ whiteSpace: 'pre-wrap' }}>{text}</span>;
  }
  const parts = text.split(/([A-Za-z][A-Za-z'-]*)/g);
  return (
    <span className={className} style={{ whiteSpace: 'pre-wrap' }}>
      {parts.map((part, index) => {
        const key = part.toLowerCase();
        if (!words.has(key)) return <span key={index}>{part}</span>;
        return (
          <button
            key={index}
            type="button"
            className="vocab-underline"
            title={`Tra từ "${part}"`}
            onClick={(event) => {
              event.stopPropagation();
              onWordClick?.(part);
            }}
          >
            {part}
          </button>
        );
      })}
    </span>
  );
}

export function AiNote({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? 'ai-note compact' : 'ai-note'}>
      <Sparkles size={13} />
      <span>{AI_DISCLAIMER}</span>
    </div>
  );
}

/** Ô tra cứu từ vựng + thẻ từ vựng dạng hai cột như mẫu. Dùng được toàn app. */
export function VocabPanel({
  compact = false,
  initialWord,
}: {
  compact?: boolean;
  initialWord?: string;
}) {
  const activeProvider = useActiveProvider();
  const settings = useAppStore((state) => state.settings);
  const vocabulary = useAppStore((state) => state.vocabulary);
  const addVocabEntry = useAppStore((state) => state.addVocabEntry);
  const updateVocabEntry = useAppStore((state) => state.updateVocabEntry);
  const deleteVocabEntry = useAppStore((state) => state.deleteVocabEntry);
  const navigate = useAppStore((state) => state.navigate);
  const toast = useAppStore((state) => state.toast);
  const vocabSettings = settings.vocab;

  const [query, setQuery] = useState(initialWord || '');
  const [currentWord, setCurrentWord] = useState(initialWord || '');
  const [info, setInfo] = useState<Partial<VocabEntry> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [history, setHistory] = useState<string[]>(() => loadHistory());
  const historyIndexRef = useRef(-1);
  const [listQuery, setListQuery] = useState('');

  const savedEntry = useMemo(
    () => vocabulary.find((item) => item.word.trim().toLowerCase() === currentWord.trim().toLowerCase()),
    [vocabulary, currentWord]
  );

  const runLookup = async (rawWord?: string) => {
    const word = (rawWord ?? query).trim();
    if (!word) return;
    setQuery(word);
    setCurrentWord(word);
    setLoading(true);
    setError('');
    setInfo(null);
    const nextHistory = [word, ...history.filter((item) => item.toLowerCase() !== word.toLowerCase())].slice(0, 40);
    setHistory(nextHistory);
    saveHistory(nextHistory);
    historyIndexRef.current = -1;
    try {
      const result = await lookupVocabulary(word, activeProvider);
      setInfo(result);
      if (vocabSettings.autoSpeak) speakText(word, vocabSettings);
    } catch (err) {
      setError(String((err as Error).message || err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialWord) void runLookup(initialWord);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialWord]);

  const goHistory = (direction: -1 | 1) => {
    if (!history.length) return;
    const nextIndex = historyIndexRef.current + direction;
    if (nextIndex < 0 || nextIndex >= history.length) return;
    historyIndexRef.current = nextIndex;
    void runLookup(history[nextIndex]);
  };

  const saveCurrent = (status: VocabEntry['status']) => {
    if (!currentWord) return;
    if (savedEntry) {
      updateVocabEntry(savedEntry.id, { status });
      toast(`Đã đánh dấu "${savedEntry.word}" là ${STATUS_LABEL[status].toLowerCase()}.`, 'success');
      return;
    }
    addVocabEntry(vocabEntryFromLookup(currentWord, info || {}, status));
    toast(`Đã lưu "${currentWord}" vào từ điển của bạn.`, 'success');
  };

  const level = info?.level || '';
  const phonetic = info?.phonetic || '';
  const meaning = info?.meaningVi || '';
  const filteredVocab = useMemo(() => {
    const q = listQuery.trim().toLowerCase();
    return [...vocabulary]
      .filter((item) => !q || item.word.toLowerCase().includes(q) || (item.meaningVi || '').toLowerCase().includes(q))
      .sort((a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime());
  }, [vocabulary, listQuery]);

  return (
    <div className="stack">
      <div className="card card-pad stack" style={{ gap: 10 }}>
        <div className="row wrap" style={{ gap: 8 }}>
          <div className="input-icon grow" style={{ minWidth: 220 }}>
            <Search />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void runLookup();
              }}
              placeholder="Nhập từ hoặc cụm từ tiếng Anh… ví dụ: happy, look forward to"
            />
          </div>
          <Button variant="primary" icon={loading ? undefined : <Search />} onClick={() => void runLookup()} disabled={loading || !query.trim()}>
            {loading ? <><span className="spinner" /> Đang tra…</> : 'Tra từ'}
          </Button>
        </div>
        {history.length > 0 && (
          <div className="row wrap" style={{ gap: 6 }}>
            <span className="tiny muted">Đã tra gần đây:</span>
            {history.slice(0, 10).map((word) => (
              <button key={word} type="button" className={`chip-btn ${word.toLowerCase() === currentWord.toLowerCase() ? 'active' : ''}`} onClick={() => void runLookup(word)}>
                {word}
              </button>
            ))}
          </div>
        )}
        <div className="tiny muted">
          Nguồn: từ điển mở dictionaryapi.dev{activeProvider ? ` + AI ${activeProvider.name}` : ' + dịch máy'} (nghĩa tiếng Việt, trình độ ước lượng). Không lưu dữ liệu tra cứu lên máy chủ của ứng dụng.
        </div>
      </div>

      {error && (
        <div className="pill-note danger">
          <span>{error}</span>
        </div>
      )}

      {info && (
        <div className={compact ? 'vocab-layout compact' : 'vocab-layout'}>
          <article className="vocab-main-card">
            <div className="vocab-eyebrow">VOCABULARY</div>
            {vocabSettings.showLevel && level && <div className="vocab-level">[ Trình độ : {level} ]</div>}
            <div className="vocab-word">{currentWord.toUpperCase()}</div>
            {info.partOfSpeech && <div className="vocab-pos">[{info.partOfSpeech}]</div>}
            {vocabSettings.showIpa && phonetic && <div className="vocab-ipa">/{phonetic.replace(/^\/|\/$/g, '')}/</div>}
            <div className="vocab-meaning">{meaning}</div>
            <div className="vocab-actions">
              <button type="button" className="vocab-action" onClick={() => saveCurrent('new')}>
                {savedEntry ? <Check size={13} /> : <BookMarked size={13} />} {savedEntry ? 'Đã lưu' : 'Lưu vào từ điển'}
              </button>
              <button type="button" className="vocab-action" onClick={() => speakText(currentWord, vocabSettings)}>
                <Volume2 size={13} /> Phát âm
              </button>
              <a className="vocab-action" href={googleSearchUrl(`${currentWord} meaning`)} target="_blank" rel="noreferrer">
                <ExternalLink size={13} /> Tra cứu thêm
              </a>
            </div>
            <div className="vocab-nav">
              <button type="button" className="vocab-action" onClick={() => goHistory(-1)}>
                <ArrowLeft size={13} /> Trước
              </button>
              <button type="button" className="vocab-action" onClick={() => goHistory(1)}>
                Sau <ArrowRight size={13} />
              </button>
            </div>
          </article>

          <article className="vocab-info-card">
            <div className="vocab-info-title">Thông tin :</div>
            <div className="vocab-info-row">
              <strong>Giải thích :</strong>{' '}
              {info.explanation || 'Chưa có giải thích chi tiết. Bật AI trong Cài đặt để được giải thích cách dùng bằng tiếng Việt.'}
            </div>
            <div className="vocab-info-row">
              <strong>Ví dụ :</strong>
              {(info.examples || []).length === 0 && <span>Chưa có ví dụ.</span>}
              {(info.examples || []).map((example, index) => (
                <div key={index} className="vocab-example">
                  <span>{example}</span>
                  <IconButton label="Đọc ví dụ" onClick={() => speakText(example, vocabSettings)} style={{ width: 28, height: 28 }}>
                    <Play size={13} />
                  </IconButton>
                </div>
              ))}
            </div>
            <div className="vocab-info-row">
              <strong>Nguồn tìm kiếm :</strong>
              <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
                {vocabSettings.webTools ? (
                  <>
                    <a className="vocab-source-link" href={googleSearchUrl(`${currentWord} meaning`)} target="_blank" rel="noreferrer">
                      <Globe2 size={13} /> Google
                    </a>
                    <a className="vocab-source-link" href={youtubeSearchUrl(`${currentWord} pronunciation`)} target="_blank" rel="noreferrer">
                      <Play size={13} /> YouTube
                    </a>
                  </>
                ) : (
                  <span className="tiny muted">Đang tắt công cụ web trong ứng dụng (bật trong Cài đặt → Từ vựng).</span>
                )}
                <a className="vocab-source-link" href={`https://dictionary.cambridge.org/dictionary/english/${encodeURIComponent(currentWord)}`} target="_blank" rel="noreferrer">
                  Cambridge
                </a>
                <a className="vocab-source-link" href={`https://www.oxfordlearnersdictionaries.com/definition/english/${encodeURIComponent(currentWord)}`} target="_blank" rel="noreferrer">
                  Oxford
                </a>
              </div>
            </div>
            {savedEntry && (
              <div className="vocab-status-row">
                <span className="tiny">Trạng thái:</span>
                {(['new', 'learning', 'known'] as VocabEntry['status'][]).map((status) => (
                  <button
                    key={status}
                    type="button"
                    className={`chip-btn ${savedEntry.status === status ? 'active' : ''}`}
                    onClick={() => updateVocabEntry(savedEntry.id, { status })}
                  >
                    {STATUS_LABEL[status]}
                  </button>
                ))}
              </div>
            )}
            <div className="tiny muted" style={{ marginTop: 8 }}>{AI_DISCLAIMER}</div>
          </article>
        </div>
      )}

      {!info && !loading && !error && (
        <div className="pill-note">
          <Sparkles size={14} />
          <span>
            {activeProvider
              ? `AI ${activeProvider.name} sẽ bổ sung trình độ, giải thích và ví dụ tiếng Việt cho từ bạn tra.`
              : 'Chưa cấu hình AI: ứng dụng vẫn tra nghĩa tiếng Việt bằng dịch máy. '}
            {!activeProvider && (
              <button type="button" className="text-accent" style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontWeight: 600, padding: 0 }} onClick={() => navigate('settings')}>
                Cấu hình AI
              </button>
            )}
          </span>
        </div>
      )}

      {!compact && (
        <div className="card card-pad stack">
          <div className="between wrap">
            <div>
              <div className="eyebrow">Từ điển của bạn</div>
              <h3 style={{ fontSize: 18, marginTop: 3 }}>{vocabulary.length} từ/cụm từ đã lưu</h3>
            </div>
            <div className="input-icon" style={{ width: 'min(260px, 100%)' }}>
              <Search />
              <Input value={listQuery} onChange={(event) => setListQuery(event.target.value)} placeholder="Tìm trong từ điển…" />
            </div>
          </div>
          {vocabSettings.underlineWords && vocabulary.some((item) => item.status !== 'known') && (
            <div className="hint">
              Đang bật gạch chân từ mới / đang học trong phần Luyện tập. Tính năng này luôn tắt trong phòng thi.
            </div>
          )}
          {filteredVocab.length === 0 ? (
            <div className="hint">Chưa có từ nào. Hãy tra một từ rồi bấm “Lưu vào từ điển”.</div>
          ) : (
            <div className="vocab-saved-list">
              {filteredVocab.map((item) => (
                <div key={item.id} className="vocab-saved-item">
                  <button type="button" className="grow" style={{ textAlign: 'left', border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer', padding: 0 }} onClick={() => void runLookup(item.word)}>
                    <div className="row wrap" style={{ gap: 6 }}>
                      <strong>{item.word}</strong>
                      {vocabSettings.showIpa && item.phonetic && <span className="tiny muted">/{item.phonetic.replace(/^\/|\/$/g, '')}/</span>}
                      {vocabSettings.showLevel && item.level && <Badge tone="emerald">{item.level}</Badge>}
                      <Badge tone={item.status === 'known' ? 'success' : item.status === 'learning' ? 'amber' : 'violet'}>{STATUS_LABEL[item.status]}</Badge>
                    </div>
                    <div className="small muted">{item.meaningVi}</div>
                  </button>
                  <div className="row" style={{ gap: 2, flex: '0 0 auto' }}>
                    <IconButton label="Phát âm" onClick={() => speakText(item.word, vocabSettings)}><Volume2 size={15} /></IconButton>
                    <IconButton label="Xóa từ" onClick={() => deleteVocabEntry(item.id)}><Trash2 size={15} /></IconButton>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {loading && (
        <div className="pill-note">
          <Loader2 size={14} className="spin" /> <span>Đang tra nghĩa và bổ sung thông tin…</span>
        </div>
      )}
      {savedEntry && (
        <span style={{ display: 'none' }}>
          <Save size={0} />
        </span>
      )}
    </div>
  );
}
