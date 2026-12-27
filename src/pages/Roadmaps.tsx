import { useState } from 'react';
import {
  CalendarDays,
  Check,
  Map as MapIcon,
  Pencil,
  Plus,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import type { Milestone, Roadmap } from '../types';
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
  ProgressBar,
  Textarea,
} from '../components/ui';

const COLORS = ['#7c5cff', '#22d3ee', '#34d399', '#fbbf24', '#fb7185', '#f97316', '#a855f7'];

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

function template(kind: 'thpt' | 'ielts' | 'it'): Roadmap {
  const now = new Date();
  const target = new Date(now);
  target.setDate(target.getDate() + 75);
  const make = (title: string, description: string, offsetDays: number): Milestone => {
    const due = new Date(now);
    due.setDate(due.getDate() + offsetDays);
    return { id: uid('ms'), title, description, dueDate: due.toISOString(), done: false };
  };
  if (kind === 'ielts') {
    return {
      id: uid('rm'),
      title: 'IELTS 6.5 trong 3 tháng',
      description: 'Lộ trình cân bằng 4 kỹ năng, tập trung luyện đề và sửa lỗi sai.',
      color: '#22d3ee',
      targetDate: target.toISOString(),
      milestones: [
        make('Đánh giá trình độ đầu vào', 'Làm một đề thi thử để biết điểm mạnh, điểm yếu.', 3),
        make('Xây nền từ vựng & ngữ pháp', 'Học 15–20 từ vựng mỗi ngày theo chủ đề, ôn ngữ pháp trọng tâm.', 21),
        make('Luyện Listening & Reading mỗi ngày', 'Mỗi ngày 1 bài Listening, 1 bài Reading có bấm giờ.', 45),
        make('Luyện Speaking & Writing có phản hồi', 'Ghi âm Speaking, viết Task 1 & Task 2 và nhờ AI/gia sư sửa.', 65),
        make('Thi thử full test', 'Làm 2–3 đề full test, tổng kết lỗi sai và chiến lược phòng thi.', 75),
      ],
      createdAt: now.toISOString(),
    };
  }
  if (kind === 'it') {
    return {
      id: uid('rm'),
      title: 'Tin học & lập trình cơ bản',
      description: 'Từ cú pháp cơ bản đến giải quyết bài toán và làm đề trắc nghiệm.',
      color: '#34d399',
      targetDate: target.toISOString(),
      milestones: [
        make('Nắm cú pháp Python', 'Biến, kiểu dữ liệu, rẽ nhánh, vòng lặp, hàm.', 10),
        make('Luyện bài tập cấu trúc dữ liệu', 'Mảng, danh sách, chuỗi, từ điển, tìm kiếm, sắp xếp.', 28),
        make('Làm đề trắc nghiệm Tin học', 'Luyện đề ABCD, đúng/sai và câu hỏi code trong ứng dụng.', 48),
        make('Xây dựng mini project', 'Viết một ứng dụng nhỏ, tải code về và nhờ AI kiểm tra, góp ý.', 68),
        make('Tổng ôn và làm đề tổng hợp', 'Bấm giờ làm đề, ghi lại các lỗi thường gặp.', 75),
      ],
      createdAt: now.toISOString(),
    };
  }
  return {
    id: uid('rm'),
    title: 'Ôn thi THPT Quốc gia',
    description: 'Lộ trình tổng ôn theo giai đoạn, kết hợp luyện đề và sửa lỗi sai.',
    color: '#7c5cff',
    targetDate: target.toISOString(),
    milestones: [
      make('Chốt mục tiêu và danh sách môn', 'Xác định môn xét tuyển, mục tiêu điểm và thời gian học mỗi ngày.', 3),
      make('Hệ thống kiến thức trọng tâm', 'Học theo chuyên đề, tạo mindmap tóm tắt từng chương.', 25),
      make('Luyện đề theo chuyên đề', 'Mỗi ngày làm 20–30 câu theo chuyên đề, ghi chú lỗi sai.', 48),
      make('Luyện đề tổng hợp có bấm giờ', 'Làm đề đủ thời gian, rèn áp lực phòng thi và phân bổ thời gian.', 68),
      make('Tổng ôn và sửa lỗi sai', 'Xem lại nhận xét AI, ôn tập các câu hay sai, giữ tinh thần thoải mái.', 75),
    ],
    createdAt: now.toISOString(),
  };
}

