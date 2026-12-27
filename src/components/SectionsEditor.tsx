import { ArrowDown, ArrowUp, BookOpen, Headphones, Plus, Trash2 } from 'lucide-react';
import type { Exam, ExamSection, EssayPaper, ListeningConfig, PaperKind, SectionKind, TextStyle } from '../types';
import { PAPER_LABELS, QUESTION_TYPE_SHORT, uid } from '../lib/utils';
import { Badge, Button, Field, IconButton, Input, Select, Textarea, Toggle } from './ui';
import { MediaManager } from './MediaManager';
import { TextStyleEditor } from './TextStyleEditor';

const PAPER_KINDS: PaperKind[] = ['a4', 'lined', 'grid', 'exam', 'note'];

const SECTION_KINDS: Array<{ id: SectionKind; label: string }> = [
  { id: 'general', label: 'Tổng hợp' },
  { id: 'reading', label: 'Reading — Bài đọc (chia đôi màn hình)' },
  { id: 'listening', label: 'Listening — Bài nghe (audio xuyên suốt)' },
  { id: 'writing', label: 'Writing — Viết luận' },
  { id: 'speaking', label: 'Speaking — Nói' },
];

function newSection(index: number): ExamSection {
  return {
    id: uid('sec'),
    kind: 'general',
    title: `Phần ${index + 1}`,
    description: '',
    format: {},
    passage: '',
    passageFormat: {},
    listening: {
      audio: undefined,
      introTitle: '',
      introContent: '',
      instructions: 'Nghe kỹ audio. Bạn có thể chuyển sang câu khác trong lúc audio đang phát.',
      titleStyle: { bold: true, fontSize: 22 },
      contentStyle: {},
      instructionStyle: { italic: true },
      maxPlays: 2,
      initialVolume: 0.8,
      allowSeek: false,
    },
    essayPaper: { kind: 'lined', background: '#ffffff', fontFamily: "'Times New Roman', serif", fontSize: 18, textColor: '#1a2233' },
    questionIds: [],
  };
}

