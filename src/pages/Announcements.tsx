import { useEffect, useState } from 'react';
import { CalendarDays, ExternalLink, MapPin, Megaphone, RefreshCw } from 'lucide-react';
import type { Announcement } from '../types';
import { listAnnouncements } from '../lib/announcements';
import { listPublicEvents, type PublicEvent } from '../lib/appPublic';
import { AnnouncementCard } from '../components/AnnouncementCard';
import { Badge, Button, EmptyState, LogoMark, PageHead } from '../components/ui';

function formatEventWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso || '';
  const hasTime = date.getHours() !== 0 || date.getMinutes() !== 0;
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(hasTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

export function Announcements() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    void listPublicEvents()
      .then(setEvents)
      .catch(() => undefined);
    try {
      const list = await listAnnouncements(false);
      setItems(list);
    } catch (err) {
      setError(String((err as Error).message || err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const now = Date.now();
  const upcoming = events
    .filter((item) => new Date(item.date).getTime() >= now - 6 * 60 * 60 * 1000)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  return (
    <div>
      <PageHead
        eyebrow="Rynrie Studio | VN · Đội ngũ nhà phát triển"
        title="Bảng tin"
        description="Thông báo cập nhật, giải đấu, gỡ lỗi, sự kiện và tin tức mới nhất từ đội ngũ phát triển."
        actions={
          <>
            <a className="btn btn-ghost btn-sm" href="/admin" style={{ textDecoration: 'underline' }}>
              App Dashboard (đội ngũ)
            </a>
            <Button variant="secondary" icon={<RefreshCw />} onClick={() => void load()} disabled={loading}>
              {loading ? 'Đang tải...' : 'Tải lại'}
            </Button>
          </>
        }
      />

      <div className="card card-pad between wrap" style={{ marginBottom: 16, gap: 12 }}>
        <div className="row" style={{ gap: 12 }}>
          <LogoMark size={40} />
          <div>
            <div className="strong">Rynrie Studio | VN</div>
            <div className="tiny muted">Đội ngũ phát triển ứng dụng Exam With Me</div>
          </div>
        </div>
        <Badge tone="violet">Đội ngũ nhà phát triển</Badge>
      </div>

      {upcoming.length > 0 && (
        <section className="stack" style={{ marginBottom: 20, gap: 10 }}>
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <CalendarDays size={18} />
            <h2 style={{ fontSize: 18 }}>Sự kiện sắp tới</h2>
          </div>
          <div className="admin-item-list">
            {upcoming.slice(0, 4).map((item) => {
              const date = new Date(item.date);
              return (
                <div key={item.id} className="admin-item">
                  <div className="admin-date-badge">
                    <strong>{date.getDate()}</strong>
                    <span>Tháng {date.getMonth() + 1}</span>
                  </div>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <strong>{item.title}</strong>
                    <div className="tiny muted" style={{ marginTop: 3 }}>
                      {formatEventWhen(item.date)}
                      {item.endDate ? ` → ${formatEventWhen(item.endDate)}` : ''}
                    </div>
                    {item.description && (
                      <p className="small" style={{ marginTop: 6, whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{item.description}</p>
                    )}
                    <div className="row wrap" style={{ gap: 10, marginTop: 6 }}>
                      {item.location && (
                        <span className="tiny muted row" style={{ gap: 4, alignItems: 'center' }}>
                          <MapPin size={12} /> {item.location}
                        </span>
                      )}
                      {item.link && (
                        <a className="admin-link" href={item.link} target="_blank" rel="noreferrer" style={{ marginTop: 0, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          Xem chi tiết <ExternalLink size={12} />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {loading && items.length === 0 && (
        <div className="empty">
          <span className="spinner lg" />
          <h3>Đang tải bảng tin...</h3>
        </div>
      )}

      {error && !loading && (
        <div className="card card-pad stack" style={{ alignItems: 'center', textAlign: 'center', padding: '34px 22px' }}>
          <div className="empty-icon"><Megaphone /></div>
          <h3 style={{ fontSize: 18 }}>Chưa tải được bảng tin</h3>
          <p className="muted" style={{ maxWidth: 520 }}>{error}</p>
          <p className="tiny muted" style={{ maxWidth: 520 }}>
            Bảng tin cần bản web đã triển khai (Worker có D1). Nếu bạn đang chạy thử trên máy, hãy mở bản web chính thức.
          </p>
          <Button variant="primary" icon={<RefreshCw />} onClick={() => void load()}>Thử lại</Button>
        </div>
      )}

      {!loading && !error && items.length === 0 && (
        <EmptyState
          icon={<Megaphone />}
          title="Chưa có thông báo nào"
          description="Đội ngũ Rynrie Studio | VN sẽ đăng cập nhật, giải đấu và thông tin gỡ lỗi tại đây."
        />
      )}

      {items.length > 0 && (
        <div className="ann-list">
          {items.map((item) => (
            <AnnouncementCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
