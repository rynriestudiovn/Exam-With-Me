import { useMemo, useState } from 'react';
import { KeyRound, MonitorSmartphone, Pencil, Plus, RefreshCw, Save, Trash2, X } from 'lucide-react';
import { Button, Field, Input, Select, Textarea, Toggle } from '../ui';
import {
  createAdminClient,
  deleteAdminClient,
  listAdminAccounts,
  listAdminClients,
  updateAdminClient,
  type AdminClient,
} from '../../lib/adminApi';
import {
  ACCOUNT_STATUS_LABEL,
  ACCOUNT_STATUS_TONE,
  AdminLoading,
  AdminNotice,
  Chip,
  PanelHead,
  PROVIDER_LABEL,
  PROVIDER_TONE,
  timeAgo,
  useAdminData,
} from './adminUi';

interface ClientDraft {
  id?: string;
  name: string;
  platform: 'web' | 'desktop';
  clientId: string;
  note: string;
  enabled: boolean;
}

const EMPTY_DRAFT: ClientDraft = {
  name: '',
  platform: 'web',
  clientId: '',
  note: '',
  enabled: true,
};

export function ClientsPanel() {
  const { data, loading, error, reload } = useAdminData(async () => {
    const [clients, accounts] = await Promise.all([listAdminClients(), listAdminAccounts()]);
    return { clients, accounts };
  });
  const [draft, setDraft] = useState<ClientDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState('');

  const clients = data?.clients || [];
  const accounts = data?.accounts || [];
  const liveSummary = useMemo(() => {
    const byPlatform: Record<string, number> = { web: 0, desktop: 0 };
    const byVersion: Record<string, number> = {};
    for (const item of accounts) {
      byPlatform[item.platform] = (byPlatform[item.platform] || 0) + 1;
      const key = `${item.platform === 'desktop' ? 'Desktop' : 'Web'}${item.appVersion ? ` · v${item.appVersion}` : ''}`;
      byVersion[key] = (byVersion[key] || 0) + 1;
    }
    return { byPlatform, byVersion: Object.entries(byVersion).sort((a, b) => b[1] - a[1]) };
  }, [accounts]);

  const patch = (value: Partial<ClientDraft>) => setDraft((prev) => (prev ? { ...prev, ...value } : prev));

  const save = async () => {
    if (!draft) return;
    setNotice('');
    if (!draft.name.trim()) {
      setNotice('Hãy nhập tên client.');
      return;
    }
    if (draft.clientId.trim().length < 12) {
      setNotice('Client ID không hợp lệ (cần ít nhất 12 kí tự).');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: draft.name,
        platform: draft.platform,
        clientId: draft.clientId,
        note: draft.note,
        enabled: draft.enabled,
      };
      if (draft.id) await updateAdminClient(draft.id, payload);
      else await createAdminClient(payload);
      setNotice(draft.id ? 'Đã cập nhật client.' : 'Đã thêm client mới.');
      setDraft(null);
      await reload();
    } catch (err) {
      setNotice(String((err as Error).message || err));
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (item: AdminClient) => {
    setTogglingId(item.id);
    setNotice('');
    try {
      await updateAdminClient(item.id, {
        name: item.name,
        platform: item.platform,
        clientId: item.clientId,
        note: item.note,
        enabled: !item.enabled,
      });
      await reload();
    } catch (err) {
      setNotice(String((err as Error).message || err));
    } finally {
      setTogglingId('');
    }
  };

  const remove = async (id: string) => {
    setNotice('');
    try {
      await deleteAdminClient(id);
      setConfirmId(null);
      setNotice('Đã xóa client.');
      await reload();
    } catch (err) {
      setNotice(String((err as Error).message || err));
    }
  };

  return (
    <div className="stack" style={{ gap: 14 }}>
      <PanelHead
        eyebrow="Client"
        title="Client & đăng nhập Google"
        description="Quản lý Google OAuth Client ID dùng chung cho mọi người dùng và xem thống kê client đang hoạt động. Client ID đang bật được gửi tự động tới ứng dụng — người dùng không cần tự nhập."
        actions={
          <>
            <Button variant="secondary" icon={<RefreshCw />} onClick={() => void reload()} disabled={loading}>
              {loading ? 'Đang tải...' : 'Tải lại'}
            </Button>
            <Button variant="primary" icon={<Plus />} onClick={() => { setNotice(''); setDraft({ ...EMPTY_DRAFT }); }}>
              Thêm client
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
              <div className="eyebrow">Google OAuth</div>
              <h3 style={{ fontSize: 18, marginTop: 3 }}>{draft.id ? 'Chỉnh sửa client' : 'Thêm client mới'}</h3>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <Button variant="ghost" icon={<X />} onClick={() => setDraft(null)}>Hủy</Button>
              <Button variant="primary" icon={<Save />} onClick={() => void save()} disabled={saving}>
                {saving ? 'Đang lưu...' : draft.id ? 'Lưu thay đổi' : 'Thêm client'}
              </Button>
            </div>
          </div>
          <div className="grid grid-2" style={{ gap: 12 }}>
            <Field label="Tên client" required>
              <Input value={draft.name} onChange={(event) => patch({ name: event.target.value })} placeholder="Ví dụ: Exam With Me — Web" />
            </Field>
            <Field label="Loại" hint="Web application cho bản trình duyệt; Desktop app cho bản .exe (OAuth PKCE loopback).">
              <Select value={draft.platform} onChange={(event) => patch({ platform: event.target.value as 'web' | 'desktop' })}>
                <option value="web">Web application</option>
                <option value="desktop">Desktop app</option>
              </Select>
            </Field>
          </div>
          <Field label="Client ID" required hint="Lấy trong Google Cloud Console → APIs & Services → Credentials. Đây là mã công khai, không phải Client Secret.">
            <Input value={draft.clientId} onChange={(event) => patch({ clientId: event.target.value.trim() })} placeholder="xxxxx.apps.googleusercontent.com" />
          </Field>
          <Field label="Ghi chú">
            <Textarea rows={2} value={draft.note} onChange={(event) => patch({ note: event.target.value })} placeholder="Domain được phép, người phụ trách..." />
          </Field>
          <Toggle checked={draft.enabled} onChange={(value) => patch({ enabled: value })} label={draft.enabled ? 'Đang bật (gửi tới ứng dụng)' : 'Đang tắt'} />
        </section>
      )}

      {loading && !data ? (
        <AdminLoading text="Đang tải client..." />
      ) : (
        <>
          <section className="stack">
            <div className="row" style={{ gap: 8, alignItems: 'center' }}>
              <KeyRound size={16} />
              <strong style={{ fontSize: 15 }}>Google OAuth Client ({clients.length})</strong>
            </div>
            {clients.length === 0 ? (
              <div className="card card-pad small muted">
                Chưa có client nào. Thêm Client ID (Web application) và/hoặc (Desktop app) để nút “Đăng nhập bằng Google” hoạt động cho mọi người dùng.
              </div>
            ) : (
              <div className="admin-item-list">
                {clients.map((item) => (
                  <div key={item.id} className="admin-item">
                    <div className="admin-item-icon"><KeyRound size={18} /></div>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
                        <strong>{item.name}</strong>
                        <Chip tone={item.platform === 'desktop' ? 'amber' : 'cyan'}>{item.platform === 'desktop' ? 'Desktop app' : 'Web application'}</Chip>
                        <Chip tone={item.enabled ? 'green' : 'muted'}>{item.enabled ? 'Đang bật' : 'Đang tắt'}</Chip>
                      </div>
                      <div className="mono small admin-break" style={{ marginTop: 5 }}>{item.clientId}</div>
                      {item.note && <div className="tiny muted" style={{ marginTop: 4 }}>{item.note}</div>}
                    </div>
                    <div className="row wrap" style={{ gap: 6, alignItems: 'flex-start' }}>
                      <Button size="sm" variant="secondary" onClick={() => void toggle(item)} disabled={togglingId === item.id}>
                        {togglingId === item.id ? 'Đang lưu...' : item.enabled ? 'Tắt' : 'Bật'}
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={<Pencil />}
                        onClick={() => {
                          setNotice('');
                          setDraft({
                            id: item.id,
                            name: item.name,
                            platform: item.platform,
                            clientId: item.clientId,
                            note: item.note || '',
                            enabled: item.enabled,
                          });
                        }}
                      >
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
                ))}
              </div>
            )}
          </section>

          <section className="card card-pad stack">
            <div className="row" style={{ gap: 8, alignItems: 'center' }}>
              <MonitorSmartphone size={16} />
              <strong style={{ fontSize: 15 }}>Client đang hoạt động (thiết bị người dùng)</strong>
            </div>
            <div className="row wrap" style={{ gap: 8 }}>
              <Chip tone="cyan">Web: {liveSummary.byPlatform.web || 0}</Chip>
              <Chip tone="violet">Desktop: {liveSummary.byPlatform.desktop || 0}</Chip>
              {liveSummary.byVersion.slice(0, 4).map(([label, count]) => (
                <Chip key={label}>{label}: {count}</Chip>
              ))}
            </div>
            {accounts.length === 0 ? (
              <p className="small muted">Chưa có thiết bị nào gửi dữ liệu hoạt động.</p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Mã theo dõi</th>
                      <th>Thiết bị</th>
                      <th>Phiên bản</th>
                      <th>Đăng nhập</th>
                      <th>Trạng thái</th>
                      <th>Hoạt động cuối</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.slice(0, 12).map((item) => (
                      <tr key={item.id}>
                        <td className="mono">{item.ref}</td>
                        <td>{item.platform === 'desktop' ? 'Desktop' : 'Web'}</td>
                        <td>{item.appVersion ? `v${item.appVersion}` : '—'}</td>
                        <td><Chip tone={PROVIDER_TONE[item.provider]}>{PROVIDER_LABEL[item.provider]}</Chip></td>
                        <td><Chip tone={ACCOUNT_STATUS_TONE[item.status]}>{ACCOUNT_STATUS_LABEL[item.status]}</Chip></td>
                        <td>{timeAgo(item.lastSeen)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="tiny muted">
              Client đang bật: mỗi loại (Web / Desktop) lấy client bật đầu tiên theo thứ tự tạo. Client ID chỉ là mã công khai; không lưu Client Secret ở đây.
            </p>
          </section>
        </>
      )}
    </div>
  );
}
