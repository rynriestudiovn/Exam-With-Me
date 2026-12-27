import { useMemo, useState } from 'react';
import { EyeOff, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { Button, Input, Select } from '../ui';
import { getAdminOverview, listAdminAccounts, purgeAdminAccount, type AdminAccount, type AdminOverview } from '../../lib/adminApi';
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
  usageLabel,
  useAdminData,
} from './adminUi';

export function AccountsPanel() {
  const { data, loading, error, reload, setData } = useAdminData(async (): Promise<{ accounts: AdminAccount[]; overview: AdminOverview | null }> => {
    const [accounts, overview] = await Promise.all([listAdminAccounts(), getAdminOverview().catch(() => null)]);
    return { accounts, overview };
  }, 5000);
  const [search, setSearch] = useState('');
  const [provider, setProvider] = useState('all');
  const [status, setStatus] = useState('all');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState('');

  const accounts = data?.accounts || [];
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((item) => {
      if (provider !== 'all' && item.provider !== provider) return false;
      if (status !== 'all' && item.status !== status) return false;
      if (!q) return true;
      return (
        item.ref.toLowerCase().includes(q) ||
        item.platform.toLowerCase().includes(q) ||
        (PAGE_LABEL_SAFE(item.lastPage) || '').toLowerCase().includes(q) ||
        item.topUsage.some((u) => usageLabel(u.key).toLowerCase().includes(q))
      );
    });
  }, [accounts, provider, status, search]);

  const counts = useMemo(() => {
    const out = { google: 0, email: 0, local: 0, online: 0, active: 0, idle: 0, inactive: 0 };
    for (const item of accounts) {
      if (out[item.provider] !== undefined) out[item.provider] += 1;
      if (out[item.status] !== undefined) out[item.status] += 1;
    }
    return out;
  }, [accounts]);

  const remove = async (id: string) => {
    setBusyId(id);
    setNotice('');
    try {
      await purgeAdminAccount(id);
      setData((prev) => (prev ? { ...prev, accounts: prev.accounts.filter((item) => item.id !== id) } : prev));
      setConfirmId(null);
      setNotice('Đã xóa dữ liệu hoạt động của tài khoản này.');
    } catch (err) {
      setNotice(String((err as Error).message || err));
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="stack" style={{ gap: 14 }}>
      <PanelHead
        eyebrow="Tài khoản"
        title="Trạng thái hoạt động & sử dụng"
        description="Chỉ xem trạng thái hoạt động và mức sử dụng. Không hiển thị email, tên, ảnh đại diện, mật khẩu hay mã tài khoản — kể cả tài khoản đăng nhập bằng Google."
        actions={
          <>
            <span className="admin-live-badge"><span className="admin-live-dot" /> Trực tiếp · tự cập nhật 5 giây</span>
            <Button variant="secondary" icon={<RefreshCw />} onClick={() => void reload()} disabled={loading}>
              {loading ? 'Đang tải...' : 'Tải lại'}
            </Button>
          </>
        }
      />

      <div className="pill-note">
        <EyeOff size={15} />
        <span>
          <strong>Riêng tư:</strong> ứng dụng chỉ gửi mã theo dõi ẩn danh (băm một chiều, không thể đảo ngược), nguồn đăng nhập (Google / Email / Cục bộ), thiết bị, phiên bản và tên trang đã dùng. Không có nội dung học tập, không có email hay tên.
        </span>
      </div>

      <div className="admin-filter-row">
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Tìm mã theo dõi, trang đã dùng..."
          style={{ maxWidth: 280 }}
        />
        <Select value={provider} onChange={(event) => setProvider(event.target.value)} style={{ maxWidth: 170 }} aria-label="Lọc nguồn đăng nhập">
          <option value="all">Tất cả nguồn</option>
          <option value="google">Google</option>
          <option value="email">Email</option>
          <option value="local">Cục bộ</option>
        </Select>
        <Select value={status} onChange={(event) => setStatus(event.target.value)} style={{ maxWidth: 190 }} aria-label="Lọc trạng thái">
          <option value="all">Tất cả trạng thái</option>
          <option value="online">Đang trực tuyến</option>
          <option value="active">Hoạt động gần đây</option>
          <option value="idle">Ít hoạt động</option>
          <option value="inactive">Không hoạt động</option>
        </Select>
        <div className="row wrap" style={{ gap: 6 }}>
          <Chip tone="cyan">Google {counts.google}</Chip>
          <Chip tone="violet">Email {counts.email}</Chip>
          <Chip>Cục bộ {counts.local}</Chip>
        </div>
      </div>

      {notice && <AdminNotice kind="success"><ShieldCheck size={14} /> {notice}</AdminNotice>}
      {error && <AdminNotice kind="danger">{error}</AdminNotice>}

      {loading && !data ? (
        <AdminLoading text="Đang tải danh sách hoạt động..." />
      ) : filtered.length === 0 ? (
        <div className="card card-pad" style={{ textAlign: 'center', padding: '34px 20px' }}>
          <p className="small muted">
            {accounts.length === 0
              ? 'Chưa có dữ liệu hoạt động. Người dùng sẽ được ghi nhận khi mở ứng dụng bản mới (đăng nhập Google, Email hoặc cục bộ).'
              : 'Không có tài khoản nào khớp bộ lọc.'}
          </p>
        </div>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Mã theo dõi</th>
                <th>Đăng nhập</th>
                <th>Trạng thái</th>
                <th>Thiết bị</th>
                <th>Phiên</th>
                <th>Lượt dùng</th>
                <th>Dùng nhiều nhất</th>
                <th>Hoạt động cuối</th>
                <th aria-label="Thao tác" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id}>
                  <td className="mono" title={`Bắt đầu theo dõi: ${formatDateTimeMs(item.firstSeen)}`}>{item.ref}</td>
                  <td><Chip tone={PROVIDER_TONE[item.provider]}>{PROVIDER_LABEL[item.provider]}</Chip></td>
                  <td><Chip tone={ACCOUNT_STATUS_TONE[item.status]}>{ACCOUNT_STATUS_LABEL[item.status]}</Chip></td>
                  <td>{item.platform === 'desktop' ? 'Desktop' : 'Web'}{item.appVersion ? ` · v${item.appVersion}` : ''}</td>
                  <td>{item.sessions}</td>
                  <td>{item.events}</td>
                  <td className="admin-usage-cell">
                    {item.topUsage.length === 0
                      ? '—'
                      : item.topUsage.slice(0, 3).map((u) => `${usageLabel(u.key)} ×${u.count}`).join(' · ')}
                  </td>
                  <td title={formatDateTimeMs(item.lastSeen)}>
                    {timeAgo(item.lastSeen)}
                    {item.lastPage ? <div className="tiny muted">Đang ở: {PAGE_LABEL_SAFE(item.lastPage) || 'Trang khác'}</div> : null}
                  </td>
                  <td>
                    {confirmId === item.id ? (
                      <div className="row" style={{ gap: 4 }}>
                        <Button size="sm" variant="danger" onClick={() => void remove(item.id)} disabled={busyId === item.id}>
                          {busyId === item.id ? 'Đang xóa...' : 'Xác nhận'}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setConfirmId(null)}>Hủy</Button>
                      </div>
                    ) : (
                      <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => setConfirmId(item.id)} title="Xóa dữ liệu theo dõi của tài khoản này">
                        Xóa
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="tiny muted">
        Đang hiển thị {filtered.length}/{accounts.length} tài khoản. Trạng thái: “Đang trực tuyến” = ứng dụng gửi nhịp trong 90 giây qua; “Hoạt động gần đây” = trong 7 ngày; “Ít hoạt động” = trong 30 ngày.
      </p>
    </div>
  );
}

function PAGE_LABEL_SAFE(page: string): string {
  if (!page) return '';
  const map: Record<string, string> = {
    dashboard: 'Tổng quan',
    exams: 'Đề thi',
    practice: 'Luyện tập',
    study: 'Phòng học tập',
    announcements: 'Bảng tin',
    profile: 'Hồ sơ',
    community: 'Kho đề cộng đồng',
    'exam-builder': 'Trình tạo đề',
    'exam-runner': 'Làm bài',
    result: 'Kết quả bài làm',
    history: 'Lịch sử làm bài',
    roadmaps: 'Lộ trình',
    mindmaps: 'Mindmap',
    tasks: 'Nhiệm vụ',
    goals: 'Mục tiêu',
    documents: 'Tài liệu',
    assistant: 'Gia sư AI',
    settings: 'Cài đặt',
  };
  return map[page] || page;
}
