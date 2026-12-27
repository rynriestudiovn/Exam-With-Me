import { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Save, ShieldCheck } from 'lucide-react';
import { Button, Field, Input, Select } from '../ui';
import { getAdminCaptcha, saveAdminCaptcha } from '../../lib/adminApi';
import {
  AdminLoading,
  AdminNotice,
  Chip,
  PanelHead,
  useAdminData,
} from './adminUi';

const PROVIDER_LABEL: Record<string, string> = {
  auto: 'Tự động',
  local: 'Mã nội bộ',
  turnstile: 'Cloudflare Turnstile',
};

export function CaptchaPanel() {
  const { data, loading, error, reload } = useAdminData(getAdminCaptcha);
  const [provider, setProvider] = useState<'auto' | 'local' | 'turnstile'>('auto');
  const [siteKey, setSiteKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [noticeKind, setNoticeKind] = useState<'success' | 'danger'>('success');

  useEffect(() => {
    if (!data) return;
    setProvider(data.provider);
    setSiteKey(data.siteKey || '');
  }, [data]);

  const totals = useMemo(() => {
    const out = { turnstile: { success: 0, fail: 0 }, local: { success: 0, fail: 0 } };
    for (const row of data?.stats || []) {
      const key = row.provider === 'turnstile' ? 'turnstile' : 'local';
      out[key].success += row.success;
      out[key].fail += row.fail;
    }
    return out;
  }, [data]);

  const save = async () => {
    setSaving(true);
    setNotice('');
    try {
      await saveAdminCaptcha({ provider, siteKey: siteKey.trim() });
      setNoticeKind('success');
      setNotice(
        provider === 'local'
          ? 'Đã lưu: ứng dụng luôn dùng mã xác thực nội bộ.'
          : provider === 'turnstile' && !siteKey.trim()
            ? 'Đã lưu chế độ Turnstile nhưng chưa có Site Key — ứng dụng sẽ tự dùng mã nội bộ khi thiếu Site Key.'
            : 'Đã lưu cấu hình CAPTCHA. Ứng dụng sẽ áp dụng ở lần xác thực tiếp theo.'
      );
      await reload();
    } catch (err) {
      setNoticeKind('danger');
      setNotice(String((err as Error).message || err));
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) return <AdminLoading text="Đang tải cấu hình CAPTCHA..." />;

  const rate = (success: number, fail: number) => {
    const total = success + fail;
    return total === 0 ? '—' : `${Math.round((success / total) * 100)}%`;
  };

  return (
    <div className="stack" style={{ gap: 14 }}>
      <PanelHead
        eyebrow="CAPTCHA"
        title="Quản lý CAPTCHA"
        description="Chọn cách xác thực trước khi nộp bài, cấu hình Cloudflare Turnstile dùng chung và theo dõi số lượt xác thực thành công / thất bại."
        actions={
          <Button variant="secondary" icon={<RefreshCw />} onClick={() => void reload()} disabled={loading}>
            {loading ? 'Đang tải...' : 'Tải lại'}
          </Button>
        }
      />

      {error && <AdminNotice kind="danger">{error}</AdminNotice>}
      {notice && <AdminNotice kind={noticeKind}>{notice}</AdminNotice>}

      {data && (
        <>
          <div className="admin-stat-grid admin-stat-grid-3">
            <div className={`admin-stat ${data.turnstileConfigured ? 'admin-stat-green' : 'admin-stat-amber'}`}>
              <div className="admin-stat-label">Máy chủ Turnstile</div>
              <div className="admin-stat-value">{data.turnstileConfigured ? 'Sẵn sàng' : 'Chưa có khóa'}</div>
              <div className="admin-stat-sub">
                {data.turnstileConfigured
                  ? 'Đã cấu hình TURNSTILE_SECRET_KEY trên Worker.'
                  : 'Thêm bí mật TURNSTILE_SECRET_KEY trong Cloudflare Worker để bật xác minh Turnstile.'}
              </div>
            </div>
            <div className="admin-stat">
              <div className="admin-stat-label">Chế độ đang áp dụng</div>
              <div className="admin-stat-value" style={{ fontSize: 20 }}>{PROVIDER_LABEL[data.provider]}</div>
              <div className="admin-stat-sub">
                {data.provider === 'auto'
                  ? data.siteKey ? 'Dùng Turnstile khi tải được, tự chuyển mã nội bộ khi lỗi.' : 'Chưa có Site Key nên dùng mã nội bộ.'
                  : data.provider === 'local'
                    ? 'Luôn dùng mã xác thực vẽ trong ứng dụng.'
                    : 'Ưu tiên Turnstile; tự chuyển mã nội bộ nếu Turnstile lỗi.'}
              </div>
            </div>
            <div className="admin-stat">
              <div className="admin-stat-label">Lượt xác thực (tất cả các ngày)</div>
              <div className="admin-stat-value">{totals.turnstile.success + totals.local.success}</div>
              <div className="admin-stat-sub">
                Turnstile {totals.turnstile.success} đúng / {totals.turnstile.fail} sai · Nội bộ {totals.local.success} đúng / {totals.local.fail} sai
              </div>
            </div>
          </div>

          <section className="card card-pad stack">
            <div>
              <div className="eyebrow">Cấu hình dùng chung</div>
              <h3 style={{ fontSize: 18, marginTop: 3 }}>Cách xác thực trong ứng dụng</h3>
            </div>
            <div className="grid grid-2" style={{ gap: 12 }}>
              <Field
                label="Chế độ CAPTCHA"
                hint="Tự động: dùng Turnstile nếu có Site Key, còn lại dùng mã nội bộ. Mã nội bộ luôn hoạt động cả khi mạng chặn dịch vụ ngoài."
              >
                <Select value={provider} onChange={(event) => setProvider(event.target.value as 'auto' | 'local' | 'turnstile')}>
                  <option value="auto">Tự động (Turnstile nếu có Site Key)</option>
                  <option value="local">Mã xác thực nội bộ (không cần mạng)</option>
                  <option value="turnstile">Cloudflare Turnstile (ưu tiên)</option>
                </Select>
              </Field>
              <Field
                label="Turnstile Site Key (công khai)"
                hint="Lấy trong Cloudflare Dashboard → Turnstile → Website của bạn. Site Key được gửi tới ứng dụng; KHÔNG nhập Secret Key ở đây."
              >
                <Input value={siteKey} onChange={(event) => setSiteKey(event.target.value.trim())} placeholder="0x4AAAAAAA..." />
              </Field>
            </div>
            <div className="row wrap" style={{ gap: 8 }}>
              <Button variant="primary" icon={<Save />} onClick={() => void save()} disabled={saving}>
                {saving ? 'Đang lưu...' : 'Lưu cấu hình CAPTCHA'}
              </Button>
              {provider !== 'local' && siteKey.trim() && !data.turnstileConfigured && (
                <Chip tone="amber">Cần thêm TURNSTILE_SECRET_KEY trên Worker thì Turnstile mới xác minh được</Chip>
              )}
            </div>
            <div className="pill-note">
              <ShieldCheck size={15} />
              <span>
                Turnstile Secret Key (<span className="kbd">TURNSTILE_SECRET_KEY</span>) và khóa gửi mail (<span className="kbd">RESEND_API_KEY</span>) chỉ đặt trong Cloudflare Worker → Settings → Variables and Secrets. Dashboard không bao giờ hiển thị các khóa bí mật này.
              </span>
            </div>
          </section>

          <section className="card card-pad stack">
            <div>
              <div className="eyebrow">Thống kê</div>
              <h3 style={{ fontSize: 18, marginTop: 3 }}>Lượt xác thực theo ngày</h3>
              <p className="small muted" style={{ marginTop: 4 }}>
                Turnstile được máy chủ ghi nhận khi xác minh; mã nội bộ được ghi nhận khi người dùng bấm xác thực.
              </p>
            </div>
            {data.stats.length === 0 ? (
              <p className="small muted">Chưa có lượt xác thực nào được ghi nhận. Hãy thử nộp một bài thi có CAPTCHA để thấy số liệu.</p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Ngày</th>
                      <th>Nguồn</th>
                      <th>Thành công</th>
                      <th>Thất bại</th>
                      <th>Tỉ lệ đúng</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.stats.slice(0, 60).map((row) => (
                      <tr key={`${row.day}-${row.provider}`}>
                        <td>{row.day}</td>
                        <td><Chip tone={row.provider === 'turnstile' ? 'cyan' : 'violet'}>{row.provider === 'turnstile' ? 'Turnstile' : 'Nội bộ'}</Chip></td>
                        <td>{row.success}</td>
                        <td>{row.fail}</td>
                        <td>{rate(row.success, row.fail)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
