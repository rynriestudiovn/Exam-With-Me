import { useState } from 'react';
import { Megaphone, Monitor, Radio, RefreshCw, Send, Square, Globe2 } from 'lucide-react';
import { Button, Field, Select, Textarea } from '../ui';
import { getAdminLive, sendAdminBroadcast } from '../../lib/adminApi';
import {
  AdminLoading,
  AdminNotice,
  Chip,
  PAGE_LABEL,
  PanelHead,
  PROVIDER_LABEL,
  PROVIDER_TONE,
  formatDateTimeMs,
  useAdminData,
} from './adminUi';

const LEVEL_LABEL: Record<string, string> = {
  info: 'Thông tin',
  success: 'Tin tốt / cập nhật',
  warning: 'Cảnh báo',
};

function secondsAgo(ms: number): string {
  const sec = Math.max(0, Math.round(ms / 1000));
  if (sec < 5) return 'vừa xong';
  if (sec < 60) return `${sec} giây trước`;
  const mins = Math.floor(sec / 60);
  return `${mins} phút trước`;
}

export function LivePanel() {
  const { data, loading, error, reload } = useAdminData(getAdminLive, 5000);
  const [message, setMessage] = useState('');
  const [level, setLevel] = useState<'info' | 'success' | 'warning'>('info');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [noticeKind, setNoticeKind] = useState<'success' | 'danger'>('success');

  if (loading && !data) return <AdminLoading text="Đang kết nối dữ liệu trực tiếp..." />;
  if (error && !data) {
    return (
      <div className="stack">
        <AdminNotice kind="danger">{error}</AdminNotice>
        <div><Button variant="secondary" icon={<RefreshCw />} onClick={() => void reload()}>Thử lại</Button></div>
      </div>
    );
  }
  if (!data) return null;

  const skew = data.now - Date.now();
  const { counts, online, broadcast } = data;

  const send = async () => {
    const text = message.trim();
    if (text.length < 3) {
      setNoticeKind('danger');
      setNotice('Hãy nhập nội dung thông báo (ít nhất 3 kí tự).');
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      await sendAdminBroadcast({ message: text, level });
      setMessage('');
      setNoticeKind('success');
      setNotice('Đã gửi thông báo trực tiếp. Ứng dụng đang mở sẽ nhận trong vài giây và hiện thông báo.');
      await reload(true);
    } catch (err) {
      setNoticeKind('danger');
      setNotice(String((err as Error).message || err));
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    setBusy(true);
    setNotice('');
    try {
      await sendAdminBroadcast({ active: false });
      setNoticeKind('success');
      setNotice('Đã tắt thông báo trực tiếp.');
      await reload(true);
    } catch (err) {
      setNoticeKind('danger');
      setNotice(String((err as Error).message || err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack" style={{ gap: 14 }}>
      <PanelHead
        eyebrow="Trực tiếp"
        title="Quản lý ứng dụng theo thời gian thực"
        description="Ứng dụng gửi nhịp hiện diện mỗi 25 giây. Trang này tự cập nhật mỗi 5 giây để bạn thấy ngay ai đang mở ứng dụng, họ đang ở trang nào và gửi thông báo trực tiếp đến mọi ứng dụng đang mở."
        actions={
          <>
            <span className="admin-live-badge"><span className="admin-live-dot" /> Trực tiếp · tự cập nhật 5 giây</span>
            <Button variant="secondary" icon={<RefreshCw />} onClick={() => void reload()} disabled={loading}>
              {loading ? 'Đang tải...' : 'Tải lại'}
            </Button>
          </>
        }
      />

      {notice && <AdminNotice kind={noticeKind}>{notice}</AdminNotice>}
      {error && <AdminNotice kind="danger">{error}</AdminNotice>}

      <div className="admin-stat-grid">
        <div className="admin-stat">
          <div className="admin-stat-label">Đang mở ứng dụng</div>
          <div className="admin-stat-value">{counts.online}</div>
          <div className="admin-stat-sub">Hoạt động trong 90 giây qua</div>
        </div>
        <div className="admin-stat">
          <div className="admin-stat-label">Desktop đang mở</div>
          <div className="admin-stat-value">{counts.desktop}</div>
          <div className="admin-stat-sub">Ứng dụng cài trên máy</div>
        </div>
        <div className="admin-stat">
          <div className="admin-stat-label">Web đang mở</div>
          <div className="admin-stat-value">{counts.web}</div>
          <div className="admin-stat-sub">Trình duyệt</div>
        </div>
        <div className="admin-stat">
          <div className="admin-stat-label">Theo nguồn đăng nhập</div>
          <div className="admin-stat-value" style={{ fontSize: 18 }}>
            G {counts.google} · E {counts.email} · C {counts.local}
          </div>
          <div className="admin-stat-sub">Google · Email · Cục bộ / Khách</div>
        </div>
      </div>

      <section className="card card-pad stack" style={{ borderColor: 'rgba(124,92,255,.35)' }}>
        <div>
          <div className="eyebrow">Thông báo trực tiếp</div>
          <h3 style={{ fontSize: 17, marginTop: 3 }}>Gửi đến mọi ứng dụng đang mở</h3>
          <p className="small muted" style={{ marginTop: 5 }}>
            Ứng dụng tự nhận và hiện thông báo (kèm toast) mà không cần mở lại. Nội dung không chứa thông tin cá nhân của người dùng.
          </p>
        </div>

        {broadcast && (
          <div className="admin-broadcast-active">
            <div className="stack" style={{ gap: 4, minWidth: 0 }}>
              <div className="row wrap" style={{ gap: 6 }}>
                <Chip tone={broadcast.level === 'warning' ? 'amber' : broadcast.level === 'success' ? 'green' : 'cyan'}>
                  Đang hiển thị · {LEVEL_LABEL[broadcast.level] || 'Thông tin'}
                </Chip>
                <span className="tiny muted">Gửi lúc {formatDateTimeMs(broadcast.updatedAt)}</span>
              </div>
              <div className="small" style={{ lineHeight: 1.6 }}>{broadcast.message}</div>
            </div>
            <Button variant="secondary" icon={<Square size={15} />} onClick={() => void stop()} disabled={busy}>
              Tắt thông báo
            </Button>
          </div>
        )}

        <Field label="Nội dung thông báo">
          <Textarea
            rows={3}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Ví dụ: Đội ngũ đang bảo trì máy chủ kho đề cộng đồng trong 10 phút. Cảm ơn bạn đã thông cảm!"
            maxLength={300}
          />
        </Field>
        <div className="row wrap" style={{ gap: 8, alignItems: 'flex-end' }}>
          <Field label="Mức độ">
            <Select value={level} onChange={(event) => setLevel(event.target.value as 'info' | 'success' | 'warning')} style={{ maxWidth: 220 }}>
              <option value="info">Thông tin</option>
              <option value="success">Tin tốt / cập nhật</option>
              <option value="warning">Cảnh báo</option>
            </Select>
          </Field>
          <Button variant="primary" icon={<Send size={15} />} onClick={() => void send()} disabled={busy || message.trim().length < 3}>
            {busy ? 'Đang gửi...' : 'Gửi tới ứng dụng đang mở'}
          </Button>
          <span className="tiny muted" style={{ marginLeft: 'auto' }}>
            <Megaphone size={12} /> {counts.online} ứng dụng sẽ nhận ngay
          </span>
        </div>
      </section>

      <section className="card card-pad stack">
        <div className="between wrap">
          <div>
            <div className="eyebrow">Đang mở ứng dụng</div>
            <h3 style={{ fontSize: 17, marginTop: 3 }}>Danh sách trực tiếp</h3>
          </div>
          <Chip tone={counts.online > 0 ? 'green' : 'muted'}>
            <Radio size={12} /> {counts.online} đang hoạt động
          </Chip>
        </div>
        {online.length === 0 ? (
          <p className="small muted">
            Chưa có ứng dụng nào mở trong 90 giây qua. Người dùng sẽ xuất hiện ngay tại đây khi mở ứng dụng bản mới.
          </p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Mã theo dõi</th>
                  <th>Đăng nhập</th>
                  <th>Thiết bị</th>
                  <th>Trang đang mở</th>
                  <th>Hoạt động cuối</th>
                </tr>
              </thead>
              <tbody>
                {online.map((item) => (
                  <tr key={item.id}>
                    <td className="mono" title={`Bắt đầu theo dõi: ${formatDateTimeMs(item.firstSeen)}`}>{item.ref}</td>
                    <td><Chip tone={PROVIDER_TONE[item.provider]}>{PROVIDER_LABEL[item.provider]}</Chip></td>
                    <td>
                      {item.platform === 'desktop' ? <Monitor size={13} /> : <Globe2 size={13} />}{' '}
                      {item.platform === 'desktop' ? 'Desktop' : 'Web'}
                      {item.appVersion ? ` · v${item.appVersion}` : ''}
                    </td>
                    <td>{item.lastPage ? PAGE_LABEL[item.lastPage] || item.lastPage : '—'}</td>
                    <td title={formatDateTimeMs(item.lastSeen)}>
                      <Chip tone="green">{secondsAgo(Date.now() + skew - item.lastSeen)}</Chip>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="tiny muted">
          Dữ liệu ẩn danh: không có email, tên hay mã tài khoản. “Đang mở” nghĩa là ứng dụng gửi nhịp trong 90 giây qua; khi đóng ứng dụng, dòng sẽ tự biến mất sau ít phút.
        </p>
      </section>
    </div>
  );
}
