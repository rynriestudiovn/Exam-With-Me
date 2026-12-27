import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bot,
  CheckCircle2,
  Clock,
  Download,
  FileJson,
  FileText,
  FileType,
  Info,
  ListChecks,
  Mic,
  RefreshCw,
  Save,
  Sparkles,
  TriangleAlert,
  XCircle,
} from 'lucide-react';
import type {
  CodingAnswer,
  EssayAnswer,
  MediaItem,
  Question,
  SpeakingAnswer,
} from '../types';
import { useActiveProvider, useAppStore } from '../store';
import {
  QUESTION_TYPE_COLOR,
  QUESTION_TYPE_LABEL,
  QUESTION_TYPE_SHORT,
  clamp,
  cn,
  formatDateTime,
  formatDuration,
  getGreeting,
  saveDataUrl,
  saveFile,
} from '../lib/utils';
import {
  countAnswered,
  getAttemptPercent,
  getAttemptTotal,
  getQuestionFinalScore,
  getScaledScore,
  gradeQuestion,
  isAttemptPassed,
  isObjectiveQuestion,
  scoreLabel,
} from '../lib/grading';
import { AI_DISCLAIMER, aiGradeAttempt, analyzeAndCorrectAttempt, buildAttemptAnalysisPrompt } from '../lib/ai';
import { AiNote } from '../components/Vocab';
import { Toggle } from '../components/ui';
import { copyText } from '../lib/utils';
import {
  buildSpeakingTranscriptMarkdown,
  downloadAttemptFiles,
  essayImageFilename,
  exportBaseName,
  saveAttemptAssets,
  codeFilename,
  speakingAudioFilename,
} from '../lib/export';
import {
  Badge,
  Button,
  EmptyState,
  Input,
  MediaView,
  PageHead,
  ProgressRing,
  RichText,
} from '../components/ui';
import { CodeEditor } from '../components/CodeEditor';
import { CopyButton } from '../components/ui';

