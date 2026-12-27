import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bug,
  CalendarDays,
  CloudDownload,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Megaphone,
  Pin,
  Radio,
  ShieldCheck,
  UsersRound,
  X,
} from 'lucide-react';
import {
  getTeamToken,
  loginWithTeamCode,
  loginWithTeamPassword,
  logoutTeamSession,
  setTeamToken,
  setupTeamToken,
  teamStatus,
  verifyTeamToken,
} from '../lib/announcements';
import { Button, Field, Input, LogoMark } from '../components/ui';
import { OverviewPanel } from '../components/admin/OverviewPanel';
import { AccountsPanel } from '../components/admin/AccountsPanel';
import { AnnouncementsManager } from '../components/admin/AnnouncementsManager';
import { EventsPanel } from '../components/admin/EventsPanel';
import { ClientsPanel } from '../components/admin/ClientsPanel';
import { ReleasesPanel } from '../components/admin/ReleasesPanel';
import { BugsPanel } from '../components/admin/BugsPanel';
import { CaptchaPanel } from '../components/admin/CaptchaPanel';
import { SecurityPanel } from '../components/admin/SecurityPanel';
import { LivePanel } from '../components/admin/LivePanel';
import type { AdminTabId } from '../components/admin/adminUi';

const TABS: Array<{ id: AdminTabId; label: string; icon: React.ReactNode }> = [
  { id: 'overview', label: 'Tổng quan', icon: <LayoutDashboard size={16} /> },
  { id: 'live', label: 'Trực tiếp', icon: <Radio size={16} /> },
  { id: 'accounts', label: 'Tài khoản', icon: <UsersRound size={16} /> },
  { id: 'announcements', label: 'Thông báo', icon: <Megaphone size={16} /> },
  { id: 'events', label: 'Sự kiện', icon: <CalendarDays size={16} /> },
  { id: 'clients', label: 'Client & Google', icon: <KeyRound size={16} /> },
  { id: 'releases', label: 'Cập nhật', icon: <CloudDownload size={16} /> },
  { id: 'bugs', label: 'Báo lỗi', icon: <Bug size={16} /> },
  { id: 'captcha', label: 'CAPTCHA', icon: <ShieldCheck size={16} /> },
  { id: 'security', label: 'Bảo mật', icon: <Lock size={16} /> },
];

type LoginMethod = 'password' | 'code';

