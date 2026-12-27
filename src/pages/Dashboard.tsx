import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  FilePlus2,
  FileText,
  Flame,
  FolderOpen,
  Globe2,
  GraduationCap,
  Map as MapIcon,
  Network,
  Play,
  Plus,
  Sparkles,
  Star,
  Target,
  Trophy,
  Upload,
} from 'lucide-react';
import { useAppStore } from '../store';
import {
  createEmptyExam,
  formatDate,
  formatDateTime,
  formatDuration,
  truncate,
} from '../lib/utils';
import {
  getAttemptPercent,
  getAttemptTotal,
  getScaledScore,
  isAttemptPassed,
  scoreLabel,
} from '../lib/grading';
import { Badge, Button, EmptyState, Input, ProgressBar, ProgressRing } from '../components/ui';
import { Countdown } from '../components/Countdown';
import { findSubject } from '../lib/subjects';

function greetingForHour(): string {
  const hour = new Date().getHours();
  if (hour < 11) return 'Chào buổi sáng';
  if (hour < 14) return 'Chào buổi trưa';
  if (hour < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

function computeStreak(dates: string[]): number {
  const days = new Set(dates.map((value) => new Date(value).toDateString()));
  if (!days.size) return 0;
  let streak = 0;
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  if (!days.has(cursor.toDateString())) cursor.setDate(cursor.getDate() - 1);
  while (days.has(cursor.toDateString())) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function Dashboard() {
  const settings = useAppStore((state) => state.settings);
  const exams = useAppStore((state) => state.exams);
  const attempts = useAppStore((state) => state.attempts);
  const tasks = useAppStore((state) => state.tasks);
  const goals = useAppStore((state) => state.goals);
  const roadmaps = useAppStore((state) => state.roadmaps);
  const documents = useAppStore((state) => state.documents);
  const learner = useAppStore((state) => state.learner);
  const navigate = useAppStore((state) => state.navigate);
  const saveExam = useAppStore((state) => state.saveExam);
  const addTask = useAppStore((state) => state.addTask);
  const updateTask = useAppStore((state) => state.updateTask);
  const toast = useAppStore((state) => state.toast);
  const [quickTask, setQuickTask] = useState('');

  const stats = useMemo(() => {
    const percents = attempts.map((attempt) => getAttemptPercent(attempt));
    const avg = percents.length ? percents.reduce((sum, value) => sum + value, 0) / percents.length : 0;
    const best = percents.length ? Math.max(...percents) : 0;
    const streak = computeStreak(attempts.map((attempt) => attempt.submittedAt));
    return { avg, best, streak };
  }, [attempts]);

  const weekActivity = useMemo(() => {
    const days: Array<{ label: string; count: number; date: Date }> = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    for (let i = 6; i >= 0; i -= 1) {
      const date = new Date(today);
      date.setDate(today.getDate() - i);
      const count = attempts.filter((attempt) => new Date(attempt.submittedAt).toDateString() === date.toDateString()).length;
      days.push({
        label: i === 0 ? 'Hôm nay' : new Intl.DateTimeFormat('vi-VN', { weekday: 'short' }).format(date),
        count,
        date,
      });
    }
    return days;
  }, [attempts]);
  const maxActivity = Math.max(1, ...weekActivity.map((day) => day.count));

  const recentExams = useMemo(
    () => [...exams].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()).slice(0, 3),
    [exams]
  );
  const recentAttempts = useMemo(
    () => [...attempts].sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()).slice(0, 4),
    [attempts]
  );
  const pendingTasks = useMemo(
    () =>
      tasks
        .filter((task) => !task.done)
        .sort((a, b) => {
          if (!a.dueDate && !b.dueDate) return 0;
          if (!a.dueDate) return 1;
          if (!b.dueDate) return -1;
          return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
        })
        .slice(0, 5),
    [tasks]
  );
  const activeGoals = useMemo(() => goals.filter((goal) => !goal.done).slice(0, 3), [goals]);
  const roadmapProgress = useMemo(() => {
    const all = roadmaps.flatMap((roadmap) => roadmap.milestones);
    if (!all.length) return 0;
    return Math.round((all.filter((item) => item.done).length / all.length) * 100);
  }, [roadmaps]);

  const quickCreateExam = () => {
    const exam = createEmptyExam('vi');
    saveExam(exam);
    navigate({ name: 'exam-builder', examId: exam.id });
  };

  const submitQuickTask = () => {
    const title = quickTask.trim();
    if (!title) return;
    addTask({
      id: `task_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      priority: 'medium',
      done: false,
      createdAt: new Date().toISOString(),
    });
    setQuickTask('');
    toast('Đã thêm nhiệm vụ mới.', 'success');
  };

  return (
    <div className="stack-lg">
      <section className="hero-card">
        <div className="eyebrow">Rynrie Studio · Exam With Me</div>
        <h2>
          {greetingForHour()}, {settings.displayName || 'Học viên'}!{' '}
          <span className="gradient-text">Học thông minh hơn mỗi ngày.</span>
        </h2>
        <p>
          Tạo đề từ tài liệu, luyện tập với AI, ghi âm speaking và theo dõi toàn bộ hành trình học tập của bạn trong một
          không gian duy nhất.
        </p>
        <div className="hero-actions">
          <Button variant="primary" size="lg" icon={<FilePlus2 />} onClick={quickCreateExam}>
            Tạo đề mới
          </Button>
          <Button variant="secondary" size="lg" icon={<Sparkles />} onClick={() => navigate('assistant')}>
            Hỏi gia sư AI
          </Button>
          {exams.length > 0 && (
            <Button variant="ghost" size="lg" icon={<Play />} onClick={() => navigate('exams')}>
              Vào phòng luyện thi
            </Button>
          )}
        </div>
      </section>

      <Countdown />

      {(learner?.favoriteSubjects?.length > 0 || learner?.examPrep?.hasExam) && (
        <section className="card card-pad stack">
          <div className="between wrap" style={{ gap: 10 }}>
            <div>
              <div className="eyebrow">Dành riêng cho bạn</div>
              <h3 style={{ fontSize: 18, marginTop: 3 }}>
                {learner?.favoriteSubjects?.length > 0 ? 'Môn yêu thích & đề xuất' : 'Kế hoạch ôn thi của bạn'}
              </h3>
            </div>
            <div className="row wrap" style={{ gap: 6 }}>
              {learner?.grade && <Badge tone="cyan" icon={<GraduationCap />}>{learner.grade}</Badge>}
              {!learner?.grade && learner?.year && <Badge tone="cyan" icon={<GraduationCap />}>{learner.year}</Badge>}
              {learner?.examPrep?.hasExam && (
                <Badge tone="amber" icon={<Target />}>
                  Ôn thi {learner.examPrep.examName}{learner.examPrep.examDate ? ` · ${formatDate(learner.examPrep.examDate)}` : ''}
                </Badge>
              )}
            </div>
          </div>
          {learner?.favoriteSubjects?.length > 0 ? (
            <div className="subject-grid">
              {learner.favoriteSubjects.map((name) => {
                const subject = findSubject(name);
                return (
                  <button
                    key={name}
                    type="button"
                    className="subject-card dashboard-subject-card"
                    onClick={() => navigate({ name: 'practice', subject: subject?.name || name })}
                    style={{ textAlign: 'left', font: 'inherit', color: 'inherit' }}
                  >
                    <div className="subject-card-top">
                      <span
                        className="subject-card-icon"
                        style={{ background: `linear-gradient(135deg, ${subject?.color || '#7c5cff'}, ${subject?.color2 || '#22d3ee'})` }}
                      >
                        <Star fill="currentColor" />
                      </span>
                      <Badge tone="amber">Yêu thích</Badge>
                    </div>
                    <div className="strong" style={{ fontSize: 15.5 }}>{subject?.name || name}</div>
                    <p className="tiny muted" style={{ lineHeight: 1.55 }}>
                      {subject?.description || 'Mở phòng luyện tập để xem các chủ đề và tính năng của môn này.'}
                    </p>
                    <div className="subject-card-topics">
                      {(subject?.topics || []).slice(0, 3).map((topic) => (
                        <span key={topic} className="subject-topic-tag">{topic}</span>
                      ))}
                    </div>
                    <div className="subject-card-foot">
                      <span className="tiny muted">Luyện môn này</span>
                      <ArrowRight size={14} />
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="pill-note">
              <Target size={15} />
              <span>
                Kế hoạch ôn thi{learner?.examPrep?.examName ? ` ${learner.examPrep.examName}` : ''} đã được tạo trong mục Lộ trình, Nhiệm vụ và Mục tiêu.
              </span>
            </div>
          )}
        </section>
      )}

      <section className="grid grid-4">
        <div className="card stat-card">
          <div className="stat-icon">
            <FileText />
          </div>
          <div>
            <div className="stat-value">{exams.length}</div>
            <div className="stat-label">Đề thi đã tạo</div>
          </div>
        </div>
        <div className="card stat-card">
          <div className="stat-icon" style={{ background: 'var(--info-soft)', color: 'var(--info)' }}>
            <BookOpenCheck />
          </div>
          <div>
            <div className="stat-value">{attempts.length}</div>
            <div className="stat-label">Lần làm bài</div>
          </div>
        </div>
        <div className="card stat-card">
          <div className="stat-icon" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>
            <Trophy />
          </div>
          <div>
            <div className="stat-value">{stats.avg.toFixed(0)}%</div>
            <div className="stat-label">Điểm trung bình · cao nhất {stats.best.toFixed(0)}%</div>
          </div>
        </div>
        <div className="card stat-card">
          <div className="stat-icon" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}>
            <Flame />
          </div>
          <div>
            <div className="stat-value">{stats.streak} ngày</div>
            <div className="stat-label">Chuỗi ngày làm bài liên tiếp</div>
          </div>
        </div>
      </section>

      <section className="grid" style={{ gridTemplateColumns: 'minmax(0, 1.65fr) minmax(0, 1fr)', alignItems: 'start' }}>
        <div className="stack">
          <div className="card card-pad">
            <div className="between" style={{ marginBottom: 14 }}>
              <div>
                <div className="eyebrow">Thao tác nhanh</div>
                <h3 style={{ fontSize: 18, marginTop: 3 }}>Bạn muốn làm gì hôm nay?</h3>
              </div>
            </div>
            <div className="grid grid-3" style={{ gap: 10 }}>
              <button type="button" className="quick-action" onClick={() => navigate('exams')}>
                <span className="qi"><Upload /></span>
                <span>
                  <strong>Tạo đề từ file</strong>
                  <span>PDF, DOCX, TXT hoặc văn bản</span>
                </span>
              </button>
              <button type="button" className="quick-action" onClick={() => navigate('roadmaps')}>
                <span className="qi"><MapIcon /></span>
                <span>
                  <strong>Lập lộ trình</strong>
                  <span>Chia nhỏ mục tiêu học tập</span>
                </span>
              </button>
              <button type="button" className="quick-action" onClick={() => navigate('mindmaps')}>
                <span className="qi"><Network /></span>
                <span>
                  <strong>Vẽ mindmap</strong>
                  <span>Sơ đồ tư duy có hình ảnh</span>
                </span>
              </button>
              <button type="button" className="quick-action" onClick={() => navigate('documents')}>
                <span className="qi"><FolderOpen /></span>
                <span>
                  <strong>Thư viện tài liệu</strong>
                  <span>{documents.length} tài liệu đã lưu</span>
                </span>
              </button>
              <button type="button" className="quick-action" onClick={() => navigate('tasks')}>
                <span className="qi"><CheckCircle2 /></span>
                <span>
                  <strong>Nhiệm vụ</strong>
                  <span>{pendingTasks.length ? `${pendingTasks.length} việc đang chờ` : 'Không còn việc tồn đọng'}</span>
                </span>
              </button>
              <button type="button" className="quick-action" onClick={() => navigate('assistant')}>
                <span className="qi"><Sparkles /></span>
                <span>
                  <strong>Gia sư AI</strong>
                  <span>Giải thích, gợi ý, luyện tập</span>
                </span>
              </button>
              <button type="button" className="quick-action" onClick={() => navigate('study')}>
                <span className="qi"><Globe2 /></span>
                <span>
                  <strong>Phòng học tập</strong>
                  <span>Trình duyệt YouTube/Web &amp; Kho tài liệu</span>
                </span>
              </button>
            </div>
          </div>

          <div className="card card-pad">
            <div className="between" style={{ marginBottom: 14 }}>
              <div>
                <div className="eyebrow">Đề thi gần đây</div>
                <h3 style={{ fontSize: 18, marginTop: 3 }}>Tiếp tục luyện tập</h3>
              </div>
              <Button size="sm" variant="ghost" icon={<ArrowRight />} onClick={() => navigate('exams')}>
                Xem tất cả
              </Button>
            </div>
            {recentExams.length === 0 ? (
              <EmptyState
                icon={<FilePlus2 />}
                title="Chưa có đề thi nào"
                description="Tạo đề thủ công hoặc tải lên PDF, DOCX, TXT để AI tạo đề giúp bạn."
                action={
                  <div className="row wrap" style={{ justifyContent: 'center' }}>
                    <Button variant="primary" icon={<Plus />} onClick={quickCreateExam}>
                      Tạo đề thủ công
                    </Button>
                    <Button variant="secondary" icon={<Sparkles />} onClick={() => navigate('exams')}>
                      Tạo đề bằng AI
                    </Button>
                  </div>
                }
              />
            ) : (
              <div className="stack-sm">
                {recentExams.map((exam) => {
                  const totalPoints = exam.questions.reduce((sum, q) => sum + q.points, 0);
                  return (
                    <div key={exam.id} className="doc-row" style={{ flexWrap: 'wrap' }}>
                      <span className="doc-icon"><FileText /></span>
                      <div className="grow" style={{ minWidth: 180 }}>
                        <div className="strong line-clamp-1">{exam.title}</div>
                        <div className="tiny muted">
                          {exam.subject || 'Tổng hợp'} · {exam.questions.length} câu · {totalPoints} điểm · {exam.durationMinutes} phút
                        </div>
                      </div>
                      <div className="row">
                        <Button size="sm" variant="ghost" onClick={() => navigate({ name: 'exam-builder', examId: exam.id })}>
                          Sửa
                        </Button>
                        <Button size="sm" variant="primary" icon={<Play />} onClick={() => navigate({ name: 'exam-runner', examId: exam.id })}>
                          Làm bài
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="card card-pad">
            <div className="between" style={{ marginBottom: 14 }}>
              <div>
                <div className="eyebrow">Hoạt động 7 ngày</div>
                <h3 style={{ fontSize: 18, marginTop: 3 }}>Nhịp học tập của bạn</h3>
              </div>
              <Badge tone="cyan" icon={<CalendarDays />}>{attempts.length} lần làm bài</Badge>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, height: 150, padding: '8px 4px 0' }}>
              {weekActivity.map((day) => (
                <div key={day.date.toISOString()} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 7, height: '100%', justifyContent: 'flex-end' }}>
                  <span className="tiny muted">{day.count > 0 ? day.count : ''}</span>
                  <div
                    style={{
                      width: '100%',
                      maxWidth: 46,
                      height: `${Math.max(6, (day.count / maxActivity) * 100)}%`,
                      borderRadius: 10,
                      background: day.count > 0 ? 'linear-gradient(180deg, var(--accent-2), var(--accent))' : 'var(--surface-2)',
                      border: '1px solid var(--border)',
                      transition: 'height 0.4s ease',
                    }}
                    title={`${day.count} lần làm bài`}
                  />
                  <span className="tiny muted" style={{ whiteSpace: 'nowrap' }}>{day.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="stack">
          <div className="card card-pad">
            <div className="between" style={{ marginBottom: 12 }}>
              <div>
                <div className="eyebrow">Việc cần làm</div>
                <h3 style={{ fontSize: 18, marginTop: 3 }}>Nhiệm vụ ưu tiên</h3>
              </div>
              <Button size="sm" variant="ghost" icon={<ArrowRight />} onClick={() => navigate('tasks')}>
                Tất cả
              </Button>
            </div>
            <div className="row" style={{ marginBottom: 12 }}>
              <Input
                placeholder="Thêm việc nhanh..."
                value={quickTask}
                onChange={(event) => setQuickTask(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') submitQuickTask();
                }}
              />
              <Button variant="primary" icon={<Plus />} onClick={submitQuickTask} disabled={!quickTask.trim()}>
                Thêm
              </Button>
            </div>
            {pendingTasks.length === 0 ? (
              <div className="pill-note success">
                <CheckCircle2 />
                <span>Không còn nhiệm vụ nào đang chờ. Tuyệt vời!</span>
              </div>
            ) : (
              <div className="stack-sm">
                {pendingTasks.map((task) => (
                  <div key={task.id} className="row" style={{ alignItems: 'flex-start', padding: '7px 0' }}>
                    <button
                      type="button"
                      onClick={() => updateTask(task.id, { done: true })}
                      style={{ border: 'none', background: 'transparent', padding: 0, color: 'var(--muted)', marginTop: 2 }}
                      title="Đánh dấu hoàn thành"
                    >
                      <Circle size={18} />
                    </button>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div className="small strong" style={{ lineHeight: 1.45 }}>{task.title}</div>
                      <div className="tiny muted">
                        {task.dueDate ? `Hạn: ${formatDateTime(task.dueDate)}` : 'Không đặt hạn'}
                        {task.priority === 'high' ? ' · Ưu tiên cao' : ''}
                      </div>
                    </div>
                    {task.dueDate && new Date(task.dueDate).getTime() < Date.now() && (
                      <Badge tone="rose">Quá hạn</Badge>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card card-pad">
            <div className="between" style={{ marginBottom: 12 }}>
              <div>
                <div className="eyebrow">Mục tiêu</div>
                <h3 style={{ fontSize: 18, marginTop: 3 }}>Tiến độ mục tiêu</h3>
              </div>
              <Button size="sm" variant="ghost" icon={<ArrowRight />} onClick={() => navigate('goals')}>
                Quản lý
              </Button>
            </div>
            {activeGoals.length === 0 ? (
              <div className="pill-note">
                <Target />
                <span>Chưa có mục tiêu đang theo đuổi. Hãy đặt mục tiêu đầu tiên để có động lực mỗi ngày.</span>
              </div>
            ) : (
              <div className="stack">
                {activeGoals.map((goal) => (
                  <div key={goal.id} className="stack-sm">
                    <div className="between">
                      <span className="small strong line-clamp-1">{goal.title}</span>
                      <span className="tiny muted">{goal.progress}%</span>
                    </div>
                    <ProgressBar value={goal.progress} tone={goal.progress >= 70 ? 'success' : goal.progress >= 35 ? undefined : 'warning'} thin />
                    {goal.targetDate && <span className="tiny muted">Hạn: {formatDate(goal.targetDate)}</span>}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card card-pad">
            <div className="row" style={{ gap: 16 }}>
              <ProgressRing value={roadmapProgress} size={92} stroke={9} label={`${roadmapProgress}%`} sub="lộ trình" />
              <div className="grow">
                <div className="eyebrow">Lộ trình học tập</div>
                <h3 style={{ fontSize: 17, margin: '3px 0 5px' }}>{roadmaps.length ? `${roadmaps.length} lộ trình đang có` : 'Chưa có lộ trình'}</h3>
                <p className="tiny muted" style={{ lineHeight: 1.6 }}>
                  {roadmaps.length
                    ? 'Tiếp tục hoàn thành các cột mốc để tiến gần mục tiêu hơn.'
                    : 'Tạo lộ trình đầu tiên để biến mục tiêu lớn thành các bước nhỏ.'}
                </p>
                <Button size="sm" variant="secondary" icon={<MapIcon />} style={{ marginTop: 10 }} onClick={() => navigate('roadmaps')}>
                  {roadmaps.length ? 'Xem lộ trình' : 'Tạo lộ trình'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {recentAttempts.length > 0 && (
        <section className="card card-pad">
          <div className="between" style={{ marginBottom: 14 }}>
            <div>
              <div className="eyebrow">Lịch sử gần đây</div>
              <h3 style={{ fontSize: 18, marginTop: 3 }}>Kết quả các lần làm bài</h3>
            </div>
            <Button size="sm" variant="ghost" icon={<ArrowRight />} onClick={() => navigate('history')}>
              Xem lịch sử
            </Button>
          </div>
          <div className="grid grid-2" style={{ gap: 12 }}>
            {recentAttempts.map((attempt) => {
              const percent = getAttemptPercent(attempt);
              const passed = isAttemptPassed(attempt, settings.grading);
              return (
                <button
                  key={attempt.id}
                  type="button"
                  className="doc-row"
                  style={{ textAlign: 'left', cursor: 'pointer', width: '100%' }}
                  onClick={() => navigate({ name: 'result', attemptId: attempt.id })}
                >
                  <span className="doc-icon" style={{ background: passed ? 'var(--success-soft)' : 'var(--danger-soft)', color: passed ? 'var(--success)' : 'var(--danger)' }}>
                    {passed ? <CheckCircle2 /> : <Clock />}
                  </span>
                  <span className="grow" style={{ minWidth: 0 }}>
                    <span className="strong line-clamp-1" style={{ display: 'block' }}>{attempt.examTitle}</span>
                    <span className="tiny muted" style={{ display: 'block' }}>
                      {formatDateTime(attempt.submittedAt)} · {formatDuration(attempt.timeSpentSec)}
                    </span>
                  </span>
                  <span style={{ textAlign: 'right', flex: '0 0 auto' }}>
                    <span className="strong" style={{ display: 'block', color: passed ? 'var(--success)' : 'var(--danger)' }}>
                      {scoreLabel(getScaledScore(attempt, settings.grading.scoreScale))}/{settings.grading.scoreScale}
                    </span>
                    <span className="tiny muted">
                      {scoreLabel(getAttemptTotal(attempt))}/{scoreLabel(attempt.maxScore)} điểm · {percent.toFixed(0)}%
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