export function Roadmaps() {
  const roadmaps = useAppStore((state) => state.roadmaps);
  const addRoadmap = useAppStore((state) => state.addRoadmap);
  const updateRoadmap = useAppStore((state) => state.updateRoadmap);
  const deleteRoadmap = useAppStore((state) => state.deleteRoadmap);
  const toast = useAppStore((state) => state.toast);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Roadmap | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formTarget, setFormTarget] = useState('');
  const [formColor, setFormColor] = useState(COLORS[0]);
  const [deleteTarget, setDeleteTarget] = useState<Roadmap | null>(null);
  const [milestoneDraft, setMilestoneDraft] = useState<Record<string, { title: string; dueDate: string }>>({});
  const [milestoneEdit, setMilestoneEdit] = useState<{ roadmapId: string; milestone: Milestone } | null>(null);
  const [msTitle, setMsTitle] = useState('');
  const [msDescription, setMsDescription] = useState('');
  const [msDue, setMsDue] = useState('');

  const openCreate = () => {
    setEditing(null);
    setFormTitle('');
    setFormDescription('');
    setFormTarget('');
    setFormColor(COLORS[0]);
    setModalOpen(true);
  };

  const openEdit = (roadmap: Roadmap) => {
    setEditing(roadmap);
    setFormTitle(roadmap.title);
    setFormDescription(roadmap.description);
    setFormTarget(toDateInput(roadmap.targetDate));
    setFormColor(roadmap.color || COLORS[0]);
    setModalOpen(true);
  };

  const saveRoadmap = () => {
    if (!formTitle.trim()) {
      toast('Hãy nhập tên lộ trình.', 'error');
      return;
    }
    if (editing) {
      updateRoadmap(editing.id, {
        title: formTitle.trim(),
        description: formDescription.trim(),
        targetDate: fromDateInput(formTarget),
        color: formColor,
      });
      toast('Đã cập nhật lộ trình.', 'success');
    } else {
      addRoadmap({
        id: uid('rm'),
        title: formTitle.trim(),
        description: formDescription.trim(),
        targetDate: fromDateInput(formTarget),
        color: formColor,
        milestones: [],
        createdAt: new Date().toISOString(),
      });
      toast('Đã tạo lộ trình mới. Hãy thêm cột mốc đầu tiên!', 'success');
    }
    setModalOpen(false);
  };

  const useTemplate = (kind: 'thpt' | 'ielts' | 'it') => {
    const roadmap = template(kind);
    addRoadmap(roadmap);
    toast(`Đã tạo lộ trình "${roadmap.title}" từ mẫu.`, 'success');
  };

  const getDraft = (id: string) => milestoneDraft[id] || { title: '', dueDate: '' };

  const addMilestone = (roadmap: Roadmap) => {
    const draft = getDraft(roadmap.id);
    if (!draft.title.trim()) {
      toast('Hãy nhập tên cột mốc.', 'info');
      return;
    }
    updateRoadmap(roadmap.id, {
      milestones: [
        ...roadmap.milestones,
        {
          id: uid('ms'),
          title: draft.title.trim(),
          dueDate: fromDateInput(draft.dueDate),
          done: false,
        },
      ],
    });
    setMilestoneDraft((prev) => ({ ...prev, [roadmap.id]: { title: '', dueDate: '' } }));
  };

  const toggleMilestone = (roadmap: Roadmap, milestoneId: string) => {
    updateRoadmap(roadmap.id, {
      milestones: roadmap.milestones.map((item) => (item.id === milestoneId ? { ...item, done: !item.done } : item)),
    });
  };

  const removeMilestone = (roadmap: Roadmap, milestoneId: string) => {
    updateRoadmap(roadmap.id, { milestones: roadmap.milestones.filter((item) => item.id !== milestoneId) });
    toast('Đã xóa cột mốc.', 'success');
  };

  const openMilestoneEdit = (roadmapId: string, milestone: Milestone) => {
    setMilestoneEdit({ roadmapId, milestone });
    setMsTitle(milestone.title);
    setMsDescription(milestone.description || '');
    setMsDue(toDateInput(milestone.dueDate));
  };

  const saveMilestoneEdit = () => {
    if (!milestoneEdit) return;
    if (!msTitle.trim()) {
      toast('Hãy nhập tên cột mốc.', 'error');
      return;
    }
    const roadmap = roadmaps.find((item) => item.id === milestoneEdit.roadmapId);
    if (!roadmap) return;
    updateRoadmap(roadmap.id, {
      milestones: roadmap.milestones.map((item) =>
        item.id === milestoneEdit.milestone.id
          ? { ...item, title: msTitle.trim(), description: msDescription.trim(), dueDate: fromDateInput(msDue) }
          : item
      ),
    });
    setMilestoneEdit(null);
    toast('Đã cập nhật cột mốc.', 'success');
  };

  return (
    <div>
      <PageHead
        eyebrow="Kế hoạch học tập"
        title="Lộ trình học tập"
        description="Biến mục tiêu lớn thành các cột mốc nhỏ có hạn hoàn thành. Đánh dấu tiến độ mỗi ngày để đi đúng hướng."
        actions={
          <Button variant="primary" icon={<Plus />} onClick={openCreate}>
            Tạo lộ trình
          </Button>
        }
      />

      {roadmaps.length === 0 ? (
        <div className="stack">
          <EmptyState
            icon={<MapIcon />}
            title="Chưa có lộ trình nào"
            description="Tạo lộ trình đầu tiên của bạn hoặc bắt đầu nhanh từ một mẫu gợi ý bên dưới."
            action={
              <Button variant="primary" icon={<Plus />} onClick={openCreate}>
                Tạo lộ trình trống
              </Button>
            }
          />
          <div className="grid grid-3">
            {[
              { kind: 'thpt' as const, title: 'Ôn thi THPT Quốc gia', desc: '5 cột mốc tổng ôn theo giai đoạn, phù hợp mọi môn.', icon: <Target /> },
              { kind: 'ielts' as const, title: 'IELTS 6.5 trong 3 tháng', desc: 'Cân bằng 4 kỹ năng, luyện đề và sửa lỗi sai.', icon: <Sparkles /> },
              { kind: 'it' as const, title: 'Tin học & lập trình cơ bản', desc: 'Từ cú pháp Python đến làm đề và mini project.', icon: <MapIcon /> },
            ].map((item) => (
              <button key={item.kind} type="button" className="card card-pad card-hover" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => useTemplate(item.kind)}>
                <div className="row" style={{ marginBottom: 10 }}>
                  <span className="stat-icon" style={{ width: 40, height: 40 }}>{item.icon}</span>
                  <Badge tone="cyan">Mẫu lộ trình</Badge>
                </div>
                <h3 style={{ fontSize: 16.5 }}>{item.title}</h3>
                <p className="small muted" style={{ marginTop: 5 }}>{item.desc}</p>
                <div className="row text-accent small strong" style={{ marginTop: 12 }}>
                  Dùng mẫu này <Plus size={14} />
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-2" style={{ alignItems: 'start' }}>
          {roadmaps.map((roadmap) => {
            const total = roadmap.milestones.length;
            const done = roadmap.milestones.filter((item) => item.done).length;
            const percent = total ? Math.round((done / total) * 100) : 0;
            const draft = getDraft(roadmap.id);
            return (
              <article key={roadmap.id} className="card roadmap-card" style={{ borderTop: `3px solid ${roadmap.color || COLORS[0]}` }}>
                <div className="between" style={{ alignItems: 'flex-start' }}>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="row wrap" style={{ gap: 7, marginBottom: 5 }}>
                      <span className="roadmap-color" style={{ background: roadmap.color || COLORS[0] }} />
                      <h3 style={{ fontSize: 18 }}>{roadmap.title}</h3>
                      {percent === 100 && total > 0 && <Badge tone="success" icon={<Check />}>Hoàn thành</Badge>}
                    </div>
                    {roadmap.description && <p className="small muted" style={{ lineHeight: 1.65 }}>{roadmap.description}</p>}
                  </div>
                  <div className="row" style={{ gap: 4, flex: '0 0 auto' }}>
                    <IconButton label="Sửa lộ trình" onClick={() => openEdit(roadmap)} style={{ width: 32, height: 32 }}>
                      <Pencil size={15} />
                    </IconButton>
                    <IconButton label="Xóa lộ trình" onClick={() => setDeleteTarget(roadmap)} style={{ width: 32, height: 32 }}>
                      <Trash2 size={15} />
                    </IconButton>
                  </div>
                </div>

                <div className="row wrap" style={{ gap: 6 }}>
                  <Badge tone="slate">{done}/{total} cột mốc</Badge>
                  {roadmap.targetDate && (
                    <Badge tone="amber" icon={<CalendarDays />}>Mục tiêu: {formatDate(roadmap.targetDate)}</Badge>
                  )}
                  <Badge tone={percent === 100 && total > 0 ? 'success' : 'cyan'}>{percent}%</Badge>
                </div>
                <ProgressBar value={percent} tone={percent === 100 && total > 0 ? 'success' : undefined} />

                {total === 0 ? (
                  <div className="pill-note">
                    <MapIcon />
                    <span>Chưa có cột mốc. Hãy thêm cột mốc đầu tiên bên dưới để bắt đầu hành trình.</span>
                  </div>
                ) : (
                  <div className="timeline">
                    {roadmap.milestones.map((milestone) => (
                      <div key={milestone.id} className="timeline-item">
                        <button
                          type="button"
                          className={`timeline-dot ${milestone.done ? 'done' : ''}`}
                          onClick={() => toggleMilestone(roadmap, milestone.id)}
                          title={milestone.done ? 'Đánh dấu chưa xong' : 'Đánh dấu hoàn thành'}
                        >
                          <Check />
                        </button>
                        <div className="timeline-content">
                          <div className="between" style={{ alignItems: 'flex-start', gap: 8 }}>
                            <div className="grow" style={{ minWidth: 0 }}>
                              <div className={`title ${milestone.done ? 'done' : ''}`}>{milestone.title}</div>
                              {milestone.description && <div className="tiny muted" style={{ marginTop: 2, lineHeight: 1.6 }}>{milestone.description}</div>}
                              {milestone.dueDate && (
                                <div className="tiny muted" style={{ marginTop: 4 }}>
                                  <CalendarDays size={11} style={{ verticalAlign: -1, marginRight: 4 }} />
                                  Hạn: {formatDate(milestone.dueDate)}
                                </div>
                              )}
                            </div>
                            <div className="row" style={{ gap: 2, flex: '0 0 auto' }}>
                              <IconButton label="Sửa cột mốc" onClick={() => openMilestoneEdit(roadmap.id, milestone)} style={{ width: 28, height: 28 }}>
                                <Pencil size={13} />
                              </IconButton>
                              <IconButton label="Xóa cột mốc" onClick={() => removeMilestone(roadmap, milestone.id)} style={{ width: 28, height: 28 }}>
                                <Trash2 size={13} />
                              </IconButton>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="divider" />
                <div className="row wrap" style={{ gap: 8, alignItems: 'flex-end' }}>
                  <div className="grow" style={{ minWidth: 160 }}>
                    <Input
                      placeholder="Thêm cột mốc mới..."
                      value={draft.title}
                      onChange={(event) =>
                        setMilestoneDraft((prev) => ({
                          ...prev,
                          [roadmap.id]: { ...draft, title: event.target.value },
                        }))
                      }
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') addMilestone(roadmap);
                      }}
                    />
                  </div>
                  <div style={{ width: 148 }}>
                    <Input
                      type="date"
                      value={draft.dueDate}
                      onChange={(event) =>
                        setMilestoneDraft((prev) => ({
                          ...prev,
                          [roadmap.id]: { ...draft, dueDate: event.target.value },
                        }))
                      }
                      title="Hạn hoàn thành (không bắt buộc)"
                    />
                  </div>
                  <Button variant="primary" icon={<Plus />} onClick={() => addMilestone(roadmap)}>
                    Thêm
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Sửa lộ trình' : 'Tạo lộ trình mới'}
        subtitle="Đặt tên, mô tả và thời hạn để hệ thống nhắc bạn đúng lúc."
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>Hủy</Button>
            <Button variant="primary" onClick={saveRoadmap}>{editing ? 'Lưu thay đổi' : 'Tạo lộ trình'}</Button>
          </>
        }
      >
        <div className="stack">
          <Field label="Tên lộ trình" required>
            <Input placeholder="Ví dụ: Ôn thi học kì 2 môn Hóa" value={formTitle} onChange={(event) => setFormTitle(event.target.value)} autoFocus />
          </Field>
          <Field label="Mô tả">
            <Textarea rows={3} placeholder="Mục tiêu, phạm vi kiến thức, cách học..." value={formDescription} onChange={(event) => setFormDescription(event.target.value)} />
          </Field>
          <div className="grid grid-2" style={{ gap: 14 }}>
            <Field label="Hạn hoàn thành mục tiêu">
              <Input type="date" value={formTarget} onChange={(event) => setFormTarget(event.target.value)} />
            </Field>
            <div className="field">
              <span className="label">Màu nhận diện</span>
              <div className="swatch-row" style={{ paddingTop: 5 }}>
                {COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className={`swatch ${formColor === color ? 'active' : ''}`}
                    style={{ background: color }}
                    onClick={() => setFormColor(color)}
                    aria-label={`Chọn màu ${color}`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(milestoneEdit)}
        onClose={() => setMilestoneEdit(null)}
        title="Sửa cột mốc"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setMilestoneEdit(null)}>Hủy</Button>
            <Button variant="primary" onClick={saveMilestoneEdit}>Lưu</Button>
          </>
        }
      >
        <div className="stack">
          <Field label="Tên cột mốc" required>
            <Input value={msTitle} onChange={(event) => setMsTitle(event.target.value)} />
          </Field>
          <Field label="Mô tả">
            <Textarea rows={3} value={msDescription} onChange={(event) => setMsDescription(event.target.value)} />
          </Field>
          <Field label="Hạn hoàn thành">
            <Input type="date" value={msDue} onChange={(event) => setMsDue(event.target.value)} />
          </Field>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xóa lộ trình?"
        message={<>Lộ trình <strong>{deleteTarget?.title}</strong> và toàn bộ cột mốc bên trong sẽ bị xóa. Bạn có chắc không?</>}
        confirmLabel="Xóa lộ trình"
        tone="danger"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteRoadmap(deleteTarget.id);
            toast('Đã xóa lộ trình.', 'success');
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
