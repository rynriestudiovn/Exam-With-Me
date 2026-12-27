import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe2,
  KeyRound,
  Link2,
  LogOut,
  Mail,
  RefreshCw,
  Save,
  ShieldCheck,
  Smartphone,
  Trash2,
  TriangleAlert,
  UserRound,
} from 'lucide-react';
import { useAppStore } from '../store';
import {
  changeAccountPassword,
  consumeRecoveryCode,
  generateRecoveryCodes,
  generateTotpSecret,
  linkGoogleToAccount,
  passwordStrength,
  requestVerificationCode,
  resetPasswordByEmail,
  setAccountTwoFactor,
  signOut,
  totpUri,
  unlinkGoogleFromAccount,
  updateAccountRecordFull,
  useAuthAccount,
  verifyTotp,
  verifyVerificationCode,
  type UserAccount,
} from '../lib/accounts';
import { signInWithGoogle } from '../lib/googleAuth';
import { copyText, formatDateTime } from '../lib/utils';
import { Badge, Button, Field, Input } from './ui';

const METHOD_LABEL: Record<string, string> = {
  password: 'Email & mật khẩu',
  email: 'Email & mật khẩu',
  google: 'Google',
  legacy: 'Tài khoản nâng cấp từ bản cũ',
};

const PROVIDER_LABEL: Record<string, string> = {
  email: 'Email & mật khẩu',
  google: 'Google',
  local: 'Tài khoản cục bộ (bản cũ)',
};

function Message({ kind, children }: { kind: 'success' | 'danger' | 'info'; children: React.ReactNode }) {
  if (!children) return null;
  const cls = kind === 'success' ? 'success' : kind === 'danger' ? 'danger' : '';
  return (
    <div className={`pill-note ${cls}`} role={kind === 'danger' ? 'alert' : undefined}>
      {kind === 'danger' ? <TriangleAlert size={15} /> : kind === 'success' ? <CheckCircle2 size={15} /> : <ShieldCheck size={15} />}
      <span>{children}</span>
    </div>
  );
}

