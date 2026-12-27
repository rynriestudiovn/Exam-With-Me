import {
  Bug,
  CalendarDays,
  CloudDownload,
  KeyRound,
  Megaphone,
  RefreshCw,
  ShieldCheck,
  UsersRound,
} from 'lucide-react';
import { Button } from '../ui';
import { getAdminOverview } from '../../lib/adminApi';
import {
  ACCOUNT_STATUS_LABEL,
  ACCOUNT_STATUS_TONE,
  AdminLoading,
  AdminNotice,
  Chip,
  PanelHead,
  PROVIDER_LABEL,
  PROVIDER_TONE,
  formatDateTimeMs,
  timeAgo,
  useAdminData,
  type AdminTabId,
} from './adminUi';

export function OverviewPanel({ onNavigate }: { onNavigate: (tab: AdminTabId) => void }) {
  // Tự làm mới mỗi 5 giây để số liệu luôn khớp với ứng dụng đang mở.
  const { data, loading, error, reload } = useAdminData(getAdminOverview, 5000);

  if (loading && !data) return <AdminLoading text="Đang tổng hợp số liệu hệ thống..." />;
  if (error && !data) {
    return (
      <div className="stack">
        <AdminNotice kind="danger">{error}</AdminNotice>
        <div><Button variant="secondary" icon={<RefreshCw />} onClick={() => void reload()}>Thử lại</Button></div>
      </div>
    );
  }
  if (!data) return null;

  const { accounts, bugs, releases, clients, events, announcements, captcha, recent } = data;
  const turnstileTotal = captcha.last7.turnstile.success + captcha.last7.turnstile.fail;
  const localTotal = captcha.last7.local.success + captcha.last7.local.fail;
  const captchaOk = captcha.last7.turnstile.success + captcha.last7.local.success;
  const providerMax = Math.max(1, accounts.byProvider.google, accounts.byProvider.email, accounts.byProvider.local);

  const stats: Array<{ label: string; value: string; sub: string; tone?: string }> = [
    {
      label: 'Tài khoản đang theo dõi',
      value: String(accounts.total),
      sub: `${accounts.online} trực tuyến · ${accounts.active24} hoạt động trong 24 giờ`,
    },
    {
      label: 'Người dùng mới (7 ngày)',
      value: String(accounts.new7),
      sub: `${accounts.active7} tài khoản hoạt động trong 7 ngày`,
    },
    {
      label: 'Phiên đăng nhập',
      value: String(accounts.sessions),
      sub: `${accounts.events} lượt sử dụng tính năng`,
    },
    {
      label: 'Đăng nhập bằng Google',
      value: String(accounts.byProvider.google),
      sub: `Email: ${accounts.byProvider.email} · Cục bộ: ${accounts.byProvider.local}`,
    },
    {
      label: 'Báo lỗi mới',
      value: String(bugs.new),
      sub: `Tổng ${bugs.total} · Đang xử lý ${bugs.investigating} · Đã sửa ${bugs.fixed}`,
      tone: bugs.new > 0 ? 'rose' : undefined,
    },
    {
      label: 'CAPTCHA đã xác thực (7 ngày)',
      value: String(captchaOk),
      sub: `Turnstile: ${captcha.last7.turnstile.success}/${turnstileTotal} · Nội bộ: ${captcha.last7.local.success}/${localTotal}`,
    },
    {
      label: 'Thông báo đã đăng',
      value: String(announcements),
      sub: 'Hiển thị trên bảng tin ứng dụng',
    },
    {
      label: 'Sự kiện sắp tới',
      value: String(events.upcoming),
      sub: `Tổng ${events.total} sự kiện đã tạo`,
    },
    {
      label: 'Client đang bật',
      value: String(clients.enabled),
      sub: `Web: ${clients.web} · Desktop: ${clients.desktop}`,
    },
    {
      label: 'Bản phát hành mới nhất',
      value: releases.latest ? `v${releases.latest.version}` : '—',
      sub: releases.latest ? releases.latest.title : 'Chưa có bản phát hành nào',
    },
  ];

  return (
    <div className="stack" style={{ gap: 16 }}>
      <PanelHead
        eyebrow="Tổng quan"
        title="App Dashboard"
        description="Quản trị tập trung: tài khoản (chỉ trạng thái hoạt động, không xem thông tin cá nhân), thông báo, sự kiện, client, cập nhật, báo lỗi và CAPTCHA."
        actions={
          <>
            <span className="admin-live-badge"><span className="admin-live-dot" /> Trực tiếp · tự cập nhật 5 giây</span>
            <Button variant="secondary" icon={<RefreshCw />} onClick={() => void reload()} disabled={loading}>
              {loading ? 'Đang tải...' : 'Tải lại'}
            </Button>
          </>
        }
      />

      <div className="admin-stat-grid">
        {stats.map((item) => (
          <div key={item.label} className={`admin-stat ${item.tone ? `admin-stat-${item.tone}` : ''}`}>
            <div className="admin-stat-label">{item.label}</div>
            <div className="admin-stat-value">{item.value}</div>
            <div className="admin-stat-sub">{item.sub}</div>
          </div>
        ))}
      </div>

      <div className="admin-cols">
        <section className="card card-pad stack">
          <div className="between wrap">
            <div>
              <div className="eyebrow">Tài khoản & đăng nhập</div>
              <h3 style={{ fontSize: 17, marginTop: 3 }}>Phân bổ người dùng</h3>
            </div>
            <Button size="sm" variant="secondary" icon={<UsersRound />} onClick={() => onNavigate('accounts')}>
              Mở tài khoản
            </Button>
          </div>
          {(['google', 'email', 'local'] as const).map((provider) => (
            <div key={provider} className="admin-bar-row">
              <span className="admin-bar-label">{PROVIDER_LABEL[provider]}</span>
              <div className="admin-bar-track">
                <span
                  className={`admin-bar-fill admin-bar-${provider}`}
                  style={{ width: `${Math.round((accounts.byProvider[provider] / providerMax) * 100)}%` }}
                />
              </div>
              <strong className="admin-bar-value">{accounts.byProvider[provider]}</strong>
            </div>
          ))}
          <p className="tiny muted">
            Không lưu email, tên, mật khẩu hay mã tài khoản. Mỗi tài khoản chỉ có mã theo dõi ẩn danh (ví dụ #A1B2C3) để xem trạng thái hoạt động và mức sử dụng.
          </p>
        </section>

        <section className="card card-pad stack">
          <div>
            <div className="eyebrow">Lối tắt quản trị</div>
            <h3 style={{ fontSize: 17, marginTop: 3 }}>Mở nhanh từng mục</h3>
          </div>
          <div className="admin-quick-grid">
            {(
              [
                { id: 'announcements', label: 'Thông báo', sub: `${announcements} bài đăng`, icon: <Megaphone size={16} /> },
                { id: 'events', label: 'Sự kiện', sub: `${events.upcoming} sắp tới`, icon: <CalendarDays size={16} /> },
                { id: 'clients', label: 'Client & Google', sub: `${clients.enabled} đang bật`, icon: <KeyRound size={16} /> },
                { id: 'releases', label: 'Cập nhật', sub: releases.latest ? `Mới nhất v${releases.latest.version}` : 'Chưa có', icon: <CloudDownload size={16} /> },
                { id: 'bugs', label: 'Báo lỗi', sub: `${bugs.new} mới cần xử lý`, icon: <Bug size={16} /> },
                { id: 'captcha', label: 'CAPTCHA', sub: `${captcha.provider} · ${captcha.turnstileConfigured ? 'Turnstile sẵn sàng' : 'Dùng mã nội bộ'}`, icon: <ShieldCheck size={16} /> },
              ] as Array<{ id: AdminTabId; label: string; sub: string; icon: React.ReactNode }>
            ).map((item) => (
              <button key={item.id} type="button" className="admin-quick" onClick={() => onNavigate(item.id)}>
                <span className="admin-quick-icon">{item.icon}</span>
                <span>
                  <strong>{item.label}</strong>
                  <em>{item.sub}</em>
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>

      <section className="card card-pad stack">
        <div className="between wrap">
          <div>
            <div className="eyebrow">Hoạt động gần đây</div>
            <h3 style={{ fontSize: 17, marginTop: 3 }}>Tài khoản hoạt động mới nhất</h3>
          </div>
          <Button size="sm" variant="ghost" onClick={() => onNavigate('accounts')}>Xem tất cả</Button>
        </div>
        {recent.length === 0 ? (
          <p className="small muted">Chưa có dữ liệu hoạt động. Dữ liệu sẽ xuất hiện sau khi người dùng mở ứng dụng bản mới.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Mã theo dõi</th>
                  <th>Đăng nhập</th>
                  <th>Trạng thái</th>
                  <th>Hoạt động cuối</th>
                  <th>Phiên</th>
                  <th>Thiết bị</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((item) => (
                  <tr key={item.id}>
                    <td className="mono">{item.ref}</td>
                    <td><Chip tone={PROVIDER_TONE[item.provider]}>{PROVIDER_LABEL[item.provider]}</Chip></td>
                    <td><Chip tone={ACCOUNT_STATUS_TONE[item.status]}>{ACCOUNT_STATUS_LABEL[item.status]}</Chip></td>
                    <td title={formatDateTimeMs(item.lastSeen)}>{timeAgo(item.lastSeen)}</td>
                    <td>{item.sessions}</td>
                    <td>{item.platform === 'desktop' ? 'Desktop' : 'Web'}{item.appVersion ? ` · v${item.appVersion}` : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