export function Result({ attemptId }: { attemptId: string }) {
  const attempt = useAppStore((state) => state.attempts.find((item) => item.id === attemptId));
  const exams = useAppStore((state) => state.exams);
  const settings = useAppStore((state) => state.settings);
  const activeProvider = useActiveProvider();
  const updateAttempt = useAppStore((state) => state.updateAttempt);
  const updateSettings = useAppStore((state) => state.updateSettings);
  const navigate = useAppStore((state) => state.navigate);
  const toast = useAppStore((state) => state.toast);

  const [aiGrading, setAiGrading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [analysisBusy, setAnalysisBusy] = useState(false);
  const [analysisError, setAnalysisError] = useState('');
  const [exporting, setExporting] = useState<string>('');

  if (!attempt) {
    return (
      <EmptyState
        icon={<FileText />}
        title="Không tìm thấy bài làm"
        description="Bài làm này có thể đã bị xóa khỏi lịch sử."
        action={
          <Button variant="primary" icon={<ArrowLeft />} onClick={() => navigate('history')}>
            Về lịch sử làm bài
          </Button>
        }
      />
    );
  }

  const exam = attempt.examSnapshot;
  const total = getAttemptTotal(attempt);
  const percent = getAttemptPercent(attempt);
  const scaled = getScaledScore(attempt, settings.grading.scoreScale);
  const passed = isAttemptPassed(attempt, settings.grading);
  const answered = countAnswered(exam, attempt.answers);
  const subjective = exam.questions.filter((q) => !isObjectiveQuestion(q));
  const pendingManual = subjective.filter((q) => attempt.manualScores?.[q.id] === undefined);
  const examExists = exams.some((item) => item.id === attempt.examId);

  const exportFiles = async (formats: Array<'md' | 'txt' | 'docx' | 'json'>) => {
    setExporting(formats.join(','));
    try {
      const res = await downloadAttemptFiles(exam, attempt, settings, formats, settings.displayName);
      if (res.saved.length) toast(`Đã lưu: ${res.saved.join(', ')}`, 'success');
      if (res.errors.length) toast(`Lỗi xuất tệp: ${res.errors[0]}`, 'error');
    } catch (error) {
      toast(`Không xuất được bài làm: ${(error as Error).message}`, 'error');
    } finally {
      setExporting('');
    }
  };

  const exportAssets = async () => {
    setExporting('assets');
    try {
      const res = await saveAttemptAssets(exam, attempt, settings);
      if (res.saved.length) toast(`Đã lưu ${res.saved.length} tệp: ${res.saved.join(', ')}`, 'success');
      else toast('Bài làm không có code, ảnh, audio hoặc bản chép lời cần lưu thêm.', 'info');
      if (res.errors.length) toast(`Một số tệp lỗi: ${res.errors[0]}`, 'error');
    } catch (error) {
      toast(`Không lưu được tệp đính kèm: ${(error as Error).message}`, 'error');
    } finally {
      setExporting('');
    }
  };

  const runAiGrading = async () => {
    setAiError('');
    if (!activeProvider) {
      setAiError('Chưa có nhà cung cấp AI. Hãy cấu hình trong Cài đặt → Nhà cung cấp AI.');
      return;
    }
    setAiGrading(true);
    try {
      const result = await aiGradeAttempt(activeProvider, exam, attempt);
      const manualScores = { ...attempt.manualScores };
      const aiFeedback = { ...attempt.aiFeedback };
      const subjectiveIds = new Set(subjective.map((q) => q.id));
      Object.entries(result.results).forEach(([qid, item]) => {
        if (subjectiveIds.has(qid)) manualScores[qid] = item.score;
        if (item.feedback) aiFeedback[qid] = item.feedback;
      });
      Object.keys(manualScores).forEach((qid) => {
        if (!subjectiveIds.has(qid)) delete manualScores[qid];
      });
      updateAttempt(attempt.id, {
        manualScores,
        aiFeedback,
        overallFeedback: result.overallFeedback || attempt.overallFeedback,
        status: 'graded',
      });
      toast('AI đã chấm xong các câu tự luận, speaking và coding.', 'success');
    } catch (error) {
      const message = String((error as Error).message || error);
      setAiError(message);
      toast(message, 'error');
    } finally {
      setAiGrading(false);
    }
  };

  const runAiAnalysis = async () => {
    setAnalysisError('');
    if (!activeProvider) {
      setAnalysisError('Chưa có nhà cung cấp AI. Hãy cấu hình trong Cài đặt → Nhà cung cấp AI.');
      return;
    }
    setAnalysisBusy(true);
    try {
      const text = await analyzeAndCorrectAttempt(activeProvider, exam, attempt);
      updateAttempt(attempt.id, { aiAnalysis: text });
      toast('AI đã phân tích và sửa lỗi bài làm.', 'success');
    } catch (error) {
      const message = String((error as Error).message || error);
      setAnalysisError(message);
      toast(message, 'error');
    } finally {
      setAnalysisBusy(false);
    }
  };

  const copyAnalysisPrompt = async () => {
    const prompt = `${buildAttemptAnalysisPrompt(exam, attempt)}\n\n(Ghi chú: nếu bài làm có hình vẽ, hãy đính kèm ảnh bài làm khi gửi AI.)`;
    const ok = await copyText(prompt);
    if (ok) toast('Đã sao chép prompt kèm các câu đã trả lời. Hãy dán vào AI khác để phân tích và sửa lỗi.', 'success');
    else toast('Không sao chép tự động được. Hãy mở tệp bài làm (.md) để lấy nội dung.', 'info');
  };

  const setManualScore = (q: Question, raw: string) => {
    const manualScores = { ...attempt.manualScores };
    if (raw.trim() === '') {
      delete manualScores[q.id];
    } else {
      manualScores[q.id] = clamp(Number(raw) || 0, 0, q.points);
    }
    updateAttempt(attempt.id, { manualScores, status: 'graded' });
  };

  const renderReviewAnswer = (q: Question, index: number) => {
    const value = attempt.answers[q.id];
    if (q.type === 'mcq' || q.type === 'listening') {
      const picked = typeof value === 'number' ? value : -1;
      return (
        <div className="stack-sm">
          {q.options.map((option, optionIndex) => {
            const isCorrect = optionIndex === q.correctIndex;
            const isPicked = optionIndex === picked;
            return (
              <div
                key={optionIndex}
                className={cn('answer-line', isCorrect ? 'correct' : isPicked ? 'wrong' : '')}
                style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}
              >
                <span className="grow">
                  <strong>{'ABCDEF'[optionIndex]}.</strong> <RichText text={option} />
                </span>
                <span className="row" style={{ gap: 5, flex: '0 0 auto' }}>
                  {isPicked && <Badge tone={isCorrect ? 'success' : 'rose'}>Bạn chọn</Badge>}
                  {isCorrect && <Badge tone="success">Đáp án đúng</Badge>}
                </span>
              </div>
            );
          })}
        </div>
      );
    }

    if (q.type === 'truefalse') {
      const picked = (value && typeof value === 'object' ? value : {}) as Record<string, boolean | null>;
      return (
        <div className="stack-sm">
          {q.statements.map((statement, statementIndex) => {
            const answer = picked[statement.id];
            const isCorrect = answer === statement.correct;
            const didAnswer = answer !== null && answer !== undefined;
            return (
              <div key={statement.id} className={cn('answer-line', didAnswer ? (isCorrect ? 'correct' : 'wrong') : '')}>
                <div className="row" style={{ alignItems: 'flex-start', gap: 8 }}>
                  {didAnswer ? (
                    isCorrect ? <CheckCircle2 size={17} color="var(--success)" style={{ marginTop: 3, flex: '0 0 auto' }} /> : <XCircle size={17} color="var(--danger)" style={{ marginTop: 3, flex: '0 0 auto' }} />
                  ) : (
                    <Info size={17} color="var(--muted)" style={{ marginTop: 3, flex: '0 0 auto' }} />
                  )}
                  <div className="grow">
                    <div className="tiny muted">Ý {statementIndex + 1}</div>
                    <RichText text={statement.text} />
                    <div className="tiny" style={{ marginTop: 5 }}>
                      Bạn chọn: <strong>{answer === true ? 'Đúng' : answer === false ? 'Sai' : 'Chưa làm'}</strong> · Đáp án:{' '}
                      <strong>{statement.correct ? 'Đúng' : 'Sai'}</strong>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    if (q.type === 'short') {
      const answer = typeof value === 'string' ? value : '';
      const grade = gradeQuestion(q, value, settings.grading);
      return (
        <div className="stack-sm">
          <div className={cn('answer-line', grade.correct ? 'correct' : answer.trim() ? 'wrong' : '')}>
            <div className="tiny muted">Bạn trả lời</div>
            <div className="strong">{answer.trim() || '(Chưa trả lời)'}</div>
          </div>
          <div className="answer-line">
            <div className="tiny muted">Đáp án được chấp nhận</div>
            <div>{q.acceptedAnswers.filter(Boolean).join(' / ') || '(Chưa có)'}</div>
          </div>
        </div>
      );
    }

    if (q.type === 'essay') {
      const essay = (value && typeof value === 'object' ? value : { text: '', images: [] }) as EssayAnswer;
      const images: MediaItem[] = (essay.images || []).map((data, imageIndex) => ({
        id: `essay-img-${imageIndex}`,
        kind: 'image',
        data,
        name: essayImageFilename(exportBaseName(exam, attempt), index, imageIndex, data),
      }));
      return (
        <div className="stack-sm">
          <div className="answer-line" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.75 }}>
            {essay.text?.trim() || <span className="muted">(Không có nội dung văn bản)</span>}
          </div>
          {images.length > 0 && <MediaView media={images} />}
          {q.sampleAnswer && (
            <div className="pill-note">
              <Info />
              <span>
                <strong>Đáp án / dàn ý tham khảo:</strong>{' '}
                <RichText text={q.sampleAnswer} />
              </span>
            </div>
          )}
        </div>
      );
    }

    if (q.type === 'speaking') {
      const speaking = (value && typeof value === 'object' ? value : { transcript: '', durationSec: 0 }) as SpeakingAnswer;
      const greeting = getGreeting(settings, q.greetingId);
      return (
        <div className="stack-sm">
          {greeting && (
            <div className="greeting-card">
              <strong>Câu chào · {greeting.label}</strong>
              {greeting.text}
            </div>
          )}
          <div className="answer-line" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.75 }}>
            <div className="tiny muted row" style={{ gap: 5, marginBottom: 5 }}>
              <Mic size={13} /> Bản chép lời · {formatDuration(speaking.durationSec || 0)}
            </div>
            {speaking.transcript?.trim() || <span className="muted">(Chưa có bản chép lời)</span>}
          </div>
          {speaking.turns && speaking.turns.length > 0 && (
            <details className="spx-transcript-details">
              <summary>Bản chép lời theo từng phần ({speaking.turns.length} lượt)</summary>
              <div className="stack-sm" style={{ marginTop: 10 }}>
                {speaking.turns.map((turn) => (
                  <div key={turn.id} className="spx-turn">
                    <div className="tiny muted">Part {turn.part} · {formatDuration(turn.durationSec || 0)}</div>
                    <div className="strong" style={{ marginTop: 2 }}>{turn.question}</div>
                    <div className="small" style={{ marginTop: 4, whiteSpace: 'pre-wrap' }}>{turn.answer || '(chưa trả lời)'}</div>
                  </div>
                ))}
              </div>
            </details>
          )}
          {speaking.feedback?.trim() && (
            <div className="answer-line">
              <div className="tiny muted row" style={{ gap: 5, marginBottom: 5 }}>
                <Sparkles size={13} /> Nhận xét của giám khảo AI
              </div>
              <RichText text={speaking.feedback} />
            </div>
          )}
          {speaking.audioDataUrl && <audio className="media-audio" controls src={speaking.audioDataUrl} />}
          {speaking.followUpNotes?.trim() && (
            <div className="answer-line">
              <div className="tiny muted">Ghi chú follow-up</div>
              {speaking.followUpNotes}
            </div>
          )}
          {q.followUps.filter(Boolean).length > 0 && (
            <div className="pill-note">
              <Info />
              <span>
                <strong>Câu hỏi follow-up:</strong> {q.followUps.filter(Boolean).join(' · ')}
              </span>
            </div>
          )}
          {q.sampleAnswer && (
            <div className="pill-note">
              <Info />
              <span>
                <strong>Bài nói mẫu:</strong> <RichText text={q.sampleAnswer} />
              </span>
            </div>
          )}
        </div>
      );
    }

    if (q.type === 'coding') {
      const coding = (value && typeof value === 'object' ? value : { code: '' }) as CodingAnswer;
      return (
        <div className="stack-sm">
          <CodeEditor value={coding.code || ''} language={q.language} readOnly minHeight={150} filename={codeFilename(exportBaseName(exam, attempt), index, q)} />
          {q.expectedOutput && (
            <div className="answer-line">
              <div className="tiny muted">Kết quả / test mong đợi</div>
              <span className="mono small">{q.expectedOutput}</span>
            </div>
          )}
          {q.starterCode && (
            <div className="pill-note">
              <Info />
              <span>Code khởi tạo ban đầu đã được cung cấp trong lúc làm bài. Tệp code hoàn chỉnh được lưu khi nộp bài.</span>
            </div>
          )}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="stack-lg">
      <PageHead
        eyebrow="Kết quả bài làm"
        title={exam.title}
        description={`Nộp lúc ${formatDateTime(attempt.submittedAt)} · Thời gian làm bài ${formatDuration(attempt.timeSpentSec)}`}
        actions={
          <>
            <Button variant="ghost" icon={<ArrowLeft />} onClick={() => navigate('history')}>
              Lịch sử
            </Button>
            {examExists && (
              <Button variant="secondary" icon={<RefreshCw />} onClick={() => navigate({ name: 'exam-runner', examId: attempt.examId })}>
                Làm lại
              </Button>
            )}
            <Button
              variant="primary"
              icon={exporting === 'md' ? undefined : <Download />}
              onClick={() => void exportFiles(['md'])}
              disabled={Boolean(exporting)}
            >
              {exporting === 'md' ? 'Đang tạo tệp...' : 'Tải bài làm (.md)'}
            </Button>
          </>
        }
      />

      <section className="card result-hero">
        <ProgressRing
          value={percent}
          size={150}
          stroke={12}
          label={`${percent.toFixed(0)}%`}
          sub="hoàn thành"
          color={passed ? '#34d399' : '#fb7185'}
        />
        <div style={{ minWidth: 0 }}>
          <div className="row wrap" style={{ gap: 8, marginBottom: 8 }}>
            <Badge tone={passed ? 'success' : 'rose'} icon={passed ? <CheckCircle2 /> : <TriangleAlert />}>
              {passed ? 'Đạt' : 'Chưa đạt'} · ngưỡng {settings.grading.passPercent}%
            </Badge>
            <Badge tone="slate">{exam.subject || 'Tổng hợp'}</Badge>
            <Badge tone="cyan">{answered}/{exam.questions.length} câu đã làm</Badge>
            {attempt.candidate?.examCode && <Badge tone="amber">Mã đề {attempt.candidate.examCode}</Badge>}
            {attempt.candidate?.sbd && <Badge tone="slate">SBD {attempt.candidate.sbd}</Badge>}
          </div>
          <div className="small muted" style={{ marginBottom: 8 }}>
            Thí sinh: <strong>{attempt.candidate?.name || attempt.candidate?.id || settings.displayName || 'Học viên'}</strong>
            {attempt.candidate?.id ? ` · ID: ${attempt.candidate.id}` : ''}
          </div>
          <div className="result-score">
            {scoreLabel(scaled)} <span style={{ fontSize: '0.42em', color: 'var(--muted)', fontWeight: 600 }}>/ {settings.grading.scoreScale}</span>
          </div>
          <p className="muted" style={{ marginTop: 6 }}>
            Điểm quy đổi theo thang {settings.grading.scoreScale} · Tổng điểm thô {scoreLabel(total)}/{scoreLabel(attempt.maxScore)} · Tự động {scoreLabel(attempt.autoScore)}/{scoreLabel(attempt.maxScore)}
          </p>
          <div className="row wrap" style={{ gap: 16, marginTop: 14 }}>
            <span className="row small" style={{ gap: 6 }}><Clock size={15} color="var(--accent-2)" /> {formatDuration(attempt.timeSpentSec)}</span>
            <span className="row small" style={{ gap: 6 }}><ListChecks size={15} color="var(--accent-2)" /> {answered}/{exam.questions.length} câu</span>
            <span className="row small" style={{ gap: 6 }}><Award size={15} color="var(--accent-2)" /> {exam.questions.length} câu · {scoreLabel(attempt.maxScore)} điểm</span>
            {pendingManual.length > 0 && (
              <span className="row small" style={{ gap: 6, color: 'var(--warning)' }}>
                <TriangleAlert size={15} /> {pendingManual.length} câu chờ chấm
              </span>
            )}
          </div>
          {attempt.overallFeedback && (
            <div className="pill-note" style={{ marginTop: 14 }}>
              <Sparkles />
              <span><strong>Nhận xét tổng thể từ AI:</strong> {attempt.overallFeedback}</span>
            </div>
          )}
        </div>
      </section>

      <section className="grid grid-2" style={{ alignItems: 'start' }}>
        <div className="card card-pad stack">
          <div>
            <div className="eyebrow">Xuất bài làm</div>
            <h3 style={{ fontSize: 18, marginTop: 3 }}>Tải về để AI hoặc giáo viên chấm</h3>
            <p className="small muted" style={{ marginTop: 5 }}>
              Tệp xuất gồm đề bài, câu trả lời, đáp án tham khảo, giải thích và hướng dẫn chấm. Bản .exe tự lưu vào thư mục Downloads.
            </p>
          </div>
          <div className="row wrap">
            <Button variant="primary" icon={<Download />} onClick={() => void exportFiles(['md'])} disabled={Boolean(exporting)}>
              {exporting === 'md' ? 'Đang xuất...' : 'Markdown (.md)'}
            </Button>
            <Button variant="secondary" icon={<FileText />} onClick={() => void exportFiles(['txt'])} disabled={Boolean(exporting)}>
              {exporting === 'txt' ? 'Đang xuất...' : 'Văn bản (.txt)'}
            </Button>
            <Button variant="secondary" icon={<FileType />} onClick={() => void exportFiles(['docx'])} disabled={Boolean(exporting)}>
              {exporting === 'docx' ? 'Đang xuất...' : 'Word (.docx)'}
            </Button>
            <Button variant="secondary" icon={<FileJson />} onClick={() => void exportFiles(['json'])} disabled={Boolean(exporting)}>
              {exporting === 'json' ? 'Đang xuất...' : 'JSON'}
            </Button>
          </div>
          <div className="divider" />
          <div className="between wrap">
            <span className="small muted">Code, ảnh bài vẽ, audio và bản chép lời speaking:</span>
            <Button variant="ghost" icon={<Save />} onClick={() => void exportAssets()} disabled={Boolean(exporting)}>
              {exporting === 'assets' ? 'Đang lưu...' : 'Lưu tệp đính kèm'}
            </Button>
          </div>
        </div>

        <div className="card card-pad stack">
          <div>
            <div className="eyebrow">Chấm bài bằng AI</div>
            <h3 style={{ fontSize: 18, marginTop: 3 }}>Nhận xét chi tiết cho câu tự luận, speaking, coding</h3>
            <p className="small muted" style={{ marginTop: 5 }}>
              {activeProvider
                ? `Dùng nhà cung cấp đang chọn: ${activeProvider.name} (${activeProvider.model}). AI sẽ chấm các câu tự luận, speaking và coding, đồng thời đưa ra nhận xét tổng thể.`
                : 'Bạn chưa cấu hình nhà cung cấp AI. Hãy thêm API key để AI chấm các câu tự luận, speaking và coding.'}
            </p>
          </div>
          {aiError && (
            <div className="pill-note danger">
              <TriangleAlert />
              <span>{aiError}</span>
            </div>
          )}
          <div className="row wrap">
            {activeProvider ? (
              <Button variant="primary" icon={aiGrading ? undefined : <Bot />} onClick={() => void runAiGrading()} disabled={aiGrading}>
                {aiGrading ? (
                  <>
                    <span className="spinner" /> AI đang chấm bài...
                  </>
                ) : (
                  'AI chấm bài'
                )}
              </Button>
            ) : (
              <Button variant="primary" icon={<Sparkles />} onClick={() => navigate('settings')}>
                Cấu hình AI
              </Button>
            )}
            {!activeProvider && (
              <span className="small muted">Bạn vẫn có thể tự nhập điểm cho từng câu ở phần nhận xét bên dưới.</span>
            )}
          </div>
          <div className="pill-note">
            <Info />
            <span>
              AI chỉ đọc nội dung bài làm và đề thi. Không có dữ liệu nào được gửi đi nếu bạn không bấm nút chấm bài.
            </span>
          </div>
          <AiNote />
        </div>
      </section>

      <section className="card card-pad stack">
        <div className="between wrap">
          <div>
            <div className="eyebrow">Sửa lỗi cùng AI</div>
            <h3 style={{ fontSize: 19, marginTop: 3 }}>Phân tích đề &amp; phân tích bài làm đã làm</h3>
            <p className="small muted" style={{ marginTop: 5, maxWidth: 720 }}>
              Bấm nút để gửi toàn bộ câu hỏi, câu trả lời của bạn và hình vẽ bài làm cho AI. AI sẽ phân tích từng câu, chỉ ra lỗi sai, giải thích cách sửa và đưa ra nhận xét. Bạn cũng có thể sao chép prompt kèm các câu đã trả lời để tự gửi cho AI khác.
            </p>
          </div>
          <Toggle
            checked={settings.aiCorrection}
            onChange={(value) => updateSettings({ aiCorrection: value })}
            label={settings.aiCorrection ? 'Bật sửa lỗi cùng AI' : 'Tắt sửa lỗi cùng AI'}
          />
        </div>
        {settings.aiCorrection && (
          <>
            {analysisError && (
              <div className="pill-note danger">
                <TriangleAlert />
                <span>{analysisError}</span>
              </div>
            )}
            <div className="row wrap">
              {activeProvider ? (
                <Button variant="primary" icon={analysisBusy ? undefined : <Sparkles />} onClick={() => void runAiAnalysis()} disabled={analysisBusy}>
                  {analysisBusy ? <><span className="spinner" /> AI đang phân tích bài làm...</> : attempt.aiAnalysis ? 'Phân tích & sửa lỗi lại' : 'Phân tích & sửa lỗi bằng AI'}
                </Button>
              ) : (
                <Button variant="primary" icon={<Sparkles />} onClick={() => navigate('settings')}>Cấu hình AI</Button>
              )}
              <Button variant="secondary" icon={<FileText />} onClick={() => void copyAnalysisPrompt()}>
                Sao chép prompt kèm câu trả lời
              </Button>
            </div>
            <AiNote />
            {attempt.aiAnalysis && (
              <div className="ai-analysis-box">
                <div className="row" style={{ gap: 6, marginBottom: 8 }}>
                  <Sparkles size={15} color="var(--accent-2)" />
                  <strong>Phân tích &amp; sửa lỗi của AI</strong>
                </div>
                <RichText text={attempt.aiAnalysis} />
                <div className="tiny muted" style={{ marginTop: 10 }}>{AI_DISCLAIMER}</div>
              </div>
            )}
          </>
        )}
      </section>

      <section className="stack">
        <div className="between wrap">
          <div>
            <div className="eyebrow">Nhận xét chi tiết</div>
            <h3 style={{ fontSize: 20, marginTop: 3 }}>Bài làm từng câu</h3>
          </div>
          <span className="tiny muted">Bạn có thể tự điều chỉnh điểm các câu tự luận / speaking / coding.</span>
        </div>

        {exam.questions.map((q, index) => {
          const objective = isObjectiveQuestion(q);
          const grade = objective ? gradeQuestion(q, attempt.answers[q.id], settings.grading) : null;
          const storedScore = objective ? attempt.autoScores?.[q.id] ?? grade?.score ?? 0 : undefined;
          const manualScore = attempt.manualScores?.[q.id];
          const finalScore = objective ? storedScore ?? 0 : Number(manualScore ?? 0);
          const isCorrect = objective ? grade?.correct === true : manualScore !== undefined && finalScore >= q.points - 1e-9;
          const isWrong = objective ? grade?.correct === false && (grade?.score || 0) <= 0 : false;
          const partial = objective && !isCorrect && !isWrong && (storedScore || 0) > 0;
          const pending = !objective && manualScore === undefined;
          const cardClass = isCorrect ? 'correct' : isWrong ? 'wrong' : partial ? 'manual' : pending ? 'manual' : '';
          return (
            <article key={q.id} className={cn('card review-card', cardClass)}>
              <div className="between wrap">
                <div className="row wrap">
                  <span className="builder-qnum" style={{ width: 32, height: 32, borderRadius: 10 }}>{index + 1}</span>
                  <Badge tone={QUESTION_TYPE_COLOR[q.type]}>{QUESTION_TYPE_LABEL[q.type]}</Badge>
                  <Badge tone="slate">{scoreLabel(q.points)} điểm</Badge>
                  {objective ? (
                    isCorrect ? (
                      <Badge tone="success" icon={<CheckCircle2 />}>Đúng</Badge>
                    ) : isWrong ? (
                      <Badge tone="rose" icon={<XCircle />}>Sai</Badge>
                    ) : partial ? (
                      <Badge tone="amber">Đúng một phần</Badge>
                    ) : (
                      <Badge tone="slate">Chưa làm / 0 điểm</Badge>
                    )
                  ) : manualScore !== undefined ? (
                    <Badge tone="success" icon={<CheckCircle2 />}>Đã chấm</Badge>
                  ) : (
                    <Badge tone="amber" icon={<Clock />}>Chờ chấm</Badge>
                  )}
                </div>
                <div className="row wrap">
                  <span className="small strong">
                    {scoreLabel(finalScore)} / {scoreLabel(q.points)} điểm
                  </span>
                  {!objective && (
                    <div className="row" style={{ gap: 5 }}>
                      <span className="tiny muted">Tự chấm</span>
                      <Input
                        type="number"
                        min={0}
                        max={q.points}
                        step={0.25}
                        placeholder="—"
                        value={manualScore ?? ''}
                        onChange={(event) => setManualScore(q, event.target.value)}
                        style={{ width: 76, padding: '5px 8px', textAlign: 'center' }}
                      />
                    </div>
                  )}
                </div>
              </div>

              <RichText text={q.prompt} className="question-prompt" />
              <MediaView media={q.media} />

              <div>
                <div className="label" style={{ marginBottom: 7 }}>Bài làm & đáp án</div>
                {renderReviewAnswer(q, index)}
              </div>

              {q.explanation && (
                <div className="pill-note">
                  <Info />
                  <span>
                    <strong>Giải thích:</strong> <RichText text={q.explanation} />
                  </span>
                </div>
              )}

              {attempt.aiFeedback?.[q.id] && (
                <div className="pill-note success">
                  <Sparkles />
                  <span>
                    <strong>AI nhận xét:</strong> <RichText text={attempt.aiFeedback[q.id]} />
                  </span>
                </div>
              )}

              {!objective && q.type === 'speaking' && (
                <div className="row wrap">
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Download />}
                    onClick={async () => {
                      const speaking = (attempt.answers[q.id] || { transcript: '', durationSec: 0 }) as SpeakingAnswer;
                      if (!speaking.transcript?.trim()) {
                        toast('Chưa có bản chép lời để tải.', 'info');
                        return;
                      }
                      const base = exportBaseName(exam, attempt);
                      const res = await saveFile(`${base}-cau-${index + 1}-speaking-transcript.md`, buildSpeakingTranscriptMarkdown(q, speaking, settings, exam.title, index), {
                        encoding: 'utf8',
                        mime: 'text/markdown;charset=utf-8',
                      });
                      if (res.ok) toast('Đã tải bản chép lời speaking.', 'success');
                      else toast(`Không tải được: ${res.error || 'lỗi'}`, 'error');
                    }}
                  >
                    Tải bản chép lời
                  </Button>
                  {(() => {
                    const speaking = attempt.answers[q.id] as SpeakingAnswer | undefined;
                    if (!speaking?.audioDataUrl) return null;
                    const base = exportBaseName(exam, attempt);
                    return (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Save />}
                        onClick={async () => {
                          const filename = speakingAudioFilename(base, index, speaking);
                          const res = await saveDataUrl(filename, speaking.audioDataUrl!);
                          if (res.ok) toast(`Đã lưu audio: ${filename}`, 'success');
                          else toast(`Không lưu được audio: ${res.error || 'lỗi'}`, 'error');
                        }}
                      >
                        Tải audio
                      </Button>
                    );
                  })()}
                  <CopyButton text={((attempt.answers[q.id] as SpeakingAnswer | undefined)?.transcript || '')} label="Sao chép bản chép lời" />
                </div>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}
