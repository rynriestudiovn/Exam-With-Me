import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Headphones,
  ListChecks,
  Lock,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  Timer,
  TriangleAlert,
  Volume2,
} from 'lucide-react';
import type {
  AnswerMap,
  AnswerValue,
  Attempt,
  CodingAnswer,
  Exam,
  EssayAnswer as EssayAnswerType,
  ExamSection,
  FillBlankQuestion,
  SpeakingAnswer,
} from '../types';
import { useAppStore } from '../store';
import {
  QUESTION_TYPE_COLOR,
  QUESTION_TYPE_LABEL,
  QUESTION_TYPE_SHORT,
  cn,
  countWords,
  formatDuration,
  languageLabel,
  sectionForQuestion,
  textStyleToCss,
  uid,
} from '../lib/utils';
import {
  answerSnippet,
  countAnswered,
  gradeAttempt,
  isAnswered,
  scoreLabel,
} from '../lib/grading';
import { downloadAttemptFiles, saveAttemptAssets } from '../lib/export';
import { submitCommunityResult } from '../lib/community';
import { useAuthAccount } from '../lib/accounts';
import { useExamLock } from '../lib/examLock';
import { attemptQuestionLimit, generateExamCode, prepareExamForAttempt } from '../lib/shuffle';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  IconButton,
  Input,
  MediaView,
  Modal,
  ProgressBar,
  RichText,
  Tabs,
  Textarea,
} from '../components/ui';
import { SpeakingRecorder } from '../components/SpeakingRecorder';
import { CodeEditor } from '../components/CodeEditor';
import { EssayAnswer } from '../components/EssayAnswer';
import { FillBlankAnswer } from '../components/FillBlankAnswer';
import { SymbolPalette } from '../components/SymbolPalette';
import { CaptchaModal } from '../components/CaptchaModal';
import { DeviceCheck } from '../components/DeviceCheck';

const LETTERS = 'ABCDEF';
const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));
const EMPTY_SECTIONS: ExamSection[] = [];

interface ListeningRuntime {
  started: boolean;
  plays: number;
  ended: boolean;
}