export function AccountSettings() {
  const account = useAuthAccount();
  const updateSettings = useAppStore((state) => state.updateSettings);
  const toast = useAppStore((state) => state.toast);
  const updateProfile = useAppStore((state) => state.updateProfile);

  const [displayName, setDisplayName] = useState(account?.displayName || '');
  const [fullName, setFullName] = useState(account?.name || '');
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  /* Password */
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [passMsg, setPassMsg] = useState('');
  const [passErr, setPassErr] = useState('');
  const [passBusy, setPassBusy] = useState(false);

  /* Reset via code */
  const [resetOpen, setResetOpen] = useState(false);
  const [resetCodeInput, setResetCodeInput] = useState('');
  const [resetPass, setResetPass] = useState('');
  const [resetConfirm, setResetConfirm] = useState('');
  const [resetInfo, setResetInfo] = useState<{ code: string; sent: boolean; message: string } | null>(null);
  const [resetErr, setResetErr] = useState('');
  const [resetMsg, setResetMsg] = useState('');
  const [resetBusy, setResetBusy] = useState('');

  /* 2FA */
  const [twoFaSetup, setTwoFaSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [twoFaCode, setTwoFaCode] = useState('');
  const [twoFaMsg, setTwoFaMsg] = useState('');
  const [twoFaErr, setTwoFaErr] = useState('');
  const [twoFaBusy, setTwoFaBusy] = useState(false);
  const [showRecovery, setShowRecovery] = useState(false);
  const [disableCode, setDisableCode] = useState('');
  const [twoFaDisableErr, setTwoFaDisableErr] = useState('');
  const [copiedRecovery, setCopiedRecovery] = useState(false);

  /* Linked Google */
  const [linkErr, setLinkErr] = useState('');
  const [linkMsg, setLinkMsg] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);

  useEffect(() => {
    setDisplayName(account?.displayName || '');
    setFullName(account?.name || '');
  }, [account?.id]);

  if (!account) {
    return (
      <section className="card card-pad stack">
        <div className="eyebrow">Tài khoản</div>
        <h3 style={{ fontSize: 19 }}>Chưa đăng nhập</h3>
        <p className="small muted">Hãy đăng nhập hoặc tạo tài khoản để quản lý bảo mật.</p>
      </section>
    );
  }

  const hasPassword = Boolean(account.passwordHash);
  const isLocalEmail = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(account.email);

  const saveProfile = () => {
    setProfileMsg('');
    setProfileErr('');
    if (!displayName.trim()) {
      setProfileErr('Tên hiển thị không được để trống.');
      return;
    }
    const updated = updateAccountRecordFull(account.id, {
      displayName: displayName.trim(),
      name: fullName.trim() || displayName.trim(),
    });
    if (!updated) {
      setProfileErr('Không lưu được thông tin tài khoản.');
      return;
    }
    updateProfile({ displayName: updated.displayName });
    updateSettings({ displayName: updated.displayName });
    setProfileMsg('Đã lưu thông tin tài khoản.');
    toast('Đã cập nhật thông tin tài khoản.', 'success');
  };

  const submitPassword = async () => {
    setPassMsg('');
    setPassErr('');
    if (newPass.length < 6) {
      setPassErr('Mật khẩu mới cần ít nhất 6 kí tự.');
      return;
    }
    if (newPass !== confirmPass) {
      setPassErr('Mật khẩu nhập lại chưa khớp.');
      return;
    }
    setPassBusy(true);
    try {
      await changeAccountPassword(account.id, currentPass, newPass);
      setCurrentPass('');
      setNewPass('');
      setConfirmPass('');
      setPassMsg(hasPassword ? 'Đã đổi mật khẩu tài khoản.' : 'Đã đặt mật khẩu cho tài khoản. Bây giờ bạn có thể đăng nhập bằng email và mật khẩu.');
      toast('Đã cập nhật mật khẩu.', 'success');
    } catch (error) {
      setPassErr(String((error as Error).message || error));
    } finally {
      setPassBusy(false);
    }
  };

  const sendResetCode = async () => {
    setResetErr('');
    setResetMsg('');
    if (isLocalEmail) {
      setResetErr('Tài khoản nâng cấp từ bản cũ chưa có email thật nên không gửi được mã. Hãy đặt mật khẩu trực tiếp ở mục "Mật khẩu" phía trên.');
      return;
    }
    setResetBusy('code');
    try {
      const info = await requestVerificationCode(account.email, 'reset');
      setResetInfo(info);
      if (!info.sent) setResetCodeInput(info.code);
    } catch (error) {
      setResetErr(String((error as Error).message || error));
    } finally {
      setResetBusy('');
    }
  };

  const submitReset = async () => {
    setResetErr('');
    setResetMsg('');
    if (!resetInfo) {
      setResetErr('Hãy bấm gửi mã xác minh trước.');
      return;
    }
    if (resetPass.length < 6) {
      setResetErr('Mật khẩu mới cần ít nhất 6 kí tự.');
      return;
    }
    if (resetPass !== resetConfirm) {
      setResetErr('Mật khẩu nhập lại chưa khớp.');
      return;
    }
    setResetBusy('reset');
    try {
      const verified = verifyVerificationCode(account.email, 'reset', resetCodeInput);
      if (!verified.ok) {
        setResetErr(verified.error || 'Mã xác minh không đúng.');
        return;
      }
      await resetPasswordByEmail(account.email, resetPass);
      setResetCodeInput('');
      setResetPass('');
      setResetConfirm('');
      setResetInfo(null);
      setResetMsg('Đã đặt lại mật khẩu bằng mã xác minh.');
      toast('Đã đặt lại mật khẩu.', 'success');
    } catch (error) {
      setResetErr(String((error as Error).message || error));
    } finally {
      setResetBusy('');
    }
  };

  const startTwoFaSetup = async () => {
    setTwoFaErr('');
    setTwoFaMsg('');
    const secret = generateTotpSecret();
    try {
      const qr = await QRCode.toDataURL(totpUri(account.email, secret), { width: 220, margin: 1, errorCorrectionLevel: 'M' });
      setTwoFaSetup({ secret, qr });
      setTwoFaCode('');
    } catch {
      setTwoFaErr('Không tạo được mã QR. Bạn vẫn có thể nhập thủ công mã bí mật bên dưới.');
      setTwoFaSetup({ secret, qr: '' });
    }
  };

  const confirmTwoFa = async () => {
    if (!twoFaSetup || twoFaBusy) return;
    setTwoFaErr('');
    setTwoFaMsg('');
    if (!/^\d{6}$/.test(twoFaCode.replace(/\s+/g, ''))) {
      setTwoFaErr('Hãy nhập mã 6 chữ số từ ứng dụng xác thực.');
      return;
    }
    setTwoFaBusy(true);
    try {
      const ok = await verifyTotp(twoFaSetup.secret, twoFaCode);
      if (!ok) {
        setTwoFaErr('Mã xác thực không đúng. Hãy kiểm tra giờ trên thiết bị và thử lại.');
        return;
      }
      const recoveryCodes = generateRecoveryCodes(8);
      setAccountTwoFactor(account.id, {
        enabled: true,
        secret: twoFaSetup.secret,
        recoveryCodes,
        enabledAt: new Date().toISOString(),
      });
      setTwoFaSetup(null);
      setTwoFaCode('');
      setShowRecovery(true);
      setTwoFaMsg('Đã bật xác minh 2 lớp. Hãy lưu mã khôi phục ở dưới để dùng khi mất ứng dụng xác thực.');
      toast('Đã bật xác minh 2 lớp.', 'success');
    } finally {
      setTwoFaBusy(false);
    }
  };

  const disableTwoFa = async () => {
    setTwoFaDisableErr('');
    if (!account.twoFactor || twoFaBusy) return;
    const code = disableCode.replace(/\s+/g, '');
    if (!code) {
      setTwoFaDisableErr('Hãy nhập mã từ ứng dụng xác thực hoặc một mã khôi phục.');
      return;
    }
    setTwoFaBusy(true);
    try {
      let ok = await verifyTotp(account.twoFactor.secret, code);
      if (!ok) ok = consumeRecoveryCode(account.id, code);
      if (!ok) {
        setTwoFaDisableErr('Mã không đúng.');
        return;
      }
      setAccountTwoFactor(account.id, undefined);
      setDisableCode('');
      setShowRecovery(false);
      toast('Đã tắt xác minh 2 lớp.', 'success');
    } finally {
      setTwoFaBusy(false);
    }
  };

  const regenerateRecovery = () => {
    if (!account.twoFactor) return;
    const recoveryCodes = generateRecoveryCodes(8);
    setAccountTwoFactor(account.id, { ...account.twoFactor, recoveryCodes });
    setShowRecovery(true);
    toast('Đã tạo bộ mã khôi phục mới.', 'success');
  };

  const linkGoogle = async () => {
    if (linkBusy) return;
    setLinkErr('');
    setLinkMsg('');
    setLinkBusy(true);
    try {
      const profile = await signInWithGoogle();
      await linkGoogleToAccount(account.id, profile);
      setLinkMsg(`Đã liên kết với tài khoản Google ${profile.email}.`);
      toast('Đã liên kết tài khoản Google.', 'success');
    } catch (error) {
      setLinkErr(String((error as Error).message || error));
    } finally {
      setLinkBusy(false);
    }
  };

  const unlinkGoogle = () => {
    setLinkErr('');
    setLinkMsg('');
    try {
      unlinkGoogleFromAccount(account.id);
      setLinkMsg('Đã hủy liên kết Google.');
      toast('Đã hủy liên kết Google.', 'success');
    } catch (error) {
      setLinkErr(String((error as Error).message || error));
    }
  };

  const copyRecoveryCodes = async () => {
    if (!account.twoFactor?.recoveryCodes?.length) return;
    const ok = await copyText(account.twoFactor.recoveryCodes.join('\n'));
    setCopiedRecovery(ok);
    toast(ok ? 'Đã sao chép mã khôi phục.' : 'Không sao chép được.', ok ? 'success' : 'error');
    window.setTimeout(() => setCopiedRecovery(false), 2000);
  };

  return (
    <div className="stack">
      {/* Tổng quan tài khoản */}
      <section className="card card-pad stack">
        <div className="between wrap" style={{ gap: 12 }}>
          <div>
            <div className="eyebrow">Tài khoản &amp; bảo mật</div>
            <h3 style={{ fontSize: 19, marginTop: 3 }}>Thông tin đăng nhập</h3>
          </div>
          <Badge tone={account.provider === 'google' ? 'cyan' : 'violet'} icon={<UserRound />}>
            {PROVIDER_LABEL[account.provider] || account.provider}
          </Badge>
        </div>
        <div className="account-overview">
          <div className="account-avatar">{(account.displayName || account.name || 'HV').trim().slice(0, 2).toUpperCase()}</div>
          <div className="grow" style={{ minWidth: 220 }}>
            <div className="strong" style={{ fontSize: 17 }}>{account.displayName || account.name}</div>
            <div className="small muted">{account.email}</div>
            <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
              <Badge tone={account.emailVerified ? 'success' : 'warning'} icon={<Mail />}>
                {account.emailVerified ? 'Email đã xác minh' : 'Email chưa xác minh'}
              </Badge>
              <Badge tone={account.twoFactor?.enabled ? 'success' : 'slate'} icon={<ShieldCheck />}>
                {account.twoFactor?.enabled ? 'Đã bật xác minh 2 lớp' : 'Chưa bật xác minh 2 lớp'}
              </Badge>
              {account.google && <Badge tone="cyan" icon={<Link2 />}>Đã liên kết Google</Badge>}
            </div>
          </div>
          <Button
            variant="secondary"
            icon={<LogOut />}
            onClick={() => {
              signOut();
              toast('Đã đăng xuất. Hẹn gặp lại bạn!', 'info');
            }}
          >
            Đăng xuất
          </Button>
        </div>
        <div className="grid grid-2" style={{ gap: 12 }}>
          <Field label="Họ và tên">
            <Input value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder="Nguyễn Văn A" />
          </Field>
          <Field label="Tên hiển thị">
            <Input value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Tên hiển thị trong app" />
          </Field>
        </div>
        <div className="row wrap" style={{ gap: 8 }}>
          <Button variant="primary" icon={<Save />} onClick={saveProfile}>Lưu thông tin</Button>
        </div>
        {profileMsg && <Message kind="success">{profileMsg}</Message>}
        {profileErr && <Message kind="danger">{profileErr}</Message>}
        <div className="account-meta-grid">
          <div><span className="tiny muted">Ngày tạo tài khoản</span><strong>{formatDateTime(account.createdAt)}</strong></div>
          <div><span className="tiny muted">Đăng nhập gần nhất</span><strong>{account.lastLoginAt ? formatDateTime(account.lastLoginAt) : '—'}</strong></div>
          <div><span className="tiny muted">Phương thức gần nhất</span><strong>{METHOD_LABEL[account.lastLoginMethod || ''] || account.lastLoginMethod || '—'}</strong></div>
        </div>
      </section>

      {/* Mật khẩu */}
      <section className="card card-pad stack">
        <div>
          <div className="eyebrow">Mật khẩu</div>
          <h3 style={{ fontSize: 18, marginTop: 3 }}>{hasPassword ? 'Đổi mật khẩu' : 'Đặt mật khẩu cho tài khoản'}</h3>
          <p className="small muted" style={{ marginTop: 4 }}>
            {hasPassword
              ? 'Nhập mật khẩu hiện tại và mật khẩu mới. Mật khẩu được băm bằng PBKDF2-SHA256 kèm muối ngẫu nhiên.'
              : 'Tài khoản này chưa có mật khẩu (đăng nhập bằng Google hoặc nâng cấp từ bản cũ). Đặt mật khẩu để có thể đăng nhập bằng Email và bật xác minh 2 lớp.'}
          </p>
        </div>
        <div className="grid grid-2" style={{ gap: 12 }}>
          {hasPassword && (
            <Field label="Mật khẩu hiện tại" required>
              <Input type="password" value={currentPass} onChange={(event) => setCurrentPass(event.target.value)} placeholder="Nhập mật khẩu hiện tại..." autoComplete="current-password" />
            </Field>
          )}
          <Field label={hasPassword ? 'Mật khẩu mới' : 'Mật khẩu'} required>
            <Input type="password" value={newPass} onChange={(event) => setNewPass(event.target.value)} placeholder="Ít nhất 6 kí tự" autoComplete="new-password" />
          </Field>
          <Field label="Nhập lại mật khẩu" required>
            <Input type="password" value={confirmPass} onChange={(event) => setConfirmPass(event.target.value)} placeholder="Nhập lại mật khẩu mới" autoComplete="new-password" />
          </Field>
        </div>
        {newPass && (
          <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
            <span className="tiny muted">Độ mạnh: <strong>{passwordStrength(newPass).label}</strong></span>
            <span className="pass-strength"><span style={{ width: `${passwordStrength(newPass).score * 20}%` }} /></span>
          </div>
        )}
        <div className="row wrap" style={{ gap: 8 }}>
          <Button variant="primary" icon={<KeyRound />} onClick={() => void submitPassword()} disabled={passBusy || !newPass || !confirmPass}>
            {passBusy ? 'Đang lưu...' : hasPassword ? 'Đổi mật khẩu' : 'Đặt mật khẩu'}
          </Button>
          <Button variant="secondary" icon={<Mail />} onClick={() => { setResetOpen((v) => !v); setResetErr(''); setResetMsg(''); }}>
            {resetOpen ? 'Đóng đặt lại bằng mã' : 'Đặt lại mật khẩu bằng mã xác minh'}
          </Button>
        </div>
        {passMsg && <Message kind="success">{passMsg}</Message>}
        {passErr && <Message kind="danger">{passErr}</Message>}

        {resetOpen && (
          <div className="account-subcard stack">
            <div className="strong">Đặt lại mật khẩu bằng mã xác minh</div>
            <p className="tiny muted">
              Gửi mã xác minh tới email tài khoản (<strong>{account.email}</strong>) rồi nhập mã và mật khẩu mới. Nếu máy chủ chưa cấu hình gửi mail, mã sẽ hiển thị ngay tại đây.
            </p>
            <div className="row wrap" style={{ gap: 8, alignItems: 'flex-end' }}>
              <div className="grow" style={{ minWidth: 180 }}>
                <Field label="Mã xác minh (6 chữ số)">
                  <Input value={resetCodeInput} onChange={(event) => setResetCodeInput(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" inputMode="numeric" />
                </Field>
              </div>
              <Button variant="secondary" icon={<Mail />} onClick={() => void sendResetCode()} disabled={resetBusy === 'code'}>
                {resetBusy === 'code' ? 'Đang gửi...' : 'Gửi mã xác minh'}
              </Button>
            </div>
            {resetInfo && (
              <Message kind={resetInfo.sent ? 'success' : 'info'}>
                {resetInfo.message}
                {!resetInfo.sent && <> Mã xác minh: <strong style={{ letterSpacing: 2 }}>{resetInfo.code}</strong></>}
              </Message>
            )}
            <div className="grid grid-2" style={{ gap: 12 }}>
              <Field label="Mật khẩu mới">
                <Input type="password" value={resetPass} onChange={(event) => setResetPass(event.target.value)} placeholder="Ít nhất 6 kí tự" autoComplete="new-password" />
              </Field>
              <Field label="Nhập lại mật khẩu mới">
                <Input type="password" value={resetConfirm} onChange={(event) => setResetConfirm(event.target.value)} placeholder="Nhập lại mật khẩu mới" autoComplete="new-password" />
              </Field>
            </div>
            <div className="row wrap" style={{ gap: 8 }}>
              <Button variant="primary" icon={<Check />} onClick={() => void submitReset()} disabled={resetBusy === 'reset'}>
                {resetBusy === 'reset' ? 'Đang đặt lại...' : 'Xác nhận đặt lại mật khẩu'}
              </Button>
            </div>
            {resetMsg && <Message kind="success">{resetMsg}</Message>}
            {resetErr && <Message kind="danger">{resetErr}</Message>}
          </div>
        )}
      </section>

      {/* Xác minh 2 lớp */}
      <section className="card card-pad stack">
        <div className="between wrap" style={{ gap: 12 }}>
          <div>
            <div className="eyebrow">Xác minh 2 lớp (2FA)</div>
            <h3 style={{ fontSize: 18, marginTop: 3 }}>Bảo vệ tài khoản bằng ứng dụng xác thực</h3>
            <p className="small muted" style={{ marginTop: 4 }}>
              Dùng Google Authenticator, Authy, Microsoft Authenticator hoặc ứng dụng TOTP bất kì. Mỗi lần đăng nhập sẽ cần thêm mã 6 chữ số.
            </p>
          </div>
          <Badge tone={account.twoFactor?.enabled ? 'success' : 'slate'} icon={<ShieldCheck />}>
            {account.twoFactor?.enabled ? 'Đang bật' : 'Đang tắt'}
          </Badge>
        </div>

        {!account.twoFactor?.enabled && !twoFaSetup && (
          <div>
            <Button variant="primary" icon={<Smartphone />} onClick={() => void startTwoFaSetup()}>Bật xác minh 2 lớp</Button>
          </div>
        )}

        {twoFaSetup && (
          <div className="account-subcard stack">
            <div className="strong">Bước 1: Quét mã QR bằng ứng dụng xác thực</div>
            <div className="row wrap" style={{ gap: 16, alignItems: 'center' }}>
              {twoFaSetup.qr && <img src={twoFaSetup.qr} alt="Mã QR xác minh 2 lớp" className="twofa-qr" />}
              <div className="stack-sm grow" style={{ minWidth: 220 }}>
                <div className="tiny muted">Không quét được? Nhập mã bí mật thủ công:</div>
                <div className="mono auth-secret">{twoFaSetup.secret}</div>
                <Button size="sm" variant="ghost" icon={<Copy />} onClick={() => void copyText(twoFaSetup.secret)}>Sao chép mã bí mật</Button>
              </div>
            </div>
            <div className="strong">Bước 2: Nhập mã 6 chữ số đang hiển thị trong ứng dụng</div>
            <div className="row wrap" style={{ gap: 8, alignItems: 'flex-end' }}>
              <div style={{ width: 200 }}>
                <Field label="Mã xác thực">
                  <Input value={twoFaCode} onChange={(event) => setTwoFaCode(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="123456" inputMode="numeric" style={{ textAlign: 'center', letterSpacing: '0.25em', fontWeight: 800 }} />
                </Field>
              </div>
              <Button variant="primary" icon={<Check />} onClick={() => void confirmTwoFa()} disabled={twoFaBusy || twoFaCode.length !== 6}>
                {twoFaBusy ? 'Đang kiểm tra...' : 'Xác nhận bật 2FA'}
              </Button>
              <Button variant="ghost" onClick={() => { setTwoFaSetup(null); setTwoFaCode(''); setTwoFaErr(''); }}>Hủy</Button>
            </div>
          </div>
        )}

        {account.twoFactor?.enabled && (
          <div className="account-subcard stack">
            <div className="between wrap" style={{ gap: 8 }}>
              <div className="strong">Xác minh 2 lớp đang hoạt động</div>
              <Badge tone="success" icon={<CheckCircle2 />}>Bảo vệ đang bật</Badge>
            </div>
            <div className="row wrap" style={{ gap: 8 }}>
              <Button size="sm" variant="secondary" icon={<RefreshCw />} onClick={regenerateRecovery}>Tạo mã khôi phục mới</Button>
              <Button size="sm" variant="ghost" icon={<Copy />} onClick={() => setShowRecovery((v) => !v)}>
                {showRecovery ? 'Ẩn mã khôi phục' : `Xem mã khôi phục (${account.twoFactor.recoveryCodes?.length || 0})`}
              </Button>
            </div>
            {showRecovery && (
              <div className="stack-sm">
                <div className="tiny muted">Mỗi mã chỉ dùng một lần khi bạn mất ứng dụng xác thực. Hãy lưu ở nơi an toàn.</div>
                <div className="recovery-grid">
                  {(account.twoFactor.recoveryCodes || []).map((code) => (
                    <span key={code} className="mono recovery-code">{code}</span>
                  ))}
                </div>
                <div className="row"><Button size="sm" variant="ghost" icon={copiedRecovery ? <Check /> : <Copy />} onClick={() => void copyRecoveryCodes()}>{copiedRecovery ? 'Đã chép' : 'Sao chép tất cả mã'}</Button></div>
              </div>
            )}
            <div className="strong" style={{ fontSize: 13.5 }}>Tắt xác minh 2 lớp</div>
            <div className="row wrap" style={{ gap: 8, alignItems: 'flex-end' }}>
              <div className="grow" style={{ minWidth: 200, maxWidth: 280 }}>
                <Field label="Nhập mã 6 chữ số hoặc mã khôi phục">
                  <Input value={disableCode} onChange={(event) => setDisableCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))} placeholder="123456" />
                </Field>
              </div>
              <Button variant="danger" icon={<Trash2 />} onClick={() => void disableTwoFa()} disabled={twoFaBusy || !disableCode.trim()}>
                Tắt 2FA
              </Button>
            </div>
            {twoFaDisableErr && <Message kind="danger">{twoFaDisableErr}</Message>}
          </div>
        )}

        {twoFaMsg && <Message kind="success">{twoFaMsg}</Message>}
        {twoFaErr && <Message kind="danger">{twoFaErr}</Message>}
        {!account.twoFactor?.enabled && (
          <div className="hint">Gợi ý: hãy sao lưu mã khôi phục sau khi bật. Nếu mất điện thoại, mã khôi phục giúp bạn đăng nhập lại.</div>
        )}
      </section>

      {/* Liên kết tài khoản */}
      <section className="card card-pad stack">
        <div>
          <div className="eyebrow">Liên kết tài khoản</div>
          <h3 style={{ fontSize: 18, marginTop: 3 }}>Liên kết Google để đăng nhập nhanh</h3>
          <p className="small muted" style={{ marginTop: 4 }}>
            Khi liên kết, bạn có thể đăng nhập bằng nút Gmail kể cả khi tài khoản chính tạo bằng email và mật khẩu.
          </p>
        </div>
        {account.google ? (
          <div className="account-subcard stack">
            <div className="between wrap" style={{ gap: 8 }}>
              <div className="row" style={{ gap: 10 }}>
                {account.google.picture ? <img src={account.google.picture} alt="" className="google-avatar" referrerPolicy="no-referrer" /> : <span className="google-avatar fallback">G</span>}
                <div>
                  <div className="strong">{account.google.name || account.google.email}</div>
                  <div className="tiny muted">{account.google.email} · Liên kết lúc {formatDateTime(account.google.linkedAt)}</div>
                </div>
              </div>
              <Button variant="secondary" icon={<Trash2 />} onClick={unlinkGoogle}>Hủy liên kết</Button>
            </div>
            {!hasPassword && <div className="hint">Bạn cần đặt mật khẩu trước khi hủy liên kết Google để không bị khóa tài khoản.</div>}
          </div>
        ) : (
          <div>
            <Button variant="primary" icon={<Link2 />} onClick={() => void linkGoogle()} disabled={linkBusy}>
              {linkBusy ? 'Đang chờ Google xác nhận...' : 'Liên kết tài khoản Google'}
            </Button>
          </div>
        )}
        {linkMsg && <Message kind="success">{linkMsg}</Message>}
        {linkErr && <Message kind="danger">{linkErr}</Message>}
        <div className="hint">
          Lưu ý: bản .exe dùng OAuth PKCE qua cửa sổ trình duyệt hệ thống; bản web dùng Google Identity Services. Hệ thống tự kết nối Google do đội ngũ quản lý trong App Dashboard.
        </div>
      </section>

      {/* Cấu hình hệ thống do đội ngũ quản lý */}
      <section className="card card-pad stack">
        <div className="row wrap" style={{ gap: 10, alignItems: 'center' }}>
          <div className="empty-icon" style={{ width: 40, height: 40 }}><ShieldCheck /></div>
          <div>
            <div className="eyebrow">Cấu hình hệ thống</div>
            <h3 style={{ fontSize: 18, marginTop: 3 }}>Do đội ngũ quản lý trong App Dashboard</h3>
          </div>
        </div>
        <p className="small muted" style={{ lineHeight: 1.65 }}>
          Các thiết lập kết nối (đăng nhập Google, xác thực, YouTube) do đội ngũ Rynrie Studio quản lý tập trung trong App Dashboard.
          Ứng dụng tự động đồng bộ khi đăng nhập — bạn không cần cấu hình hay nhập thông tin kỹ thuật nào.
        </p>
      </section>
    </div>
  );
}
