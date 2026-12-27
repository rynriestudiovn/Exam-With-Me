import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Copy, KeyRound, RefreshCw, ShieldCheck, ShieldOff } from 'lucide-react';
import { Button, Field, Input } from '../ui';
import {
  disableAdminTotp,
  enableAdminTotp,
  getAdminSecurity,
  setupAdminTotp,
} from '../../lib/adminApi';
import { copyText } from '../../lib/utils';
import { AdminLoading, AdminNotice, PanelHead, useAdminData } from './adminUi';

export function SecurityPanel() {
  const { data, loading, error, reload } = useAdminData(getAdminSecurity);
  const [setup, setSetup] = useState<{ secret: string; uri: string; qr: string } | null>(null);
  const [enableCode, setEnableCode] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);
  const [copied, setCopied] = useState('');

  useEffect(() => {
    if (data?.totpEnabled) setSetup(null);
  }, [data?.totpEnabled]);

  const beginSetup = async () => {
    setBusy('setup');
    setNotice(null);
    setRecoveryCodes([]);
    try {
      const info = await setupAdminTotp();
      const qr = await QRCode.toDataURL(info.uri, { width: 220, margin: 1, errorCorrectionLevel: 'M' });
      setSetup({ ...info, qr });
      setEnableCode('');
    } catch (err) {
      setNotice({ kind: 'danger', text: String((err as Error).message || err) });
    } finally {
      setBusy('');
    }
  };

  const confirmEnable = async () => {
    if (!setup) return;
    setBusy('enable');
    setNotice(null);
    try {
      const codes = await enableAdminTotp(enableCode.trim());
      setRecoveryCodes(codes);
      setSetup(null);
      setEnableCode('');
      setNotice({
        kind: 'success',
        text: 'Đã bật xác thực bằng mã. Hãy lưu ngay các mã khôi phục bên dưới — mã chỉ hiện một lần.',
      });
      await reload();
    } catch (err) {
      setNotice({ kind: 'danger', text: String((err as Error).message || err) });
    } finally {
      setBusy('');
    }
  };

  const confirmDisable = async () => {
    if (!disableCode.trim()) {
      setNotice({ kind: 'danger', text: 'Hãy nhập mã xác thực hiện tại (hoặc mã khôi phục) để tắt.' });
      return;
    }
    setBusy('disable');
    setNotice(null);
    try {
      await disableAdminTotp(disableCode.trim());
      setDisableCode('');
      setRecoveryCodes([]);
      setNotice({ kind: 'success', text: 'Đã tắt xác thực bằng mã. App Dashboard chỉ còn đăng nhập bằng mật khẩu.' });
      await reload();
    } catch (err) {
      setNotice({ kind: 'danger', text: String((err as Error).message || err) });
    } finally {
      setBusy('');
    }
  };

  const copy = async (text: string, tag: string) => {
    const ok = await copyText(text);
    if (!ok) return;
    setCopied(tag);
    window.setTimeout(() => setCopied(''), 1800);
  };

  if (loading && !data) return <AdminLoading text="Đang tải cài đặt bảo mật..." />;

  return (
    <div className="stack" style={{ gap: 14 }}>
      <PanelHead
        eyebrow="Bảo mật"
        title="Đăng nhập App Dashboard bằng mật khẩu hoặc mã xác thực"
        description="Bật xác thực bằng mã (TOTP) để mỗi lần đăng nhập có thể dùng mã 6 chữ số từ ứng dụng xác thực thay cho mật khẩu. Mã khôi phục dùng khi không có ứng dụng xác thực."
        actions={
          <Button variant="secondary" icon={<RefreshCw />} onClick={() => void reload()} disabled={loading}>
            {loading ? 'Đang tải...' : 'Tải lại'}
          </Button>
        }
      />

      {error && <AdminNotice kind="danger">{error}</AdminNotice>}
      {notice && <AdminNotice kind={notice.kind}>{notice.text}</AdminNotice>}

      {data && (
        <>
          <div className="admin-stat-grid admin-stat-grid-3">
            <div className={`admin-stat ${data.totpEnabled ? 'admin-stat-green' : 'admin-stat-amber'}`}>
              <div className="admin-stat-label">Mã xác thực (TOTP)</div>
              <div className="admin-stat-value">{data.totpEnabled ? 'Đang bật' : 'Chưa bật'}</div>
              <div className="admin-stat-sub">
                {data.totpEnabled
                  ? 'Có thể đăng nhập bằng mã 6 chữ số hoặc mã khôi phục.'
                  : 'Đăng nhập đang dùng mật khẩu quản trị.'}
              </div>
            </div>
            <div className="admin-stat">
              <div className="admin-stat-label">Mã khôi phục còn lại</div>
              <div className="admin-stat-value">{data.totpEnabled ? data.recoveryCodesLeft : '—'}</div>
              <div className="admin-stat-sub">Mỗi mã khôi phục dùng được một lần.</div>
            </div>
            <div className="admin-stat">
              <div className="admin-stat-label">Mật khẩu quản trị</div>
              <div className="admin-stat-value" style={{ fontSize: 20 }}>{data.hasPassword ? 'Đã thiết lập' : 'Chưa có'}</div>
              <div className="admin-stat-sub">Phiên đăng nhập bằng mã có hiệu lực 12 giờ.</div>
            </div>
          </div>

          {recoveryCodes.length > 0 && (
            <section className="card card-pad stack">
              <div className="between wrap" style={{ gap: 8 }}>
                <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                  <CheckCircle2 size={18} />
                  <div className="strong">Mã khôi phục App Dashboard</div>
                </div>
                <Button size="sm" variant="secondary" icon={<Copy />} onClick={() => void copy(recoveryCodes.join('\n'), 'all')}>
                  {copied === 'all' ? 'Đã sao chép' : 'Sao chép tất cả'}
                </Button>
              </div>
              <p className="small muted">
                Lưu các mã này ở nơi an toàn. Mỗi mã thay thế được một lần đăng nhập bằng mã xác thực. Mã không hiển thị lại sau khi rời trang.
              </p>
              <div className="admin-recovery-grid">
                {recoveryCodes.map((code) => (
                  <code key={code}>{code}</code>
                ))}
              </div>
            </section>
          )}

          {!data.totpEnabled && !setup && (
            <section className="card card-pad stack">
              <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                <KeyRound size={18} />
                <div className="strong">Bật xác thực bằng mã (TOTP)</div>
              </div>
              <p className="small muted" style={{ lineHeight: 1.65 }}>
                Dùng Google Authenticator, Authy, Microsoft Authenticator hoặc ứng dụng tương tự. Sau khi bật, màn hình đăng nhập
                App Dashboard có thêm cách đăng nhập bằng mã xác thực 6 chữ số (hoặc mã khôi phục) — không cần nhập mật khẩu.
              </p>
              <div>
                <Button variant="primary" icon={<ShieldCheck />} onClick={() => void beginSetup()} disabled={busy === 'setup'}>
                  {busy === 'setup' ? 'Đang tạo mã...' : 'Bật xác thực bằng mã'}
                </Button>
              </div>
            </section>
          )}

          {!data.totpEnabled && setup && (
            <section className="card card-pad stack">
              <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                <KeyRound size={18} />
                <div className="strong">Bước 1 · Quét mã QR bằng ứng dụng xác thực</div>
              </div>
              <div className="admin-totp-box">
                <img src={setup.qr} alt="Mã QR xác thực App Dashboard" width={210} height={210} />
                <div className="stack" style={{ gap: 10, flex: 1, minWidth: 240 }}>
                  <p className="small muted" style={{ lineHeight: 1.65 }}>
                    Mở ứng dụng xác thực → chọn thêm tài khoản → quét mã QR này. Nếu không quét được, nhập khóa thủ công:
                  </p>
                  <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
                    <code className="admin-secret">{setup.secret}</code>
                    <Button size="sm" variant="secondary" icon={<Copy />} onClick={() => void copy(setup.secret, 'secret')}>
                      {copied === 'secret' ? 'Đã sao chép' : 'Sao chép khóa'}
                    </Button>
                  </div>
                  <Field label="Bước 2 · Nhập mã 6 chữ số trong ứng dụng xác thực" required>
                    <Input
                      value={enableCode}
                      onChange={(event) => setEnableCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      style={{ letterSpacing: '0.25em', fontWeight: 800, maxWidth: 220 }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') void confirmEnable();
                      }}
                    />
                  </Field>
                  <div className="row wrap" style={{ gap: 8 }}>
                    <Button variant="primary" icon={<ShieldCheck />} onClick={() => void confirmEnable()} disabled={busy === 'enable' || enableCode.length !== 6}>
                      {busy === 'enable' ? 'Đang kiểm tra...' : 'Xác nhận & bật'}
                    </Button>
                    <Button variant="ghost" onClick={() => { setSetup(null); setEnableCode(''); }} disabled={busy === 'enable'}>
                      Hủy
                    </Button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {data.totpEnabled && (
            <section className="card card-pad stack">
              <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                <ShieldOff size={18} />
                <div className="strong">Tắt xác thực bằng mã</div>
              </div>
              <p className="small muted" style={{ lineHeight: 1.65 }}>
                Nhập mã 6 chữ số hiện tại trong ứng dụng xác thực (hoặc một mã khôi phục) để tắt. Sau khi tắt, mọi phiên đăng nhập
                bằng mã vẫn hết hạn theo thời gian; hãy đăng nhập lại bằng mật khẩu nếu cần.
              </p>
              <div className="row wrap" style={{ gap: 10, alignItems: 'flex-end' }}>
                <div style={{ width: 240, maxWidth: '100%' }}>
                  <Field label="Mã xác thực hoặc mã khôi phục">
                    <Input
                      value={disableCode}
                      onChange={(event) => setDisableCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))}
                      placeholder="123456"
                      autoComplete="one-time-code"
                    />
                  </Field>
                </div>
                <Button variant="secondary" icon={<ShieldOff />} onClick={() => void confirmDisable()} disabled={busy === 'disable'}>
                  {busy === 'disable' ? 'Đang kiểm tra...' : 'Tắt xác thực bằng mã'}
                </Button>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
