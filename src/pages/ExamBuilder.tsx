import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  FilePlus2,
  Folder,
  Hash,
  Play,
  Plus,
  Save,
  Shuffle,
  Trash2,
} from 'lucide-react';
import type { Exam, ExamSection, Question, QuestionType } from '../types';
import { useAppStore } from '../store';
import {
  QUESTION_TYPE_COLOR,
  QUESTION_TYPE_LABEL,
  QUESTION_TYPE_SHORT,
  createQuestion,
  fromDateTimeLocal,
  toDateTimeLocal,
  uid,
} from '../lib/utils';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  PageHead,
  Select,
  Textarea,
} from '../components/ui';
import { QuestionEditor } from '../components/QuestionEditor';
import { ExamFormatEditor, SectionsEditor } from '../components/SectionsEditor';
import { MAX_EXAM_QUESTIONS } from '../lib/shuffle';
import { Field as UiField, Toggle } from '../components/ui';

const ADD_TYPES: QuestionType[] = ['mcq', 'listening', 'truefalse', 'short', 'fillblank', 'essay', 'speaking', 'coding'];

function questionSummary(question: Question): string {
  if (question.prompt.trim()) return question.prompt.trim();
  if (question.type === 'speaking' && question.topic.trim()) return question.topic.trim();
  return QUESTION_TYPE_LABEL[question.type];
}