export function ExamRunner({
  examId,
  examRoom = false,
  random = false,
}: {
  examId: string;
  examRoom?: boolean;
  random?: boolean;
}) {
  const storedExam = useAppStore((state) => state.exams.find((item) => item.id === examId));
  // Bản đề đã xáo trộn dùng cho lượt làm bài này (null = chưa bắt đầu).
  const [runExam, setRunExam] = useState<Exam | null>(null);
  const exam = runExam ?? storedExam;
  const settings = useAppStore((state) => state.settings);
  const addAttempt = useAppStore((state) => state.addAttempt);
  const navigate = useAppStore((state) => state.navigate);
  const toast = useAppStore((state) => state.toast);
  const pushNotification = useAppStore((state) => state.pushNotification);
  const account = useAuthAccount();
  /* Tài khoản khách không phải nhập CAPTCHA khi nộp bài. */
  const isGuest = Boolean(account?.guest);

  const [phase, setPhase] = useState<'intro' | 'preexam' | 'devicecheck' | 'taking'>('intro');
  const [candidate, setCandidate] = useState<{ name: string; id: string; sbd: string; examCode: string }>({ name: '', id: '', sbd: '', examCode: '' });
  const [preName, setPreName] = useState(settings.displayName || '');
  const [preId, setPreId] = useState('');
  const [preSbd, setPreSbd] = useState('');
  const autoExamCode = useMemo(
    () => storedExam?.examCode?.trim() || generateExamCode(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [storedExam?.id, storedExam?.examCode]
  );
  const [preExamCode, setPreExamCode] = useState(() => autoExamCode);
  const [preCode, setPreCode] = useState('');
  const [preError, setPreError] = useState('');
  /* Chống gian lận: đếm số lần rời cửa sổ làm bài. Lần 3 sẽ tự thoát, không lưu bài. */
  const [cheatWarning, setCheatWarning] = useState<number | null>(null);
  const violationsRef = useRef(0);
  const lastViolationRef = useRef(0);
  const needsDeviceCheck = useMemo(() => {
    if (!exam) return false;
    const hasListeningSection = (exam.sections || []).some(
      (section) => section.kind === 'listening' || Boolean(section.listening?.audio) || section.kind === 'speaking'
    );
    return hasListeningSection || exam.questions.some((q) => q.type === 'speaking' || q.type === 'listening');
  }, [exam]);

  const startedAtRef = useRef(Date.now());
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flagged, setFlagged] = useState<Set<string>>(new Set());
  const [timeLeft, setTimeLeft] = useState(0);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [showCaptcha, setShowCaptcha] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showAnsweredModal, setShowAnsweredModal] = useState(false);
  const [answeredTab, setAnsweredTab] = useState('answered');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const autoSubmittedRef = useRef(false);
  const submitRef = useRef<(reason: 'manual' | 'timeout') => void>(() => {});

  /* Listening player (audio chạy xuyên suốt các câu trong phần nghe) */
  const [listeningRuntime, setListeningRuntime] = useState<Record<string, ListeningRuntime>>({});
  const [playingSectionId, setPlayingSectionId] = useState<string | null>(null);
  const [audioPaused, setAudioPaused] = useState(true);
  const [audioProgress, setAudioProgress] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioVolume, setAudioVolume] = useState(0.8);
  const audioRef = useRef<HTMLAudioElement>(null);

  const { fullscreenLost, requestRoomFullscreen } = useExamLock(phase === 'taking');

  const sections = exam?.sections ?? EMPTY_SECTIONS;

  const expiredAtStart = Boolean(
    exam && exam.timeMode === 'deadline' && exam.deadline && new Date(exam.deadline).getTime() <= Date.now()
  );

  const totalSeconds = useMemo(() => {
    if (!exam) return 0;
    if (exam.timeMode === 'deadline' && exam.deadline) {
      return Math.max(0, Math.floor((new Date(exam.deadline).getTime() - Date.now()) / 1000));
    }
    return Math.max(0, exam.durationMinutes * 60);
  }, [exam]);

  useEffect(() => {
    if (phase !== 'intro') return;
    setTimeLeft(totalSeconds);
  }, [phase, totalSeconds]);

  const answeredCount = exam ? countAnswered(exam, answers) : 0;
  const currentQuestion = exam?.questions[currentIndex];
  const currentAnswered = exam && currentQuestion ? isAnswered(currentQuestion, answers[currentQuestion.id]) : false;
  const currentFlagged = currentQuestion ? flagged.has(currentQuestion.id) : false;
  const currentSection = exam && currentQuestion ? sectionForQuestion(exam, currentQuestion.id) : undefined;

  const hasAudioFor = (section?: ExamSection) => Boolean(section?.listening?.audio && (section.listening.audio.url || section.listening.audio.data));

  /* Reading và Listening là hai phần riêng biệt: phần Listening không bao giờ hiển thị bài đọc. */
  const isListeningSection = (section?: ExamSection) => {
    if (!section) return false;
    if (section.kind === 'listening') return true;
    if (section.kind === 'reading') return false;
    if (hasAudioFor(section)) return true;
    return section.questionIds.some((qid) => exam?.questions.find((q) => q.id === qid)?.type === 'listening');
  };
  const isReadingSection = (section?: ExamSection) => {
    if (!section) return false;
    if (section.kind === 'listening') return false;
    if (section.kind === 'reading') return true;
    return Boolean(section.passage?.trim()) && !isListeningSection(section);
  };
  const listeningPending = Boolean(
    currentSection && isListeningSection(currentSection) && hasAudioFor(currentSection) && !listeningRuntime[currentSection.id]?.started
  );

  /* Timer — chỉ chạy khi đã bắt đầu làm bài; màn hình hướng dẫn bài nghe KHÔNG dừng đồng hồ */
  useEffect(() => {
    if (!exam || expiredAtStart || phase !== 'taking') return;
    const compute = () => {
      if (exam.timeMode === 'deadline' && exam.deadline) {
        return Math.max(0, Math.floor((new Date(exam.deadline).getTime() - Date.now()) / 1000));
      }
      const elapsed = Math.floor((Date.now() - startedAtRef.current) / 1000);
      return Math.max(0, exam.durationMinutes * 60 - elapsed);
    };
    setTimeLeft(compute());
    const timer = window.setInterval(() => {
      const remaining = compute();
      setTimeLeft(remaining);
      if (remaining <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        submitRef.current('timeout');
      }
    }, 300);
    return () => window.clearInterval(timer);
  }, [exam, phase, expiredAtStart]);

  /* Phát audio khi bắt đầu / đổi bài nghe */
  const playingSection = sections.find((section) => section.id === playingSectionId);
  const playingAudio = playingSection?.listening?.audio;
  const playingSrc = playingAudio?.url || playingAudio?.data || '';

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !playingSectionId) return;
    const section = sections.find((item) => item.id === playingSectionId);
    const volume = Math.min(1, Math.max(0, section?.listening?.initialVolume ?? 0.8));
    el.volume = volume;
    setAudioVolume(volume);
    try {
      el.currentTime = 0;
    } catch {
      // ignore
    }
    setAudioProgress(0);
    const playTimer = window.setTimeout(() => {
      void el.play().catch(() => undefined);
    }, 60);
    return () => window.clearTimeout(playTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playingSectionId, playingSrc]);

  const startListening = (section: ExamSection) => {
    if (!hasAudioFor(section)) return;
    setListeningRuntime((prev) => ({
      ...prev,
      [section.id]: { started: true, plays: 1, ended: false },
    }));
    setPlayingSectionId(section.id);
  };

  const handleAudioEnded = () => {
    if (!playingSectionId) return;
    setListeningRuntime((prev) => {
      const current = prev[playingSectionId];
      if (!current) return prev;
      return { ...prev, [playingSectionId]: { ...current, ended: true } };
    });
  };

  const toggleAudio = () => {
    const el = audioRef.current;
    if (!el || !playingSectionId) return;
    const runtime = listeningRuntime[playingSectionId];
    if (runtime?.ended) return;
    if (el.paused) void el.play().catch(() => undefined);
    else el.pause();
  };

  const replayAudio = () => {
    const el = audioRef.current;
    if (!el || !playingSection || !playingSectionId) return;
    const runtime = listeningRuntime[playingSectionId];
    if (!runtime) return;
    const maxPlays = playingSection.listening?.maxPlays ?? 0;
    if (maxPlays > 0 && runtime.plays >= maxPlays) return;
    try {
      el.currentTime = 0;
    } catch {
      // ignore
    }
    setListeningRuntime((prev) => ({
      ...prev,
      [playingSectionId]: { ...runtime, plays: runtime.plays + 1, ended: false },
    }));
    void el.play().catch(() => undefined);
  };

  const seekAudio = (value: number) => {
    const el = audioRef.current;
    if (!el || !playingSectionId) return;
    const runtime = listeningRuntime[playingSectionId];
    const allowSeek = playingSection?.listening?.allowSeek !== false;
    if (!allowSeek || runtime?.ended) return;
    el.currentTime = value;
    setAudioProgress(value);
  };

  const changeVolume = (value: number) => {
    setAudioVolume(value);
    if (audioRef.current) audioRef.current.volume = value;
  };

  const setAnswer = (questionId: string, value: AnswerValue) => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  };

  const toggleFlag = () => {
    if (!currentQuestion) return;
    setFlagged((prev) => {
      const next = new Set(prev);
      if (next.has(currentQuestion.id)) next.delete(currentQuestion.id);
      else next.add(currentQuestion.id);
      return next;
    });
  };

  const goTo = (index: number) => {
    if (!exam) return;
    setCurrentIndex(Math.min(exam.questions.length - 1, Math.max(0, index)));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const beginTaking = () => {
    if (exam) {
      const prepared = prepareExamForAttempt(exam, { forceShuffle: random });
      if (prepared !== exam) setRunExam(prepared);
    }
    startedAtRef.current = Date.now();
    setPhase('taking');
    if (!window.desktop) requestRoomFullscreen();
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const leaveRoom = () => {
    if (!window.desktop && document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
    if (window.desktop?.leaveExamRoom) void window.desktop.leaveExamRoom();
    else navigate('exams');
  };

  /* Phát hiện rời cửa sổ / chuyển tab khi đang làm bài (ví dụ bấm phím Windows, Alt+Tab). */
  useEffect(() => {
    if (phase !== 'taking') return;
    const registerViolation = () => {
      if (submittingRef.current) return;
      const now = Date.now();
      // blur và visibilitychange thường xảy ra cùng lúc: chỉ tính một lần.
      if (now - lastViolationRef.current < 900) return;
      lastViolationRef.current = now;
      violationsRef.current += 1;
      const count = violationsRef.current;
      if (count >= 3) {
        violationsRef.current = 0;
        setCheatWarning(null);
        toast('Bạn đã rời khỏi phòng thi 3 lần. Bài thi bị hủy và không được lưu.', 'error');
        leaveRoom();
        return;
      }
      setCheatWarning(count);
    };
    const onBlur = () => registerViolation();
    const onVisibility = () => {
      if (document.hidden) registerViolation();
    };
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const startClick = () => {
    if (!exam) return;
    if (exam.preExam?.enabled) {
      setPreError('');
      setPhase('preexam');
      return;
    }
    if (needsDeviceCheck) {
      setPhase('devicecheck');
      return;
    }
    beginTaking();
  };

  const submitPreExam = () => {
    if (!exam) return;
    const config = exam.preExam;
    const name = preName.trim();
    const id = preId.trim();
    const sbd = preSbd.trim();
    const examCodeInput = preExamCode.trim();
    const code = preCode.trim();
    if (config?.requireName !== false && !name) {
      setPreError('Hãy nhập tên người làm bài.');
      return;
    }
    if (config?.requireId && !id) {
      setPreError('Hãy nhập ID người làm bài.');
      return;
    }
    if (config?.requireSbd && !sbd) {
      setPreError('Hãy nhập số báo danh.');
      return;
    }
    if (config?.requireExamCode && !examCodeInput) {
      setPreError('Hãy nhập mã đề.');
      return;
    }
    if (config?.requireCode) {
      if (!code) {
        setPreError('Hãy nhập mã xác thực.');
        return;
      }
      if ((config.code || '').trim() && code.toLowerCase() !== (config.code || '').trim().toLowerCase()) {
        setPreError('Mã xác thực không đúng. Hãy kiểm tra lại hoặc hỏi người tổ chức thi.');
        return;
      }
    }
    setCandidate({ name, id, sbd, examCode: examCodeInput });
    setPreError('');
    if (needsDeviceCheck) setPhase('devicecheck');
    else beginTaking();
  };

  const submitExam = async (reason: 'manual' | 'timeout') => {
    if (!exam || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    let attempt: Attempt;
    let graded: ReturnType<typeof gradeAttempt>;
    try {
      const submittedAt = new Date().toISOString();
      const elapsed = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
      const timeSpentSec = Math.min(elapsed, Math.max(60, exam.durationMinutes * 60));
      graded = gradeAttempt(exam, answers, settings.grading);
      const autoScores: Record<string, number> = {};
      Object.entries(graded.perQuestion).forEach(([qid, grade]) => {
        autoScores[qid] = grade.score;
      });
      attempt = {
        id: uid('attempt'),
        examId: exam.id,
        examTitle: exam.title,
        examSnapshot: exam,
        startedAt: new Date(startedAtRef.current).toISOString(),
        submittedAt,
        timeSpentSec,
        answers,
        autoScore: graded.autoScore,
        autoScores,
        manualScores: {},
        aiFeedback: {},
        maxScore: graded.maxScore,
        status: 'submitted',
        candidate: {
          name: candidate.name || preName.trim() || settings.displayName || 'Học viên',
          id: candidate.id || preId.trim() || undefined,
          sbd: candidate.sbd || preSbd.trim() || undefined,
          examCode: candidate.examCode || preExamCode.trim() || autoExamCode,
        },
      };
      // Lưu bài làm vào bộ nhớ thiết bị TRƯỚC — đây là bước quan trọng nhất và rất nhanh.
      addAttempt(attempt);
    } catch (error) {
      toast(`Không nộp được bài: ${(error as Error).message}`, 'error');
      submittingRef.current = false;
      setSubmitting(false);
      return;
    }

    const submittedAttempt = attempt;
    pushNotification({
      title: 'Đã nộp bài',
      body: `"${exam.title}" · ${scoreLabel(graded.autoScore)}/${scoreLabel(graded.maxScore)} điểm tự động.`,
      kind: 'success',
      link: 'history',
    });
    toast(
      reason === 'timeout' ? 'Hết giờ! Bài làm đã được nộp tự động.' : 'Đã nộp bài thành công.',
      'success'
    );

    // Các việc nặng (lưu/tải tệp, gửi bảng xếp hạng) chạy song song ở nền, KHÔNG chặn việc rời phòng thi.
    const exportPromise: Promise<string[]> = (async () => {
      let files: string[] = [];
      try {
        const [assets, exported] = await Promise.all([
          saveAttemptAssets(exam, submittedAttempt, settings),
          settings.grading.autoDownloadOnSubmit
            ? downloadAttemptFiles(exam, submittedAttempt, settings, ['md'], settings.displayName)
            : Promise.resolve({ saved: [] as string[], errors: [] as string[] }),
        ]);
        files = [...assets.saved, ...exported.saved];
        if (exported.errors.length) toast(`Một số tệp chưa lưu được: ${exported.errors[0]}`, 'error');
      } catch (error) {
        toast(`Không tự động tải được bài làm: ${(error as Error).message}`, 'error');
      }
      return files;
    })();

    const communityPromise: Promise<void> = exam.communityId
      ? submitCommunityResult(exam.communityId, {
          candidateName: candidate.name || settings.displayName || 'Ẩn danh',
          score: submittedAttempt.autoScore,
          maxScore: submittedAttempt.maxScore,
          timeSpentSec: submittedAttempt.timeSpentSec,
        })
          .then((result) => {
            if (!result.ok) toast(result.error || 'Không gửi được kết quả lên bảng xếp hạng cộng đồng.', 'error');
          })
          .catch(() => undefined)
      : Promise.resolve();

    if (examRoom && window.desktop?.finishExamRoom) {
      // Phòng thi desktop: chờ tối đa 2,5 giây cho việc lưu tệp rồi đóng phòng thi ngay.
      await Promise.race([exportPromise, wait(2500)]);
      await Promise.race([communityPromise, wait(1200)]);
      // Không chờ mãi: nếu lệnh đóng phòng thi không phản hồi, dùng đường thoát dự phòng.
      const finished = await Promise.race([
        window.desktop.finishExamRoom(submittedAttempt.id).catch(() => false),
        wait(4000).then(() => false),
      ]);
      if (!finished) {
        await Promise.race([
          window.desktop.leaveExamRoom().catch(() => false),
          wait(1500),
        ]);
        setSubmitting(false);
        toast('Đã lưu bài làm. Hãy đóng phòng thi và mở Lịch sử để xem kết quả.', 'info');
      }
      return;
    }

    // Web (hoặc desktop không dùng phòng thi riêng): thoát toàn màn hình và chuyển sang trang kết quả NGAY.
    if (!window.desktop && document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
      await Promise.race([
        new Promise<void>((resolve) => {
          document.addEventListener('fullscreenchange', () => resolve(), { once: true });
          window.setTimeout(resolve, 350);
        }),
        wait(350),
      ]);
    }
    navigate({ name: 'result', attemptId: submittedAttempt.id });
    void exportPromise.then((files) => {
      if (files.length) {
        toast(
          settings.grading.autoDownloadOnSubmit
            ? `Đã tải ${files.length} tệp bài làm về thư mục Downloads.`
            : `Đã lưu ${files.length} tệp bài làm.`,
          'success'
        );
      }
    });
    void communityPromise;
  };
  submitRef.current = (reason) => {
    void submitExam(reason);
  };

  if (!exam) {
    return (
      <div className="runner-shell">
        <div className="page" style={{ maxWidth: 760, marginTop: 60 }}>
          <EmptyState
            icon={<TriangleAlert />}
            title="Không tìm thấy đề thi"
            description="Đề thi này có thể đã bị xóa."
            action={
              <Button variant="primary" icon={<ArrowLeft />} onClick={() => navigate('exams')}>
                Về danh sách đề
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  if (expiredAtStart) {
    return (
      <div className="runner-shell">
        <div className="page" style={{ maxWidth: 760, marginTop: 60 }}>
          <EmptyState
            icon={<Clock />}
            title="Đề thi đã hết hạn làm bài"
            description="Thời gian kết thúc của đề này đã qua. Hãy liên hệ giáo viên hoặc tạo đề mới để luyện tập."
            action={
              <Button variant="primary" icon={<ArrowLeft />} onClick={leaveRoom}>
                Về danh sách đề
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  if (!currentQuestion) {
    return (
      <div className="runner-shell">
        <div className="page" style={{ maxWidth: 760, marginTop: 60 }}>
          <EmptyState
            icon={<TriangleAlert />}
            title="Đề thi chưa có câu hỏi"
            description="Hãy quay lại trình tạo đề và thêm ít nhất một câu hỏi."
            action={
              <Button variant="primary" icon={<ArrowLeft />} onClick={() => navigate({ name: 'exam-builder', examId: exam.id })}>
                Mở trình tạo đề
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  const totalQuestions = exam.questions.length;
  const totalPoints = exam.questions.reduce((sum, question) => sum + question.points, 0);
  const attemptLimit = attemptQuestionLimit(exam);

  /* ---------- Màn hình giới thiệu đề ---------- */
  if (phase === 'intro') {
    return (
      <div className="runner-shell exam-intro-shell">
        <div className="exam-intro-card card">
          <div className="between wrap" style={{ marginBottom: 10 }}>
            <Badge tone="violet" icon={<Lock />}>Phòng thi riêng · Toàn màn hình</Badge>
            <Button variant="ghost" size="sm" icon={<ArrowLeft />} onClick={leaveRoom}>
              Quay lại
            </Button>
          </div>
          <div className="eyebrow">{exam.subject || 'Tổng hợp'}</div>
          <h1 style={textStyleToCss(exam.format, 32)}>{exam.title}</h1>
          {exam.description && (
            <div className="intro-desc" style={textStyleToCss(exam.format, 15.5)}>
              <RichText text={exam.description} />
            </div>
          )}
          <div className="row wrap" style={{ gap: 8, margin: '14px 0' }}>
            {attemptLimit ? (
              <Badge tone="violet">{attemptLimit}/{totalQuestions} câu hỏi</Badge>
            ) : (
              <Badge tone="cyan">{totalQuestions} câu hỏi</Badge>
            )}
            {!attemptLimit && <Badge tone="amber">{scoreLabel(totalPoints)} điểm</Badge>}
            {attemptLimit && <Badge tone="amber">Chọn ngẫu nhiên · giữ phân bổ phần</Badge>}
            {exam.timeMode === 'deadline' && exam.deadline ? (
              <Badge tone="rose">Kết thúc cố định</Badge>
            ) : (
              <Badge tone="slate">{exam.durationMinutes} phút</Badge>
            )}
            <Badge tone="violet">{languageLabel(exam.language)}</Badge>
            {sections.length > 0 && <Badge tone="emerald">{sections.length} phần</Badge>}
            <Badge tone="emerald">Mã đề {autoExamCode}</Badge>
            {random ? (
              <Badge tone="amber">Đề ngẫu nhiên · Tự xáo trộn</Badge>
            ) : (
              (storedExam?.shuffleQuestions !== false || storedExam?.shuffleOptions !== false) && (
                <Badge tone="amber">Có xáo trộn đề</Badge>
              )
            )}
          </div>

          {attemptLimit && (
            <div className="hint" style={{ marginTop: 2 }}>
              Mỗi lượt làm bài sẽ chọn ngẫu nhiên {attemptLimit} câu từ kho {totalQuestions} câu. Các câu được chọn khác nhau mỗi lần nhưng phân bổ giữa các phần thi và bài đọc/audio đi kèm được giữ nguyên.
            </div>
          )}

          {sections.length > 0 && (
            <div className="intro-sections">
              <div className="label" style={{ marginBottom: 8 }}>Cấu trúc đề thi</div>
              <div className="stack-sm">
                {sections.map((section, index) => (
                  <div key={section.id} className="intro-section-row">
                    <span className="builder-qnum" style={{ width: 28, height: 28, fontSize: 12 }}>{index + 1}</span>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div className="strong" style={textStyleToCss(section.format, 14)}>{section.title || `Phần ${index + 1}`}</div>
                      <div className="tiny muted">
                        {section.questionIds.length} câu{attemptLimit ? ' trong kho' : ''}
                        {isReadingSection(section) && section.passage?.trim() ? ' · Reading: bài đọc chia đôi màn hình' : ''}
                        {isListeningSection(section) && hasAudioFor(section) ? ' · Listening: audio xuyên suốt' : ''}
                      </div>
                    </div>
                    {isReadingSection(section) && section.passage?.trim() && <BookOpen size={15} />}
                    {isListeningSection(section) && hasAudioFor(section) && <Headphones size={15} />}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pill-note" style={{ marginTop: 14 }}>
            <Lock />
            <span>
              Khi bắt đầu, bài thi sẽ mở toàn màn hình và khóa thao tác: không mở cửa sổ khác, không sao chép. Phòng thi đóng và trở về ứng dụng sau khi bạn bấm <strong>Nộp bài</strong> và xác thực mã (hoặc hết giờ).
              Trong phòng thi có nút <strong>Thoát khỏi phòng thi khẩn cấp</strong> — chỉ dùng khi có sự cố; bài làm sẽ không được nộp.
            </span>
          </div>
          {exam.preExam?.enabled && (
            <div className="pill-note warning" style={{ marginTop: 10 }}>
              <TriangleAlert />
              <span>
                Trước khi vào phòng thi, bạn cần xác nhận thông tin người làm bài
                {exam.preExam.requireName !== false ? ' · Họ tên' : ''}
                {exam.preExam.requireId ? ' · ID' : ''}
                {exam.preExam.requireSbd ? ' · Số báo danh' : ''}
                {exam.preExam.requireExamCode ? ' · Mã đề' : ''}
                {exam.preExam.requireCode ? ' · Mã xác thực' : ''}.
              </span>
            </div>
          )}
          <div className="row wrap" style={{ marginTop: 18, justifyContent: 'flex-end' }}>
            <Button variant="ghost" icon={<ArrowLeft />} onClick={leaveRoom}>
              Quay lại
            </Button>
            <Button variant="primary" size="lg" icon={<Play />} onClick={startClick}>
              Bắt đầu làm bài
            </Button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- Màn hình xác thực trước khi thi ---------- */
  if (phase === 'preexam') {
    const config = exam.preExam;
    return (
      <div className="runner-shell exam-intro-shell">
        <div className="exam-intro-card card" style={{ maxWidth: 560 }}>
          <Badge tone="amber" icon={<Lock />}>Kiểm tra trước khi thi</Badge>
          <h2 style={{ marginTop: 10 }}>Xác nhận người làm bài</h2>
          <p className="muted small" style={{ marginTop: 4 }}>
            {config?.instructions || 'Vui lòng nhập đầy đủ thông tin để vào phòng thi.'}
          </p>
          <div className="stack" style={{ marginTop: 16 }}>
            {config?.requireName !== false && (
              <label className="field">
                <span className="label">Tên người làm bài <span className="text-danger">*</span></span>
                <Input value={preName} onChange={(event) => setPreName(event.target.value)} placeholder="Nhập họ và tên..." autoFocus />
              </label>
            )}
            {config?.requireId && (
              <label className="field">
                <span className="label">ID người làm bài <span className="text-danger">*</span></span>
                <Input value={preId} onChange={(event) => setPreId(event.target.value)} placeholder="Ví dụ: HS00123" />
              </label>
            )}
            {config?.requireSbd && (
              <label className="field">
                <span className="label">Số báo danh (SBD) <span className="text-danger">*</span></span>
                <Input value={preSbd} onChange={(event) => setPreSbd(event.target.value)} placeholder="Ví dụ: 00125" />
              </label>
            )}
            {config?.requireExamCode && (
              <label className="field">
                <span className="label">Mã đề <span className="text-danger">*</span></span>
                <div className="row" style={{ gap: 6 }}>
                  <Input
                    value={preExamCode}
                    onChange={(event) => setPreExamCode(event.target.value)}
                    placeholder={`Ví dụ: 101 hoặc ${autoExamCode}`}
                    style={{ flex: 1 }}
                  />
                  {!storedExam?.examCode?.trim() && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      icon={<RotateCcw />}
                      onClick={() => setPreExamCode(generateExamCode())}
                    >
                      Tạo mã khác
                    </Button>
                  )}
                </div>
                <span className="hint">Mã đề đã được tạo tự động. Bạn có thể giữ nguyên hoặc nhập mã riêng.</span>
              </label>
            )}
            {config?.requireCode && (
              <label className="field">
                <span className="label">Mã xác thực <span className="text-danger">*</span></span>
                <Input value={preCode} onChange={(event) => setPreCode(event.target.value)} placeholder="Nhập mã được phát" />
              </label>
            )}
            {preError && (
              <div className="pill-note" style={{ borderColor: 'rgba(251,113,133,.4)', color: 'var(--danger)' }}>
                <TriangleAlert />
                <span>{preError}</span>
              </div>
            )}
          </div>
          <div className="row wrap" style={{ marginTop: 18, justifyContent: 'flex-end' }}>
            <Button variant="ghost" onClick={() => setPhase('intro')}>
              Quay lại
            </Button>
            <Button variant="primary" size="lg" icon={<Lock />} onClick={submitPreExam}>
              Vào phòng thi
            </Button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- Màn hình kiểm tra thiết bị (Listening / Speaking) ---------- */
  if (phase === 'devicecheck') {
    return (
      <div className="runner-shell exam-intro-shell">
        <div className="exam-intro-card card" style={{ maxWidth: 760 }}>
          <Badge tone="cyan" icon={<Headphones />}>Kiểm tra thiết bị trước khi thi</Badge>
          <DeviceCheck
            onDone={(result) => {
              if (result.skipped) {
                toast('Bạn đã bỏ qua kiểm tra thiết bị.', 'info');
              } else if (result.mic || result.speaker) {
                toast(`Kiểm tra thiết bị xong: micro ${result.mic ? 'OK' : 'chưa kiểm tra'}, loa ${result.speaker ? 'OK' : 'chưa kiểm tra'}.`, 'success');
              }
              beginTaking();
            }}
          />
        </div>
      </div>
    );
  }

  /* ---------- Phòng thi ---------- */
  const lowTime = timeLeft <= 300;
  const criticalTime = timeLeft <= 60;
  const progressPercent = (answeredCount / totalQuestions) * 100;
  const unansweredCount = totalQuestions - answeredCount;

  const answeredList = exam.questions
    .map((q, index) => ({ q, index }))
    .filter(({ q }) => isAnswered(q, answers[q.id]));
  const unansweredList = exam.questions
    .map((q, index) => ({ q, index }))
    .filter(({ q }) => !isAnswered(q, answers[q.id]));
  const modalList = answeredTab === 'answered' ? answeredList : answeredTab === 'unanswered' ? unansweredList : exam.questions.map((q, index) => ({ q, index }));

  const listeningRuntimeForPlaying = playingSectionId ? listeningRuntime[playingSectionId] : undefined;
  const playingMaxPlays = playingSection?.listening?.maxPlays ?? 0;
  const canReplay = Boolean(
    playingSection && listeningRuntimeForPlaying?.ended && (playingMaxPlays === 0 || listeningRuntimeForPlaying.plays < playingMaxPlays)
  );
  const allowSeek = playingSection?.listening?.allowSeek !== false;

  const renderListeningIntro = (section: ExamSection) => {
    const listening = section.listening || {};
    const maxPlays = listening.maxPlays ?? 0;
    return (
      <article className="card card-pad listening-intro">
        <div className="row wrap" style={{ gap: 6, marginBottom: 10 }}>
          <Badge tone="emerald" icon={<Headphones />}>Phần nghe hiểu</Badge>
          <Badge tone="slate">{section.questionIds.length} câu</Badge>
          <Badge tone={maxPlays > 0 ? 'amber' : 'cyan'}>
            {maxPlays > 0 ? `Nghe tối đa ${maxPlays} lần` : 'Không giới hạn số lần nghe'}
          </Badge>
        </div>
        <h2 className="listening-intro-title" style={textStyleToCss(listening.titleStyle || section.format, 26)}>
          {listening.introTitle || section.title || 'Bài nghe'}
        </h2>
        {listening.introContent?.trim() && (
          <div className="listening-intro-content" style={textStyleToCss(listening.contentStyle, 16)}>
            <RichText text={listening.introContent} />
          </div>
        )}
        {listening.instructions?.trim() && (
          <div className="listening-instructions" style={textStyleToCss(listening.instructionStyle, 15)}>
            <RichText text={listening.instructions} />
          </div>
        )}
        <div className="pill-note" style={{ marginTop: 12 }}>
          <Timer />
          <span>Đồng hồ làm bài vẫn đang chạy trong lúc bạn xem hướng dẫn. Bấm <strong>Bắt đầu</strong> để phát audio.</span>
        </div>
        <div className="row wrap" style={{ marginTop: 16, alignItems: 'center', justifyContent: 'space-between' }}>
          <div className="small muted">
            Âm lượng ban đầu: {Math.round((listening.initialVolume ?? 0.8) * 100)}% · {allowSeek ? 'Được tua trong bài' : 'Không được tua'}
          </div>
          <Button variant="primary" size="lg" icon={<Play />} onClick={() => startListening(section)}>
            Bắt đầu
          </Button>
        </div>
      </article>
    );
  };

  const renderAnswerArea = () => {
    const q = currentQuestion;
    const value = answers[q.id];

    if (q.type === 'mcq' || q.type === 'listening') {
      const selected = typeof value === 'number' ? value : -1;
      return (
        <div className="answer-options">
          {q.options.map((option, index) => (
            <button
              key={index}
              type="button"
              className={cn('answer-option', selected === index && 'selected')}
              onClick={() => setAnswer(q.id, index)}
            >
              <span className="letter">{LETTERS[index]}</span>
              <span className="grow" style={{ paddingTop: 2 }}>
                <RichText text={option || '(Phương án trống)'} />
              </span>
            </button>
          ))}
        </div>
      );
    }

    if (q.type === 'truefalse') {
      const picked = (value && typeof value === 'object' ? value : {}) as Record<string, boolean | null>;
      return (
        <div className="stack-sm" style={{ marginTop: 18 }}>
          {q.statements.map((statement, index) => {
            const current = picked[statement.id];
            return (
              <div key={statement.id} className="tf-row">
                <div className="tf-text">
                  <div className="tiny muted" style={{ marginBottom: 2 }}>Ý {index + 1}</div>
                  <RichText text={statement.text || '(Nội dung trống)'} />
                </div>
                <div className="tf-toggle">
                  <button
                    type="button"
                    className={current === true ? 'active-true' : ''}
                    onClick={() => setAnswer(q.id, { ...picked, [statement.id]: current === true ? null : true })}
                  >
                    Đúng
                  </button>
                  <button
                    type="button"
                    className={current === false ? 'active-false' : ''}
                    onClick={() => setAnswer(q.id, { ...picked, [statement.id]: current === false ? null : false })}
                  >
                    Sai
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    if (q.type === 'short') {
      return (
        <ShortAnswerArea
          value={typeof value === 'string' ? value : ''}
          onChange={(next) => setAnswer(q.id, next)}
        />
      );
    }

    if (q.type === 'fillblank') {
      const fill = q as FillBlankQuestion;
      return <FillBlankAnswer question={fill} value={value} onChange={(next) => setAnswer(q.id, next)} />;
    }

    if (q.type === 'essay') {
      const essay = (value && typeof value === 'object' ? value : undefined) as EssayAnswerType | undefined;
      return (
        <EssayAnswer
          key={q.id}
          question={q}
          value={essay}
          defaultPaper={currentSection?.essayPaper}
          onChange={(next) => setAnswer(q.id, next)}
        />
      );
    }

    if (q.type === 'speaking') {
      const speaking = value as SpeakingAnswer | undefined;
      return (
        <div style={{ marginTop: 18 }}>
          <SpeakingRecorder
            question={q}
            value={speaking}
            onChange={(answer) => setAnswer(q.id, answer)}
            settings={settings}
            examTitle={exam.title}
            questionIndex={currentIndex}
            language={exam.language}
            onRequestSubmit={() => setShowSubmitConfirm(true)}
          />
        </div>
      );
    }

    if (q.type === 'coding') {
      const coding = value as CodingAnswer | undefined;
      const code = coding?.code ?? q.starterCode ?? '';
      return (
        <div className="stack" style={{ marginTop: 18 }}>
          <CodeEditor
            value={code}
            onChange={(nextCode) => setAnswer(q.id, { code: nextCode })}
            language={q.language}
            filename={`cau-${currentIndex + 1}.${q.language === 'python' ? 'py' : q.language === 'javascript' ? 'js' : q.language === 'cpp' ? 'cpp' : q.language}`}
            minHeight={240}
          />
          <div className="row wrap">
            <span className="hint grow">
              Code sẽ được tự động tải về thành tệp .{q.language === 'python' ? 'py' : q.language === 'javascript' ? 'js' : q.language} khi nộp bài.
            </span>
          </div>
        </div>
      );
    }

    return null;
  };

  const questionCard = (
    <article className="card question-card">
      <div className="question-head">
        <div className="row wrap">
          <Badge tone="violet">Câu {currentIndex + 1}</Badge>
          <Badge tone={QUESTION_TYPE_COLOR[currentQuestion.type]}>{QUESTION_TYPE_LABEL[currentQuestion.type]}</Badge>
          <Badge tone="slate">{currentQuestion.points} điểm</Badge>
          {currentSection && <Badge tone="cyan">{currentSection.title || 'Phần thi'}</Badge>}
          {currentAnswered && <Badge tone="success" icon={<CheckCircle2 />}>Đã trả lời</Badge>}
        </div>
        <div className="row">
          <Button
            size="sm"
            variant={currentFlagged ? 'secondary' : 'ghost'}
            icon={<Flag />}
            onClick={toggleFlag}
            style={currentFlagged ? { color: 'var(--warning)', borderColor: 'rgba(251,191,36,.4)' } : undefined}
          >
            {currentFlagged ? 'Đã đánh dấu' : 'Đánh dấu xem lại'}
          </Button>
        </div>
      </div>

      {currentSection?.description && (
        <div className="section-hint">
          <RichText text={currentSection.description} />
        </div>
      )}

      <div className="question-prompt-wrap" style={textStyleToCss(exam.format || currentSection?.format, 16)}>
        <RichText text={currentQuestion.prompt} className="question-prompt" />
      </div>
      <MediaView media={currentQuestion.media} />

      {currentQuestion.type === 'speaking' && !currentQuestion.prompt && (
        <div className="pill-note" style={{ marginTop: 12 }}>
          <TriangleAlert />
          <span>Hãy đọc chủ đề và gợi ý bên dưới, sau đó bấm bắt đầu ghi âm.</span>
        </div>
      )}

      {renderAnswerArea()}

      <div className="divider" style={{ margin: '22px 0 16px' }} />
      <div className="runner-footer">
        <Button variant="secondary" icon={<ChevronLeft />} onClick={() => goTo(currentIndex - 1)} disabled={currentIndex === 0}>
          Câu trước
        </Button>
        <span className="small muted">
          Câu {currentIndex + 1} / {totalQuestions}
        </span>
        {currentIndex < totalQuestions - 1 ? (
          <Button variant="primary" icon={<ChevronRight />} onClick={() => goTo(currentIndex + 1)}>
            Câu tiếp
          </Button>
        ) : (
          <Button variant="primary" icon={<Send />} onClick={() => setShowSubmitConfirm(true)}>
            Nộp bài
          </Button>
        )}
      </div>
    </article>
  );

  const readingSplit = Boolean(currentSection?.passage?.trim()) && isReadingSection(currentSection) && !listeningPending;

  return (
    <div className={cn('runner-shell', 'exam-locked', examRoom && 'exam-room-window')}>
      {playingSrc && phase === 'taking' && (
        <audio
          ref={audioRef}
          src={playingSrc}
          preload="auto"
          onTimeUpdate={(event) => {
            const el = event.currentTarget;
            setAudioProgress(el.currentTime || 0);
          }}
          onLoadedMetadata={(event) => setAudioDuration(event.currentTarget.duration || 0)}
          onEnded={handleAudioEnded}
          onPlay={() => setAudioPaused(false)}
          onPause={() => setAudioPaused(true)}
          style={{ display: 'none' }}
        />
      )}

      <header className="runner-topbar">
        <div className="runner-title grow">
          <strong style={textStyleToCss(exam.format, 15)}>{exam.title}</strong>
          <span>
            {currentSection ? `${currentSection.title || 'Phần thi'} · ` : ''}
            {exam.subject || 'Tổng hợp'} · {totalQuestions} câu · {answeredCount}/{totalQuestions} đã làm
          </span>
        </div>
        <span className="lock-badge" title="Phòng thi đang khóa thao tác">
          <Lock size={13} /> Đang khóa thi
        </span>
        <div className={cn('timer-pill', criticalTime && 'danger', !criticalTime && lowTime && 'warning')}>
          <Timer />
          {formatDuration(timeLeft)}
        </div>
        <Button variant="secondary" icon={<ListChecks />} onClick={() => { setAnsweredTab('answered'); setShowAnsweredModal(true); }}>
          Xem câu đã làm ({answeredCount})
        </Button>
        <Button variant="secondary" icon={<LogOut />} onClick={() => setShowExitConfirm(true)} title="Thoát khỏi phòng thi khẩn cấp (không nộp bài)">
          Thoát khẩn cấp
        </Button>
        <Button variant="primary" icon={<Send />} onClick={() => setShowSubmitConfirm(true)} disabled={submitting}>
          {submitting ? 'Đang nộp...' : 'Nộp bài'}
        </Button>
      </header>

      <div className="runner-body">
        <main className="runner-main">
          <div className="card card-pad" style={{ padding: '14px 18px' }}>
            <div className="between" style={{ marginBottom: 8 }}>
              <span className="small strong">Tiến độ làm bài</span>
              <span className="tiny muted">{answeredCount}/{totalQuestions} câu đã trả lời</span>
            </div>
            <ProgressBar value={progressPercent} tone={progressPercent >= 100 ? 'success' : undefined} thin />
          </div>

          {listeningPending && currentSection ? (
            renderListeningIntro(currentSection)
          ) : readingSplit && currentSection ? (
            <div className="runner-reading-split">
              <aside className="card reading-pane">
                <div className="reading-pane-head">
                  <Badge tone="cyan" icon={<BookOpen />}>Bài đọc</Badge>
                  <span className="small strong">{currentSection.title || 'Reading passage'}</span>
                </div>
                <div className="reading-pane-body" style={textStyleToCss(currentSection.passageFormat, 15)}>
                  <RichText text={currentSection.passage || ''} />
                </div>
              </aside>
              <div className="reading-question-pane">{questionCard}</div>
            </div>
          ) : (
            questionCard
          )}
        </main>

        <aside className="runner-side">
          <div className="card card-pad" style={{ padding: 16 }}>
            <div className="between" style={{ marginBottom: 12 }}>
              <div>
                <div className="eyebrow">Bảng câu hỏi</div>
                <h3 style={{ fontSize: 15, marginTop: 2 }}>{totalQuestions} câu</h3>
              </div>
              <Badge tone="cyan">{answeredCount} đã làm</Badge>
            </div>
            <div className="palette-grid">
              {exam.questions.map((q, index) => (
                <button
                  key={q.id}
                  type="button"
                  className={cn(
                    'palette-btn',
                    isAnswered(q, answers[q.id]) && 'answered',
                    index === currentIndex && 'current',
                    flagged.has(q.id) && 'flagged'
                  )}
                  onClick={() => goTo(index)}
                  title={`Câu ${index + 1}${flagged.has(q.id) ? ' · Đã đánh dấu' : ''}`}
                >
                  {index + 1}
                </button>
              ))}
            </div>
            <div className="palette-legend" style={{ marginTop: 12 }}>
              <span><i className="legend-dot" style={{ background: 'var(--success)' }} />Đã làm</span>
              <span><i className="legend-dot" style={{ background: 'var(--surface-3)', border: '1px solid var(--border-strong)' }} />Chưa làm</span>
              <span><i className="legend-dot" style={{ background: 'var(--accent)' }} />Đang xem</span>
              <span><i className="legend-dot" style={{ background: 'var(--warning)', borderRadius: '50%' }} />Đánh dấu</span>
            </div>
          </div>

          <div className="card card-pad" style={{ padding: 16 }}>
            <div className="eyebrow" style={{ marginBottom: 8 }}>Ghi chú làm bài</div>
            <div className="stack-sm">
              <div className="row between">
                <span className="small muted">Đã trả lời</span>
                <span className="small strong">{answeredCount}/{totalQuestions}</span>
              </div>
              <div className="row between">
                <span className="small muted">Còn lại</span>
                <span className="small strong">{unansweredCount} câu</span>
              </div>
              <div className="row between">
                <span className="small muted">Thời gian</span>
                <span className="small strong">{formatDuration(timeLeft)}</span>
              </div>
            </div>
            {unansweredCount > 0 && (
              <div className="pill-note" style={{ marginTop: 12, fontSize: 11.5 }}>
                <TriangleAlert />
                <span>Còn {unansweredCount} câu chưa làm. Bạn vẫn có thể nộp bài bất cứ lúc nào.</span>
              </div>
            )}
            <Button
              variant="primary"
              icon={<Send />}
              style={{ width: '100%', marginTop: 12 }}
              onClick={() => setShowSubmitConfirm(true)}
              disabled={submitting}
            >
              {submitting ? 'Đang nộp bài...' : 'Nộp bài'}
            </Button>
          </div>

          <div className="pill-note tiny">
            <Clock />
            <span>
              {exam.timeMode === 'deadline' && exam.deadline
                ? 'Đề này kết thúc vào giờ cố định. Hết giờ hệ thống sẽ tự động nộp bài.'
                : 'Hết giờ hệ thống sẽ tự động nộp bài. Muốn rời phòng thi trước khi hết giờ, dùng nút “Thoát khẩn cấp”.'}
            </span>
          </div>
        </aside>
      </div>

      {playingSection && (
        <div className="listening-dock" role="region" aria-label="Trình phát bài nghe">
          <div className="listening-dock-info">
            <span className="dock-icon"><Headphones size={16} /></span>
            <div style={{ minWidth: 0 }}>
              <div className="strong small line-clamp-1">
                {playingSection.listening?.introTitle || playingSection.title || 'Bài nghe'}
              </div>
              <div className="tiny muted">
                {listeningRuntimeForPlaying
                  ? `Lượt nghe: ${listeningRuntimeForPlaying.plays}${playingMaxPlays > 0 ? `/${playingMaxPlays}` : ' (không giới hạn)'}`
                  : ''}
                {listeningRuntimeForPlaying?.ended ? ' · Đã phát xong' : ''}
              </div>
            </div>
          </div>
          <div className="listening-dock-controls">
            {canReplay ? (
              <button type="button" className="dock-btn primary" onClick={replayAudio} title="Nghe lại từ đầu">
                <RotateCcw size={16} />
              </button>
            ) : (
              <button
                type="button"
                className="dock-btn primary"
                onClick={toggleAudio}
                title={audioPaused ? 'Phát' : 'Tạm dừng'}
                disabled={listeningRuntimeForPlaying?.ended}
              >
                {audioPaused ? <Play size={16} /> : <Pause size={16} />}
              </button>
            )}
            <MyAudioProgress
              value={audioProgress}
              max={audioDuration || 0}
              disabled={!allowSeek || Boolean(listeningRuntimeForPlaying?.ended)}
              onChange={seekAudio}
            />
            <span className="tiny muted" style={{ whiteSpace: 'nowrap' }}>
              {formatDuration(audioProgress)} / {formatDuration(audioDuration)}
            </span>
            <div className="row" style={{ gap: 6 }}>
              <Volume2 size={15} />
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={audioVolume}
                onChange={(event) => changeVolume(Number(event.target.value))}
                style={{ width: 84 }}
                title={`Âm lượng ${Math.round(audioVolume * 100)}%`}
              />
            </div>
          </div>
        </div>
      )}

      {cheatWarning !== null && phase === 'taking' && (
        <div className="exam-lock-overlay exam-cheat-overlay">
          <ShieldAlert size={46} />
          <Badge tone="rose">Cảnh báo gian lận · Lần {cheatWarning}/3</Badge>
          <h2>Bạn đã rời khỏi cửa sổ làm bài</h2>
          <p>
            Hệ thống phát hiện bạn chuyển sang cửa sổ hoặc ứng dụng khác trong lúc thi. Đây là lần vi phạm thứ{' '}
            <strong>{cheatWarning}/3</strong>. Nếu vi phạm đủ 3 lần, bài thi sẽ <strong>tự động bị thoát và không được lưu</strong>.
            Hãy quay lại làm bài ngay.
          </p>
          <div className="row wrap" style={{ gap: 10, justifyContent: 'center' }}>
            <Button
              variant="primary"
              size="lg"
              icon={<Lock />}
              onClick={() => {
                setCheatWarning(null);
                if (!window.desktop) requestRoomFullscreen();
                window.focus();
              }}
            >
              Tiếp tục làm bài
            </Button>
            <Button variant="secondary" icon={<LogOut />} onClick={() => setShowExitConfirm(true)}>
              Thoát khỏi phòng thi khẩn cấp
            </Button>
          </div>
        </div>
      )}

      {fullscreenLost && phase === 'taking' && (
        <div className="exam-lock-overlay">
          <Lock size={42} />
          <h2>Phòng thi đang tạm khóa</h2>
          <p>Bạn đã rời chế độ toàn màn hình. Hãy quay lại phòng thi để tiếp tục làm bài. Đồng hồ vẫn đang chạy.</p>
          <div className="row wrap" style={{ gap: 10, justifyContent: 'center' }}>
            <Button variant="primary" size="lg" icon={<Lock />} onClick={requestRoomFullscreen}>
              Quay lại phòng thi
            </Button>
            <Button variant="secondary" icon={<LogOut />} onClick={() => setShowExitConfirm(true)}>
              Thoát khỏi phòng thi khẩn cấp
            </Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={showSubmitConfirm}
        title="Nộp bài thi?"
        message={
          <>
            Bạn đã trả lời <strong>{answeredCount}/{totalQuestions}</strong> câu.
            {unansweredCount > 0 && <> Còn <strong>{unansweredCount}</strong> câu chưa làm.</>}
            <br />
            Khi nộp, hệ thống sẽ chấm tự động các câu khách quan, lưu bài làm, tự động tải tệp về máy và đóng phòng thi để trở về ứng dụng.
            {exam.communityId && exam.access?.leaderboard && <> Kết quả sẽ được gửi lên bảng xếp hạng cộng đồng.</>}
            <br />
            {isGuest ? (
              <>Bạn không thể sửa bài sau khi nộp. Tài khoản khách không cần nhập CAPTCHA.</>
            ) : (
              <>Bạn không thể sửa bài sau khi nộp. Tiếp theo, hệ thống sẽ yêu cầu nhập <strong>mã xác thực</strong> (CAPTCHA) trước khi nộp.</>
            )}
          </>
        }
        confirmLabel={submitting ? 'Đang nộp...' : isGuest ? 'Nộp bài' : 'Xác thực & nộp bài'}
        cancelLabel="Làm tiếp"
        onCancel={() => setShowSubmitConfirm(false)}
        onConfirm={() => {
          setShowSubmitConfirm(false);
          if (isGuest) {
            void submitExam('manual');
            return;
          }
          setShowCaptcha(true);
        }}
      />

      <CaptchaModal
        open={showCaptcha}
        title="Xác thực nộp bài"
        subtitle="Nhập đúng mã trong ảnh để hoàn tất nộp bài. Hoặc quay lại làm tiếp nếu bạn chưa muốn nộp."
        confirmLabel="Nộp bài"
        onClose={() => setShowCaptcha(false)}
        onVerified={() => {
          setShowCaptcha(false);
          void submitExam('manual');
        }}
      />

      <ConfirmDialog
        open={showExitConfirm}
        title="Thoát khỏi phòng thi khẩn cấp?"
        message={
          <>
            <strong>Bài làm hiện tại sẽ không được nộp và không được lưu.</strong> Đồng hồ làm bài sẽ dừng và phòng thi đóng ngay.
            <br />
            Chỉ dùng nút này khi có sự cố khẩn cấp (ví dụ: máy lỗi, cần rời đi ngay). Nếu chỉ muốn nộp bài, hãy bấm <strong>Nộp bài</strong>.
          </>
        }
        confirmLabel="Thoát phòng thi"
        cancelLabel="Ở lại làm bài"
        tone="danger"
        onCancel={() => setShowExitConfirm(false)}
        onConfirm={() => {
          setShowExitConfirm(false);
          leaveRoom();
        }}
      />

      <Modal
        open={showAnsweredModal}
        onClose={() => setShowAnsweredModal(false)}
        title="Các câu đã làm"
        subtitle={`${answeredCount}/${totalQuestions} câu đã trả lời · ${flagged.size} câu đánh dấu`}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowAnsweredModal(false)}>
              Tiếp tục làm bài
            </Button>
            <Button
              variant="primary"
              icon={<Send />}
              onClick={() => {
                setShowAnsweredModal(false);
                setShowSubmitConfirm(true);
              }}
            >
              Nộp bài
            </Button>
          </>
        }
      >
        <div className="stack">
          <Tabs
            value={answeredTab}
            onChange={setAnsweredTab}
            tabs={[
              { id: 'answered', label: `Đã làm (${answeredList.length})` },
              { id: 'unanswered', label: `Chưa làm (${unansweredList.length})` },
              { id: 'all', label: `Tất cả (${totalQuestions})` },
            ]}
          />
          {modalList.length === 0 ? (
            <div className="pill-note">
              <ListChecks />
              <span>{answeredTab === 'answered' ? 'Bạn chưa trả lời câu nào. Hãy bắt đầu làm bài nhé!' : 'Tất cả câu hỏi đã được trả lời. Bạn có thể nộp bài.'}</span>
            </div>
          ) : (
            <div className="stack-sm">
              {modalList.map(({ q, index }) => {
                const done = isAnswered(q, answers[q.id]);
                return (
                  <button
                    key={q.id}
                    type="button"
                    className="doc-row"
                    style={{ textAlign: 'left', cursor: 'pointer', width: '100%' }}
                    onClick={() => {
                      goTo(index);
                      setShowAnsweredModal(false);
                    }}
                  >
                    <span
                      className="builder-qnum"
                      style={{
                        width: 32,
                        height: 32,
                        background: done ? 'var(--success-soft)' : 'var(--surface-2)',
                        color: done ? 'var(--success)' : 'var(--muted)',
                      }}
                    >
                      {index + 1}
                    </span>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div className="row" style={{ gap: 6, marginBottom: 2 }}>
                        <Badge tone={QUESTION_TYPE_COLOR[q.type]}>{QUESTION_TYPE_SHORT[q.type]}</Badge>
                        {flagged.has(q.id) && <Badge tone="amber" icon={<Flag />}>Đánh dấu</Badge>}
                        {index === currentIndex && <Badge tone="cyan">Đang xem</Badge>}
                      </div>
                      <RichText
                        text={answerSnippet(q, answers[q.id])}
                        className={cn('small line-clamp-1', done ? 'strong' : 'muted')}
                      />
                    </div>
                    <ChevronRight size={16} color="var(--muted)" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

function ShortAnswerArea({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const insert = (text: string) => {
    const el = ref.current;
    if (!el) {
      onChange(`${value}${text}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const next = `${value.slice(0, start)}${text}${value.slice(end)}`;
    onChange(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const pos = start + text.length;
      el.setSelectionRange(pos, pos);
    });
  };
  return (
    <div className="field" style={{ marginTop: 18 }}>
      <span className="label">Câu trả lời của bạn</span>
      <Textarea
        ref={ref}
        rows={2}
        placeholder="Nhập câu trả lời ngắn gọn..."
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <SymbolPalette onInsert={insert} />
      <span className="hint">Trả lời ngắn gọn, không cần giải thích. Có thể chèn kí hiệu Toán, Lý, Hóa hoặc công thức LaTeX trong $...$.</span>
    </div>
  );
}

function MyAudioProgress({
  value,
  max,
  disabled,
  onChange,
}: {
  value: number;
  max: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const safeMax = Math.max(1, max || 1);
  const percent = Math.min(100, Math.max(0, (value / safeMax) * 100));
  return (
    <div className="dock-progress" title={disabled ? 'Không thể tua' : 'Tua trong bài đang phát'}>
      <div className="dock-progress-track">
        <span style={{ width: `${percent}%` }} />
      </div>
      <input
        type="range"
        min={0}
        max={safeMax}
        step={0.1}
        value={Math.min(value, safeMax)}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-label="Tiến độ audio"
      />
    </div>
  );
}

// Giữ import countWords dùng cho tương thích kiểu (không bỏ cảnh báo unused).
void countWords;
