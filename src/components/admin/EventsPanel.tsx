import { useState } from 'react';
import { CalendarDays, Pencil, Plus, RefreshCw, Save, Trash2, X } from 'lucide-react';
import { Button, Field, Input, Select, Textarea, Toggle } from '../ui';
import {
  createAdminEvent,
  deleteAdminEvent,
  listAdminEvents,
  updateAdminEvent,
  type AdminEvent,
} from '../../lib/adminApi';
import {
  AdminLoading,
  AdminNotice,
  Chip,
  EVENT_TYPE_LABEL,
  PanelHead,
  formatEventDate,
  fromLocalInput,
  toLocalInput,
  useAdminData,
} from './adminUi';

interface EventDraft {
  id?: string;
  title: string;
  date: string;
  endDate: string;
  type: AdminEvent['type'];
  location: string;
  link: string;
  description: string;
  published: boolean;
}

const EMPTY_DRAFT: EventDraft = {
  title: '',
  date: '',
  endDate: '',
  type: 'event',
  location: '',
  link: '',
  description: '',
  published: true,
};

function draftFrom(item: AdminEvent): EventDraft {
  return {
    id: item.id,
    title: item.title,
    date: toLocalInput(item.date),
    endDate: toLocalInput(item.endDate),
    type: item.type,
    location: item.location || '',
    link: item.link || '',
    description: item.description || '',
    published: item.published,
  };
}