export function ExamBuilder({ examId }: { examId: string }) {
  const storedExam = useAppStore((state) => state.exams.find((exam) => exam.id === examId));
  const examFolders = useAppStore((state) => state.examFolders) || [];
  const settings = useAppStore((state) => state.settings);
  const saveExam = useAppStore((state) => state.saveExam);
  const navigate = useAppStore((state) => state.navigate);
  const toast = useAppStore((state) => state.toast);

  const [draft, setDraft] = useState<Exam | null>(() => storedExam || null);
  const [selectedId, setSelectedId] = useState<string | null>(storedExam?.questions[0]?.id || null);
  const [tagsInput, setTagsInput] = useState(storedExam?.tags.join(', ') || '');
  const [dirty, setDirty] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Question | null>(null);

  useEffect(() => {
    const found = useAppStore.getState().exams.find((exam) => exam.id === examId);
    if (found) {
      setDraft(found);
      setSelectedId(found.questions[0]?.id || null);
      setTagsInput(found.tags.join(', '));
      setDirty(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examId]);

  useEffect(() => {
    if (!dirty || !draft) return;
    const timer = window.setTimeout(() => {
      saveExam(draft);
      setDirty(false);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [draft, dirty, saveExam]);

  const selectedIndex = useMemo(
    () => (draft ? draft.questions.findIndex((question) => question.id === selectedId) : -1),
    [draft, selectedId]
  );
  const selectedQuestion = selectedIndex >= 0 && draft ? draft.questions[selectedIndex] : null;

  if (!draft) {
    return (
      <EmptyState
        icon={<FilePlus2 />}
        title="Không tìm thấy đề thi"
        description="Đề thi này có thể đã bị xóa hoặc không còn tồn tại."
        action={
          <Button variant="primary" icon={<ArrowLeft />} onClick={() => navigate('exams')}>
            Về danh sách đề
          </Button>
        }
      />
    );
  }

  const patchExam = (patch: Partial<Exam>) => {
    setDraft((current) => (current ? { ...current, ...patch } : current));
    setDirty(true);
  };

  const updateQuestion = (next: Question) => {
    setDraft((current) =>
      current ? { ...current, questions: current.questions.map((item) => (item.id === next.id ? next : item)) } : current
    );
    setDirty(true);
  };

  const addQuestion = (type: QuestionType) => {
    if (draft.questions.length >= MAX_EXAM_QUESTIONS) {
      toast(`Đề thi tối đa ${MAX_EXAM_QUESTIONS} câu hỏi. Hãy xóa bớt câu trước khi thêm.`, 'info');
      return;
    }
    const newQuestion = createQuestion(type, settings.grading.defaultPoints[type] || 1);
    setDraft((current) => {
      if (!current) return current;
      const insertAt = selectedIndex >= 0 ? selectedIndex + 1 : current.questions.length;
      const questions = [...current.questions];
      questions.splice(insertAt, 0, newQuestion);
      // Nếu câu đang chọn thuộc một phần, thêm câu mới vào cùng phần đó.
      const currentSection = (current.sections || []).find((section) =>
        selectedId ? section.questionIds.includes(selectedId) : false
      );
      const sections = currentSection
        ? (current.sections || []).map((section) =>
            section.id === currentSection.id
              ? { ...section, questionIds: [...section.questionIds, newQuestion.id] }
              : section
          )
        : current.sections;
      return { ...current, questions, sections };
    });
    setSelectedId(newQuestion.id);
    setDirty(true);
  };

  const duplicateQuestion = (question: Question) => {
    if (draft.questions.length >= MAX_EXAM_QUESTIONS) {
      toast(`Đề thi tối đa ${MAX_EXAM_QUESTIONS} câu hỏi. Hãy xóa bớt câu trước khi nhân bản.`, 'info');
      return;
    }
    const copy: Question = {
      ...question,
      id: uid('q'),
      statements:
        'statements' in question
          ? question.statements.map((statement) => ({ ...statement, id: uid('st') }))
          : undefined,
    } as Question;
    setDraft((current) => {
      if (!current) return current;
      const index = current.questions.findIndex((item) => item.id === question.id);
      const questions = [...current.questions];
      questions.splice(index + 1, 0, copy);
      const sections = (current.sections || []).map((section) =>
        section.questionIds.includes(question.id)
          ? { ...section, questionIds: [...section.questionIds, copy.id] }
          : section
      );
      return { ...current, questions, sections };
    });
    setSelectedId(copy.id);
    setDirty(true);
  };

  const moveQuestion = (id: string, direction: -1 | 1) => {
    setDraft((current) => {
      if (!current) return current;
      const index = current.questions.findIndex((item) => item.id === id);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= current.questions.length) return current;
      const questions = [...current.questions];
      [questions[index], questions[nextIndex]] = [questions[nextIndex], questions[index]];
      return { ...current, questions };
    });
    setDirty(true);
  };

  const deleteQuestion = (id: string) => {
    setDraft((current) => {
      if (!current) return current;
      const index = current.questions.findIndex((item) => item.id === id);
      const questions = current.questions.filter((item) => item.id !== id);
      const nextSelected = questions[Math.min(index, questions.length - 1)]?.id || null;
      setSelectedId(nextSelected);
      const sections = (current.sections || []).map((section) => ({
        ...section,
        questionIds: section.questionIds.filter((qid) => qid !== id),
      }));
      return { ...current, questions, sections };
    });
    setDirty(true);
    setDeleteTarget(null);
  };

  const validate = (exam: Exam): { message: string; questionId?: string } | null => {
    if (!exam.title.trim()) return { message: 'Hãy nhập tiêu đề đề thi.' };
    if (!exam.questions.length) return { message: 'Đề thi cần có ít nhất một câu hỏi.' };
    if (exam.questions.length > MAX_EXAM_QUESTIONS) {
      return { message: `Đề thi tối đa ${MAX_EXAM_QUESTIONS} câu hỏi. Hãy xóa bớt ${exam.questions.length - MAX_EXAM_QUESTIONS} câu.` };
    }
    if (exam.questionLimit !== undefined && exam.questionLimit !== null) {
      const limit = Number(exam.questionLimit);
      if (!Number.isFinite(limit) || limit < 1 || limit > MAX_EXAM_QUESTIONS) {
        return { message: `Giới hạn số câu mỗi lượt phải từ 1 đến ${MAX_EXAM_QUESTIONS}.` };
      }
    }
    if (exam.timeMode === 'deadline' && !exam.deadline) {
      return { message: 'Hãy chọn thời gian kết thúc làm bài.' };
    }
    if (exam.timeMode === 'deadline' && exam.deadline && new Date(exam.deadline).getTime() <= Date.now()) {
      return { message: 'Thời gian kết thúc phải ở tương lai.' };
    }
    for (let index = 0; index < exam.questions.length; index += 1) {
      const q = exam.questions[index];
      if (!q.prompt.trim()) return { message: `Câu ${index + 1} chưa có nội dung câu hỏi.`, questionId: q.id };
      if ((q.type === 'mcq' || q.type === 'listening') && q.options.filter((option) => option.trim()).length < 2) {
        return { message: `Câu ${index + 1} cần ít nhất 2 phương án có nội dung.`, questionId: q.id };
      }
      if (q.type === 'listening') {
        const ownAudio = (q.media || []).some((item) => item.kind === 'audio' && (item.url || item.data));
        const sectionAudio = (exam.sections || []).some(
          (section) =>
            section.questionIds.includes(q.id) &&
            section.listening?.audio &&
            (section.listening.audio.url || section.listening.audio.data)
        );
        if (!ownAudio && !sectionAudio) {
          return { message: `Câu ${index + 1} là câu nghe hiểu nhưng chưa có audio. Hãy thêm audio cho câu hoặc cho phần nghe chứa câu này.`, questionId: q.id };
        }
      }
      if (q.type === 'truefalse' && (!q.statements.length || q.statements.some((statement) => !statement.text.trim()))) {
        return { message: `Câu ${index + 1} có ý Đúng/Sai đang trống.`, questionId: q.id };
      }
      if (q.type === 'short' && !q.acceptedAnswers.some((answer) => answer.trim())) {
        return { message: `Câu ${index + 1} chưa có đáp án được chấp nhận.`, questionId: q.id };
      }
      if (q.type === 'fillblank') {
        if (!q.blanks.length || q.blanks.some((blank) => !blank.accepted.some((answer) => answer.trim()))) {
          return { message: `Câu ${index + 1} (điền chỗ trống) chưa có đáp án cho mỗi chỗ trống.`, questionId: q.id };
        }
        const nums = Array.from(q.prompt.matchAll(/\[\[(\d+)\]\]/g)).map((m) => Number(m[1]));
        if (!nums.length) {
          return { message: `Câu ${index + 1} cần ít nhất một chỗ trống [[1]] trong nội dung câu hỏi.`, questionId: q.id };
        }
      }
      if (q.points <= 0) return { message: `Câu ${index + 1} cần có điểm lớn hơn 0.`, questionId: q.id };
    }
    for (const section of exam.sections || []) {
      if (!section.questionIds.length) {
        return { message: `Phần "${section.title || 'chưa đặt tên'}" chưa có câu hỏi nào. Hãy gán câu hỏi hoặc xóa phần.` };
      }
      const listening = section.listening;
      const hasAudio = Boolean(listening?.audio && (listening.audio.url || listening.audio.data));
      const wantsListening = Boolean(listening && (listening.audio || listening.introTitle || listening.introContent || (listening.instructions || '').trim()));
      if (wantsListening && !hasAudio) {
        return { message: `Phần "${section.title || 'chưa đặt tên'}" là phần nghe nhưng chưa có audio.` };
      }
      if (section.kind === 'listening' && !hasAudio) {
        return { message: `Phần "${section.title || 'chưa đặt tên'}" là phần Listening nhưng chưa có audio. Hãy thêm audio hoặc đổi loại phần thi.` };
      }
      if (section.kind === 'reading' && !section.passage?.trim()) {
        return { message: `Phần "${section.title || 'chưa đặt tên'}" là phần Reading nhưng chưa có bài đọc. Hãy nhập bài đọc hoặc đổi loại phần thi.` };
      }
    }
    return null;
  };

  const saveDraft = (showToast = true) => {
    saveExam(draft);
    setDirty(false);
    if (showToast) toast('Đã lưu đề thi.', 'success');
  };

  const saveAndRun = () => {
    const problem = validate(draft);
    if (problem) {
      if (problem.questionId) setSelectedId(problem.questionId);
      toast(problem.message, 'error');
      return;
    }
    saveExam(draft);
    setDirty(false);
    navigate({ name: 'exam-runner', examId: draft.id });
  };

  const totalPoints = draft.questions.reduce((sum, question) => sum + question.points, 0);
  const typeCounts = draft.questions.reduce<Record<string, number>>((acc, question) => {
    acc[question.type] = (acc[question.type] || 0) + 1;
    return acc;
  }, {});

  return (
    <div>
      <PageHead
        eyebrow="Trình tạo đề"
        title={draft.title || 'Đề thi mới'}
        description="Soạn câu hỏi, thêm học liệu, câu chào speaking, audio bài nghe và tùy chỉnh thang điểm."
        actions={
          <>
            <Button variant="ghost" icon={<ArrowLeft />} onClick={() => navigate('exams')}>
              Danh sách đề
            </Button>
            <Button variant="secondary" icon={<Save />} onClick={() => saveDraft(true)}>
              Lưu đề {dirty ? '•' : ''}
            </Button>
            <Button variant="primary" icon={<Play />} onClick={saveAndRun}>
              Lưu & làm bài
            </Button>
          </>
        }
      />

      <div className="card card-pad stack" style={{ marginBottom: 20 }}>
        <div className="between wrap">
          <div className="row wrap">
            <Badge tone="violet">{draft.questions.length}/{MAX_EXAM_QUESTIONS} câu hỏi</Badge>
            {draft.questionLimit ? (
              <Badge tone="amber">
                Mỗi lượt {Math.min(MAX_EXAM_QUESTIONS, Math.floor(draft.questionLimit))} câu ngẫu nhiên
              </Badge>
            ) : null}
            <Badge tone="cyan">{totalPoints} điểm</Badge>
            {draft.timeMode === 'deadline' && draft.deadline ? (
              <Badge tone="amber">Kết thúc cố định</Badge>
            ) : (
              <Badge tone="slate">{draft.durationMinutes} phút</Badge>
            )}
            {!dirty && (
              <span className="tiny muted row" style={{ gap: 4 }}>
                <CheckCircle2 size={13} /> Đã lưu tự động
              </span>
            )}
          </div>
          <div className="row wrap" style={{ gap: 5 }}>
            {(Object.keys(typeCounts) as QuestionType[]).map((type) => (
              <Badge key={type} tone={QUESTION_TYPE_COLOR[type]}>
                {QUESTION_TYPE_SHORT[type]} ×{typeCounts[type]}
              </Badge>
            ))}
          </div>
        </div>

        <div className="grid grid-2" style={{ gap: 14 }}>
          <Field label="Tiêu đề đề thi" required>
            <Input
              placeholder="Ví dụ: Đề kiểm tra 15 phút Hóa học 11"
              value={draft.title}
              onChange={(event) => patchExam({ title: event.target.value })}
            />
          </Field>
          <Field label="Môn học / chủ đề">
            <Input
              placeholder="Toán, Vật lý, Tiếng Anh, Tin học..."
              value={draft.subject}
              onChange={(event) => patchExam({ subject: event.target.value })}
            />
          </Field>
        </div>

        <Field label="Mô tả / hướng dẫn làm bài" hint="Hiển thị cho học viên trước khi bắt đầu làm bài.">
          <Textarea
            rows={2}
            placeholder="Nhập hướng dẫn, phạm vi kiến thức hoặc ghi chú cho đề thi..."
            value={draft.description}
            onChange={(event) => patchExam({ description: event.target.value })}
          />
        </Field>

        <div className="grid grid-4" style={{ gap: 14 }}>
          <Field label="Ngôn ngữ">
            <Select value={draft.language} onChange={(event) => patchExam({ language: event.target.value as Exam['language'] })}>
              <option value="vi">Tiếng Việt</option>
              <option value="en">Tiếng Anh</option>
              <option value="other">Khác</option>
            </Select>
          </Field>
          <Field label="Chế độ thời gian">
            <Select value={draft.timeMode} onChange={(event) => patchExam({ timeMode: event.target.value as Exam['timeMode'] })}>
              <option value="duration">Đếm ngược theo thời lượng</option>
              <option value="deadline">Kết thúc vào giờ cố định</option>
            </Select>
          </Field>
          {draft.timeMode === 'deadline' ? (
            <Field label="Thời gian kết thúc" hint="Hết giờ hệ thống tự nộp bài.">
              <Input
                type="datetime-local"
                value={toDateTimeLocal(draft.deadline)}
                onChange={(event) => patchExam({ deadline: fromDateTimeLocal(event.target.value) })}
              />
            </Field>
          ) : (
            <Field label="Thời gian làm bài (phút)">
              <Input
                type="number"
                min={1}
                max={600}
                value={draft.durationMinutes}
                onChange={(event) => patchExam({ durationMinutes: Math.min(600, Math.max(1, Number(event.target.value) || 1)) })}
              />
            </Field>
          )}
          <Field label="Thư mục đề thi">
            <Select
              value={draft.folderId || ''}
              onChange={(event) => patchExam({ folderId: event.target.value || undefined })}
            >
              <option value="">Chưa phân loại</option>
              {examFolders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folder.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Mã đề thi" hint="Để trống = tự động tạo mã cho mỗi lượt làm bài.">
            <Input
              placeholder="Tự động (ví dụ: 101)"
              value={draft.examCode || ''}
              onChange={(event) => patchExam({ examCode: event.target.value })}
            />
          </Field>
          <Field label="Thẻ (phân tách bằng dấu phẩy)">
            <Input
              placeholder="AI, ôn thi, học kì 1..."
              value={tagsInput}
              onChange={(event) => {
                setTagsInput(event.target.value);
                patchExam({
                  tags: event.target.value
                    .split(',')
                    .map((tag) => tag.trim())
                    .filter(Boolean),
                });
              }}
            />
          </Field>
        </div>
      </div>

      <div className="card card-pad stack" style={{ marginBottom: 20, gap: 12 }}>
        <div>
          <div className="eyebrow"><Shuffle size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />Xáo trộn &amp; chọn câu ngẫu nhiên</div>
          <div className="row wrap" style={{ gap: 18, marginTop: 8 }}>
            <Toggle
              checked={draft.shuffleQuestions !== false}
              onChange={(shuffleQuestions) => patchExam({ shuffleQuestions })}
              label="Xáo trộn thứ tự câu hỏi"
            />
            <Toggle
              checked={draft.shuffleOptions !== false}
              onChange={(shuffleOptions) => patchExam({ shuffleOptions })}
              label="Xáo trộn phương án trả lời (A, B, C, D)"
            />
          </div>
          <div className="grid grid-2" style={{ gap: 14, marginTop: 12 }}>
            <Field
              label={`Giới hạn số câu hỏi mỗi lượt (tối đa ${MAX_EXAM_QUESTIONS})`}
              hint="Khi đề có nhiều câu hơn giới hạn, mỗi lượt làm bài sẽ chọn ngẫu nhiên đúng số câu này, câu khác nhau mỗi lần nhưng phân bổ giữa các phần thi giữ nguyên. Để trống = làm toàn bộ đề."
            >
              <Input
                type="number"
                min={1}
                max={MAX_EXAM_QUESTIONS}
                placeholder={`Không giới hạn (tối đa ${MAX_EXAM_QUESTIONS})`}
                value={draft.questionLimit ?? ''}
                onChange={(event) => {
                  const raw = event.target.value.trim();
                  if (!raw) {
                    patchExam({ questionLimit: undefined });
                    return;
                  }
                  const next = Math.min(MAX_EXAM_QUESTIONS, Math.max(1, Math.floor(Number(raw) || 1)));
                  patchExam({ questionLimit: next });
                }}
              />
            </Field>
            <div className="pill-note" style={{ alignSelf: 'end' }}>
              <Shuffle size={14} />
              <span>
                {draft.questionLimit && draft.questionLimit < draft.questions.length
                  ? `Mỗi lượt thi sẽ lấy ngẫu nhiên ${draft.questionLimit} trong tổng ${draft.questions.length} câu; các câu trong từng phần được xáo trộn và chọn khác nhau mỗi lần.`
                  : draft.questionLimit && draft.questions.length <= draft.questionLimit
                    ? `Đề hiện có ${draft.questions.length} câu, chưa vượt giới hạn ${draft.questionLimit} nên lượt thi sẽ làm toàn bộ ${draft.questions.length} câu.`
                    : `Để trống để làm toàn bộ đề. Đề tối đa ${MAX_EXAM_QUESTIONS} câu hỏi.`}
              </span>
            </div>
          </div>
          <div className="hint" style={{ marginTop: 8 }}>
            Khi bật, mỗi lượt làm bài sẽ có thứ tự câu hỏi và phương án ngẫu nhiên (đáp án đúng vẫn được giữ chính xác). Câu trong cùng một phần thi được xáo trộn trong phạm vi phần để giữ bài đọc và audio đi kèm. Chế độ “Đề ngẫu nhiên” trong thư mục luôn xáo trộn cả câu hỏi và phương án.
          </div>
        </div>
        <div className="row wrap" style={{ gap: 14 }}>
          <Badge tone="violet" icon={<Folder />}>{examFolders.find((folder) => folder.id === draft.folderId)?.name || 'Chưa phân loại'}</Badge>
          <Badge tone="emerald" icon={<Hash />}>Mã đề: {draft.examCode?.trim() || 'Tự động'}</Badge>
        </div>
      </div>

      <div className="card card-pad stack" style={{ marginBottom: 20, gap: 16 }}>
        <div>
          <div className="eyebrow">Quy trình trước khi thi</div>
          <div className="between wrap" style={{ marginTop: 6 }}>
            <Toggle
              checked={Boolean(draft.preExam?.enabled)}
              onChange={(enabled) =>
                patchExam({
                  preExam: {
                    enabled,
                    requireName: draft.preExam?.requireName ?? true,
                    requireId: draft.preExam?.requireId ?? false,
                    requireSbd: draft.preExam?.requireSbd ?? false,
                    requireExamCode: draft.preExam?.requireExamCode ?? false,
                    requireCode: draft.preExam?.requireCode ?? false,
                    code: draft.preExam?.code || '',
                    instructions: draft.preExam?.instructions || '',
                  },
                })
              }
              label={draft.preExam?.enabled ? 'Bật kiểm tra trước khi thi' : 'Tắt kiểm tra trước khi thi'}
            />
          </div>
          <div className="hint" style={{ marginTop: 4 }}>
            Khi bật, trước khi vào phòng thi học viên phải nhập tên, ID người làm bài, số báo danh, mã đề và/hoặc mã xác thực. Tên thí sinh, mã đề, SBD/ID sẽ được ghi vào tệp bài làm sau khi nộp.
          </div>
        </div>
        {draft.preExam?.enabled && (
          <div className="stack-sm">
            <div className="row wrap" style={{ gap: 18 }}>
              <Toggle
                checked={draft.preExam.requireName !== false}
                onChange={(requireName) => patchExam({ preExam: { ...draft.preExam!, enabled: true, requireName } })}
                label="Yêu cầu nhập tên người làm bài"
              />
              <Toggle
                checked={Boolean(draft.preExam.requireId)}
                onChange={(requireId) => patchExam({ preExam: { ...draft.preExam!, enabled: true, requireId } })}
                label="Yêu cầu ID người làm bài"
              />
              <Toggle
                checked={Boolean(draft.preExam.requireSbd)}
                onChange={(requireSbd) => patchExam({ preExam: { ...draft.preExam!, enabled: true, requireSbd } })}
                label="Yêu cầu số báo danh (SBD)"
              />
              <Toggle
                checked={Boolean(draft.preExam.requireExamCode)}
                onChange={(requireExamCode) => patchExam({ preExam: { ...draft.preExam!, enabled: true, requireExamCode } })}
                label="Yêu cầu mã đề"
              />
              <Toggle
                checked={Boolean(draft.preExam.requireCode)}
                onChange={(requireCode) => patchExam({ preExam: { ...draft.preExam!, enabled: true, requireCode } })}
                label="Yêu cầu mã xác thực"
              />
            </div>
            <div className="grid grid-2" style={{ gap: 14 }}>
              {draft.preExam.requireCode && (
                <UiField label="Mã xác thực" hint="Học viên phải nhập đúng mã này mới vào được phòng thi.">
                  <Input
                    value={draft.preExam.code || ''}
                    placeholder="Ví dụ: EX2026"
                    onChange={(event) => patchExam({ preExam: { ...draft.preExam!, enabled: true, code: event.target.value } })}
                  />
                </UiField>
              )}
              <UiField label="Hướng dẫn trước khi thi">
                <Input
                  value={draft.preExam.instructions || ''}
                  placeholder="Ví dụ: Nhập họ tên đầy đủ và mã dự thi được phát trên bảng."
                  onChange={(event) => patchExam({ preExam: { ...draft.preExam!, enabled: true, instructions: event.target.value } })}
                />
              </UiField>
            </div>
          </div>
        )}
      </div>

      <div className="card card-pad stack" style={{ marginBottom: 20, gap: 16 }}>
        <ExamFormatEditor exam={draft} onChange={patchExam} />
        <div className="divider" />
        <SectionsEditor exam={draft} onChange={patchExam} />
      </div>

      <div className="builder-layout">
        <aside className="builder-side">
          <div className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: 'calc(100vh - var(--topbar-h) - 36px)' }}>
            <div className="between">
              <div>
                <div className="eyebrow">Danh sách câu</div>
                <h3 style={{ fontSize: 16, marginTop: 2 }}>{draft.questions.length}/{MAX_EXAM_QUESTIONS} câu hỏi</h3>
              </div>
              <Badge tone="cyan">{totalPoints} đ</Badge>
            </div>

            <div className="builder-qlist">
              {draft.questions.map((question, index) => (
                <button
                  key={question.id}
                  type="button"
                  className={`builder-qitem ${selectedId === question.id ? 'active' : ''}`}
                  onClick={() => setSelectedId(question.id)}
                >
                  <span className="builder-qnum">{index + 1}</span>
                  <span className="grow" style={{ minWidth: 0 }}>
                    <span className="line-clamp-1" style={{ display: 'block', fontWeight: 600, color: 'inherit' }}>
                      {questionSummary(question)}
                    </span>
                    <span className="tiny muted">{QUESTION_TYPE_SHORT[question.type]} · {question.points} điểm</span>
                  </span>
                </button>
              ))}
              {draft.questions.length === 0 && <div className="hint">Chưa có câu hỏi. Hãy thêm câu hỏi đầu tiên.</div>}
            </div>

            <div className="divider" />
            <div>
              <div className="label" style={{ marginBottom: 7 }}>Thêm câu hỏi</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                {ADD_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ justifyContent: 'flex-start', padding: '6px 8px', fontSize: 11.5 }}
                    onClick={() => addQuestion(type)}
                    title={QUESTION_TYPE_LABEL[type]}
                  >
                    <Plus /> {QUESTION_TYPE_SHORT[type]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </aside>

        <section className="grow" style={{ minWidth: 0 }}>
          {selectedQuestion ? (
            <div className="stack">
              <QuestionEditor
                key={selectedQuestion.id}
                question={selectedQuestion}
                index={selectedIndex}
                total={draft.questions.length}
                settings={settings}
                onChange={updateQuestion}
                onDelete={() => {
                  if (draft.questions.length <= 1) {
                    toast('Đề thi cần ít nhất một câu hỏi. Hãy thêm câu mới trước khi xóa câu cuối.', 'info');
                    return;
                  }
                  setDeleteTarget(selectedQuestion);
                }}
                onDuplicate={() => duplicateQuestion(selectedQuestion)}
                onMoveUp={() => moveQuestion(selectedQuestion.id, -1)}
                onMoveDown={() => moveQuestion(selectedQuestion.id, 1)}
              />
              <div className="card card-pad" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div className="small muted">Thêm câu hỏi tiếp theo vào sau câu hiện tại:</div>
                <div className="row wrap" style={{ gap: 6 }}>
                  {ADD_TYPES.map((type) => (
                    <Button key={type} size="sm" variant="ghost" icon={<Plus />} onClick={() => addQuestion(type)}>
                      {QUESTION_TYPE_SHORT[type]}
                    </Button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <EmptyState
              icon={<FilePlus2 />}
              title="Chọn hoặc thêm câu hỏi"
              description="Chọn một câu hỏi ở danh sách bên trái để chỉnh sửa, hoặc thêm dạng câu hỏi mới."
              action={
                <Button variant="primary" icon={<Plus />} onClick={() => addQuestion('mcq')}>
                  Thêm câu trắc nghiệm
                </Button>
              }
            />
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xóa câu hỏi?"
        message="Câu hỏi này sẽ bị xóa khỏi đề. Bạn vẫn có thể hoàn tác bằng cách không lưu, nhưng đề được lưu tự động nên hãy kiểm tra kỹ."
        confirmLabel="Xóa câu hỏi"
        tone="danger"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteQuestion(deleteTarget.id);
        }}
      />
    </div>
  );
}
