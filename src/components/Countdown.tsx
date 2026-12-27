import { useMemo, useState } from 'react';
import { CalendarClock, Clock, Plus, Trash2 } from 'lucide-react';
import { useAppStore } from '../store';
import { formatDateTime, fromDateTimeLocal, uid } from '../lib/utils';
import { Badge, Button, Field, Input } from './ui';

function remaining(dateStr: string): { days: number; hours: number; minutes: number; past: boolean } {
  const diff = new Date(dateStr).getTime() - Date.now();
  if (!Number.isFinite(diff) || diff <= 0) return { days: 0, hours: 0, minutes: 0, past: true };
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  return { days, hours, minutes, past: false };
}

/** Đếm ngược ngày thi / sự kiện quan trọng. Nhiều mốc, tự nhắc qua thông báo. */
export function Countdown() {
  const events = useAppStore((state) => state.events);
  const addEvent = useAppStore((state) => state.addEvent);
  const deleteEvent = useAppStore((state) => state.deleteEvent);
  const toast = useAppStore((state) => state.toast);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [open, setOpen] = useState(false);

  const sorted = useMemo(
    () =>
      [...events]
        .filter((item) => Number.isFinite(new Date(item.date).getTime()))
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
    [events]
  );
  const upcoming = sorted.filter((item) => !remaining(item.date).past);
  const next = upcoming[0];

  const submit = () => {
    if (!title.trim()) {
      toast('Hãy nhập tên ngày thi hoặc sự kiện.', 'error');
      return;
    }
    const iso = fromDateTimeLocal(date);
    if (!iso) {
      toast('Hãy chọn ngày và giờ.', 'error');
      return;
    }
    addEvent({ id: uid('event'), title: title.trim(), date: iso, note: note.trim() || undefined, createdAt: new Date().toISOString() });
    toast('Đã thêm mốc đếm ngược. Ứng dụng sẽ tự thông báo khi gần đến ngày.', 'success');
    setTitle('');
    setDate('');
    setNote('');
    setOpen(false);
  };

  const nextLeft = next ? remaining(next.date) : null;

  return (
    <section className="card card-pad stack countdown-card">
      <div className="between wrap">
        <div className="row" style={{ gap: 10 }}>
          <span className="stat-icon"><CalendarClock /></span>
          <div>
            <div className="eyebrow">Đếm ngược ngày thi</div>
            <h3 style={{ fontSize: 18, marginTop: 2 }}>
              {next && nextLeft
                ? `${next.title}: còn ${nextLeft.days} ngày ${nextLeft.hours} giờ ${nextLeft.minutes} phút`
                : 'Chưa có ngày thi hoặc sự kiện nào'}
            </h3>
          </div>
        </div>
        <Button variant={open ? 'ghost' : 'secondary'} size="sm" icon={<Plus />} onClick={() => setOpen((value) => !value)}>
          {open ? 'Đóng' : 'Thêm ngày thi / sự kiện'}
        </Button>
      </div>

      {open && (
        <div className="countdown-form">
          <Field label="Tên ngày thi / sự kiện" required>
            <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ví dụ: Thi học kì I môn Toán" />
          </Field>
          <Field label="Ngày giờ" required>
            <Input type="datetime-local" value={date} onChange={(event) => setDate(event.target.value)} />
          </Field>
          <Field label="Ghi chú">
            <Input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Phòng thi, địa điểm..." />
          </Field>
          <div className="row" style={{ alignItems: 'flex-end' }}>
            <Button variant="primary" icon={<Plus />} onClick={submit}>Lưu mốc</Button>
          </div>
        </div>
      )}

      {upcoming.length > 0 ? (
        <div className="countdown-list">
          {upcoming.map((item) => {
            const left = remaining(item.date);
            return (
              <div key={item.id} className="countdown-item">
                <div className="countdown-num">
                  <strong>{left.days}</strong>
                  <span>ngày</span>
                </div>
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="row wrap" style={{ gap: 6 }}>
                    <strong>{item.title}</strong>
                    {left.days <= 1 && <Badge tone="rose" icon={<Clock />}>Sắp tới</Badge>}
                    {left.days > 1 && left.days <= 7 && <Badge tone="amber">Trong tuần</Badge>}
                  </div>
                  <div className="tiny muted">
                    {formatDateTime(item.date)} · còn {left.days} ngày {left.hours} giờ {left.minutes} phút
                    {item.note ? ` · ${item.note}` : ''}
                  </div>
                </div>
                <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => deleteEvent(item.id)}>Xóa</Button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="hint">Thêm nhiều ngày thi hoặc sự kiện (thi thử, nộp hồ sơ, thi chính thức...). Ứng dụng tự thông báo khi còn dưới 7 ngày và dưới 1 ngày.</div>
      )}
    </section>
  );
}
