import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Clock,
  Eye,
  Globe2,
  Play,
  RefreshCw,
  Search,
  Send,
  Share2,
  Timer,
  Trophy,
  Users,
} from 'lucide-react';
import type {
  CommunityExamDetail,
  CommunityExamSummary,
  Exam,
  LeaderboardEntry,
} from '../types';
import { useAppStore } from '../store';
import {
  QUESTION_TYPE_COLOR,
  QUESTION_TYPE_LABEL,
  formatDateTime,
  formatDuration,
  languageLabel,
  uid,
} from '../lib/utils';
import {
  getCommunityAttempts,
  getCommunityExam,
  getCommunityLeaderboard,
  listCommunityExams,
  shareCommunityExam,
} from '../lib/community';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHead,
  RichText,
  Select,
  Spinner,
  Toggle,
} from '../components/ui';

const METRIC_LABEL: Record<'score' | 'time' | 'accuracy', string> = {
  score: 'Điểm cao nhất',
  time: 'Thời gian nhanh nhất',
  accuracy: 'Độ chính xác cao nhất',
};

export function Community() {
  const localExams = useAppStore((state) => state.exams);
  const settings = useAppStore((state) => state.settings);
  const saveExam = useAppStore((state) => state.saveExam);
  const navigate = useAppStore((state) => state.navigate);
  const toast = useAppStore((state) => state.toast);

  const [items, setItems] = useState<CommunityExamSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [preview, setPreview] = useState<CommunityExamDetail | null>(null);

  const [boardFor, setBoardFor] = useState<CommunityExamSummary | null>(null);
  const [boardLoading, setBoardLoading] = useState(false);
  const [board, setBoard] = useState<LeaderboardEntry[]>([]);
  const [boardMetric, setBoardMetric] = useState<'score' | 'time' | 'accuracy'>('score');

  const [shareOpen, setShareOpen] = useState(false);
  const [shareExamId, setShareExamId] = useState('');
  const [author, setAuthor] = useState(settings.displayName || '');
  const [limitMode, setLimitMode] = useState<'unlimited' | 'limited'>('unlimited');
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [leaderboardOn, setLeaderboardOn] = useState(true);
  const [shareMetric, setShareMetric] = useState<'score' | 'time' | 'accuracy'>('score');
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState('');

  const [startingId, setStartingId] = useState('');

  const load = async () => {
    setLoading(true);
    const result = await listCommunityExams();
    if (result.ok && result.data) {
      setItems(result.data.exams);
      setError('');
    } else {
      setError(result.error || 'Không tải được kho đề cộng đồng.');
    }
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return items;
    return items.filter((item) =>
      [item.title, item.subject, item.author, item.description].some((value) => String(value || '').toLowerCase().includes(query))
    );
  }, [items, search]);

  const openShare = () => {
    setShareError('');
    setAuthor(settings.displayName || '');
    setShareExamId(localExams[0]?.id || '');
    setLimitMode('unlimited');
    setMaxAttempts(3);
    setLeaderboardOn(true);
    setShareMetric('score');
    setShareOpen(true);
  };

  const submitShare = async () => {
    const exam = localExams.find((item) => item.id === shareExamId);
    if (!exam) {
      setShareError('Hãy chọn một đề trong danh sách đề của bạn.');
      return;
    }
    setShareError('');
    setSharing(true);
    // Không gửi ID nội bộ / liên kết cộng đồng cũ lên kho.
    const cleanExam: Exam = {
      ...exam,
      id: 'community-exam',
      communityId: undefined,
      tags: (exam.tags || []).filter((tag) => tag !== 'Cộng đồng'),
    };
    const result = await shareCommunityExam({
      exam: cleanExam,
      author: author.trim() || settings.displayName || 'Ẩn danh',
      maxAttempts: limitMode === 'limited' ? Math.max(1, Math.min(10000, Math.floor(maxAttempts) || 1)) : null,
      leaderboard: leaderboardOn,
      leaderboardMetric: shareMetric,
    });
    setSharing(false);
    if (!result.ok) {
      setShareError(result.error || 'Không chia sẻ được đề.');
      return;
    }
    toast('Đã chia sẻ đề lên kho cộng đồng!', 'success');
    setShareOpen(false);
    await load();
  };

  const openPreview = async (id: string) => {
    setPreviewOpen(true);
    setPreview(null);
    setPreviewLoading(true);
    const result = await getCommunityExam(id);
    setPreviewLoading(false);
    if (result.ok && result.data) {
      setPreview(result.data.exam);
    } else {
      setPreviewOpen(false);
      toast(result.error || 'Không tải được đề.', 'error');
    }
  };

  const openBoard = async (item: CommunityExamSummary) => {
    setBoardFor(item);
    setBoardMetric(item.leaderboardMetric);
    setBoard([]);
    setBoardLoading(true);
    const result = await getCommunityLeaderboard(item.id, item.leaderboardMetric);
    setBoardLoading(false);
    if (result.ok && result.data) {
      setBoard(result.data.leaderboard);
      setBoardMetric((result.data.metric as 'score' | 'time' | 'accuracy') || item.leaderboardMetric);
    } else {
      toast(result.error || 'Không tải được bảng xếp hạng.', 'error');
    }
  };

  const changeBoardMetric = async (next: 'score' | 'time' | 'accuracy') => {
    if (!boardFor) return;
    setBoardMetric(next);
    setBoardLoading(true);
    const result = await getCommunityLeaderboard(boardFor.id, next);
    setBoardLoading(false);
    if (result.ok && result.data) setBoard(result.data.leaderboard);
  };

  const startExam = async (item: CommunityExamSummary) => {
    setStartingId(item.id);
    try {
      const attempts = await getCommunityAttempts(item.id);
      if (attempts.ok && attempts.data) {
        const { maxAttempts: max, remaining } = attempts.data;
        if (max && remaining !== null && remaining <= 0) {
          toast(`Bạn đã dùng hết ${max} lượt làm bài cho đề này.`, 'error');
          return;
        }
      }
      const detailResult = await getCommunityExam(item.id);
      if (!detailResult.ok || !detailResult.data) {
        toast(detailResult.error || 'Không tải được đề.', 'error');
        return;
      }
      const detail = detailResult.data.exam;
      const now = new Date().toISOString();
      const clone: Exam = {
        ...detail.exam,
        id: uid('exam'),
        title: detail.exam.title,
        communityId: detail.id,
        tags: Array.from(new Set([...(detail.exam.tags || []), 'Cộng đồng'])),
        access: {
          maxAttempts: detail.maxAttempts,
          leaderboard: detail.leaderboard,
          leaderboardMetric: detail.leaderboardMetric,
        },
        createdAt: now,
        updatedAt: now,
      };
      saveExam(clone);
      setPreviewOpen(false);
      setBoardFor(null);
      navigate({ name: 'exam-runner', examId: clone.id });
    } finally {
      setStartingId('');
    }
  };

  return (
    <div>
      <PageHead
        eyebrow="Cộng đồng Rynrie"
        title="Kho đề cộng đồng"
        description="Xem trước đề do mọi người chia sẻ, làm bài ngay và leo bảng xếp hạng. Người tạo đề có thể giới hạn số lần làm bài và chọn tiêu chí xếp hạng."
        actions={
          <>
            <Button variant="ghost" icon={<RefreshCw />} onClick={() => void load()} disabled={loading}>
              Tải lại
            </Button>
            <Button variant="primary" icon={<Share2 />} onClick={openShare} disabled={!localExams.length}>
              Chia sẻ đề của tôi
            </Button>
          </>
        }
      />

      <div className="card card-pad community-search-bar">
        <div className="search-wrap grow">
          <Search size={16} />
          <Input
            placeholder="Tìm theo tên đề, môn học, tác giả..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <Badge tone="violet" icon={<Globe2 />}>{items.length} đề công khai</Badge>
      </div>

      {loading ? (
        <div className="loading-inline">
          <Spinner large />
          <span className="muted small">Đang tải kho đề cộng đồng...</span>
        </div>
      ) : error ? (
        <EmptyState
          icon={<Globe2 />}
          title="Chưa kết nối được kho đề cộng đồng"
          description={error}
          action={
            <Button variant="secondary" icon={<RefreshCw />} onClick={() => void load()}>
              Thử lại
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Users />}
          title={items.length === 0 ? 'Chưa có đề nào được chia sẻ' : 'Không tìm thấy đề phù hợp'}
          description={items.length === 0 ? 'Hãy là người đầu tiên chia sẻ đề chất lượng cho cộng đồng!' : 'Thử từ khóa khác hoặc tải lại danh sách.'}
          action={
            localExams.length > 0 ? (
              <Button variant="primary" icon={<Share2 />} onClick={openShare}>
                Chia sẻ đề của tôi
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="community-grid">
          {filtered.map((item) => (
            <article key={item.id} className="card community-card">
              <div className="row wrap" style={{ gap: 6, marginBottom: 8 }}>
                <Badge tone="violet">{item.subject || 'Tổng hợp'}</Badge>
                <Badge tone="cyan">{languageLabel(item.language)}</Badge>
                {item.leaderboard && <Badge tone="amber" icon={<Trophy />}>{METRIC_LABEL[item.leaderboardMetric]}</Badge>}
              </div>
              <h3>{item.title}</h3>
              {item.description && <p className="small muted line-clamp-2" style={{ marginTop: 4 }}>{item.description}</p>}
              <div className="community-meta">
                <span><Users size={13} /> {item.author}</span>
                <span><Clock size={13} /> {item.questionCount} câu · {item.durationMinutes} phút</span>
                <span><Timer size={13} /> {item.maxAttempts ? `Tối đa ${item.maxAttempts} lượt/người` : 'Không giới hạn lượt'}</span>
                <span><Award size={13} /> {item.attemptCount || 0} lượt làm</span>
              </div>
              <div className="row wrap" style={{ gap: 6, marginTop: 10 }}>
                <Button size="sm" variant="secondary" icon={<Eye />} onClick={() => void openPreview(item.id)}>
                  Xem trước
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  icon={<Play />}
                  disabled={startingId === item.id}
                  onClick={() => void startExam(item)}
                >
                  {startingId === item.id ? 'Đang mở...' : 'Làm bài ngay'}
                </Button>
                <Button size="sm" variant="ghost" icon={<Trophy />} onClick={() => void openBoard(item)}>
                  Bảng xếp hạng
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Xem trước đề */}
      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={preview?.title || 'Xem trước đề'}
        subtitle={preview ? `${preview.subject || 'Tổng hợp'} · ${preview.questionCount} câu · ${preview.durationMinutes} phút · ${preview.author}` : undefined}
        size="xl"
        footer={
          preview ? (
            <>
              <Button variant="ghost" onClick={() => setPreviewOpen(false)}>
                Đóng
              </Button>
              <Button
                variant="secondary"
                icon={<Trophy />}
                onClick={() => {
                  setPreviewOpen(false);
                  void openBoard(preview);
                }}
              >
                Bảng xếp hạng
              </Button>
              <Button
                variant="primary"
                icon={<Play />}
                disabled={startingId === preview.id}
                onClick={() => void startExam(preview)}
              >
                {startingId === preview.id ? 'Đang mở...' : 'Làm bài ngay'}
              </Button>
            </>
          ) : undefined
        }
      >
        {previewLoading || !preview ? (
          <div className="loading-inline">
            <Spinner large />
            <span className="muted small">Đang tải đề...</span>
          </div>
        ) : (
          <div className="stack">
            <div className="row wrap" style={{ gap: 6 }}>
              <Badge tone="cyan">{preview.questionCount} câu</Badge>
              <Badge tone="amber">{preview.durationMinutes} phút</Badge>
              <Badge tone="slate">{preview.maxAttempts ? `Tối đa ${preview.maxAttempts} lượt` : 'Không giới hạn lượt'}</Badge>
              {preview.leaderboard && <Badge tone="violet"><Trophy size={12} /> {METRIC_LABEL[preview.leaderboardMetric]}</Badge>}
            </div>
            {preview.description && <p className="muted small">{preview.description}</p>}
            {(preview.exam.sections || []).map((section, sIndex) => (
              <div key={section.id} className="preview-section">
                <div className="row wrap" style={{ gap: 6, marginBottom: 6 }}>
                  <Badge tone="cyan">Phần {sIndex + 1}</Badge>
                  <strong>{section.title || `Phần ${sIndex + 1}`}</strong>
                  <span className="tiny muted">{section.questionIds.length} câu</span>
                </div>
                {section.description && <p className="small muted">{section.description}</p>}
                {section.kind !== 'listening' && section.passage?.trim() && (
                  <div className="preview-passage">
                    <div className="tiny muted" style={{ marginBottom: 4 }}>Bài đọc (Reading)</div>
                    <RichText text={section.passage} className="small" />
                  </div>
                )}
                {section.kind !== 'reading' && section.listening?.audio && (
                  <div className="pill-note" style={{ marginTop: 4 }}>
                    <span>Bài nghe: {section.listening.introTitle || section.title || 'Audio'} · {section.listening.maxPlays ? `Tối đa ${section.listening.maxPlays} lần` : 'Không giới hạn số lần nghe'}</span>
                  </div>
                )}
              </div>
            ))}
            <div className="stack-sm">
              {preview.exam.questions.map((q, index) => (
                <div key={q.id} className="preview-question">
                  <div className="row wrap" style={{ gap: 6, marginBottom: 4 }}>
                    <span className="builder-qnum" style={{ width: 26, height: 26, fontSize: 11 }}>{index + 1}</span>
                    <Badge tone={QUESTION_TYPE_COLOR[q.type]}>{QUESTION_TYPE_LABEL[q.type]}</Badge>
                    <Badge tone="slate">{q.points} điểm</Badge>
                  </div>
                  <RichText text={q.prompt} className="small" />
                  {(q.type === 'mcq' || q.type === 'listening') && (
                    <div className="tiny muted" style={{ marginTop: 4 }}>
                      {q.options.map((option, i) => `${'ABCDEF'[i]}. ${option}`).join('  ·  ')}
                    </div>
                  )}
                  {q.type === 'fillblank' && (
                    <div className="tiny muted" style={{ marginTop: 4 }}>
                      {q.blanks.length} chỗ trống{(q.wordBank || []).length ? ` · Kéo thả ${q.wordBank!.length} từ` : ' · Tự nhập đáp án'}
                    </div>
                  )}
                  {q.type === 'essay' && (
                    <div className="tiny muted" style={{ marginTop: 4 }}>
                      Viết luận trên giấy A4/giấy note{q.minWords ? ` · Tối thiểu ${q.minWords} từ` : ''}{q.requireImage ? ' · Cần vẽ/chụp ảnh' : ''}
                    </div>
                  )}
                  {q.type === 'speaking' && (
                    <div className="tiny muted" style={{ marginTop: 4 }}>Speaking · {q.speakSeconds}s</div>
                  )}
                  {q.type === 'coding' && (
                    <div className="tiny muted" style={{ marginTop: 4 }}>Code · {q.language}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      {/* Bảng xếp hạng */}
      <Modal
        open={Boolean(boardFor)}
        onClose={() => setBoardFor(null)}
        title={`Bảng xếp hạng — ${boardFor?.title || ''}`}
        subtitle="Xếp hạng theo kết quả làm bài của những người đã nộp."
        size="lg"
        footer={
          <Button variant="ghost" onClick={() => setBoardFor(null)}>
            Đóng
          </Button>
        }
      >
        <div className="stack">
          <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
            <span className="small muted">Tiêu chí xếp hạng:</span>
            <Select
              value={boardMetric}
              onChange={(event) => void changeBoardMetric(event.target.value as 'score' | 'time' | 'accuracy')}
              style={{ width: 220 }}
            >
              <option value="score">Điểm cao nhất</option>
              <option value="time">Thời gian nhanh nhất</option>
              <option value="accuracy">Độ chính xác cao nhất</option>
            </Select>
          </div>
          {boardFor && boardFor.maxAttempts && (
            <div className="pill-note">
              <span>Đề này giới hạn tối đa {boardFor.maxAttempts} lượt làm bài cho mỗi người.</span>
            </div>
          )}
          {boardLoading ? (
            <div className="loading-inline">
              <Spinner />
              <span className="muted small">Đang tải bảng xếp hạng...</span>
            </div>
          ) : board.length === 0 ? (
            <EmptyState
              icon={<Trophy />}
              title="Chưa có ai trên bảng xếp hạng"
              description="Hãy làm bài và nộp để trở thành người đầu tiên!"
              action={
                boardFor ? (
                  <Button variant="primary" icon={<Play />} onClick={() => void startExam(boardFor)}>
                    Làm bài ngay
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="leaderboard-table">
              <div className="leaderboard-row head">
                <span>#</span>
                <span>Người làm</span>
                <span>Điểm</span>
                <span>Thời gian</span>
                <span>Nộp lúc</span>
              </div>
              {board.map((entry, index) => {
                const percent = entry.maxScore > 0 ? Math.round((entry.score / entry.maxScore) * 100) : 0;
                return (
                  <div key={entry.id} className={`leaderboard-row ${index < 3 ? 'top' : ''}`}>
                    <span className="rank">
                      {index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : index + 1}
                    </span>
                    <span className="strong line-clamp-1">{entry.candidateName}</span>
                    <span>
                      {Math.round(entry.score * 100) / 100}/{Math.round(entry.maxScore * 100) / 100}
                      <span className="tiny muted"> ({percent}%)</span>
                    </span>
                    <span>{formatDuration(entry.timeSpentSec)}</span>
                    <span className="tiny muted">{formatDateTime(entry.submittedAt)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal>

      {/* Chia sẻ đề */}
      <Modal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title="Chia sẻ đề lên kho cộng đồng"
        subtitle="Mọi người có thể xem trước và làm bài ngay. Bạn có thể giới hạn số lần làm và bật bảng xếp hạng."
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShareOpen(false)}>
              Hủy
            </Button>
            <Button variant="primary" icon={<Send />} onClick={() => void submitShare()} disabled={sharing}>
              {sharing ? 'Đang chia sẻ...' : 'Chia sẻ công khai'}
            </Button>
          </>
        }
      >
        <div className="stack">
          <Field label="Chọn đề trong thư viện của bạn" required>
            <Select value={shareExamId} onChange={(event) => setShareExamId(event.target.value)}>
              <option value="">— Chọn đề —</option>
              {localExams.map((exam) => (
                <option key={exam.id} value={exam.id}>
                  {exam.title} ({exam.questions.length} câu)
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tên tác giả hiển thị công khai">
            <Input value={author} onChange={(event) => setAuthor(event.target.value)} placeholder="Ví dụ: Cô Lan" />
          </Field>
          <Field label="Giới hạn số lần làm bài cho mỗi người" hint="Không giới hạn hoặc giới hạn số lượt. Lượt được tính theo thiết bị/trình duyệt khi nộp bài.">
            <Select value={limitMode} onChange={(event) => setLimitMode(event.target.value as 'unlimited' | 'limited')}>
              <option value="unlimited">Không giới hạn số lần</option>
              <option value="limited">Giới hạn số lần</option>
            </Select>
          </Field>
          {limitMode === 'limited' && (
            <Field label="Số lần làm tối đa">
              <Input
                type="number"
                min={1}
                max={10000}
                value={maxAttempts}
                onChange={(event) => setMaxAttempts(Math.max(1, Number(event.target.value) || 1))}
              />
            </Field>
          )}
          <Field label="Bảng xếp hạng">
            <div style={{ paddingTop: 4 }}>
              <Toggle checked={leaderboardOn} onChange={setLeaderboardOn} label={leaderboardOn ? 'Bật bảng xếp hạng' : 'Tắt bảng xếp hạng'} />
            </div>
          </Field>
          {leaderboardOn && (
            <Field label="Tiêu chí xếp hạng" hint="Người làm nhanh nhất, điểm cao nhất hoặc chính xác nhất tùy bạn chọn.">
              <Select value={shareMetric} onChange={(event) => setShareMetric(event.target.value as 'score' | 'time' | 'accuracy')}>
                <option value="score">Điểm cao nhất</option>
                <option value="time">Thời gian nhanh nhất</option>
                <option value="accuracy">Độ chính xác cao nhất</option>
              </Select>
            </Field>
          )}
          {shareError && (
            <div className="pill-note" style={{ borderColor: 'rgba(251,113,133,.4)', color: 'var(--danger)' }}>
              <span>{shareError}</span>
            </div>
          )}
          <div className="tiny muted">
            Đề được chia sẻ công khai trên bản web. Không chia sẻ đề có chứa thông tin riêng tư. Ảnh/audio nhúng trong đề có thể làm đề vượt giới hạn dung lượng.
          </div>
        </div>
      </Modal>
    </div>
  );
}