export function EventsPanel() {
  const { data, loading, error, reload } = useAdminData(listAdminEvents);
  const [draft, setDraft] = useState<EventDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const events = data || [];
  const now = Date.now();
  const upcoming = events.filter((item) => new Date(item.date).getTime() >= now).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const past = events.filter((item) => new Date(item.date).getTime() < now).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const patch = (value: Partial<EventDraft>) => setDraft((prev) => (prev ? { ...prev, ...value } : prev));

  const save = async () => {
    if (!draft) return;
    setNotice('');
    if (draft.title.trim().length < 2) {
      setNotice('Hãy nhập tên sự kiện.');
      return;
    }
    if (!draft.date) {
      setNotice('Hãy chọn ngày giờ sự kiện.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: draft.title,
        date: fromLocalInput(draft.date),
        endDate: fromLocalInput(draft.endDate),
        type: draft.type,
        location: draft.location,
        link: draft.link,
        description: draft.description,
        published: draft.published,
      };
      if (draft.id) await updateAdminEvent(draft.id, payload);
      else await createAdminEvent(payload);
      setNotice(draft.id ? 'Đã cập nhật sự kiện.' : 'Đã tạo sự kiện mới.');
      setDraft(null);
      await reload();
    } catch (err) {
      setNotice(String((err as Error).message || err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    setNotice('');
    try {
      await deleteAdminEvent(id);
      setConfirmId(null);
      setNotice('Đã xóa sự kiện.');
      await reload();
    } catch (err) {
      setNotice(String((err as Error).message || err));
    }
  };

  const renderItem = (item: AdminEvent) => {
    const date = new Date(item.date);
    return (
      <div key={item.id} className="admin-item">
        <div className="admin-date-badge">
          <strong>{date.getDate()}</strong>
          <span>Tháng {date.getMonth() + 1}</span>
        </div>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
            <strong>{item.title}</strong>
            <Chip tone="violet">{EVENT_TYPE_LABEL[item.type] || item.type}</Chip>
            {!item.published && <Chip tone="amber">Bản nháp</Chip>}
            {item.published && date.getTime() >= now && <Chip tone="green">Sắp diễn ra</Chip>}
          </div>
          <div className="tiny muted" style={{ marginTop: 4 }}>
            {formatEventDate(item.date)}
            {item.endDate ? ` → ${formatEventDate(item.endDate)}` : ''}
            {item.location ? ` · ${item.location}` : ''}
          </div>
          {item.description && (
            <p className="small" style={{ marginTop: 6, whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{item.description}</p>
          )}
          {item.link && (
            <a className="admin-link" href={item.link} target="_blank" rel="noreferrer">{item.link}</a>
          )}
        </div>
        <div className="row wrap" style={{ gap: 6, alignItems: 'flex-start' }}>
          <Button size="sm" variant="secondary" icon={<Pencil />} onClick={() => { setNotice(''); setDraft(draftFrom(item)); }}>
            Sửa
          </Button>
          {confirmId === item.id ? (
            <>
              <Button size="sm" variant="danger" onClick={() => void remove(item.id)}>Xác nhận xóa</Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmId(null)}>Hủy</Button>
            </>
          ) : (
            <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => setConfirmId(item.id)}>Xóa</Button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="stack" style={{ gap: 14 }}>
      <PanelHead
        eyebrow="Sự kiện"
        title="Quản lý sự kiện"
        description="Tạo kỳ thi, giải đấu, hội thảo hoặc sự kiện chung. Sự kiện đã xuất bản hiển thị tại mục “Sự kiện sắp tới” trong ứng dụng."
        actions={
          <>
            <Button variant="secondary" icon={<RefreshCw />} onClick={() => void reload()} disabled={loading}>
              {loading ? 'Đang tải...' : 'Tải lại'}
            </Button>
            <Button variant="primary" icon={<Plus />} onClick={() => { setNotice(''); setDraft({ ...EMPTY_DRAFT }); }}>
              Sự kiện mới
            </Button>
          </>
        }
      />

      {notice && <AdminNotice kind={notice.includes('Hãy') || notice.includes('Không') ? 'danger' : 'success'}>{notice}</AdminNotice>}
      {error && <AdminNotice kind="danger">{error}</AdminNotice>}

      {draft && (
        <section className="card card-pad stack">
          <div className="between wrap">
            <div>
              <div className="eyebrow">Soạn sự kiện</div>
              <h3 style={{ fontSize: 18, marginTop: 3 }}>{draft.id ? 'Chỉnh sửa sự kiện' : 'Sự kiện mới'}</h3>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <Button variant="ghost" icon={<X />} onClick={() => setDraft(null)}>Hủy</Button>
              <Button variant="primary" icon={<Save />} onClick={() => void save()} disabled={saving}>
                {saving ? 'Đang lưu...' : draft.id ? 'Lưu thay đổi' : 'Tạo sự kiện'}
              </Button>
            </div>
          </div>
          <div className="grid grid-2" style={{ gap: 12 }}>
            <Field label="Tên sự kiện" required>
              <Input value={draft.title} onChange={(event) => patch({ title: event.target.value })} placeholder="Ví dụ: Thi thử THPT Quốc gia đợt 1" />
            </Field>
            <Field label="Loại">
              <Select value={draft.type} onChange={(event) => patch({ type: event.target.value as AdminEvent['type'] })}>
                {Object.entries(EVENT_TYPE_LABEL).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </Select>
            </Field>
            <Field label="Bắt đầu" required>
              <Input type="datetime-local" value={draft.date} onChange={(event) => patch({ date: event.target.value })} />
            </Field>
            <Field label="Kết thúc (tùy chọn)">
              <Input type="datetime-local" value={draft.endDate} onChange={(event) => patch({ endDate: event.target.value })} />
            </Field>
            <Field label="Địa điểm / hình thức">
              <Input value={draft.location} onChange={(event) => patch({ location: event.target.value })} placeholder="Ví dụ: Trực tuyến, Google Meet" />
            </Field>
            <Field label="Liên kết (tùy chọn)">
              <Input value={draft.link} onChange={(event) => patch({ link: event.target.value })} placeholder="https://..." />
            </Field>
          </div>
          <Field label="Mô tả">
            <Textarea rows={4} value={draft.description} onChange={(event) => patch({ description: event.target.value })} placeholder="Nội dung, lịch trình, cách tham gia..." />
          </Field>
          <Toggle checked={draft.published} onChange={(value) => patch({ published: value })} label={draft.published ? 'Xuất bản (hiển thị trong ứng dụng)' : 'Lưu nháp (ẩn trong ứng dụng)'} />
        </section>
      )}

      {loading && !data ? (
        <AdminLoading text="Đang tải sự kiện..." />
      ) : (
        <>
          <section className="stack">
            <div className="row" style={{ gap: 8, alignItems: 'center' }}>
              <CalendarDays size={16} />
              <strong style={{ fontSize: 15 }}>Sắp tới ({upcoming.length})</strong>
            </div>
            {upcoming.length === 0 ? (
              <div className="card card-pad small muted">Chưa có sự kiện sắp tới. Bấm “Sự kiện mới” để tạo.</div>
            ) : (
              <div className="admin-item-list">{upcoming.map(renderItem)}</div>
            )}
          </section>
          {past.length > 0 && (
            <section className="stack">
              <strong style={{ fontSize: 15 }}>Đã qua ({past.length})</strong>
              <div className="admin-item-list">{past.map(renderItem)}</div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
