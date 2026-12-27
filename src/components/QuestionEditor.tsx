import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  FileText,
  Plus,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  CodingQuestion,
  EssayQuestion,
  FillBlankQuestion,
  McqQuestion,
  Question,
  QuestionType,
  ShortQuestion,
  SpeakingConfig,
  SpeakingDocument,
  SpeakingQuestion,
  TrueFalseQuestion,
} from '../types';
import {
  QUESTION_TYPE_COLOR,
  QUESTION_TYPE_LABEL,
  QUESTION_TYPE_SHORT,
  createQuestion,
  defaultSpeakingConfig,
  uid,
} from '../lib/utils';
import { extractTextFromFile } from '../lib/files';
import { Badge, Button, Field, IconButton, Input, RichText, Select, Textarea, Toggle } from './ui';
import { MediaManager } from './MediaManager';
import { CodeEditor } from './CodeEditor';

const LETTERS = 'ABCDEF';

export function QuestionEditor({
  question,
  index,
  total,
  settings,
  onChange,
  onDelete,
  onDuplicate,
  onMoveUp,
  onMoveDown,
}: {
  question: Question;
  index: number;
  total: number;
  settings: AppSettings;
  onChange: (question: Question) => void;
  onDelete: () => void;
  onDuplicate?: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}) {
  const update = (patch: Partial<Question>) => onChange({ ...question, ...patch } as Question);

  const changeType = (type: QuestionType) => {
    if (type === question.type) return;
    const fresh = createQuestion(type, question.points);
    onChange({
      ...fresh,
      id: question.id,
      prompt: question.prompt,
      explanation: question.explanation,
      media: question.media,
      points: question.points,
    });
  };

  const hasAudio = (question.media || []).some((item) => item.kind === 'audio');

  return (
    <div className="card card-pad stack" style={{ gap: 18 }}>
      <div className="between wrap">
        <div className="row wrap">
          <span className="builder-qnum" style={{ width: 32, height: 32, borderRadius: 10, background: 'linear-gradient(135deg, var(--accent), var(--accent-2))', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 700 }}>
            {index + 1}
          </span>
          <Badge tone={QUESTION_TYPE_COLOR[question.type]}>{QUESTION_TYPE_SHORT[question.type]}</Badge>
          <span className="tiny muted">Câu {index + 1} / {total}</span>
        </div>
        <div className="row wrap">
          <div className="row" style={{ gap: 6 }}>
            <span className="tiny muted">Điểm</span>
            <Input
              type="number"
              min={0.25}
              step={0.25}
              value={question.points}
              onChange={(event) => update({ points: Math.max(0.25, Number(event.target.value) || 0.25) })}
              style={{ width: 78, padding: '6px 9px', textAlign: 'center' }}
            />
          </div>
          {onMoveUp && (
            <IconButton label="Đưa câu lên" onClick={onMoveUp} disabled={index === 0}>
              <ArrowUp />
            </IconButton>
          )}
          {onMoveDown && (
            <IconButton label="Đưa câu xuống" onClick={onMoveDown} disabled={index === total - 1}>
              <ArrowDown />
            </IconButton>
          )}
          {onDuplicate && (
            <IconButton label="Nhân bản câu hỏi" onClick={onDuplicate}>
              <Copy />
            </IconButton>
          )}
          <IconButton label="Xóa câu hỏi" onClick={onDelete}>
            <Trash2 />
          </IconButton>
        </div>
      </div>

      <div className="grid grid-2" style={{ gap: 14 }}>
        <Field label="Loại câu hỏi">
          <Select value={question.type} onChange={(event) => changeType(event.target.value as QuestionType)}>
            {(Object.keys(QUESTION_TYPE_LABEL) as QuestionType[]).map((type) => (
              <option key={type} value={type}>
                {QUESTION_TYPE_LABEL[type]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Xem trước nhanh" hint="Hỗ trợ LaTeX: $x^2 + 1$, $$\\frac{a}{b}$$">
          <div className="card" style={{ padding: '9px 12px', minHeight: 42, boxShadow: 'none', background: 'var(--surface)' }}>
            <RichText text={question.prompt || 'Nội dung câu hỏi sẽ hiển thị ở đây...'} className="small" />
          </div>
        </Field>
      </div>

      <Field label="Nội dung câu hỏi" hint="Có thể dùng công thức Toán/Lý/Hóa trong dấu $...$ hoặc $$...$$.">
        <Textarea
          rows={3}
          placeholder="Nhập đề bài, đoạn văn, câu hỏi..."
          value={question.prompt}
          onChange={(event) => update({ prompt: event.target.value })}
        />
      </Field>

      {question.type === 'mcq' && <McqEditor q={question} update={update} />}
      {question.type === 'listening' && (
        <>
          {!hasAudio && (
            <div className="pill-note warning">
              <Volume2 />
              <span>Câu nghe hiểu cần có audio. Hãy thêm tệp audio hoặc URL ở phần <strong>Học liệu đính kèm</strong> bên dưới.</span>
            </div>
          )}
          <McqEditor q={question} update={update} />
        </>
      )}
      {question.type === 'truefalse' && <TrueFalseEditor q={question} update={update} />}
      {question.type === 'short' && <ShortEditor q={question} update={update} />}
      {question.type === 'fillblank' && <FillBlankEditor q={question} update={update} />}
      {question.type === 'essay' && <EssayEditor q={question} update={update} />}
      {question.type === 'speaking' && <SpeakingEditor q={question} update={update} settings={settings} />}
      {question.type === 'coding' && <CodingEditor q={question} update={update} />}

      <Field label={question.type === 'essay' || question.type === 'speaking' || question.type === 'coding' ? 'Giải thích / gợi ý chấm' : 'Giải thích đáp án'}>
        <Textarea
          rows={2}
          placeholder="Giải thích vì sao đáp án đúng, lỗi thường gặp..."
          value={question.explanation || ''}
          onChange={(event) => update({ explanation: event.target.value })}
        />
      </Field>

      <MediaManager
        media={question.media || []}
        onChange={(media) => update({ media })}
        label={question.type === 'listening' ? 'Audio bài nghe & học liệu' : 'Học liệu đính kèm (ảnh, audio, video)'}
        hint={
          question.type === 'listening'
            ? 'Thêm file audio hoặc URL bài nghe. Có thể thêm ảnh minh họa kèm theo.'
            : 'Thêm ảnh minh họa, audio hoặc video cho câu hỏi. Tối đa 25 MB mỗi tệp.'
        }
      />
    </div>
  );
}

/* ---------- MCQ ---------- */
function McqEditor({ q, update }: { q: McqQuestion; update: (patch: Partial<Question>) => void }) {
  const setOption = (idx: number, value: string) => {
    const options = [...q.options];
    options[idx] = value;
    update({ options });
  };
  const removeOption = (idx: number) => {
    if (q.options.length <= 2) return;
    const options = q.options.filter((_, i) => i !== idx);
    let correctIndex = q.correctIndex;
    if (idx === correctIndex) correctIndex = 0;
    else if (idx < correctIndex) correctIndex -= 1;
    update({ options, correctIndex });
  };
  const addOption = () => {
    if (q.options.length >= 6) return;
    update({ options: [...q.options, ''] });
  };
  return (
    <div className="stack-sm">
      <div className="between">
        <span className="label">Phương án trả lời</span>
        <span className="hint">Bấm vào chữ cái để chọn đáp án đúng</span>
      </div>
      {q.options.map((option, idx) => (
        <div key={idx} className="option-row">
          <button
            type="button"
            className={`option-letter ${q.correctIndex === idx ? 'correct' : ''}`}
            onClick={() => update({ correctIndex: idx })}
            title="Chọn làm đáp án đúng"
          >
            {q.correctIndex === idx ? <Check size={16} /> : LETTERS[idx]}
          </button>
          <Input
            placeholder={`Phương án ${LETTERS[idx]}`}
            value={option}
            onChange={(event) => setOption(idx, event.target.value)}
          />
          <IconButton label="Xóa phương án" onClick={() => removeOption(idx)} disabled={q.options.length <= 2}>
            <X />
          </IconButton>
        </div>
      ))}
      {q.options.length < 6 && (
        <div>
          <Button size="sm" variant="ghost" icon={<Plus />} onClick={addOption}>
            Thêm phương án
          </Button>
        </div>
      )}
    </div>
  );
}

/* ---------- True / False ---------- */
function TrueFalseEditor({ q, update }: { q: TrueFalseQuestion; update: (patch: Partial<Question>) => void }) {
  const setStatement = (id: string, patch: Partial<{ text: string; correct: boolean }>) => {
    update({ statements: q.statements.map((st) => (st.id === id ? { ...st, ...patch } : st)) });
  };
  return (
    <div className="stack-sm">
      <div className="between">
        <span className="label">Các ý cần xét Đúng / Sai</span>
        <span className="hint">Điểm được chia đều cho từng ý</span>
      </div>
      {q.statements.map((st, idx) => (
        <div key={st.id} className="option-row" style={{ alignItems: 'flex-start' }}>
          <span className="builder-qnum" style={{ marginTop: 6 }}>{idx + 1}</span>
          <Input
            placeholder={`Nội dung ý ${idx + 1}`}
            value={st.text}
            onChange={(event) => setStatement(st.id, { text: event.target.value })}
          />
          <div className="tf-toggle" style={{ marginTop: 3 }}>
            <button
              type="button"
              className={st.correct ? 'active-true' : ''}
              onClick={() => setStatement(st.id, { correct: true })}
            >
              Đúng
            </button>
            <button
              type="button"
              className={!st.correct ? 'active-false' : ''}
              onClick={() => setStatement(st.id, { correct: false })}
            >
              Sai
            </button>
          </div>
          <IconButton
            label="Xóa ý"
            onClick={() => update({ statements: q.statements.filter((item) => item.id !== st.id) })}
            disabled={q.statements.length <= 1}
            style={{ marginTop: 3 }}
          >
            <X />
          </IconButton>
        </div>
      ))}
      <div>
        <Button
          size="sm"
          variant="ghost"
          icon={<Plus />}
          onClick={() =>
            update({
              statements: [
                ...q.statements,
                { id: `st_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`, text: '', correct: true },
              ],
            })
          }
        >
          Thêm ý
        </Button>
      </div>
    </div>
  );
}

/* ---------- Short answer ---------- */
function ShortEditor({ q, update }: { q: ShortQuestion; update: (patch: Partial<Question>) => void }) {
  return (
    <div className="stack-sm">
      <div className="between">
        <span className="label">Đáp án được chấp nhận</span>
        <span className="hint">Không phân biệt hoa/thường, khoảng trắng thừa</span>
      </div>
      {q.acceptedAnswers.map((answer, idx) => (
        <div key={idx} className="option-row">
          <span className="builder-qnum">{idx + 1}</span>
          <Input
            placeholder="Nhập một đáp án đúng..."
            value={answer}
            onChange={(event) => {
              const acceptedAnswers = [...q.acceptedAnswers];
              acceptedAnswers[idx] = event.target.value;
              update({ acceptedAnswers });
            }}
          />
          <IconButton
            label="Xóa đáp án"
            onClick={() => update({ acceptedAnswers: q.acceptedAnswers.filter((_, i) => i !== idx) })}
            disabled={q.acceptedAnswers.length <= 1}
          >
            <X />
          </IconButton>
        </div>
      ))}
      <div>
        <Button
          size="sm"
          variant="ghost"
          icon={<Plus />}
          onClick={() => update({ acceptedAnswers: [...q.acceptedAnswers, ''] })}
        >
          Thêm đáp án chấp nhận
        </Button>
      </div>
    </div>
  );
}

/* ---------- Fill blank / drag & drop ---------- */
function FillBlankEditor({ q, update }: { q: FillBlankQuestion; update: (patch: Partial<Question>) => void }) {
  const placeholderCount = Math.max(0, ...Array.from(q.prompt.matchAll(/\[\[(\d+)\]\]/g)).map((m) => Number(m[1]) || 0));

  const syncBlanks = (blanks: FillBlankQuestion['blanks']) => update({ blanks });

  const addBlank = () => {
    const nextNumber = Math.max(q.blanks.length, placeholderCount) + 1;
    const blanks = [...q.blanks, { id: `bl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`, accepted: [''] }];
    update({ blanks, prompt: `${q.prompt.trimEnd()}${q.prompt.trim() ? ' ' : ''}[[${nextNumber}]]` });
  };

  const removeBlank = (idx: number) => {
    let blanks = q.blanks.filter((_, i) => i !== idx);
    let prompt = q.prompt;
    // Đánh số lại các chỗ trống sau khi xóa.
    prompt = prompt.replace(/\[\[(\d+)\]\]/g, (_m, num) => {
      const n = Number(num);
      return `[[${n > idx + 1 ? n - 1 : n}]]`;
    });
    if (blanks.length === 0) blanks = [{ id: `bl_${Date.now().toString(36)}`, accepted: [''] }];
    update({ blanks, prompt });
  };

  return (
    <div className="stack">
      <div className="pill-note">
        <span>
          Đánh dấu chỗ trống trong nội dung câu hỏi bằng <strong>[[1]]</strong>, <strong>[[2]]</strong>... Mỗi chỗ trống có đáp án được chấp nhận (phân tách bằng dấu <strong>|</strong>).
          Nếu nhập <strong>Ngân hàng từ</strong>, học viên sẽ kéo thả từ vào chỗ trống; để trống thì học viên tự gõ.
        </span>
      </div>
      <div className="stack-sm">
        <div className="between">
          <span className="label">Các chỗ trống ({q.blanks.length})</span>
          <Button size="sm" variant="ghost" icon={<Plus />} onClick={addBlank}>
            Thêm chỗ trống
          </Button>
        </div>
        {q.blanks.map((blank, idx) => (
          <div key={blank.id} className="option-row">
            <span className="builder-qnum">{idx + 1}</span>
            <Input
              placeholder={`Đáp án cho [[${idx + 1}]] — ví dụ: Paris|the capital`}
              value={blank.accepted.join('|')}
              onChange={(event) => {
                const accepted = event.target.value.split('|').map((item) => item.trim()).filter(Boolean);
                syncBlanks(q.blanks.map((item) => (item.id === blank.id ? { ...item, accepted: accepted.length ? accepted : [''] } : item)));
              }}
            />
            <IconButton label="Xóa chỗ trống" onClick={() => removeBlank(idx)} disabled={q.blanks.length <= 1}>
              <X />
            </IconButton>
          </div>
        ))}
      </div>
      <Field label="Ngân hàng từ để kéo thả (phân tách bằng dấu phẩy)" hint="Ví dụ: Paris, London, Lyon, Berlin. Để trống để học viên tự nhập đáp án.">
        <Input
          placeholder="Paris, London, Lyon, Berlin"
          value={(q.wordBank || []).join(', ')}
          onChange={(event) =>
            update({
              wordBank: event.target.value
                .split(',')
                .map((item) => item.trim())
                .filter(Boolean),
            })
          }
        />
      </Field>
      <div className="card" style={{ padding: '10px 12px', boxShadow: 'none', background: 'var(--surface)' }}>
        <div className="tiny muted" style={{ marginBottom: 4 }}>Xem trước chỗ trống</div>
        <div className="small">
          {q.prompt.split(/(\[\[\d+\]\])/g).map((part, index) => {
            const m = /^\[\[(\d+)\]\]$/.exec(part);
            if (m) {
              return (
                <span key={index} className="blank-chip">
                  ({m[1]})
                </span>
              );
            }
            return <span key={index}>{part}</span>;
          })}
        </div>
      </div>
    </div>
  );
}

/* ---------- Essay ---------- */
function EssayEditor({ q, update }: { q: EssayQuestion; update: (patch: Partial<Question>) => void }) {
  return (
    <div className="stack">
      <div className="grid grid-2" style={{ gap: 14 }}>
        <Field label="Số từ tối thiểu" hint="Để 0 nếu không yêu cầu.">
          <Input
            type="number"
            min={0}
            value={q.minWords || 0}
            onChange={(event) => update({ minWords: Math.max(0, Number(event.target.value) || 0) })}
          />
        </Field>
        <Field label="Yêu cầu hình ảnh / vẽ hình" hint="Học viên có thể tải ảnh hoặc chụp ảnh bài vẽ.">
          <div style={{ paddingTop: 8 }}>
            <Toggle
              checked={Boolean(q.requireImage)}
              onChange={(value) => update({ requireImage: value })}
              label={q.requireImage ? 'Bắt buộc gửi ảnh / chụp ảnh' : 'Không bắt buộc ảnh'}
            />
          </div>
        </Field>
      </div>
      <Field label="Đáp án mẫu / dàn ý chấm điểm">
        <Textarea
          rows={4}
          placeholder="Dàn ý, ý chính, thang điểm gợi ý cho giám khảo hoặc AI..."
          value={q.sampleAnswer || ''}
          onChange={(event) => update({ sampleAnswer: event.target.value })}
        />
      </Field>
    </div>
  );
}

/* ---------- Speaking ---------- */
function SpeakingEditor({
  q,
  update,
  settings,
}: {
  q: SpeakingQuestion;
  update: (patch: Partial<Question>) => void;
  settings: AppSettings;
}) {
  const setList = (key: 'cuePoints' | 'followUps', idx: number, value: string) => {
    const list = [...q[key]];
    list[idx] = value;
    update({ [key]: list } as Partial<Question>);
  };
  const addToList = (key: 'cuePoints' | 'followUps') => update({ [key]: [...q[key], ''] } as Partial<Question>);
  const removeFromList = (key: 'cuePoints' | 'followUps', idx: number) => {
    if (q[key].length <= 1) return;
    update({ [key]: q[key].filter((_, i) => i !== idx) } as Partial<Question>);
  };
  return (
    <div className="stack">
      <Field label="Chủ đề nói" hint="Ví dụ: Describe a person who has influenced you. / Talk about your hometown.">
        <Input
          placeholder="Nhập chủ đề speaking..."
          value={q.topic}
          onChange={(event) => update({ topic: event.target.value })}
        />
      </Field>
      <div className="grid grid-3" style={{ gap: 14 }}>
        <Field label="Chuẩn bị (giây)">
          <Input
            type="number"
            min={0}
            value={q.prepSeconds}
            onChange={(event) => update({ prepSeconds: Math.max(0, Number(event.target.value) || 0) })}
          />
        </Field>
        <Field label="Thời gian nói (giây)" hint="Hết giờ sẽ tự động dừng ghi âm.">
          <Input
            type="number"
            min={15}
            value={q.speakSeconds}
            onChange={(event) => update({ speakSeconds: Math.max(15, Number(event.target.value) || 15) })}
          />
        </Field>
        <Field label="Thư viện câu chào">
          <Select value={q.greetingId || ''} onChange={(event) => update({ greetingId: event.target.value })}>
            <option value="">Không dùng câu chào</option>
            {settings.greetings.map((greeting) => (
              <option key={greeting.id} value={greeting.id}>
                {greeting.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="stack-sm">
        <div className="between">
          <span className="label">Gợi ý nội dung (cue points)</span>
          <Button size="sm" variant="ghost" icon={<Plus />} onClick={() => addToList('cuePoints')}>
            Thêm gợi ý
          </Button>
        </div>
        {q.cuePoints.map((point, idx) => (
          <div key={idx} className="option-row">
            <span className="builder-qnum">{idx + 1}</span>
            <Input
              placeholder="What / Why / Example / Conclusion..."
              value={point}
              onChange={(event) => setList('cuePoints', idx, event.target.value)}
            />
            <IconButton label="Xóa gợi ý" onClick={() => removeFromList('cuePoints', idx)} disabled={q.cuePoints.length <= 1}>
              <X />
            </IconButton>
          </div>
        ))}
      </div>
      <div className="stack-sm">
        <div className="between">
          <span className="label">Câu hỏi follow-up</span>
          <Button size="sm" variant="ghost" icon={<Plus />} onClick={() => addToList('followUps')}>
            Thêm câu hỏi
          </Button>
        </div>
        {q.followUps.map((item, idx) => (
          <div key={idx} className="option-row">
            <span className="builder-qnum">{idx + 1}</span>
            <Input
              placeholder="Câu hỏi mở rộng sau khi học viên nói xong..."
              value={item}
              onChange={(event) => setList('followUps', idx, event.target.value)}
            />
            <IconButton label="Xóa câu hỏi" onClick={() => removeFromList('followUps', idx)} disabled={q.followUps.length <= 1}>
              <X />
            </IconButton>
          </div>
        ))}
      </div>
      <Field label="Bài nói mẫu / gợi ý chấm">
        <Textarea
          rows={3}
          placeholder="Ý tưởng, từ vựng, cấu trúc câu gợi ý..."
          value={q.sampleAnswer || ''}
          onChange={(event) => update({ sampleAnswer: event.target.value })}
        />
      </Field>
      <SpeakingThreePartEditor q={q} update={update} />
      <div className="pill-note">
        <Volume2 />
        <span>Khi làm bài, học viên có thể ghi âm liên tục. Hệ thống lưu audio, chuyển giọng nói thành chữ bằng AI (nếu có) và tự động tải bản chép lời về máy.</span>
      </div>
    </div>
  );
}

/* ---------- Speaking: cấu hình thi nói 3 phần ---------- */
function linesToList(value: string): string[] {
  return value.split('\n').map((line) => line.trim()).filter(Boolean);
}

function SpeakingThreePartEditor({
  q,
  update,
}: {
  q: SpeakingQuestion;
  update: (patch: Partial<Question>) => void;
}) {
  const cfg: SpeakingConfig = q.speakingConfig || defaultSpeakingConfig();
  const [docError, setDocError] = useState('');
  const docInputRef = useRef<HTMLInputElement>(null);

  const setCfg = (patch: Partial<SpeakingConfig>) => update({ speakingConfig: { ...cfg, ...patch } });

  const uploadDocument = async (file: File | undefined) => {
    if (!file) return;
    setDocError('');
    try {
      const text = await extractTextFromFile(file);
      const doc: SpeakingDocument = { id: uid('sdoc'), name: file.name, text: text.slice(0, 20000) };
      setCfg({ documents: [...(cfg.documents || []), doc] });
    } catch (err) {
      setDocError(String((err as Error).message || err));
    }
  };

  return (
    <div className="card card-pad stack" style={{ boxShadow: 'none', background: 'var(--surface)' }}>
      <div className="between wrap">
        <div>
          <div className="eyebrow">Định dạng thi nói 3 phần</div>
          <div className="strong" style={{ marginTop: 3 }}>Part 1 chào hỏi & đời sống → Part 2 nói chủ đề → Part 3 trả lời câu hỏi</div>
          <div className="tiny muted" style={{ marginTop: 3 }}>
            Giám khảo hỏi từng câu theo trình tự, không hiện đoạn chat. Học viên nói hoặc gõ câu trả lời.
          </div>
        </div>
        <Toggle
          checked={Boolean(q.speakingConfig?.enabled)}
          onChange={(value) => setCfg({ enabled: value })}
          label={q.speakingConfig?.enabled ? 'Đang bật' : 'Đang tắt'}
        />
      </div>
      {!q.speakingConfig?.enabled ? (
        <div className="tiny muted">Bật để dùng phòng thi nói 3 phần. Khi tắt, câu hỏi dùng giao diện speaking cũ (chủ đề + ghi âm + follow-up).</div>
      ) : (
        <>
          <div className="grid grid-2" style={{ gap: 12 }}>
            <Field label="Chế độ giám khảo" hint="AI cần cấu hình nhà cung cấp AI trong Cài đặt để phản hồi tự nhiên và nhận xét cuối.">
              <Select value={cfg.examinerMode} onChange={(event) => setCfg({ examinerMode: event.target.value as SpeakingConfig['examinerMode'] })}>
                <option value="offline">Hệ thống tự dẫn dắt (không cần AI)</option>
                <option value="ai">Giám khảo AI trong ứng dụng (trò chuyện + nhận xét cuối)</option>
              </Select>
            </Field>
            <Field label="Giọng đọc câu hỏi">
              <Select value={cfg.voice || 'en-US'} onChange={(event) => setCfg({ voice: event.target.value })}>
                <option value="en-US">English (US)</option>
                <option value="en-GB">English (UK)</option>
                <option value="vi-VN">Tiếng Việt</option>
              </Select>
            </Field>
          </div>

          <Field label="Lời mở đầu của giám khảo (chào hỏi, giới thiệu bản thân)">
            <Textarea rows={2} value={cfg.intro || ''} onChange={(event) => setCfg({ intro: event.target.value })} placeholder="Good morning. My name is... Could you tell me your full name?" />
          </Field>

          {/* Part 1 */}
          <div className="stack-sm">
            <div className="between wrap">
              <div>
                <div className="label">Phần 1 · Chủ đề trò chuyện đời sống</div>
                <div className="tiny muted">Mỗi dòng là một câu hỏi giám khảo hỏi trong chủ đề đó.</div>
              </div>
              <Button
                size="sm"
                variant="ghost"
                icon={<Plus />}
                onClick={() => setCfg({ part1: [...cfg.part1, { id: uid('p1'), topic: `Chủ đề ${cfg.part1.length + 1}`, questions: [''] }] })}
              >
                Thêm chủ đề
              </Button>
            </div>
            {cfg.part1.map((topic, topicIndex) => (
              <div key={topic.id} className="option-row" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <span className="builder-qnum">{topicIndex + 1}</span>
                <div className="grow stack-sm" style={{ minWidth: 240 }}>
                  <Input
                    placeholder="Tên chủ đề (Hometown, Daily routine...)"
                    value={topic.topic}
                    onChange={(event) =>
                      setCfg({ part1: cfg.part1.map((item) => (item.id === topic.id ? { ...item, topic: event.target.value } : item)) })
                    }
                  />
                  <Textarea
                    rows={3}
                    placeholder={'Where is your hometown?\nWhat do you like about it?'}
                    value={topic.questions.join('\n')}
                    onChange={(event) =>
                      setCfg({ part1: cfg.part1.map((item) => (item.id === topic.id ? { ...item, questions: event.target.value.split('\n') } : item)) })
                    }
                  />
                </div>
                <IconButton label="Xóa chủ đề" onClick={() => setCfg({ part1: cfg.part1.filter((item) => item.id !== topic.id) })}>
                  <X />
                </IconButton>
              </div>
            ))}
            {cfg.part1.length === 0 && <div className="tiny muted">Chưa có chủ đề Phần 1. Bấm “Thêm chủ đề”.</div>}
          </div>

          {/* Part 2 */}
          <div className="stack-sm">
            <div className="label">Phần 2 · Chủ đề nói (cue card)</div>
            <Field label="Đề bài nói">
              <Input
                placeholder="Describe a person who has influenced you..."
                value={cfg.part2.topic}
                onChange={(event) => setCfg({ part2: { ...cfg.part2, topic: event.target.value } })}
              />
            </Field>
            <Field label="Gợi ý nội dung (mỗi dòng một ý)">
              <Textarea
                rows={4}
                placeholder={'Who this person is\nHow you know them\nAnd explain why they influenced you'}
                value={(cfg.part2.cuePoints || []).join('\n')}
                onChange={(event) => setCfg({ part2: { ...cfg.part2, cuePoints: event.target.value.split('\n') } })}
              />
            </Field>
            <div className="grid grid-3" style={{ gap: 12 }}>
              <Field label="Chuẩn bị (giây)">
                <Input
                  type="number"
                  min={0}
                  value={cfg.part2.prepSeconds}
                  onChange={(event) => setCfg({ part2: { ...cfg.part2, prepSeconds: Math.max(0, Number(event.target.value) || 0) } })}
                />
              </Field>
              <Field label="Thời gian nói (giây)">
                <Input
                  type="number"
                  min={15}
                  value={cfg.part2.speakSeconds}
                  onChange={(event) => setCfg({ part2: { ...cfg.part2, speakSeconds: Math.max(15, Number(event.target.value) || 15) } })}
                />
              </Field>
            </div>
            <Field label="Bài nói mẫu / dàn ý của giáo viên" hint="Dùng làm ngữ cảnh cho AI nhận xét; ở chế độ hệ thống, học viên có thể mở xem sau khi chuẩn bị.">
              <Textarea
                rows={3}
                placeholder="Dàn ý hoặc bài nói mẫu..."
                value={cfg.part2.sampleTalk || ''}
                onChange={(event) => setCfg({ part2: { ...cfg.part2, sampleTalk: event.target.value } })}
              />
            </Field>
          </div>

          {/* Part 3 */}
          <div className="stack-sm">
            <div className="label">Phần 3 · Câu hỏi thảo luận</div>
            <Field label="Danh sách câu hỏi (mỗi dòng một câu)" hint="Giám khảo hỏi lần lượt từng câu sau khi học viên nói xong Phần 2.">
              <Textarea
                rows={4}
                placeholder={'Why is reading important for young people?\nHow has the internet changed reading?'}
                value={(cfg.part3 || []).join('\n')}
                onChange={(event) => setCfg({ part3: event.target.value.split('\n') })}
              />
            </Field>
          </div>

          {/* Documents */}
          <div className="stack-sm">
            <div className="between wrap">
              <div>
                <div className="label"><FileText size={13} /> Tài liệu đính kèm (DOCX, PDF, TXT, MD...)</div>
                <div className="tiny muted">Nội dung tài liệu được trích xuất làm ngữ cảnh cho giám khảo AI và phần nhận xét.</div>
              </div>
              <input
                ref={docInputRef}
                type="file"
                accept=".pdf,.docx,.txt,.md,.csv,.json"
                style={{ display: 'none' }}
                onChange={(event) => {
                  void uploadDocument(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
              <Button size="sm" variant="ghost" icon={<Upload />} onClick={() => docInputRef.current?.click()}>
                Thêm tài liệu
              </Button>
            </div>
            {(cfg.documents || []).map((doc) => (
              <div key={doc.id} className="option-row">
                <span className="builder-qnum"><FileText size={13} /></span>
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="strong">{doc.name}</div>
                  <div className="tiny muted">{doc.text.length.toLocaleString('vi-VN')} kí tự đã trích xuất</div>
                </div>
                <IconButton label="Xóa tài liệu" onClick={() => setCfg({ documents: (cfg.documents || []).filter((item) => item.id !== doc.id) })}>
                  <Trash2 size={15} />
                </IconButton>
              </div>
            ))}
            {docError && <div className="pill-note danger"><span>{docError}</span></div>}
          </div>

          <Field label="Lời kết của giám khảo">
            <Input value={cfg.closing || ''} onChange={(event) => setCfg({ closing: event.target.value })} placeholder="That is the end of the speaking test. Thank you." />
          </Field>
        </>
      )}
    </div>
  );
}

/* ---------- Coding ---------- */
const LANGUAGES = [
  { value: 'python', label: 'Python' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'cpp', label: 'C++' },
  { value: 'c', label: 'C' },
  { value: 'java', label: 'Java' },
  { value: 'csharp', label: 'C#' },
  { value: 'php', label: 'PHP' },
  { value: 'sql', label: 'SQL' },
  { value: 'html', label: 'HTML' },
  { value: 'css', label: 'CSS' },
  { value: 'go', label: 'Go' },
  { value: 'rust', label: 'Rust' },
];

function CodingEditor({ q, update }: { q: CodingQuestion; update: (patch: Partial<Question>) => void }) {
  return (
    <div className="stack">
      <div className="grid grid-2" style={{ gap: 14 }}>
        <Field label="Ngôn ngữ lập trình">
          <Select value={q.language} onChange={(event) => update({ language: event.target.value })}>
            {LANGUAGES.map((lang) => (
              <option key={lang.value} value={lang.value}>
                {lang.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Kết quả / test mong đợi" hint="Dùng để AI hoặc giáo viên chấm code.">
          <Input
            placeholder="Ví dụ: 42 / [1, 2, 3] / Hello World"
            value={q.expectedOutput || ''}
            onChange={(event) => update({ expectedOutput: event.target.value })}
          />
        </Field>
      </div>
      <Field label="Code khởi tạo (starter code)" hint="Học viên sẽ thấy đoạn code này trong khung terminal khi làm bài.">
        <CodeEditor
          value={q.starterCode}
          onChange={(code) => update({ starterCode: code })}
          language={q.language}
          minHeight={150}
          filename={`starter.${q.language === 'python' ? 'py' : q.language === 'javascript' ? 'js' : q.language === 'cpp' ? 'cpp' : q.language}`}
        />
      </Field>
    </div>
  );
}
