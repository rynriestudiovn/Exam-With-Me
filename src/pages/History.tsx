import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  History as HistoryIcon,
  Search,
  Timer,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { useAppStore } from '../store';
import { formatDateTime, formatDuration } from '../lib/utils';
import {
  getAttemptPercent,
  getAttemptTotal,
  getScaledScore,
  isAttemptPassed,
  isObjectiveQuestion,
  scoreLabel,
} from '../lib/grading';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  IconButton,
  Input,
  PageHead,
  ProgressBar,
  Select,
} from '../components/ui';

export function History() {
  const attempts = useAppStore((state) => state.attempts);
  const settings = useAppStore((state) => state.settings);
  const deleteAttempt = useAppStore((state) => state.deleteAttempt);
  const navigate = useAppStore((state) => state.navigate);
  const toast = useAppStore((state) => state.toast);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const stats = useMemo(() => {
    const percents = attempts.map((attempt) => getAttemptPercent(attempt));
    const avg = percents.length ? percents.reduce((sum, value) => sum + value, 0) / percents.length : 0;
    const best = percents.length ? Math.max(...percents) : 0;
    const totalTime = attempts.reduce((sum, attempt) => sum + (attempt.timeSpentSec || 0), 0);
    return { avg, best, totalTime };
  }, [attempts]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return [...attempts]
      .filter((attempt) => {
        if (query && !attempt.examTitle.toLowerCase().includes(query)) return false;
        if (filter === 'passed') return isAttemptPassed(attempt, settings.grading);
        if (filter === 'failed') return !isAttemptPassed(attempt, settings.grading);
        if (filter === 'pending') {
          const subjective = attempt.examSnapshot.questions.filter((q) => !isObjectiveQuestion(q));
          return subjective.some((q) => attempt.manualScores?.[q.id] === undefined);
        }
        return true;
      })
      .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
  }, [attempts, search, filter, settings.grading]);

  return (
    <div>
      <PageHead
        eyebrow="Hành trình học tập"
        title="Lịch sử làm bài"
        description="Xem lại toàn bộ bài đã nộp, theo dõi điểm số và mở lại bài làm để xuất tệp hoặc nhờ AI chấm."
        actions={
          <Button variant="primary" icon={<ArrowRight />} onClick={() => navigate('exams')}>
            Làm bài mới
          </Button>
        }
      />

      {attempts.length > 0 && (
        <div className="grid grid-4" style={{ marginBottom: 20 }}>
          <div className="card stat-card">
            <div className="stat-icon"><HistoryIcon /></div>
            <div>
              <div className="stat-value">{attempts.length}</div>
              <div className="stat-label">Tổng số lần làm bài</div>
            </div>
          </div>
          <div className="card stat-card">
            <div className="stat-icon" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}><Award /></div>
            <div>
              <div className="stat-value">{stats.avg.toFixed(0)}%</div>
              <div className="stat-label">Điểm trung bình</div>
            </div>
          </div>
          <div className="card stat-card">
            <div className="stat-icon" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}><CheckCircle2 /></div>
            <div>
              <div className="stat-value">{stats.best.toFixed(0)}%</div>
              <div className="stat-label">Kết quả cao nhất</div>
            </div>
          </div>
          <div className="card stat-card">
            <div className="stat-icon" style={{ background: 'var(--info-soft)', color: 'var(--info)' }}><Timer /></div>
            <div>
              <div className="stat-value">{formatDuration(stats.totalTime)}</div>
              <div className="stat-label">Tổng thời gian luyện tập</div>
            </div>
          </div>
        </div>
      )}

      {attempts.length === 0 ? (
        <EmptyState
          icon={<HistoryIcon />}
          title="Chưa có lịch sử làm bài"
          description="Sau khi nộp bài, kết quả sẽ xuất hiện tại đây để bạn xem lại, tải về hoặc nhờ AI chấm chi tiết."
          action={
            <Button variant="primary" icon={<ArrowRight />} onClick={() => navigate('exams')}>
              Chọn đề để làm bài
            </Button>
          }
        />
      ) : (
        <div className="stack">
          <div className="between wrap" style={{ gap: 12 }}>
            <div className="input-icon" style={{ width: 'min(320px, 100%)' }}>
              <Search />
              <Input placeholder="Tìm theo tên đề thi..." value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
            <div style={{ width: 220 }}>
              <Select value={filter} onChange={(event) => setFilter(event.target.value)}>
                <option value="all">Tất cả bài làm</option>
                <option value="passed">Đạt</option>
                <option value="failed">Chưa đạt</option>
                <option value="pending">Còn câu chờ chấm</option>
              </Select>
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<Search />}
              title="Không tìm thấy bài làm phù hợp"
              description="Hãy thử từ khóa khác hoặc đổi bộ lọc."
            />
          ) : (
            <div className="stack-sm">
              {filtered.map((attempt) => {
                const percent = getAttemptPercent(attempt);
                const passed = isAttemptPassed(attempt, settings.grading);
                const scaled = getScaledScore(attempt, settings.grading.scoreScale);
                const subjective = attempt.examSnapshot.questions.filter((q) => !isObjectiveQuestion(q));
                const pending = subjective.filter((q) => attempt.manualScores?.[q.id] === undefined).length;
                return (
                  <article key={attempt.id} className="card card-pad card-hover" style={{ padding: 18 }}>
                    <div className="row wrap" style={{ alignItems: 'flex-start', gap: 14 }}>
                      <div className="stat-icon" style={{ background: passed ? 'var(--success-soft)' : 'var(--danger-soft)', color: passed ? 'var(--success)' : 'var(--danger)' }}>
                        {passed ? <CheckCircle2 /> : <TriangleAlert />}
                      </div>
                      <div className="grow" style={{ minWidth: 220 }}>
                        <div className="row wrap" style={{ gap: 6, marginBottom: 4 }}>
                          <h3 style={{ fontSize: 16.5 }}>{attempt.examTitle}</h3>
                          <Badge tone={passed ? 'success' : 'rose'}>{passed ? 'Đạt' : 'Chưa đạt'}</Badge>
                          {pending > 0 && <Badge tone="amber">{pending} câu chờ chấm</Badge>}
                          {attempt.status === 'graded' && pending === 0 && <Badge tone="cyan">Đã chấm đủ</Badge>}
                        </div>
                        <div className="exam-meta">
                          <span><Clock /> {formatDateTime(attempt.submittedAt)}</span>
                          <span><Timer /> {formatDuration(attempt.timeSpentSec)}</span>
                          <span><Award /> {scoreLabel(getAttemptTotal(attempt))}/{scoreLabel(attempt.maxScore)} điểm thô</span>
                        </div>
                        <div style={{ maxWidth: 360, marginTop: 10 }}>
                          <ProgressBar value={percent} tone={passed ? 'success' : 'danger'} thin />
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', flex: '0 0 auto', minWidth: 110 }}>
                        <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 24, lineHeight: 1.1 }}>
                          {scoreLabel(scaled)}<span className="muted" style={{ fontSize: 13, fontWeight: 500 }}>/{settings.grading.scoreScale}</span>
                        </div>
                        <div className="tiny muted">{percent.toFixed(0)}% hoàn thành</div>
                      </div>
                      <div className="row" style={{ flex: '0 0 auto', alignSelf: 'center' }}>
                        <Button size="sm" variant="primary" icon={<ArrowRight />} onClick={() => navigate({ name: 'result', attemptId: attempt.id })}>
                          Xem chi tiết
                        </Button>
                        <IconButton label="Xóa bài làm" onClick={() => setDeleteTarget(attempt.id)}>
                          <Trash2 />
                        </IconButton>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xóa bài làm?"
        message="Bài làm này sẽ bị xóa khỏi lịch sử và không thể khôi phục. Các tệp đã tải về máy vẫn được giữ nguyên."
        confirmLabel="Xóa bài làm"
        tone="danger"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteAttempt(deleteTarget);
            toast('Đã xóa bài làm khỏi lịch sử.', 'success');
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
