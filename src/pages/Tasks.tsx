import { useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  ListTodo,
  Pencil,
  Plus,
  Search,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import type { Task } from '../types';
import { useAppStore } from '../store';
import {
  formatDate,
  formatDateTime,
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
  IconButton,
  Input,
  Modal,
  PageHead,
  ProgressBar,
  Select,
  Tabs,
  Textarea,
} from '../components/ui';

const PRIORITY_LABEL: Record<Task['priority'], string> = {
  high: 'Ưu tiên cao',
  medium: 'Trung bình',
  low: 'Thấp',
};

const PRIORITY_TONE: Record<Task['priority'], string> = {
  high: 'rose',
  medium: 'amber',
  low: 'slate',
};

function isSameDay(value: string, date: Date): boolean {
  const d = new Date(value);
  return d.getFullYear() === date.getFullYear() && d.getMonth() === date.getMonth() && d.getDate() === date.getDate();
}

export function Tasks() {
  const tasks = useAppStore((state) => state.tasks);
  const addTask = useAppStore((state) => state.addTask);
  const updateTask = useAppStore((state) => state.updateTask);
  const deleteTask = useAppStore((state) => state.deleteTask);
  const toast = useAppStore((state) => state.toast);

  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const [quickTitle, setQuickTitle] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formDue, setFormDue] = useState('');
  const [formPriority, setFormPriority] = useState<Task['priority']>('medium');
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);

  const now = Date.now();
  const today = new Date();

  const stats = useMemo(() => {
    const pending = tasks.filter((task) => !task.done).length;
    const done = tasks.filter((task) => task.done).length;
    const overdue = tasks.filter((task) => !task.done && task.dueDate && new Date(task.dueDate).getTime() < now).length;
    const dueToday = tasks.filter((task) => !task.done && task.dueDate && isSameDay(task.dueDate, today)).length;
    return { pending, done, overdue, dueToday };
  }, [tasks, now, today]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return tasks
      .filter((task) => {
        if (query && !`${task.title} ${task.notes || ''}`.toLowerCase().includes(query)) return false;
        if (tab === 'pending') return !task.done;
        if (tab === 'done') return task.done;
        if (tab === 'overdue') return !task.done && Boolean(task.dueDate) && new Date(task.dueDate!).getTime() < now;
        return true;
      })
      .sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        if (a.dueDate && b.dueDate) return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
        if (a.dueDate) return -1;
        if (b.dueDate) return 1;
        const rank: Record<Task['priority'], number> = { high: 0, medium: 1, low: 2 };
        return rank[a.priority] - rank[b.priority];
      });
  }, [tasks, search, tab, now]);

  const openCreate = () => {
    setEditing(null);
    setFormTitle('');
    setFormNotes('');
    setFormDue('');
    setFormPriority('medium');
    setModalOpen(true);
  };

  const openEdit = (task: Task) => {
    setEditing(task);
    setFormTitle(task.title);
    setFormNotes(task.notes || '');
    setFormDue(toDateTimeLocal(task.dueDate));
    setFormPriority(task.priority);
    setModalOpen(true);
  };

  const saveTask = () => {
    if (!formTitle.trim()) {
      toast('Hãy nhập tên nhiệm vụ.', 'error');
      return;
    }
    const dueDate = fromDateTimeLocal(formDue);
    if (editing) {
      updateTask(editing.id, {
        title: formTitle.trim(),
        notes: formNotes.trim(),
        dueDate,
        priority: formPriority,
      });
      toast('Đã cập nhật nhiệm vụ.', 'success');
    } else {
      addTask({
        id: uid('task'),
        title: formTitle.trim(),
        notes: formNotes.trim(),
        dueDate,
        priority: formPriority,
        done: false,
        createdAt: new Date().toISOString(),
      });
      toast('Đã thêm nhiệm vụ mới.', 'success');
    }
    setModalOpen(false);
  };

  const submitQuick = () => {
    const title = quickTitle.trim();
    if (!title) return;
    addTask({
      id: uid('task'),
      title,
      priority: 'medium',
      done: false,
      createdAt: new Date().toISOString(),
    });
    setQuickTitle('');
    toast('Đã thêm nhiệm vụ nhanh.', 'success');
  };

  return (
    <div>
      <PageHead
        eyebrow="Quản lý công việc"
        title="Nhiệm vụ học tập"
        description="Ghi lại việc cần làm, đặt hạn hoàn thành và ưu tiên để không bỏ sót bài tập, đề luyện hay mục tiêu nhỏ."
        actions={
          <Button variant="primary" icon={<Plus />} onClick={openCreate}>
            Thêm nhiệm vụ
          </Button>
        }
      />

      <div className="grid grid-4" style={{ marginBottom: 20 }}>
        <div className="card stat-card">
          <div className="stat-icon"><ListTodo /></div>
          <div>
            <div className="stat-value">{stats.pending}</div>
            <div className="stat-label">Đang chờ hoàn thành</div>
          </div>
        </div>
        <div className="card stat-card">
          <div className="stat-icon" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}><CheckCircle2 /></div>
          <div>
            <div className="stat-value">{stats.done}</div>
            <div className="stat-label">Đã hoàn thành</div>
          </div>
        </div>
        <div className="card stat-card">
          <div className="stat-icon" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}><TriangleAlert /></div>
          <div>
            <div className="stat-value">{stats.overdue}</div>
            <div className="stat-label">Quá hạn cần xử lý</div>
          </div>
        </div>
        <div className="card stat-card">
          <div className="stat-icon" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}><Clock /></div>
          <div>
            <div className="stat-value">{stats.dueToday}</div>
            <div className="stat-label">Đến hạn hôm nay</div>
          </div>
        </div>
      </div>

      {tasks.length === 0 ? (
        <div className="stack">
          <EmptyState
            icon={<ListTodo />}
            title="Chưa có nhiệm vụ nào"
            description="Thêm việc cần làm đầu tiên hoặc gõ nhanh vào ô bên dưới. Bạn sẽ nhận thông báo khi nhiệm vụ sắp đến hạn."
            action={
              <div className="row" style={{ maxWidth: 460, width: '100%' }}>
                <Input
                  placeholder="Ví dụ: Làm đề Toán số 3, ôn 50 từ vựng..."
                  value={quickTitle}
                  onChange={(event) => setQuickTitle(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') submitQuick();
                  }}
                />
                <Button variant="primary" icon={<Plus />} onClick={submitQuick} disabled={!quickTitle.trim()}>
                  Thêm
                </Button>
              </div>
            }
          />
        </div>
      ) : (
        <div className="stack">
          <div className="card card-pad" style={{ padding: 14 }}>
            <div className="between wrap" style={{ gap: 12 }}>
              <Tabs
                value={tab}
                onChange={setTab}
                tabs={[
                  { id: 'all', label: `Tất cả (${tasks.length})` },
                  { id: 'pending', label: `Đang làm (${stats.pending})` },
                  { id: 'done', label: `Hoàn thành (${stats.done})` },
                  { id: 'overdue', label: `Quá hạn (${stats.overdue})` },
                ]}
              />
              <div className="input-icon" style={{ width: 'min(260px, 100%)' }}>
                <Search />
                <Input placeholder="Tìm nhiệm vụ..." value={search} onChange={(event) => setSearch(event.target.value)} />
              </div>
            </div>
          </div>

          {stats.pending + stats.done > 0 && (
            <div className="card card-pad" style={{ padding: '14px 18px' }}>
              <div className="between" style={{ marginBottom: 7 }}>
                <span className="small strong">Tiến độ hoàn thành</span>
                <span className="tiny muted">{stats.done}/{tasks.length} nhiệm vụ</span>
              </div>
              <ProgressBar value={stats.done} max={Math.max(1, tasks.length)} tone={stats.done === tasks.length ? 'success' : undefined} thin />
            </div>
          )}

          <div className="card card-pad" style={{ padding: 14 }}>
            <div className="row" style={{ gap: 8 }}>
              <Input
                placeholder="Thêm nhanh nhiệm vụ không đặt hạn..."
                value={quickTitle}
                onChange={(event) => setQuickTitle(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') submitQuick();
                }}
              />
              <Button variant="secondary" icon={<Plus />} onClick={submitQuick} disabled={!quickTitle.trim()}>
                Thêm nhanh
              </Button>
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<Search />}
              title="Không có nhiệm vụ phù hợp"
              description="Hãy thử từ khóa khác hoặc chuyển sang thẻ khác."
            />
          ) : (
            <div className="stack-sm">
              {filtered.map((task) => {
                const overdue = !task.done && task.dueDate && new Date(task.dueDate).getTime() < now;
                const dueSoon =
                  !task.done &&
                  task.dueDate &&
                  !overdue &&
                  new Date(task.dueDate).getTime() - now <= 24 * 60 * 60 * 1000;
                return (
                  <article key={task.id} className="card card-pad" style={{ padding: '14px 16px', opacity: task.done ? 0.72 : 1 }}>
                    <div className="row-top" style={{ gap: 12 }}>
                      <button
                        type="button"
                        onClick={() => updateTask(task.id, { done: !task.done })}
                        className="builder-qnum"
                        style={{
                          width: 28,
                          height: 28,
                          marginTop: 1,
                          borderRadius: 9,
                          background: task.done ? 'linear-gradient(135deg,#34d399,#10b981)' : 'var(--surface-2)',
                          color: task.done ? '#04251a' : 'transparent',
                          border: task.done ? 'none' : '1.5px solid var(--border-strong)',
                          cursor: 'pointer',
                          flex: '0 0 auto',
                        }}
                        title={task.done ? 'Đánh dấu chưa hoàn thành' : 'Đánh dấu hoàn thành'}
                      >
                        <Check size={15} />
                      </button>
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div className="row wrap" style={{ gap: 7 }}>
                          <span
                            className="strong"
                            style={{
                              fontSize: 14.5,
                              textDecoration: task.done ? 'line-through' : undefined,
                              color: task.done ? 'var(--muted)' : 'var(--text)',
                            }}
                          >
                            {task.title}
                          </span>
                          <Badge tone={PRIORITY_TONE[task.priority]}>{PRIORITY_LABEL[task.priority]}</Badge>
                          {overdue && <Badge tone="rose" icon={<TriangleAlert />}>Quá hạn</Badge>}
                          {dueSoon && !overdue && <Badge tone="amber" icon={<Clock />}>Sắp đến hạn</Badge>}
                          {task.done && <Badge tone="success" icon={<CheckCircle2 />}>Hoàn thành</Badge>}
                        </div>
                        {task.notes && <p className="small muted" style={{ marginTop: 5, lineHeight: 1.65, whiteSpace: 'pre-wrap' }}>{task.notes}</p>}
                        <div className="exam-meta" style={{ marginTop: 7 }}>
                          {task.dueDate ? (
                            <span><CalendarClock /> Hạn: {formatDateTime(task.dueDate)}</span>
                          ) : (
                            <span><CalendarClock /> Không đặt hạn</span>
                          )}
                          <span>Tạo ngày {formatDate(task.createdAt)}</span>
                        </div>
                      </div>
                      <div className="row" style={{ gap: 4, flex: '0 0 auto' }}>
                        <IconButton label="Sửa nhiệm vụ" onClick={() => openEdit(task)} style={{ width: 32, height: 32 }}>
                          <Pencil size={15} />
                        </IconButton>
                        <IconButton label="Xóa nhiệm vụ" onClick={() => setDeleteTarget(task)} style={{ width: 32, height: 32 }}>
                          <Trash2 size={15} />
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Sửa nhiệm vụ' : 'Thêm nhiệm vụ mới'}
        subtitle="Đặt tên, ghi chú, hạn hoàn thành và mức ưu tiên."
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>Hủy</Button>
            <Button variant="primary" onClick={saveTask}>{editing ? 'Lưu thay đổi' : 'Thêm nhiệm vụ'}</Button>
          </>
        }
      >
        <div className="stack">
          <Field label="Tên nhiệm vụ" required>
            <Input
              placeholder="Ví dụ: Làm đề Tiếng Anh số 2"
              value={formTitle}
              onChange={(event) => setFormTitle(event.target.value)}
              autoFocus
            />
          </Field>
          <Field label="Ghi chú">
            <Textarea
              rows={3}
              placeholder="Chi tiết, tài liệu cần mở, thời gian dự kiến..."
              value={formNotes}
              onChange={(event) => setFormNotes(event.target.value)}
            />
          </Field>
          <div className="grid grid-2" style={{ gap: 14 }}>
            <Field label="Hạn hoàn thành">
              <Input type="datetime-local" value={formDue} onChange={(event) => setFormDue(event.target.value)} />
            </Field>
            <Field label="Mức ưu tiên">
              <Select value={formPriority} onChange={(event) => setFormPriority(event.target.value as Task['priority'])}>
                <option value="high">Ưu tiên cao</option>
                <option value="medium">Trung bình</option>
                <option value="low">Thấp</option>
              </Select>
            </Field>
          </div>
          <div className="pill-note">
            <Clock />
            <span>Ứng dụng sẽ nhắc bạn khi nhiệm vụ còn dưới 24 giờ là đến hạn. Bật thông báo trong Cài đặt để nhận nhắc nhở trên máy.</span>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xóa nhiệm vụ?"
        message={<>Nhiệm vụ <strong>{deleteTarget?.title}</strong> sẽ bị xóa và không thể khôi phục.</>}
        confirmLabel="Xóa nhiệm vụ"
        tone="danger"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteTask(deleteTarget.id);
            toast('Đã xóa nhiệm vụ.', 'success');
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
