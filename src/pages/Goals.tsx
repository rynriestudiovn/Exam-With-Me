import { useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Pencil,
  Plus,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import type { Goal } from '../types';
import { useAppStore } from '../store';
import { formatDate, uid } from '../lib/utils';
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
  ProgressRing,
  Textarea,
} from '../components/ui';

function toDateInput(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function fromDateInput(value: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(`${value}T23:59:00`);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

const SUGGESTIONS = [
  { title: 'Đạt IELTS 7.0', description: 'Luyện đủ 4 kỹ năng, mỗi tuần ít nhất 2 đề full test và nhận phản hồi từ AI.' },
  { title: 'Tốt nghiệp THPT với điểm cao', description: 'Hệ thống kiến thức trọng tâm, luyện đề có bấm giờ và sửa lỗi sai mỗi tuần.' },
  { title: 'Hoàn thành 100 bài Python', description: 'Mỗi ngày 2–3 bài, tập trung vào tư duy giải thuật và viết code sạch.' },
];

export function Goals() {
  const goals = useAppStore((state) => state.goals);
  const addGoal = useAppStore((state) => state.addGoal);
  const updateGoal = useAppStore((state) => state.updateGoal);
  const deleteGoal = useAppStore((state) => state.deleteGoal);
  const toast = useAppStore((state) => state.toast);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formTarget, setFormTarget] = useState('');
  const [formProgress, setFormProgress] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<Goal | null>(null);

  const stats = useMemo(() => {
    const active = goals.filter((goal) => !goal.done);
    const completed = goals.filter((goal) => goal.done);
    const avg = active.length ? Math.round(active.reduce((sum, goal) => sum + goal.progress, 0) / active.length) : 0;
    const upcoming = [...active]
      .filter((goal) => goal.targetDate)
      .sort((a, b) => new Date(a.targetDate!).getTime() - new Date(b.targetDate!).getTime())[0];
    return { active: active.length, completed: completed.length, avg, upcoming };
  }, [goals]);

  const sorted = useMemo(
    () =>
      [...goals].sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        if (a.targetDate && b.targetDate) return new Date(a.targetDate).getTime() - new Date(b.targetDate).getTime();
        if (a.targetDate) return -1;
        if (b.targetDate) return 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }),
    [goals]
  );

  const openCreate = () => {
    setEditing(null);
    setFormTitle('');
    setFormDescription('');
    setFormTarget('');
    setFormProgress(0);
    setModalOpen(true);
  };

  const openEdit = (goal: Goal) => {
    setEditing(goal);
    setFormTitle(goal.title);
    setFormDescription(goal.description || '');
    setFormTarget(toDateInput(goal.targetDate));
    setFormProgress(goal.progress);
    setModalOpen(true);
  };

  const saveGoal = () => {
    if (!formTitle.trim()) {
      toast('Hãy nhập tên mục tiêu.', 'error');
      return;
    }
    const progress = Math.max(0, Math.min(100, Math.round(formProgress)));
    if (editing) {
      updateGoal(editing.id, {
        title: formTitle.trim(),
        description: formDescription.trim(),
        targetDate: fromDateInput(formTarget),
        progress,
        done: progress >= 100 ? true : editing.done && progress >= 100,
      });
      toast('Đã cập nhật mục tiêu.', 'success');
    } else {
      addGoal({
        id: uid('goal'),
        title: formTitle.trim(),
        description: formDescription.trim(),
        targetDate: fromDateInput(formTarget),
        progress,
        done: progress >= 100,
        createdAt: new Date().toISOString(),
      });
      toast('Đã thêm mục tiêu mới. Hãy theo dõi tiến độ mỗi ngày nhé!', 'success');
    }
    setModalOpen(false);
  };

  const addSuggestion = (item: { title: string; description: string }) => {
    addGoal({
      id: uid('goal'),
      title: item.title,
      description: item.description,
      progress: 0,
      done: false,
      createdAt: new Date().toISOString(),
    });
    toast(`Đã thêm mục tiêu "${item.title}".`, 'success');
  };

  return (
    <div>
      <PageHead
        eyebrow="Đích đến của bạn"
        title="Mục tiêu học tập"
        description="Đặt mục tiêu rõ ràng, cập nhật tiến độ và nhìn thấy thành quả mỗi ngày. Mục tiêu lớn được hoàn thành từ những bước nhỏ."
        actions={
          <Button variant="primary" icon={<Plus />} onClick={openCreate}>
            Thêm mục tiêu
          </Button>
        }
      />

      {goals.length === 0 ? (
        <div className="stack">
          <EmptyState
            icon={<Target />}
            title="Chưa có mục tiêu nào"
            description="Bắt đầu bằng một mục tiêu cụ thể, có thời hạn và có thể đo lường. Bạn có thể dùng gợi ý bên dưới hoặc tự tạo."
            action={
              <Button variant="primary" icon={<Plus />} onClick={openCreate}>
                Tạo mục tiêu đầu tiên
              </Button>
            }
          />
          <div className="grid grid-3">
            {SUGGESTIONS.map((item) => (
              <button key={item.title} type="button" className="card card-pad card-hover" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => addSuggestion(item)}>
                <div className="row" style={{ marginBottom: 9 }}>
                  <span className="stat-icon" style={{ width: 40, height: 40 }}><Sparkles /></span>
                  <Badge tone="violet">Gợi ý mục tiêu</Badge>
                </div>
                <h3 style={{ fontSize: 16.5 }}>{item.title}</h3>
                <p className="small muted" style={{ marginTop: 5, lineHeight: 1.65 }}>{item.description}</p>
                <div className="row text-accent small strong" style={{ marginTop: 12 }}>
                  Thêm mục tiêu này <Plus size={14} />
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="stack">
          <div className="grid grid-4">
            <div className="card stat-card">
              <div className="stat-icon"><Target /></div>
              <div>
                <div className="stat-value">{stats.active}</div>
                <div className="stat-label">Mục tiêu đang theo đuổi</div>
              </div>
            </div>
            <div className="card stat-card">
              <div className="stat-icon" style={{ background: 'var(--cyan-soft, var(--info-soft))', color: 'var(--accent-2)' }}><TrendingUp /></div>
              <div>
                <div className="stat-value">{stats.avg}%</div>
                <div className="stat-label">Tiến độ trung bình</div>
              </div>
            </div>
            <div className="card stat-card">
              <div className="stat-icon" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}><Trophy /></div>
              <div>
                <div className="stat-value">{stats.completed}</div>
                <div className="stat-label">Mục tiêu đã chinh phục</div>
              </div>
            </div>
            <div className="card stat-card">
              <div className="stat-icon" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}><CalendarDays /></div>
              <div>
                <div className="stat-value" style={{ fontSize: 17 }}>{stats.upcoming?.targetDate ? formatDate(stats.upcoming.targetDate) : '—'}</div>
                <div className="stat-label line-clamp-1">{stats.upcoming?.title || 'Chưa đặt hạn gần'}</div>
              </div>
            </div>
          </div>

          <div className="grid grid-2" style={{ alignItems: 'start' }}>
            {sorted.map((goal) => (
              <article key={goal.id} className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14, opacity: goal.done ? 0.86 : 1 }}>
                <div className="row-top" style={{ gap: 16 }}>
                  <ProgressRing
                    value={goal.progress}
                    size={94}
                    stroke={9}
                    label={`${goal.progress}%`}
                    color={goal.done ? '#34d399' : undefined}
                  />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="row wrap" style={{ gap: 6, marginBottom: 4 }}>
                      <h3 style={{ fontSize: 17 }}>{goal.title}</h3>
                      {goal.done ? <Badge tone="success" icon={<CheckCircle2 />}>Hoàn thành</Badge> : <Badge tone="cyan">Đang thực hiện</Badge>}
                    </div>
                    {goal.description && <p className="small muted" style={{ lineHeight: 1.65 }}>{goal.description}</p>}
                    <div className="exam-meta" style={{ marginTop: 8 }}>
                      {goal.targetDate ? (
                        <span><CalendarDays /> Hạn: {formatDate(goal.targetDate)}</span>
                      ) : (
                        <span><CalendarDays /> Không đặt hạn</span>
                      )}
                      <span>Tạo ngày {formatDate(goal.createdAt)}</span>
                    </div>
                  </div>
                  <div className="row" style={{ gap: 4, flex: '0 0 auto' }}>
                    <IconButton label="Sửa mục tiêu" onClick={() => openEdit(goal)} style={{ width: 32, height: 32 }}>
                      <Pencil size={15} />
                    </IconButton>
                    <IconButton label="Xóa mục tiêu" onClick={() => setDeleteTarget(goal)} style={{ width: 32, height: 32 }}>
                      <Trash2 size={15} />
                    </IconButton>
                  </div>
                </div>

                <div className="card" style={{ padding: '12px 14px', boxShadow: 'none', background: 'var(--surface)' }}>
                  <div className="between" style={{ marginBottom: 8 }}>
                    <span className="tiny muted">Kéo để cập nhật tiến độ</span>
                    <span className="small strong">{goal.progress}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={goal.progress}
                    onChange={(event) => {
                      const progress = Number(event.target.value);
                      updateGoal(goal.id, { progress, done: progress >= 100 });
                    }}
                    style={{ width: '100%', accentColor: 'var(--accent)', cursor: 'pointer' }}
                    aria-label={`Tiến độ mục tiêu ${goal.title}`}
                  />
                  <div className="between" style={{ marginTop: 8 }}>
                    <span className="tiny muted">0%</span>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<CheckCircle2 />}
                      onClick={() => {
                        const nextDone = !goal.done;
                        updateGoal(goal.id, { done: nextDone, progress: nextDone ? 100 : Math.min(goal.progress, 80) });
                      }}
                    >
                      {goal.done ? 'Mở lại mục tiêu' : 'Đánh dấu hoàn thành'}
                    </Button>
                    <span className="tiny muted">100%</span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Sửa mục tiêu' : 'Thêm mục tiêu mới'}
        subtitle="Mục tiêu tốt nên cụ thể, đo lường được và có thời hạn."
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>Hủy</Button>
            <Button variant="primary" onClick={saveGoal}>{editing ? 'Lưu thay đổi' : 'Thêm mục tiêu'}</Button>
          </>
        }
      >
        <div className="stack">
          <Field label="Tên mục tiêu" required>
            <Input placeholder="Ví dụ: Đạt 8.0 IELTS trong 6 tháng" value={formTitle} onChange={(event) => setFormTitle(event.target.value)} autoFocus />
          </Field>
          <Field label="Mô tả / kế hoạch">
            <Textarea
              rows={3}
              placeholder="Vì sao bạn muốn mục tiêu này? Bạn sẽ làm gì mỗi tuần để đạt được?"
              value={formDescription}
              onChange={(event) => setFormDescription(event.target.value)}
            />
          </Field>
          <div className="grid grid-2" style={{ gap: 14 }}>
            <Field label="Hạn hoàn thành">
              <Input type="date" value={formTarget} onChange={(event) => setFormTarget(event.target.value)} />
            </Field>
            <Field label={`Tiến độ hiện tại: ${formProgress}%`}>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={formProgress}
                onChange={(event) => setFormProgress(Number(event.target.value))}
                style={{ width: '100%', accentColor: 'var(--accent)', marginTop: 10, cursor: 'pointer' }}
              />
            </Field>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xóa mục tiêu?"
        message={<>Mục tiêu <strong>{deleteTarget?.title}</strong> sẽ bị xóa khỏi danh sách. Bạn có chắc không?</>}
        confirmLabel="Xóa mục tiêu"
        tone="danger"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteGoal(deleteTarget.id);
            toast('Đã xóa mục tiêu.', 'success');
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