export function SectionsEditor({ exam, onChange }: { exam: Exam; onChange: (patch: Partial<Exam>) => void }) {
  const sections = exam.sections || [];

  const setSections = (next: ExamSection[]) => onChange({ sections: next });

  const addSection = () => {
    setSections([...sections, newSection(sections.length)]);
  };

  const patchSection = (id: string, patch: Partial<ExamSection>) => {
    setSections(sections.map((section) => (section.id === id ? { ...section, ...patch } : section)));
  };

  const removeSection = (id: string) => setSections(sections.filter((section) => section.id !== id));

  const moveSection = (id: string, dir: -1 | 1) => {
    const index = sections.findIndex((section) => section.id === id);
    const next = index + dir;
    if (index < 0 || next < 0 || next >= sections.length) return;
    const copy = [...sections];
    [copy[index], copy[next]] = [copy[next], copy[index]];
    setSections(copy);
  };

  const toggleQuestion = (section: ExamSection, questionId: string) => {
    const selected = section.questionIds.includes(questionId);
    // Mỗi câu chỉ thuộc một phần.
    const cleaned = sections.map((item) =>
      item.id === section.id
        ? { ...item, questionIds: selected ? item.questionIds.filter((id) => id !== questionId) : [...item.questionIds, questionId] }
        : { ...item, questionIds: item.questionIds.filter((id) => id !== questionId) }
    );
    setSections(cleaned);
  };

  const patchListening = (section: ExamSection, patch: Partial<ListeningConfig>) => {
    patchSection(section.id, { listening: { ...(section.listening || {}), ...patch } });
  };

  const patchPaper = (section: ExamSection, patch: Partial<EssayPaper>) => {
    const current: EssayPaper = section.essayPaper || { kind: 'lined', background: '#ffffff' };
    patchSection(section.id, { essayPaper: { ...current, ...patch } });
  };

  return (
    <div className="stack">
      <div className="between wrap">
        <div>
          <div className="label">Phần thi & câu riêng lẻ</div>
          <div className="hint">
            Tạo phần thi (Nghe, Đọc, Viết...) để nhóm câu hỏi, đặt tiêu đề, hướng dẫn và định dạng chữ. Câu không thuộc phần nào là câu riêng lẻ.
          </div>
        </div>
        <Button size="sm" variant="secondary" icon={<Plus />} onClick={addSection}>
          Thêm phần thi
        </Button>
      </div>

      {sections.length === 0 && (
        <div className="pill-note">
          <span>Chưa có phần thi nào. Bạn có thể thêm phần Nghe hiểu (audio xuyên suốt), phần Đọc hiểu (chia đôi màn hình) hoặc phần Viết.</span>
        </div>
      )}

      {sections.map((section, sectionIndex) => {
        const listening = section.listening || {};
        const listeningEnabled = Boolean(
          section.listening && (listening.audio || listening.introTitle || listening.introContent || (listening.instructions || '').trim())
        );
        const hasAudio = Boolean(listening.audio && (listening.audio.url || listening.audio.data));
        const kind: SectionKind =
          section.kind || (hasAudio ? 'listening' : section.passage?.trim() ? 'reading' : 'general');
        const isListeningKind = kind === 'listening';
        const isReadingKind = kind === 'reading';
        const paper = section.essayPaper || { kind: 'lined' as PaperKind, background: '#ffffff', fontFamily: "'Times New Roman', serif", fontSize: 18, textColor: '#1a2233' };
        const changeKind = (next: SectionKind) => {
          if (next === 'listening') {
            patchSection(section.id, { kind: next, passage: '', passageFormat: {} });
          } else if (next === 'reading') {
            patchSection(section.id, { kind: next, listening: undefined });
          } else {
            patchSection(section.id, { kind: next });
          }
        };

        return (
          <div key={section.id} className="section-editor-card">
            <div className="between wrap" style={{ marginBottom: 10 }}>
              <div className="row wrap" style={{ gap: 6 }}>
                <Badge tone="violet">Phần {sectionIndex + 1}</Badge>
                <Badge tone={isListeningKind ? 'emerald' : isReadingKind ? 'cyan' : 'slate'}>
                  {isListeningKind ? 'Listening' : isReadingKind ? 'Reading' : SECTION_KINDS.find((item) => item.id === kind)?.label || 'Tổng hợp'}
                </Badge>
                <span className="tiny muted">{section.questionIds.length} câu</span>
                {!isListeningKind && section.passage?.trim() && <Badge tone="cyan" icon={<BookOpen />}>Bài đọc</Badge>}
                {!isReadingKind && hasAudio && <Badge tone="emerald" icon={<Headphones />}>Bài nghe</Badge>}
              </div>
              <div className="row" style={{ gap: 3 }}>
                <IconButton label="Đưa phần lên" onClick={() => moveSection(section.id, -1)} disabled={sectionIndex === 0}>
                  <ArrowUp />
                </IconButton>
                <IconButton label="Đưa phần xuống" onClick={() => moveSection(section.id, 1)} disabled={sectionIndex === sections.length - 1}>
                  <ArrowDown />
                </IconButton>
                <IconButton label="Xóa phần" onClick={() => removeSection(section.id)}>
                  <Trash2 />
                </IconButton>
              </div>
            </div>

            <div className="grid grid-3" style={{ gap: 12 }}>
              <Field label="Tên phần" hint="Ví dụ: PART 1 — Listening, Phần I. Đọc hiểu, Phần II. Viết luận">
                <Input
                  value={section.title}
                  placeholder={`Phần ${sectionIndex + 1}`}
                  onChange={(event) => patchSection(section.id, { title: event.target.value })}
                />
              </Field>
              <Field label="Loại phần thi" hint="Reading và Listening là hai phần riêng biệt: Reading có bài đọc, Listening chỉ có audio.">
                <Select value={kind} onChange={(event) => changeKind(event.target.value as SectionKind)}>
                  {SECTION_KINDS.map((item) => (
                    <option key={item.id} value={item.id}>{item.label}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Hướng dẫn / mô tả phần">
                <Input
                  placeholder="Ví dụ: Chọn đáp án đúng nhất cho mỗi câu."
                  value={section.description || ''}
                  onChange={(event) => patchSection(section.id, { description: event.target.value })}
                />
              </Field>
            </div>

            <TextStyleEditor
              label="Định dạng tiêu đề phần"
              value={section.format}
              onChange={(format) => patchSection(section.id, { format })}
              previewText={section.title || `Phần ${sectionIndex + 1}`}
              compact
            />

            <Field label="Câu hỏi thuộc phần này" hint="Bấm để chọn/bỏ chọn. Mỗi câu chỉ thuộc một phần; câu không chọn là câu riêng lẻ.">
              <div className="section-question-picker">
                {exam.questions.map((question, index) => {
                  const checked = section.questionIds.includes(question.id);
                  return (
                    <button
                      key={question.id}
                      type="button"
                      className={`pick-chip ${checked ? 'active' : ''}`}
                      onClick={() => toggleQuestion(section, question.id)}
                      title={question.prompt || QUESTION_TYPE_SHORT[question.type]}
                    >
                      <span className="pick-num">{index + 1}</span>
                      <span className="line-clamp-1">{QUESTION_TYPE_SHORT[question.type]}</span>
                    </button>
                  );
                })}
              </div>
            </Field>

            {/* Bài đọc — chỉ dành cho phần Reading/Tổng hợp, không hiển thị ở phần Listening */}
            {isListeningKind ? (
              <div className="pill-note" style={{ marginTop: 12 }}>
                <Headphones size={15} />
                <span><strong>Phần Listening:</strong> học viên chỉ nghe audio và trả lời câu hỏi. Không có bài đọc trong phần này — Reading và Listening là hai phần riêng biệt.</span>
              </div>
            ) : (
            <div className="subsection">
              <div className="row between wrap" style={{ gap: 8 }}>
                <div>
                  <div className="label row" style={{ gap: 6 }}><BookOpen size={14} /> Bài đọc (Reading passage)</div>
                  <div className="hint">Khi làm bài, bài đọc hiển thị bên trái và câu hỏi bên phải (hai cửa sổ).</div>
                </div>
              </div>
              <Textarea
                rows={5}
                placeholder="Dán hoặc nhập đoạn văn bài đọc tại đây..."
                value={section.passage || ''}
                onChange={(event) => patchSection(section.id, { passage: event.target.value })}
              />
              {section.passage?.trim() && (
                <TextStyleEditor
                  label="Định dạng bài đọc"
                  value={section.passageFormat}
                  onChange={(passageFormat) => patchSection(section.id, { passageFormat })}
                  previewText="Xem trước đoạn văn bài đọc"
                  compact
                />
              )}
            </div>

            )}

            {/* Bài nghe — chỉ dành cho phần Listening/Tổng hợp, không dùng cho phần Reading */}
            {isReadingKind ? (
              <div className="pill-note" style={{ marginTop: 12 }}>
                <BookOpen size={15} />
                <span><strong>Phần Reading:</strong> bài đọc hiển thị bên trái, câu hỏi bên phải (chia đôi màn hình). Không có audio trong phần này.</span>
              </div>
            ) : (
            <div className="subsection">
              <div className="row between wrap" style={{ gap: 8 }}>
                <div>
                  <div className="label row" style={{ gap: 6 }}><Headphones size={14} /> Bài nghe (audio xuyên suốt)</div>
                  <div className="hint">Audio dùng chung cho cả phần, tự động phát liên tục khi chuyển câu. Có màn hình hướng dẫn trước khi bắt đầu.</div>
                </div>
                <Toggle
                  checked={listeningEnabled}
                  onChange={(value) => {
                    if (value) {
                      if (!section.listening) patchSection(section.id, { listening: newSection(0).listening });
                    } else {
                      patchSection(section.id, { listening: undefined });
                    }
                  }}
                  label={listeningEnabled ? 'Đang bật bài nghe' : 'Bật bài nghe'}
                />
              </div>

              {listeningEnabled && (
                <div className="stack">
                  <MediaManager
                    media={listening.audio ? [listening.audio] : []}
                    onChange={(media) => {
                      const audio = media.find((item) => item.kind === 'audio');
                      patchListening(section, { audio });
                    }}
                    label="Audio bài nghe"
                    hint="Thêm 1 tệp audio hoặc URL. Nên dùng 1 audio chung cho cả phần nghe."
                  />
                  {!hasAudio && (
                    <div className="pill-note warning">
                      <Headphones />
                      <span>Phần nghe chưa có audio. Hãy thêm tệp audio hoặc URL.</span>
                    </div>
                  )}
                  <div className="grid grid-2" style={{ gap: 12 }}>
                    <Field label="Tiêu đề bài nghe" hint="Hiển thị lớn trên màn hình hướng dẫn trước khi bắt đầu.">
                      <Input
                        value={listening.introTitle || ''}
                        placeholder="Ví dụ: LISTENING SECTION 1"
                        onChange={(event) => patchListening(section, { introTitle: event.target.value })}
                      />
                    </Field>
                    <Field label="Số lần nghe tối đa" hint="Nhập 0 để không giới hạn. Ví dụ 1 = chỉ nghe được đúng 1 lần.">
                      <Input
                        type="number"
                        min={0}
                        max={99}
                        value={listening.maxPlays ?? 0}
                        onChange={(event) => patchListening(section, { maxPlays: Math.max(0, Math.min(99, Number(event.target.value) || 0)) })}
                      />
                    </Field>
                  </div>
                  <Field label="Nội dung / giới thiệu bài nghe">
                    <Textarea
                      rows={3}
                      placeholder="Giới thiệu chủ đề, nhân vật, tình huống trong bài nghe..."
                      value={listening.introContent || ''}
                      onChange={(event) => patchListening(section, { introContent: event.target.value })}
                    />
                  </Field>
                  <Field label="Hướng dẫn làm bài">
                    <Textarea
                      rows={2}
                      placeholder="Ví dụ: Bạn sẽ nghe mỗi bài 2 lần. Audio không dừng khi bạn chuyển câu."
                      value={listening.instructions || ''}
                      onChange={(event) => patchListening(section, { instructions: event.target.value })}
                    />
                  </Field>
                  <div className="grid grid-3" style={{ gap: 12 }}>
                    <Field label={`Âm lượng ban đầu (${Math.round((listening.initialVolume ?? 0.8) * 100)}%)`}>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={listening.initialVolume ?? 0.8}
                        onChange={(event) => patchListening(section, { initialVolume: Number(event.target.value) })}
                        style={{ width: '100%' }}
                      />
                    </Field>
                    <Field label="Tua trong bài đang phát">
                      <div style={{ paddingTop: 8 }}>
                        <Toggle
                          checked={listening.allowSeek !== false}
                          onChange={(allowSeek) => patchListening(section, { allowSeek })}
                          label={listening.allowSeek !== false ? 'Cho phép tua' : 'Không cho tua'}
                        />
                      </div>
                    </Field>
                    <div />
                  </div>
                  <div className="grid grid-3" style={{ gap: 12 }}>
                    <TextStyleEditor
                      label="Định dạng tiêu đề"
                      value={listening.titleStyle}
                      onChange={(titleStyle) => patchListening(section, { titleStyle })}
                      previewText={listening.introTitle || 'Tiêu đề bài nghe'}
                      compact
                    />
                    <TextStyleEditor
                      label="Định dạng nội dung"
                      value={listening.contentStyle}
                      onChange={(contentStyle) => patchListening(section, { contentStyle })}
                      previewText="Nội dung giới thiệu bài nghe"
                      compact
                    />
                    <TextStyleEditor
                      label="Định dạng hướng dẫn"
                      value={listening.instructionStyle}
                      onChange={(instructionStyle) => patchListening(section, { instructionStyle })}
                      previewText="Hướng dẫn làm bài"
                      compact
                    />
                  </div>
                </div>
              )}
            </div>
            )}

            {/* Giấy viết luận */}
            <div className="subsection">
              <div className="label">Giấy viết luận mặc định</div>
              <div className="hint" style={{ marginBottom: 8 }}>Học viên vẫn có thể đổi loại giấy, màu giấy trước khi viết.</div>
              <div className="grid grid-4" style={{ gap: 12 }}>
                <Field label="Loại giấy">
                  <Select value={paper.kind} onChange={(event) => patchPaper(section, { kind: event.target.value as PaperKind })}>
                    {PAPER_KINDS.map((kind) => (
                      <option key={kind} value={kind}>
                        {PAPER_LABELS[kind]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Màu giấy">
                  <input
                    type="color"
                    value={paper.background || '#ffffff'}
                    onChange={(event) => patchPaper(section, { background: event.target.value })}
                    style={{ width: '100%', height: 38, border: 'none', background: 'transparent', cursor: 'pointer' }}
                  />
                </Field>
                <Field label="Cỡ chữ mặc định">
                  <Input
                    type="number"
                    min={12}
                    max={32}
                    value={paper.fontSize || 18}
                    onChange={(event) => patchPaper(section, { fontSize: Math.max(12, Math.min(32, Number(event.target.value) || 18)) })}
                  />
                </Field>
                <Field label="Màu chữ mặc định">
                  <input
                    type="color"
                    value={paper.textColor || '#1a2233'}
                    onChange={(event) => patchPaper(section, { textColor: event.target.value })}
                    style={{ width: '100%', height: 38, border: 'none', background: 'transparent', cursor: 'pointer' }}
                  />
                </Field>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ExamFormatEditor({ exam, onChange }: { exam: Exam; onChange: (patch: Partial<Exam>) => void }) {
  return (
    <TextStyleEditor
      label="Định dạng chữ chung của đề (tiêu đề, hướng dẫn)"
      value={exam.format}
      onChange={(format: TextStyle) => onChange({ format })}
      previewText={exam.title || 'Tiêu đề đề thi'}
    />
  );
}
