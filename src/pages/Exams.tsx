import { useMemo, useRef, useState } from 'react';
import {
  Award,
  CalendarClock,
  Clock,
  Copy,
  FileJson,
  FilePlus2,
  FileText,
  Folder,
  FolderPlus,
  Hash,
  HelpCircle,
  Pencil,
  Play,
  Plus,
  Search,
  Shuffle,
  Sparkles,
  Timer,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import type { Exam, ExamFolder, ExamGenerationOptions, ExamLanguage, ExamSourceAnalysis, QuestionType } from '../types';
import { useActiveProvider, useAppStore } from '../store';
import {
  QUESTION_TYPE_COLOR,
  QUESTION_TYPE_LABEL,
  QUESTION_TYPE_SHORT,
  cn,
  createEmptyExam,
  createQuestion,
  formatDate,
  formatDateTime,
  languageLabel,
  uid,
} from '../lib/utils';
import { extractTextFromFile, isTextLike } from '../lib/files';
import { analyzeExamSource, generateExamFromText, normalizeGeneratedExam } from '../lib/ai';
import { AiNote } from '../components/Vocab';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  IconButton,
  Input,
  Modal,
  PageHead,
  Select,
  Tabs,
  Textarea,
} from '../components/ui';

const ALL_TYPES: QuestionType[] = ['mcq', 'truefalse', 'short', 'fillblank', 'essay', 'speaking', 'coding', 'listening'];
const AI_TYPES: QuestionType[] = ['mcq', 'truefalse', 'short', 'fillblank', 'essay', 'speaking', 'coding', 'listening'];

function sampleExam(): Exam {
  const now = new Date().toISOString();
  const q = (type: QuestionType, points: number, patch: Record<string, unknown>) =>
    ({ ...createQuestion(type, points), ...patch }) as Exam['questions'][number];
  return {
    id: uid('exam'),
    title: 'Đề mẫu khám phá Exam With Me',
    subject: 'Tổng hợp · Toán · Lý · Hóa · Anh · Tin',
    description:
      'Đề mẫu gồm đủ dạng câu hỏi: trắc nghiệm có LaTeX, đúng/sai, trả lời ngắn, tự luận yêu cầu vẽ hình, speaking tiếng Anh và lập trình. Bạn có thể sửa lại tùy ý.',
    language: 'vi',
    durationMinutes: 30,
    timeMode: 'duration',
    deadline: undefined,
    tags: ['Mẫu'],
    createdAt: now,
    updatedAt: now,
    questions: [
      q('mcq', 1, {
        prompt: 'Giải phương trình $x^2 - 5x + 6 = 0$.',
        options: ['$x = 1$ hoặc $x = 6$', '$x = 2$ hoặc $x = 3$', '$x = -2$ hoặc $x = -3$', 'Vô nghiệm'],
        correctIndex: 1,
        explanation: 'Ta có $x^2 - 5x + 6 = (x-2)(x-3) = 0$, nên $x = 2$ hoặc $x = 3$.',
      }),
      q('truefalse', 1.5, {
        prompt: 'Xét các phát biểu sau về dao động điều hòa của con lắc:',
        statements: [
          { id: uid('st'), text: 'Gia tốc luôn hướng về vị trí cân bằng.', correct: true },
          { id: uid('st'), text: 'Vận tốc và gia tốc luôn cùng pha với nhau.', correct: false },
          { id: uid('st'), text: 'Chu kì con lắc đơn phụ thuộc vào biên độ dao động khi biên độ nhỏ.', correct: false },
        ],
        explanation: 'Gia tốc có dạng $a = -\\omega^2 x$ nên luôn hướng về vị trí cân bằng. Vận tốc sớm pha $\\pi/2$ so với gia tốc. Chu kì con lắc đơn $T = 2\\pi\\sqrt{l/g}$ không phụ thuộc biên độ nhỏ.',
      }),
      q('short', 1, {
        prompt: 'Cho 2,3 gam Na phản ứng hoàn toàn với nước dư. Thể tích khí $H_2$ thu được ở điều kiện tiêu chuẩn là bao nhiêu lít? (Nhập số, ví dụ 1,12)',
        acceptedAnswers: ['1,12', '1.12'],
        explanation: '$n_{Na} = 2,3/23 = 0,1$ mol. Phương trình: $2Na + 2H_2O \\rightarrow 2NaOH + H_2$. Suy ra $n_{H_2} = 0,05$ mol, $V = 0,05 \\times 22,4 = 1,12$ lít.',
      }),
      q('essay', 4, {
        prompt:
          'Viết một đoạn văn ngắn (tối thiểu 80 từ) trình bày suy nghĩ của em về tầm quan trọng của việc tự học. Vẽ một sơ đồ tư duy đơn giản minh họa các ý chính và gửi ảnh chụp hoặc tải ảnh lên.',
        sampleAnswer: 'Mở bài: tự học là chìa khóa... Thân bài: 3 lợi ích (chủ động, ghi nhớ sâu, thích ứng nhanh)... Kết bài: liên hệ bản thân.',
        minWords: 80,
        requireImage: true,
      }),
      q('speaking', 6, {
        prompt: 'Describe a place you would like to visit in the future.',
        topic: 'Describe a place you would like to visit in the future.',
        cuePoints: [
          'Where the place is',
          'How you would get there',
          'What you would do there',
          'Why you want to visit it',
        ],
        prepSeconds: 20,
        speakSeconds: 90,
        followUps: ['Why do you want to visit this place?', 'Would you prefer to travel alone or with friends? Why?'],
        greetingId: 'greet_warm',
        sampleAnswer: 'I would love to visit Kyoto, Japan...',
      }),
      q('coding', 4, {
        prompt:
          'Viết hàm Python `sum_even(nums)` nhận vào một danh sách số nguyên và trả về tổng các số chẵn trong danh sách. Ví dụ: `sum_even([1, 2, 3, 4])` trả về `6`.',
        language: 'python',
        starterCode: 'def sum_even(nums):\n    # Viết code của bạn ở đây\n    pass\n\n\nif __name__ == "__main__":\n    print(sum_even([1, 2, 3, 4]))\n',
        expectedOutput: 'sum_even([1, 2, 3, 4]) == 6',
        explanation: 'Duyệt từng phần tử, nếu `n % 2 == 0` thì cộng vào tổng. Có thể viết một dòng với `sum(n for n in nums if n % 2 == 0)`.',
      }),
    ],
  };
}