export function AdminDashboard() {
  const [booting, setBooting] = useState(true);
  const [status, setStatus] = useState<{ needsSetup: boolean; hasEnvToken: boolean; totpEnabled: boolean }>({
    needsSetup: false,
    hasEnvToken: false,
    totpEnabled: false,
  });
  const [method, setMethod] = useState<LoginMethod>('password');
  const [tokenInput, setTokenInput] = useState('');
  const [tokenConfirm, setTokenConfirm] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [authed, setAuthed] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [tab, setTab] = useState<AdminTabId>('overview');

  const refreshStatus = async () => {
    try {
      const s = await teamStatus();
      setStatus(s);
      return s;
    } catch {
      return null;
    }
  };

  useEffect(() => {
    document.title = 'App Dashboard · Exam With Me | Rynrie Studio';
    void (async () => {
      try {
        const s = await teamStatus();
        setStatus(s);
        const existing = getTeamToken();
        if (existing && (await verifyTeamToken(existing))) {
          setAuthed(true);
        }
      } catch (err) {
        setAuthError(String((err as Error).message || err));
      } finally {
        setBooting(false);
      }
    })();
  }, []);

  /** Đăng nhập bằng mật khẩu (hoặc tạo mật khẩu quản trị lần đầu). */
  const handlePasswordAuth = async () => {
    const token = tokenInput.trim();
    setAuthError('');
    if (status.needsSetup) {
      if (token.length < 6) {
        setAuthError('Mật khẩu cần ít nhất 6 kí tự.');
        return;
      }
      if (token !== tokenConfirm.trim()) {
        setAuthError('Hai lần nhập mật khẩu không khớp.');
        return;
      }
      setAuthBusy(true);
      try {
        await setupTeamToken(token);
        setTeamToken(token);
        setAuthed(true);
        setTokenInput('');
        setTokenConfirm('');
      } catch (err) {
        setAuthError(String((err as Error).message || err));
      } finally {
        setAuthBusy(false);
      }
      return;
    }
    if (!token) {
      setAuthError('Hãy nhập mật khẩu đội ngũ.');
      return;
    }
    setAuthBusy(true);
    try {
      await loginWithTeamPassword(token);
      setTeamToken(token);
      setAuthed(true);
      setTokenInput('');
    } catch (err) {
      setAuthError(String((err as Error).message || err));
    } finally {
      setAuthBusy(false);
    }
  };

  /** Đăng nhập bằng mã xác thực (TOTP) hoặc mã khôi phục. */
  const handleCodeAuth = async () => {
    const code = codeInput.trim();
    setAuthError('');
    if (!status.totpEnabled) {
      setAuthError('Chưa bật xác minh bằng mã xác thực. Hãy đăng nhập bằng mật khẩu, mở mục Bảo mật để bật.');
      return;
    }
    if (!code) {
      setAuthError('Hãy nhập mã xác thực 6 chữ số hoặc mã khôi phục.');
      return;
    }
    setAuthBusy(true);
    try {
      const session = await loginWithTeamCode(code);
      if (!session.token) {
        setAuthError('Không tạo được phiên đăng nhập. Hãy thử lại.');
        return;
      }
      setTeamToken(session.token);
      setAuthed(true);
      setCodeInput('');
    } catch (err) {
      setAuthError(String((err as Error).message || err));
    } finally {
      setAuthBusy(false);
    }
  };

  const logout = async () => {
    await logoutTeamSession();
    setTeamToken('');
    setAuthed(false);
    setTokenInput('');
    setTokenConfirm('');
    setCodeInput('');
    setAuthError('');
    setMethod('password');
    setTab('overview');
    await refreshStatus();
  };

  if (booting) {
    return (
      <div className="team-shell center">
        <span className="spinner lg" />
        <div className="small muted">Đang mở App Dashboard...</div>
      </div>
    );
  }

  return (
    <div className="team-shell admin-shell">
      <header className="team-header">
        <div className="row" style={{ gap: 12 }}>
          <LogoMark size={44} />
          <div>
            <div className="team-title">App Dashboard</div>
            <div className="team-sub">
              Rynrie Studio | VN <span className="team-tag">Quản trị ứng dụng</span>
            </div>
          </div>
        </div>
        <div className="row wrap" style={{ gap: 8 }}>
          <Button variant="ghost" icon={<ArrowLeft />} onClick={() => (window.location.href = '/')}>
            Về ứng dụng
          </Button>
          {authed && (
            <Button variant="secondary" icon={<LogOut />} onClick={() => void logout()}>
              Đăng xuất
            </Button>
          )}
        </div>
      </header>

      {!authed && (
        <main className="team-auth card card-pad stack">
          <div className="empty-icon"><ShieldCheck /></div>
          <h2 style={{ fontSize: 22 }}>
            {status.needsSetup ? 'Tạo mật khẩu quản trị lần đầu' : 'Đăng nhập App Dashboard'}
          </h2>
          <p className="muted small" style={{ lineHeight: 1.7 }}>
            {status.needsSetup
              ? 'Khu vực này chỉ dành cho đội ngũ Rynrie Studio | VN. Hãy tạo mật khẩu quản trị (ít nhất 6 kí tự). Mật khẩu chỉ lưu dạng băm trên máy chủ, không lưu trong ứng dụng.'
              : 'Mỗi lần đăng nhập, hãy nhập mật khẩu quản trị hoặc xác minh bằng mã xác thực (TOTP / mã khôi phục).'}
          </p>

          {!status.needsSetup && (
            <div className="auth-tabs" role="tablist" aria-label="Cách đăng nhập">
              <button
                type="button"
                role="tab"
                aria-selected={method === 'password'}
                className={method === 'password' ? 'active' : ''}
                onClick={() => { setMethod('password'); setAuthError(''); }}
              >
                <KeyRound size={15} /> Mật khẩu
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={method === 'code'}
                className={method === 'code' ? 'active' : ''}
                onClick={() => { setMethod('code'); setAuthError(''); }}
              >
                <ShieldCheck size={15} /> Mã xác thực
              </button>
            </div>
          )}

          {(status.needsSetup || method === 'password') && (
            <>
              <Field label={status.needsSetup ? 'Mật khẩu quản trị mới' : 'Mật khẩu đội ngũ'}>
                <Input
                  type="password"
                  value={tokenInput}
                  onChange={(event) => setTokenInput(event.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !status.needsSetup) void handlePasswordAuth();
                  }}
                />
              </Field>
              {status.needsSetup && (
                <Field label="Nhập lại mật khẩu">
                  <Input
                    type="password"
                    value={tokenConfirm}
                    onChange={(event) => setTokenConfirm(event.target.value)}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') void handlePasswordAuth();
                    }}
                  />
                </Field>
              )}
              {authError && <div className="pill-note danger" role="alert"><X size={14} /><span>{authError}</span></div>}
              <Button variant="primary" size="lg" icon={<ShieldCheck />} onClick={() => void handlePasswordAuth()} disabled={authBusy}>
                {authBusy ? 'Đang kiểm tra...' : status.needsSetup ? 'Tạo mật khẩu & bắt đầu' : 'Đăng nhập bằng mật khẩu'}
              </Button>
            </>
          )}

          {!status.needsSetup && method === 'code' && (
            <>
              <Field
                label="Mã xác thực 6 chữ số hoặc mã khôi phục"
                hint={
                  status.totpEnabled
                    ? 'Mở ứng dụng xác thực (Google Authenticator, Authy, Microsoft Authenticator...) để lấy mã 6 chữ số, hoặc nhập một mã khôi phục dạng XXXX-XXXX.'
                    : 'Chưa bật xác minh bằng mã. Hãy đăng nhập bằng mật khẩu, mở mục Bảo mật → “Bật xác thực bằng mã”, sau đó quay lại đây.'
                }
              >
                <Input
                  value={codeInput}
                  onChange={(event) => setCodeInput(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))}
                  placeholder="123456"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  disabled={!status.totpEnabled}
                  style={{ textAlign: 'center', letterSpacing: '0.25em', fontWeight: 800, fontSize: 18 }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void handleCodeAuth();
                  }}
                />
              </Field>
              {authError && <div className="pill-note danger" role="alert"><X size={14} /><span>{authError}</span></div>}
              <Button
                variant="primary"
                size="lg"
                icon={<ShieldCheck />}
                onClick={() => void handleCodeAuth()}
                disabled={authBusy || !status.totpEnabled || !codeInput.trim()}
              >
                {authBusy ? 'Đang xác minh...' : 'Xác minh & đăng nhập'}
              </Button>
            </>
          )}
        </main>
      )}

      {authed && (
        <main className="team-main admin-main">
          <nav className="admin-tabs" aria-label="Mục quản trị">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`admin-tab ${tab === item.id ? 'active' : ''}`}
                onClick={() => setTab(item.id)}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="admin-panel">
            {tab === 'overview' && <OverviewPanel onNavigate={setTab} />}
            {tab === 'live' && <LivePanel />}
            {tab === 'accounts' && <AccountsPanel />}
            {tab === 'announcements' && <AnnouncementsManager />}
            {tab === 'events' && <EventsPanel />}
            {tab === 'clients' && <ClientsPanel />}
            {tab === 'releases' && <ReleasesPanel />}
            {tab === 'bugs' && <BugsPanel />}
            {tab === 'captcha' && <CaptchaPanel />}
            {tab === 'security' && <SecurityPanel />}
          </div>

          <footer className="team-foot">
            <Pin size={12} /> Rynrie Studio | VN · Đội ngũ nhà phát triển · Exam With Me · App Dashboard
          </footer>
        </main>
      )}
    </div>
  );
}