export function Exams() {
  const exams = useAppStore((state) => state.exams);
  const attempts = useAppStore((state) => state.attempts);
  const settings = useAppStore((state) => state.settings);
  const activeProvider = useActiveProvider();
  const saveExam = useAppStore((state) => state.saveExam);
  const deleteExam = useAppStore((state) => state.deleteExam);
  const duplicateExam = useAppStore((state) => state.duplicateExam);
  const examFolders = useAppStore((state) => state.examFolders) || [];
  const addFolder = useAppStore((state) => state.addFolder);
  const deleteFolder = useAppStore((state) => state.deleteFolder);
  const navigate = useAppStore((state) => state.navigate);
  const toast = useAppStore((state) => state.toast);

  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Exam | null>(null);
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [folderFilter, setFolderFilter] = useState('all');
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [folderDeleteTarget, setFolderDeleteTarget] = useState<ExamFolder | null>(null);

  /* AI generator state */
  const [sourceText, setSourceText] = useState('');
  const [fileName, setFileName] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [genTitle, setGenTitle] = useState('');
  const [genSubject, setGenSubject] = useState('');
  const [genLanguage, setGenLanguage] = useState<ExamLanguage>('vi');
  const [genCount, setGenCount] = useState(8);
  const [genDuration, setGenDuration] = useState(45);
  const [genDifficulty, setGenDifficulty] = useState<ExamGenerationOptions['difficulty']>('mixed');
  const [genTypes, setGenTypes] = useState<QuestionType[]>(['mcq', 'short', 'truefalse']);
  const [genTypeCounts, setGenTypeCounts] = useState<Partial<Record<QuestionType, number>>>({});
  const [genAutoDetect, setGenAutoDetect] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<ExamSourceAnalysis | null>(null);
  const [genInstructions, setGenInstructions] = useState('');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');
  const sourceFileRef = useRef<HTMLInputElement>(null);
  const jsonFileRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return [...exams]
      .filter((exam) => {
        if (tab === 'ai' && !exam.tags?.includes('AI')) return false;
        if (tab === 'manual' && exam.tags?.includes('AI')) return false;
        if (folderFilter === 'none' && exam.folderId) return false;
        if (folderFilter !== 'all' && folderFilter !== 'none' && exam.folderId !== folderFilter) return false;
        if (!query) return true;
        return (
          exam.title.toLowerCase().includes(query) ||
          exam.subject.toLowerCase().includes(query) ||
          exam.tags.some((tag) => tag.toLowerCase().includes(query))
        );
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [exams, search, tab, folderFilter]);

  const createFolder = () => {
    const name = folderName.trim();
    if (!name) {
      toast('Hãy nhập tên thư mục.', 'info');
      return;
    }
    const folder = addFolder(name);
    setFolderModalOpen(false);
    setFolderName('');
    setFolderFilter(folder.id);
    toast(`Đã tạo thư mục "${folder.name}".`, 'success');
  };

  /* Làm đề ngẫu nhiên: chọn đề bất kỳ trong thư mục (hoặc tất cả), tự xáo trộn và cấp mã đề riêng. */
  const startRandomExam = () => {
    const folderId = folderFilter === 'all' || folderFilter === 'none' ? undefined : folderFilter;
    const pool = exams.filter((exam) => {
      if (folderFilter === 'none' && exam.folderId) return false;
      if (folderId && exam.folderId !== folderId) return false;
      if (exam.timeMode === 'deadline' && exam.deadline && new Date(exam.deadline).getTime() <= Date.now()) return false;
      return true;
    });
    if (!pool.length) {
      toast('Chưa có đề phù hợp để làm ngẫu nhiên trong mục này.', 'info');
      return;
    }
    const pick = pool[Math.floor(Math.random() * pool.length)];
    navigate({ name: 'exam-runner', examId: pick.id, random: true });
    toast(`Đề ngẫu nhiên: "${pick.title}". Đề sẽ được xáo trộn và cấp mã đề tự động.`, 'info');
  };

  const openNewManual = () => {
    const exam = createEmptyExam('vi');
    saveExam(exam);
    navigate({ name: 'exam-builder', examId: exam.id });
  };

  const loadSample = () => {
    const exam = sampleExam();
    saveExam(exam);
    toast('Đã thêm đề mẫu. Bấm "Làm bài" để trải nghiệm!', 'success');
  };

  const handleSourceFile = async (file: File | undefined) => {
    if (!file) return;
    setGenError('');
    setExtracting(true);
    try {
      if (!isTextLike(file.name, file.type) && !['pdf', 'docx'].includes(file.name.split('.').pop()?.toLowerCase() || '')) {
        throw new Error('Chỉ hỗ trợ PDF, DOCX, TXT, MD, CSV, JSON, HTML.');
      }
      const text = await extractTextFromFile(file);
      setSourceText(text);
      setFileName(file.name);
      if (!genTitle.trim()) setGenTitle(file.name.replace(/\.[^.]+$/, ''));
      toast(`Đã trích xuất ${text.length.toLocaleString('vi-VN')} ký tự từ "${file.name}".`, 'success');
    } catch (error) {
      const message = String((error as Error).message || error);
      setGenError(message);
      toast(message, 'error');
    } finally {
      setExtracting(false);
      if (sourceFileRef.current) sourceFileRef.current.value = '';
    }
  };

  const toggleGenType = (type: QuestionType) => {
    setGenTypes((current) => (current.includes(type) ? current.filter((item) => item !== type) : [...current, type]));
  };

  const setTypeCount = (type: QuestionType, value: number) => {
    setGenTypeCounts((current) => ({ ...current, [type]: Math.max(0, Math.min(100, value)) }));
  };

  const applyAnalysis = (detected: ExamSourceAnalysis) => {
    setAnalysis(detected);
    if (detected.title) setGenTitle(detected.title);
    if (detected.subject) setGenSubject(detected.subject);
    setGenLanguage(detected.language);
    setGenDifficulty(detected.difficulty);
    setGenDuration(detected.durationMinutes);
    const entries = Object.entries(detected.typeCounts).filter(([, count]) => Number(count) > 0) as Array<[QuestionType, number]>;
    if (entries.length) {
      setGenTypes(entries.map(([type]) => type));
      setGenTypeCounts(Object.fromEntries(entries) as Partial<Record<QuestionType, number>>);
      setGenCount(Math.min(100, entries.reduce((sum, [, count]) => sum + count, 0)));
    } else {
      setGenCount(Math.min(100, detected.questionCount));
    }
  };

  const runAnalyze = async (silent = false): Promise<ExamSourceAnalysis | null> => {
    if (!activeProvider) {
      if (!silent) setGenError('Bạn chưa cấu hình nhà cung cấp AI. Hãy vào Cài đặt → Nhà cung cấp AI để thêm API key.');
      return null;
    }
    if (sourceText.trim().length < 30) {
      if (!silent) setGenError('Nội dung nguồn quá ngắn. Hãy dán văn bản hoặc tải tệp PDF/DOCX/TXT có nội dung rõ ràng.');
      return null;
    }
    setAnalyzing(true);
    setGenError('');
    try {
      const detected = await analyzeExamSource(activeProvider, sourceText, {
        title: genTitle.trim() || undefined,
        subject: genSubject.trim() || undefined,
        language: genLanguage,
        questionCount: genCount || undefined,
        typeCounts: genTypeCounts,
      });
      applyAnalysis(detected);
      if (!silent) toast(`AI đã nhận diện: ${detected.examType} · ${detected.questionCount} câu · ${detected.durationMinutes} phút.`, 'success');
      return detected;
    } catch (error) {
      const message = String((error as Error).message || error);
      if (!silent) setGenError(message);
      return null;
    } finally {
      setAnalyzing(false);
    }
  };

  const runGenerate = async () => {
    setGenError('');
    if (!activeProvider) {
      setGenError('Bạn chưa cấu hình nhà cung cấp AI. Hãy vào Cài đặt → Nhà cung cấp AI để thêm API key.');
      return;
    }
    if (sourceText.trim().length < 30) {
      setGenError('Nội dung nguồn quá ngắn. Hãy dán văn bản hoặc tải tệp PDF/DOCX/TXT có nội dung rõ ràng.');
      return;
    }
    setGenerating(true);
    try {
      let detected = analysis;
      // Tự động nhận diện dạng đề & phân tích nội dung nguồn trước khi soạn đề.
      if (genAutoDetect) {
        setAnalyzing(true);
        try {
          detected = await analyzeExamSource(activeProvider, sourceText, {
            title: genTitle.trim() || undefined,
            subject: genSubject.trim() || undefined,
            language: genLanguage,
            questionCount: genCount || undefined,
            typeCounts: genTypeCounts,
          });
          applyAnalysis(detected);
        } catch {
          detected = analysis;
        } finally {
          setAnalyzing(false);
        }
      }
      const detectedCounts = detected?.typeCounts || {};
      const useCounts = genAutoDetect ? detectedCounts : genTypeCounts;
      const countEntries = Object.entries(useCounts).filter(([, count]) => Number(count) > 0) as Array<[QuestionType, number]>;
      const typeCounts = countEntries.length ? (Object.fromEntries(countEntries) as Partial<Record<QuestionType, number>>) : undefined;
      const types = typeCounts ? countEntries.map(([type]) => type) : genTypes;
      if (!types.length) {
        setGenError('Hãy chọn ít nhất một dạng câu hỏi.');
        return;
      }
      const totalCount = typeCounts ? countEntries.reduce((sum, [, count]) => sum + count, 0) : Math.min(100, Math.max(1, genCount || 8));
      const exam = await generateExamFromText(activeProvider, sourceText, {
        title: genTitle.trim() || detected?.title || undefined,
        subject: genSubject.trim() || detected?.subject || undefined,
        language: detected?.language || genLanguage,
        questionCount: totalCount,
        durationMinutes: Math.min(600, Math.max(1, genDuration || detected?.durationMinutes || 45)),
        types,
        difficulty: detected?.difficulty || genDifficulty,
        instructions: genInstructions.trim() || undefined,
        autoDetect: genAutoDetect,
        typeCounts,
      });
      saveExam(exam);
      toast(`AI đã tạo ${exam.questions.length} câu hỏi. Bạn có thể chỉnh sửa trước khi làm bài.`, 'success');
      setGeneratorOpen(false);
      setSourceText('');
      setFileName('');
      setGenInstructions('');
      setAnalysis(null);
      setGenTypeCounts({});
      navigate({ name: 'exam-builder', examId: exam.id });
    } catch (error) {
      const message = String((error as Error).message || error);
      setGenError(message);
    } finally {
      setGenerating(false);
    }
  };

  const handleImportJson = async (file: File | undefined) => {
    if (!file) return;
    try {
      const raw = JSON.parse(await file.text());
      const examData = raw?.exam || raw;
      if (!examData || !Array.isArray(examData.questions)) {
        throw new Error('Tệp JSON không chứa trường "questions" hợp lệ.');
      }
      const language: ExamLanguage = examData.language === 'en' ? 'en' : examData.language === 'vi' ? 'vi' : 'other';
      const imported = normalizeGeneratedExam(examData, {
        title: examData.title,
        subject: examData.subject,
        language,
        questionCount: examData.questions.length,
        durationMinutes: Number(examData.durationMinutes) || 45,
        types: [],
        difficulty: 'mixed',
      });
      imported.id = uid('exam');
      imported.tags = Array.isArray(examData.tags) ? examData.tags : ['Nhập JSON'];
      imported.createdAt = new Date().toISOString();
      imported.updatedAt = new Date().toISOString();
      if (examData.timeMode === 'deadline' && examData.deadline) {
        imported.timeMode = 'deadline';
        imported.deadline = examData.deadline;
      }
      // Giữ lại cấu trúc phần thi, định dạng và quy trình trước khi thi nếu tệp JSON có.
      if (Array.isArray(examData.sections)) {
        // normalizeGeneratedExam tạo ID câu mới, nên ánh xạ lại ID câu trong phần thi theo thứ tự.
        const idMap = new Map<string, string>();
        (examData.questions || []).forEach((rawQuestion: any, index: number) => {
          if (rawQuestion?.id && imported.questions[index]) idMap.set(String(rawQuestion.id), imported.questions[index].id);
        });
        imported.sections = examData.sections.map((section: any) => ({
          ...section,
          questionIds: Array.isArray(section?.questionIds)
            ? section.questionIds.map((id: string) => idMap.get(String(id)) || String(id))
            : [],
        }));
      }
      if (examData.format && typeof examData.format === 'object') imported.format = examData.format;
      if (examData.preExam && typeof examData.preExam === 'object') imported.preExam = examData.preExam;
      if (examData.access && typeof examData.access === 'object') imported.access = examData.access;
      saveExam(imported);
      toast(`Đã nhập đề "${imported.title}" với ${imported.questions.length} câu.`, 'success');
      navigate({ name: 'exam-builder', examId: imported.id });
    } catch (error) {
      toast(`Không nhập được JSON: ${String((error as Error).message || error)}`, 'error');
    } finally {
      if (jsonFileRef.current) jsonFileRef.current.value = '';
    }
  };

  return (
    <div>
      <PageHead
        eyebrow="Phòng luyện thi"
        title="Đề thi của bạn"
        description="Tạo đề thủ công, sinh đề từ tài liệu bằng AI hoặc dùng đề mẫu để khám phá mọi dạng câu hỏi."
        actions={
          <>
            <Button variant="ghost" icon={<FileJson />} onClick={() => jsonFileRef.current?.click()}>
              Nhập JSON
            </Button>
            <Button variant="secondary" icon={<Wand2 />} onClick={loadSample}>
              Dùng đề mẫu
            </Button>
            <Button variant="secondary" icon={<Sparkles />} onClick={() => setGeneratorOpen(true)}>
              Tạo đề bằng AI
            </Button>
            <Button variant="primary" icon={<Plus />} onClick={openNewManual}>
              Tạo đề thủ công
            </Button>
          </>
        }
      />
      <input
        ref={jsonFileRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(event) => void handleImportJson(event.target.files?.[0])}
      />

      <div className="folder-bar">
        <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
          <span className="folder-bar-label"><Folder size={14} /> Thư mục đề thi</span>
          <button
            type="button"
            className={cn('folder-chip', folderFilter === 'all' && 'active')}
            onClick={() => setFolderFilter('all')}
          >
            Tất cả ({exams.length})
          </button>
          <button
            type="button"
            className={cn('folder-chip', folderFilter === 'none' && 'active')}
            onClick={() => setFolderFilter('none')}
          >
            Chưa phân loại ({exams.filter((exam) => !exam.folderId).length})
          </button>
          {examFolders.map((folder) => (
            <span key={folder.id} className={cn('folder-chip-wrap', folderFilter === folder.id && 'active')}>
              <button
                type="button"
                className={cn('folder-chip', folderFilter === folder.id && 'active')}
                onClick={() => setFolderFilter(folder.id)}
              >
                <Folder size={13} /> {folder.name} ({exams.filter((exam) => exam.folderId === folder.id).length})
              </button>
              <button
                type="button"
                className="folder-chip-del"
                title="Xóa thư mục"
                aria-label={`Xóa thư mục ${folder.name}`}
                onClick={() => setFolderDeleteTarget(folder)}
              >
                <Trash2 size={12} />
              </button>
            </span>
          ))}
          <Button
            size="sm"
            variant="secondary"
            icon={<FolderPlus />}
            onClick={() => {
              setFolderName('');
              setFolderModalOpen(true);
            }}
          >
            Thư mục mới
          </Button>
        </div>
      </div>

      <div className="between wrap" style={{ marginBottom: 18, gap: 12 }}>
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'all', label: `Tất cả (${exams.length})` },
            { id: 'ai', label: 'AI tạo' },
            { id: 'manual', label: 'Tự soạn' },
          ]}
        />
        <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
          <Button variant="secondary" icon={<Shuffle />} onClick={startRandomExam}>
            Đề ngẫu nhiên
          </Button>
          <div className="input-icon" style={{ width: 'min(300px, 100%)' }}>
            <Search />
            <Input placeholder="Tìm theo tên, môn, thẻ..." value={search} onChange={(event) => setSearch(event.target.value)} />
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<FileText />}
          title={exams.length === 0 ? 'Chưa có đề thi nào' : 'Không tìm thấy đề phù hợp'}
          description={
            exams.length === 0
              ? 'Bắt đầu bằng cách tạo đề thủ công, tải lên PDF/DOCX/TXT để AI soạn đề, hoặc dùng đề mẫu có sẵn.'
              : 'Hãy thử từ khóa khác hoặc chuyển sang thẻ "Tất cả".'
          }
          action={
            exams.length === 0 ? (
              <div className="row wrap" style={{ justifyContent: 'center' }}>
                <Button variant="primary" icon={<Sparkles />} onClick={() => setGeneratorOpen(true)}>
                  Tạo đề bằng AI
                </Button>
                <Button variant="secondary" icon={<FilePlus2 />} onClick={openNewManual}>
                  Tạo thủ công
                </Button>
                <Button variant="ghost" icon={<Wand2 />} onClick={loadSample}>
                  Dùng đề mẫu
                </Button>
              </div>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-auto">
          {filtered.map((exam) => {
            const totalPoints = exam.questions.reduce((sum, q) => sum + q.points, 0);
            const examAttempts = attempts.filter((attempt) => attempt.examId === exam.id);
            const types = Array.from(new Set(exam.questions.map((q) => q.type)));
            const expired = exam.timeMode === 'deadline' && exam.deadline && new Date(exam.deadline).getTime() < Date.now();
            return (
              <article key={exam.id} className="card card-hover exam-card">
                <div className="between" style={{ alignItems: 'flex-start' }}>
                  <div className="row wrap" style={{ gap: 6 }}>
                    <Badge tone="violet">{exam.subject || 'Tổng hợp'}</Badge>
                    <Badge tone="slate">{languageLabel(exam.language)}</Badge>
                    {exam.folderId && examFolders.some((folder) => folder.id === exam.folderId) && (
                      <Badge tone="cyan" icon={<Folder />}>{examFolders.find((folder) => folder.id === exam.folderId)?.name}</Badge>
                    )}
                    {exam.tags?.map((tag) => (
                      <Badge key={tag} tone={tag === 'AI' ? 'cyan' : tag === 'Mẫu' ? 'amber' : 'slate'}>
                        {tag}
                      </Badge>
                    ))}
                  </div>
                  <div className="row" style={{ gap: 4 }}>
                    <IconButton label="Nhân bản đề" onClick={() => {
                      const copy = duplicateExam(exam.id);
                      if (copy) toast(`Đã nhân bản "${exam.title}".`, 'success');
                    }} style={{ width: 32, height: 32 }}>
                      <Copy size={15} />
                    </IconButton>
                    <IconButton label="Xóa đề" onClick={() => setDeleteTarget(exam)} style={{ width: 32, height: 32 }}>
                      <Trash2 size={15} />
                    </IconButton>
                  </div>
                </div>

                <div>
                  <h3 className="exam-card-title line-clamp-2">{exam.title}</h3>
                  {exam.description && <p className="small muted line-clamp-2" style={{ marginTop: 6 }}>{exam.description}</p>}
                </div>

                <div className="exam-meta">
                  <span><HelpCircle /> {exam.questions.length} câu</span>
                  <span><Award /> {totalPoints} điểm</span>
                  {exam.timeMode === 'deadline' && exam.deadline ? (
                    <span><CalendarClock /> Hạn {formatDateTime(exam.deadline)}</span>
                  ) : (
                    <span><Clock /> {exam.durationMinutes} phút</span>
                  )}
                  {examAttempts.length > 0 && <span><Timer /> Đã làm {examAttempts.length} lần</span>}
                </div>

                <div className="row wrap" style={{ gap: 5 }}>
                  {types.map((type) => (
                    <Badge key={type} tone={QUESTION_TYPE_COLOR[type]}>
                      {QUESTION_TYPE_SHORT[type]}
                    </Badge>
                  ))}
                  <Badge tone="emerald" icon={<Hash />}>Mã đề {exam.examCode?.trim() || 'tự động'}</Badge>
                  {expired && <Badge tone="rose">Đã hết hạn</Badge>}
                </div>

                <Select
                  value={exam.folderId || ''}
                  onChange={(event) => saveExam({ ...exam, folderId: event.target.value || undefined })}
                  title="Chuyển đề vào thư mục"
                  style={{ fontSize: 12, padding: '5px 8px' }}
                >
                  <option value="">Chưa phân loại</option>
                  {examFolders.map((folder) => (
                    <option key={folder.id} value={folder.id}>
                      Thư mục: {folder.name}
                    </option>
                  ))}
                </Select>

                <div className="exam-card-foot">
                  <span className="tiny muted">Cập nhật {formatDate(exam.updatedAt)}</span>
                  <div className="row" style={{ gap: 6 }}>
                    <Button size="sm" variant="secondary" icon={<Pencil />} onClick={() => navigate({ name: 'exam-builder', examId: exam.id })}>
                      Sửa
                    </Button>
                    <Button size="sm" variant="primary" icon={<Play />} onClick={() => navigate({ name: 'exam-runner', examId: exam.id })}>
                      Làm bài
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xóa đề thi?"
        message={
          <>
            Bạn có chắc muốn xóa <strong>{deleteTarget?.title}</strong>? Các bài làm đã nộp vẫn được giữ trong lịch sử.
          </>
        }
        confirmLabel="Xóa đề"
        tone="danger"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteExam(deleteTarget.id);
            toast(`Đã xóa đề "${deleteTarget.title}".`, 'success');
          }
          setDeleteTarget(null);
        }}
      />

      <Modal
        open={generatorOpen}
        onClose={() => {
          if (!generating) setGeneratorOpen(false);
        }}
        title="Tạo đề bằng AI"
        subtitle="Dán văn bản hoặc tải lên PDF, DOCX, TXT... AI sẽ soạn đề bám sát nội dung nguồn."
        size="xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setGeneratorOpen(false)} disabled={generating}>
              Hủy
            </Button>
            <Button variant="primary" icon={<Sparkles />} onClick={() => void runGenerate()} disabled={generating || extracting || analyzing}>
              {generating || analyzing ? (
                <>
                  <span className="spinner" /> {analyzing && !generating ? 'AI đang phân tích đề...' : 'AI đang soạn đề...'}
                </>
              ) : (
                'Tạo đề với AI'
              )}
            </Button>
          </>
        }
      >
        <div className="stack">
          {!activeProvider && (
            <div className="pill-note warning">
              <Sparkles />
              <span>
                Bạn chưa có nhà cung cấp AI. Hãy thêm API key trong <strong>Cài đặt → Nhà cung cấp AI</strong> để dùng tính năng này.
                <button
                  type="button"
                  onClick={() => {
                    setGeneratorOpen(false);
                    navigate('settings');
                  }}
                  style={{ border: 'none', background: 'transparent', color: 'var(--accent-2)', fontWeight: 600, padding: '0 4px' }}
                >
                  Mở cài đặt AI →
                </button>
              </span>
            </div>
          )}

          {genError && (
            <div className="pill-note danger">
              <HelpCircle />
              <span>{genError}</span>
            </div>
          )}

          <div className="grid ai-gen-grid">
            <div className="stack">
              <div className="between wrap">
                <span className="label">1. Nguồn nội dung</span>
                <div className="row wrap">
                  <Button size="sm" variant="secondary" icon={<Sparkles />} onClick={() => void runAnalyze()} disabled={analyzing || extracting || generating}>
                    {analyzing ? 'Đang phân tích...' : 'Tự động phân tích đề'}
                  </Button>
                  <input
                    ref={sourceFileRef}
                    type="file"
                    accept=".pdf,.docx,.txt,.md,.markdown,.csv,.json,.html,.htm"
                    hidden
                    onChange={(event) => void handleSourceFile(event.target.files?.[0])}
                  />
                  <Button size="sm" variant="secondary" icon={<Upload />} onClick={() => sourceFileRef.current?.click()} disabled={extracting}>
                    {extracting ? 'Đang đọc tệp...' : 'Tải tệp PDF / DOCX / TXT'}
                  </Button>
                </div>
              </div>
              {fileName && (
                <div className="pill-note success">
                  <FileText />
                  <span>Đã nạp <strong>{fileName}</strong>. Bạn có thể chỉnh sửa lại nội dung bên dưới trước khi tạo đề.</span>
                </div>
              )}
              {analysis && (
                <div className="pill-note success" style={{ alignItems: 'flex-start' }}>
                  <Sparkles size={15} style={{ flex: '0 0 auto', marginTop: 2 }} />
                  <span>
                    <strong>AI đã nhận diện:</strong> {analysis.examType} · {analysis.subject} · {analysis.questionCount} câu · {analysis.durationMinutes} phút · độ khó {analysis.difficulty}.{analysis.summary ? ` ${analysis.summary}` : ''}
                    {analysis.notes.length > 0 && (
                      <span style={{ display: 'block', marginTop: 4 }}>Lưu ý: {analysis.notes.join(' · ')}</span>
                    )}
                  </span>
                </div>
              )}
              <Field label="Hoặc dán văn bản trực tiếp" hint="Nội dung càng đầy đủ, đề tạo ra càng sát chương trình. Hỗ trợ công thức LaTeX trong văn bản.">
                <Textarea
                  rows={14}
                  placeholder="Dán nội dung bài giảng, đoạn văn, ghi chú, đề cương... vào đây."
                  value={sourceText}
                  onChange={(event) => setSourceText(event.target.value)}
                />
              </Field>
              <div className="tiny muted">
                {sourceText.trim().length.toLocaleString('vi-VN')} ký tự · AI sẽ tạo{' '}
                {Object.values(genTypeCounts).some((count) => Number(count) > 0)
                  ? `${Object.values(genTypeCounts).reduce((sum, count) => sum + (Number(count) || 0), 0)} câu theo phân bổ bên phải`
                  : `${genCount} câu hỏi`}
              </div>
            </div>

            <div className="stack">
              <span className="label">2. Tùy chỉnh đề</span>
              <div className="grid grid-2" style={{ gap: 12 }}>
                <Field label="Tiêu đề đề thi">
                  <Input placeholder="Để trống để AI tự đặt" value={genTitle} onChange={(event) => setGenTitle(event.target.value)} />
                </Field>
                <Field label="Môn học">
                  <Input placeholder="Toán, Vật lý, Tiếng Anh..." value={genSubject} onChange={(event) => setGenSubject(event.target.value)} />
                </Field>
                <Field label="Ngôn ngữ">
                  <Select value={genLanguage} onChange={(event) => setGenLanguage(event.target.value as ExamLanguage)}>
                    <option value="vi">Tiếng Việt</option>
                    <option value="en">Tiếng Anh</option>
                    <option value="other">Khác</option>
                  </Select>
                </Field>
                <Field label="Độ khó">
                  <Select value={genDifficulty} onChange={(event) => setGenDifficulty(event.target.value as ExamGenerationOptions['difficulty'])}>
                    <option value="easy">Dễ</option>
                    <option value="medium">Trung bình</option>
                    <option value="hard">Khó</option>
                    <option value="mixed">Kết hợp nhiều mức độ</option>
                  </Select>
                </Field>
                <Field label="Số câu hỏi" hint="Tối đa 100 câu.">
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    value={genCount}
                    onChange={(event) => setGenCount(Math.min(100, Math.max(1, Number(event.target.value) || 1)))}
                  />
                </Field>
                <Field label="Thời gian làm bài (phút)">
                  <Input
                    type="number"
                    min={1}
                    max={600}
                    value={genDuration}
                    onChange={(event) => setGenDuration(Math.min(600, Math.max(1, Number(event.target.value) || 1)))}
                  />
                </Field>
              </div>

              <div className="pill-note">
                <Sparkles size={14} />
                <span>
                  <strong>Tự động nhận diện dạng đề &amp; phân tích:</strong> bật để AI tự đọc nguồn, nhận diện dạng đề, môn, ngôn ngữ, độ khó và phân bổ số câu cho từng dạng câu hỏi.
                </span>
              </div>
              <div className="field">
                <span className="label">Dạng câu hỏi &amp; số câu từng dạng</span>
                <div className="vocab-saved-list" style={{ gap: 6 }}>
                  {AI_TYPES.map((type) => {
                    const active = genTypes.includes(type);
                    return (
                      <div key={type} className="row" style={{ gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => toggleGenType(type)}
                          className={`badge badge-${active ? QUESTION_TYPE_COLOR[type] : 'slate'}`}
                          style={{
                            cursor: 'pointer',
                            padding: '7px 11px',
                            fontSize: 12,
                            opacity: active ? 1 : 0.72,
                            flex: '1 1 auto',
                            justifyContent: 'flex-start',
                            textAlign: 'left',
                          }}
                        >
                          {active ? '✓ ' : '+ '}
                          {QUESTION_TYPE_LABEL[type]}
                        </button>
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          value={genTypeCounts[type] ?? ''}
                          placeholder="—"
                          onChange={(event) => setTypeCount(type, Number(event.target.value) || 0)}
                          title="Số câu cho dạng này (để trống để AI tự chọn)"
                          style={{ width: 66, padding: '5px 8px', textAlign: 'center' }}
                        />
                      </div>
                    );
                  })}
                </div>
                <span className="hint">
                  Nhập số câu cho từng dạng nếu muốn, hoặc bấm “Tự động phân tích đề” để AI tự nhận diện và điền sẵn. Câu nghe hiểu sẽ có nội dung + phương án; bạn thêm file audio sau trong trình tạo đề.
                </span>
              </div>
              <label className="row" style={{ gap: 8, cursor: 'pointer' }}>
                <input type="checkbox" checked={genAutoDetect} onChange={(event) => setGenAutoDetect(event.target.checked)} />
                <span className="small">Tự động nhận diện dạng đề, câu hỏi và phân tích trước khi tạo</span>
              </label>

              <Field label="Yêu cầu thêm cho AI" hint="Ví dụ: ưu tiên câu vận dụng cao, có giải thích chi tiết, dùng ví dụ thực tế...">
                <Textarea
                  rows={4}
                  placeholder="Mô tả yêu cầu riêng (không bắt buộc)..."
                  value={genInstructions}
                  onChange={(event) => setGenInstructions(event.target.value)}
                />
              </Field>

              <div className="pill-note">
                <Sparkles />
                <span>
                  AI sẽ trả về đề gồm đáp án, giải thích và gợi ý chấm. Sau khi tạo, bạn có thể sửa từng câu, thêm ảnh, audio, video hoặc đổi thang điểm.
                </span>
              </div>
              <AiNote />
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        open={folderModalOpen}
        onClose={() => setFolderModalOpen(false)}
        title="Thư mục đề thi mới"
        subtitle="Gom các đề theo môn, chương hoặc kỳ thi. Trong mỗi thư mục có thể bấm “Đề ngẫu nhiên” để làm đề bất kỳ, tự xáo trộn và cấp mã đề tự động."
        footer={
          <>
            <Button variant="ghost" onClick={() => setFolderModalOpen(false)}>
              Hủy
            </Button>
            <Button variant="primary" icon={<FolderPlus />} onClick={createFolder}>
              Tạo thư mục
            </Button>
          </>
        }
      >
        <Field label="Tên thư mục" required>
          <Input
            value={folderName}
            onChange={(event) => setFolderName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') createFolder();
            }}
            placeholder="Ví dụ: Ôn thi học kì 1 · Môn Toán"
            autoFocus
          />
        </Field>
      </Modal>

      <ConfirmDialog
        open={Boolean(folderDeleteTarget)}
        title="Xóa thư mục?"
        message={
          <>
            Bạn có chắc muốn xóa thư mục <strong>{folderDeleteTarget?.name}</strong>? Các đề bên trong sẽ được chuyển về{' '}
            <strong>Chưa phân loại</strong> và không bị xóa.
          </>
        }
        confirmLabel="Xóa thư mục"
        tone="danger"
        onCancel={() => setFolderDeleteTarget(null)}
        onConfirm={() => {
          if (folderDeleteTarget) {
            deleteFolder(folderDeleteTarget.id);
            if (folderFilter === folderDeleteTarget.id) setFolderFilter('all');
            toast(`Đã xóa thư mục "${folderDeleteTarget.name}".`, 'success');
          }
          setFolderDeleteTarget(null);
        }}
      />
    </div>
  );
}
