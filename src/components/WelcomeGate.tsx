import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Mail,
  MapPin,
  ShieldCheck,
  Sparkles,
  UserRound,
  Users,
} from 'lucide-react';
import type { LearnerProfile } from '../types';
import { useAppStore } from '../store';
import {
  authenticateEmail,
  consumeRecoveryCode,
  createEmailAccount,
  createOrLinkGoogleAccount,
  passwordStrength,
  requestVerificationCode,
  resetPasswordByEmail,
  signInAsGuest,
  startSession,
  verifyTotp,
  verifyVerificationCode,
  type UserAccount,
} from '../lib/accounts';
import { signInWithGoogle } from '../lib/googleAuth';
import { SUBJECT_OPTIONS } from '../lib/subjects';
import { defaultLearner, uid } from '../lib/utils';
import { Button, Field, Input, LogoMark, Modal, Select } from './ui';

type GateStage =
  | 'welcome'
  | 'role'
  | 'school'
  | 'schoolType'
  | 'grade'
  | 'subject'
  | 'exam'
  | 'terms'
  | 'auth'
  | 'forgot'
  | 'twofa';

type AuthTab = 'login' | 'google' | 'register';

const ROLE_OPTIONS = [
  { id: 'thcs', label: 'Học sinh THCS', desc: 'Lớp 6 – Lớp 9' },
  { id: 'thpt', label: 'Học sinh THPT', desc: 'Lớp 10 – Lớp 12' },
  { id: 'bo-tuc', label: 'Bổ túc cấp THPT', desc: 'Lớp 10 – Lớp 12 (bổ túc)' },
  { id: 'university', label: 'Sinh viên Đại học', desc: 'Năm 1 – Năm 4+' },
  { id: 'college', label: 'Sinh viên Cao đẳng / Nghề', desc: 'Năm 1 – Năm 3' },
  { id: 'adult', label: 'Người đi làm / Tự do', desc: 'Học tập linh hoạt' },
  { id: 'other', label: 'Khác', desc: 'Giáo viên, phụ huynh hoặc học viên khác' },
];

const SCHOOL_TYPES = [
  { id: 'cong-lap', label: 'Trường công lập' },
  { id: 'chuyen', label: 'Trường chuyên' },
  { id: 'tu-thuc', label: 'Trường tư thục' },
  { id: 'quoc-te', label: 'Trường quốc tế' },
  { id: 'bo-tuc', label: 'Trung tâm bổ túc' },
  { id: 'nghe', label: 'Trường nghề / Cao đẳng' },
  { id: 'khac', label: 'Khác' },
];

const STEP_ORDER: GateStage[] = ['role', 'school', 'schoolType', 'grade', 'subject', 'exam', 'terms'];

function gradeOptions(role: string): string[] {
  if (role === 'thcs') return ['Lớp 6', 'Lớp 7', 'Lớp 8', 'Lớp 9'];
  if (role === 'thpt' || role === 'bo-tuc') return ['Lớp 10', 'Lớp 11', 'Lớp 12'];
  return [];
}

function yearOptions(role: string): string[] {
  if (role === 'university') return ['Năm 1', 'Năm 2', 'Năm 3', 'Năm 4+'];
  if (role === 'college') return ['Năm 1', 'Năm 2', 'Năm 3'];
  return [];
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="17" height="17" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.3-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.6 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.2 4.3-4.1 5.7l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.3-.4-3.5z" />
    </svg>
  );
}

export function WelcomeGate() {
  const store = useAppStore.getState();
  const initialLearner = useAppStore((state) => state.learner) || defaultLearner();
  const onboardingDone = useAppStore((state) => state.onboardingDone);
  const settings = useAppStore((state) => state.settings);
  const updateSettings = useAppStore((state) => state.updateSettings);
  const completeOnboarding = useAppStore((state) => state.completeOnboarding);

  const [stage, setStage] = useState<GateStage>(onboardingDone ? 'auth' : 'welcome');
  const [prevStage, setPrevStage] = useState<GateStage>('welcome');
  const [draft, setDraft] = useState<LearnerProfile>({ ...defaultLearner(), ...initialLearner });
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [legalDoc, setLegalDoc] = useState<'terms' | 'privacy' | null>(null);
  const legalUrls = {
    terms: 'https://exam-with-me-rynrie-studio-qmtetn.freebuff.site/legal/dieu-khoan.html',
    privacy: 'https://exam-with-me-rynrie-studio-qmtetn.freebuff.site/legal/chinh-sach-quyen-rieng-tu.html',
  } as const;

  /* Auth state */
  const [authTab, setAuthTab] = useState<AuthTab>('login');

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  const [regName, setRegName] = useState('');
  const [regDisplay, setRegDisplay] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');
  const [regCode, setRegCode] = useState('');
  const [regCodeSent, setRegCodeSent] = useState(false);
  const [regCodeInfo, setRegCodeInfo] = useState<{ code: string; sent: boolean; message: string } | null>(null);
  const [regError, setRegError] = useState('');
  const [regBusy, setRegBusy] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);

  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleError, setGoogleError] = useState('');

  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotCode, setForgotCode] = useState('');
  const [forgotPassword, setForgotPassword] = useState('');
  const [forgotConfirm, setForgotConfirm] = useState('');
  const [forgotInfo, setForgotInfo] = useState<{ code: string; sent: boolean; message: string } | null>(null);
  const [forgotError, setForgotError] = useState('');
  const [forgotBusy, setForgotBusy] = useState('');

  const [pendingTwoFa, setPendingTwoFa] = useState<{ account: UserAccount; method: string } | null>(null);
  const [twoFaCode, setTwoFaCode] = useState('');
  const [twoFaError, setTwoFaError] = useState('');
  const [twoFaBusy, setTwoFaBusy] = useState(false);

  const activeIndex = STEP_ORDER.indexOf(stage);
  const progress = stage === 'welcome' ? 0 : stage === 'auth' || stage === 'forgot' || stage === 'twofa' ? 100 : Math.round(((activeIndex + 0.5) / STEP_ORDER.length) * 100);

  const patchDraft = (patch: Partial<LearnerProfile>) => setDraft((prev) => ({ ...prev, ...patch }));
  const patchExamPrep = (patch: Partial<LearnerProfile['examPrep']>) =>
    setDraft((prev) => ({ ...prev, examPrep: { ...prev.examPrep, ...patch } }));

  const skipQuestionnaire = () => {
    setPrevStage(stage);
    setStage('terms');
  };

  const goBack = () => {
    if (stage === 'terms') {
      setStage(prevStage || 'exam');
      return;
    }
    const idx = STEP_ORDER.indexOf(stage);
    if (idx > 0) setStage(STEP_ORDER[idx - 1]);
    else setStage('welcome');
  };

  const createExamPlan = (learner: LearnerProfile) => {
    const { hasExam, examName, examDate } = learner.examPrep;
    if (!hasExam || !examName.trim()) return;
    const target = examDate
      ? new Date(examDate.length === 10 ? `${examDate}T00:00:00` : examDate)
      : new Date(Date.now() + 21 * 24 * 60 * 60 * 1000);
    if (Number.isNaN(target.getTime())) target.setTime(Date.now() + 21 * 24 * 60 * 60 * 1000);
    const now = Date.now();
    const span = Math.max(24 * 60 * 60 * 1000, target.getTime() - now);
    const dueAt = (fraction: number) => new Date(now + span * fraction).toISOString();
    const examLabel = examName.trim();
    const subjectText = learner.favoriteSubjects.length ? learner.favoriteSubjects.join(', ') : 'các môn trọng tâm';
    const createdAt = new Date().toISOString();
    store.addRoadmap({
      id: uid('roadmap'),
      title: `Kế hoạch ôn thi ${examLabel}`,
      description: `Lộ trình tự tạo từ onboarding. Tập trung ${subjectText}, ôn theo từng giai đoạn và làm đề thử định kỳ.`,
      color: '#7c5cff',
      targetDate: target.toISOString(),
      milestones: [
        { id: uid('ms'), title: 'Hệ thống kiến thức trọng tâm', description: `Rà soát kiến thức ${subjectText}, ghi chú công thức và dạng bài hay gặp.`, dueDate: dueAt(0.35), done: false },
        { id: uid('ms'), title: 'Luyện đề và chữa lỗi', description: 'Mỗi ngày làm ít nhất 1 đề hoặc 20 câu trắc nghiệm, ghi lại lỗi sai.', dueDate: dueAt(0.7), done: false },
        { id: uid('ms'), title: 'Tổng ôn trước ngày thi', description: 'Ôn lại sổ tay lỗi sai, giữ nhịp làm đề nhẹ và ngủ đủ giấc.', dueDate: dueAt(0.95), done: false },
      ],
      createdAt,
    });
    const tasks = [
      { title: `Rà soát kiến thức trọng tâm ${subjectText}`, notes: `Chuẩn bị cho kì thi ${examLabel}.`, dueDate: dueAt(0.3) },
      { title: `Làm 1 đề thi thử cho kì thi ${examLabel}`, notes: 'Làm đúng thời gian, sau đó chấm và ghi lại lỗi sai.', dueDate: dueAt(0.6) },
      { title: `Tổng hợp lỗi sai và ôn lại cho kì thi ${examLabel}`, notes: 'Đọc lại ghi chú, công thức và câu hay sai trước ngày thi.', dueDate: dueAt(0.9) },
    ];
    tasks.forEach((item, index) => {
      store.addTask({
        id: uid('task'),
        title: item.title,
        notes: item.notes,
        dueDate: item.dueDate,
        priority: index === 0 ? 'high' : 'medium',
        done: false,
        createdAt,
      });
    });
    store.addGoal({
      id: uid('goal'),
      title: `Đạt kết quả tốt kì thi ${examLabel}`,
      description: `Hoàn thành kế hoạch ôn tập cùng Exam With Me.`,
      targetDate: target.toISOString(),
      progress: 0,
      done: false,
      createdAt,
    });
    store.addEvent({
      id: uid('event'),
      title: `Kì thi ${examLabel}`,
      date: target.toISOString(),
      note: 'Ngày thi đã lưu từ onboarding.',
      createdAt,
    });
  };

  const finishOnboarding = () => {
    const finished: LearnerProfile = {
      ...draft,
      schoolName: draft.schoolName.trim(),
      schoolAddress: draft.schoolAddress.trim(),
      completedAt: new Date().toISOString(),
    };
    completeOnboarding(finished);
    createExamPlan(finished);
    if (finished.examPrep.hasExam) {
      store.pushNotification({
        title: 'Đã tạo kế hoạch ôn thi',
        body: `Lộ trình, nhiệm vụ và mục tiêu cho kì thi ${finished.examPrep.examName.trim()} đã được thêm vào ứng dụng.`,
        kind: 'success',
        link: 'roadmaps',
      });
    }
    setStage('auth');
  };

  const finishLogin = (account: UserAccount, method: string) => {
    startSession(account.id, method);
    const displayName = account.displayName || account.name || 'Học viên';
    store.updateProfile({ displayName });
    store.updateSettings({ displayName });
    if (!useAppStore.getState().onboardingDone) {
      completeOnboarding({ ...draft, completedAt: new Date().toISOString() });
    }
    store.navigate('dashboard');
    store.toast(`Xin chào ${displayName}! Chúc bạn học tập hiệu quả.`, 'success');
  };

  const submitGuest = () => {
    setLoginError('');
    const guest = signInAsGuest();
    finishLogin(guest, 'guest');
  };

  const needsTwoFactor = (account: UserAccount, method: string) => {
    if (account.twoFactor?.enabled && account.twoFactor.secret) {
      setPendingTwoFa({ account, method });
      setTwoFaCode('');
      setTwoFaError('');
      setStage('twofa');
      return true;
    }
    return false;
  };

  /* ---------- Auth actions ---------- */
  const submitLogin = async () => {
    if (loginBusy) return;
    setLoginError('');
    if (!loginEmail.trim() || !loginPassword) {
      setLoginError('Hãy nhập email và mật khẩu.');
      return;
    }
    setLoginBusy(true);
    try {
      const result = await authenticateEmail(loginEmail, loginPassword);
      if (!result.ok || !result.account) {
        setLoginError(result.error || 'Đăng nhập thất bại.');
        return;
      }
      if (!needsTwoFactor(result.account, 'password')) finishLogin(result.account, 'password');
    } finally {
      setLoginBusy(false);
    }
  };

  const submitRegisterCode = async () => {
    setRegError('');
    if (!regEmail.trim()) {
      setRegError('Hãy nhập email trước khi gửi mã.');
      return;
    }
    setRegBusy('code');
    try {
      const info = await requestVerificationCode(regEmail, 'register');
      setRegCodeInfo(info);
      setRegCodeSent(true);
      if (!info.sent) setRegCode(info.code);
    } catch (error) {
      setRegError(String((error as Error).message || error));
    } finally {
      setRegBusy('');
    }
  };

  const submitRegister = async () => {
    if (regBusy) return;
    setRegError('');
    if (!regName.trim() || !regDisplay.trim()) {
      setRegError('Hãy nhập họ tên và tên hiển thị.');
      return;
    }
    if (!regEmail.trim()) {
      setRegError('Hãy nhập email.');
      return;
    }
    if (regPassword.length < 6) {
      setRegError('Mật khẩu cần ít nhất 6 kí tự.');
      return;
    }
    if (regPassword !== regConfirm) {
      setRegError('Mật khẩu nhập lại chưa khớp.');
      return;
    }
    if (!regCode.trim()) {
      setRegError('Hãy nhập mã xác thực đã gửi tới email.');
      return;
    }
    setRegBusy('create');
    try {
      const verified = verifyVerificationCode(regEmail, 'register', regCode);
      if (!verified.ok) {
        setRegError(verified.error || 'Mã xác thực không đúng.');
        return;
      }
      const account = await createEmailAccount({
        name: regName,
        displayName: regDisplay,
        email: regEmail,
        password: regPassword,
      });
      finishLogin(account, 'email');
    } catch (error) {
      setRegError(String((error as Error).message || error));
    } finally {
      setRegBusy('');
    }
  };

  const submitGoogle = async () => {
    if (googleBusy) return;
    setGoogleError('');
    setGoogleBusy(true);
    try {
      const profile = await signInWithGoogle();
      const account = await createOrLinkGoogleAccount(profile);
      if (!needsTwoFactor(account, 'google')) finishLogin(account, 'google');
    } catch (error) {
      setGoogleError(String((error as Error).message || error));
    } finally {
      setGoogleBusy(false);
    }
  };

  const submitForgotCode = async () => {
    setForgotError('');
    if (!forgotEmail.trim()) {
      setForgotError('Hãy nhập email tài khoản.');
      return;
    }
    setForgotBusy('code');
    try {
      const info = await requestVerificationCode(forgotEmail, 'reset');
      setForgotInfo(info);
      if (!info.sent) setForgotCode(info.code);
    } catch (error) {
      setForgotError(String((error as Error).message || error));
    } finally {
      setForgotBusy('');
    }
  };

  const submitForgot = async () => {
    if (forgotBusy) return;
    setForgotError('');
    if (!forgotInfo) {
      setForgotError('Hãy bấm gửi mã xác minh trước.');
      return;
    }
    if (forgotPassword.length < 6) {
      setForgotError('Mật khẩu mới cần ít nhất 6 kí tự.');
      return;
    }
    if (forgotPassword !== forgotConfirm) {
      setForgotError('Mật khẩu nhập lại chưa khớp.');
      return;
    }
    setForgotBusy('reset');
    try {
      const verified = verifyVerificationCode(forgotEmail, 'reset', forgotCode);
      if (!verified.ok) {
        setForgotError(verified.error || 'Mã xác minh không đúng.');
        return;
      }
      await resetPasswordByEmail(forgotEmail, forgotPassword);
      store.toast('Đã đặt lại mật khẩu. Hãy đăng nhập bằng mật khẩu mới.', 'success');
      setLoginEmail(forgotEmail);
      setLoginPassword('');
      setForgotCode('');
      setForgotPassword('');
      setForgotConfirm('');
      setForgotInfo(null);
      setAuthTab('login');
      setStage('auth');
    } catch (error) {
      setForgotError(String((error as Error).message || error));
    } finally {
      setForgotBusy('');
    }
  };

  const submitTwoFa = async () => {
    if (!pendingTwoFa || twoFaBusy) return;
    setTwoFaError('');
    const code = twoFaCode.replace(/\s+/g, '');
    if (!code) {
      setTwoFaError('Hãy nhập mã xác minh 2 lớp.');
      return;
    }
    setTwoFaBusy(true);
    try {
      const account = pendingTwoFa.account;
      let ok = false;
      if (account.twoFactor?.secret) ok = await verifyTotp(account.twoFactor.secret, code);
      if (!ok) ok = consumeRecoveryCode(account.id, code);
      if (!ok) {
        setTwoFaError('Mã xác minh 2 lớp không đúng hoặc đã hết hạn.');
        return;
      }
      finishLogin(account, pendingTwoFa.method);
    } finally {
      setTwoFaBusy(false);
    }
  };

  const schoolMapQuery = useMemo(() => {
    const q = draft.schoolName.trim();
    const addr = draft.schoolAddress.trim();
    return [q, addr].filter(Boolean).join(', ');
  }, [draft.schoolName, draft.schoolAddress]);

  /* ---------- Render helpers ---------- */
  const renderChoice = (selected: string, value: string, label: string, desc: string, onPick: () => void, key?: string) => (
    <button key={key || value} type="button" className={`gate-choice ${selected === value ? 'active' : ''}`} onClick={onPick}>
      <span className="gate-choice-check">{selected === value ? <Check size={15} /> : null}</span>
      <span>
        <strong>{label}</strong>
        {desc && <span className="tiny muted" style={{ display: 'block', marginTop: 2 }}>{desc}</span>}
      </span>
    </button>
  );

  const wrapOnboarding = (title: string, eyebrow: string, children: React.ReactNode, footer: React.ReactNode, canBack = true) => (
    <div className="gate-card gate-onboard">
      <div className="gate-head">
        <div className="gate-brand">
          <LogoMark size={34} />
          <div>
            <div className="strong">Exam With Me</div>
            <div className="tiny muted">Rynrie Studio · Thiết lập ban đầu</div>
          </div>
        </div>
        <button type="button" className="gate-skip" onClick={skipQuestionnaire}>
          Bỏ qua <ArrowRight size={14} />
        </button>
      </div>
      <div className="gate-progress"><span style={{ width: `${progress}%` }} /></div>
      <div className="gate-body">
        <div className="eyebrow">{eyebrow}</div>
        <h2>{title}</h2>
        {children}
      </div>
      <div className="gate-footer">
        <div>
          {canBack && stage !== 'role' && (
            <Button variant="ghost" icon={<ArrowLeft />} onClick={goBack}>
              Quay lại
            </Button>
          )}
        </div>
        {footer}
      </div>
    </div>
  );

  /* ---------- Welcome ---------- */
  if (stage === 'welcome') {
    return (
      <div className="gate-shell">
        <div className="gate-card gate-welcome">
          <div className="gate-welcome-hero">
            <div className="gate-logo-pulse"><LogoMark size={58} /></div>
            <div className="badge badge-violet">Rynrie Studio | VN · Đội ngũ nhà phát triển</div>
            <h1>Chào mừng bạn đến với <span className="gradient-text">Exam With Me</span></h1>
            <p>
              Xin chào! Chúng tôi là đội ngũ Rynrie Studio. Cảm ơn bạn đã tải và tin dùng Exam With Me — người bạn đồng hành
              giúp bạn tạo đề, luyện tập, ôn thi và quản lý việc học ngay trên thiết bị của mình.
            </p>
            <p className="small muted">
              Đây là lần đầu bạn mở ứng dụng. Chúng tôi sẽ hỏi vài câu ngắn để cá nhân hóa môn học, trang chủ và kế hoạch ôn thi.
              Bạn có thể bỏ qua bất cứ lúc nào.
            </p>
          </div>
          <div className="gate-feature-grid">
            <div className="gate-feature"><BookOpenCheck /><span><strong>Phòng học tập</strong><small>Trình duyệt Web/YouTube, kho SGK &amp; tài liệu</small></span></div>
            <div className="gate-feature"><Sparkles /><span><strong>Gia sư AI</strong><small>Hỏi bài, giải thích công thức, tạo đề</small></span></div>
            <div className="gate-feature"><GraduationCap /><span><strong>Luyện tập đủ môn</strong><small>Toán, Văn, Anh, Lý, Hóa, Sinh, Sử, Địa, Tin, Nhạc...</small></span></div>
            <div className="gate-feature"><ShieldCheck /><span><strong>Riêng tư &amp; an toàn</strong><small>Tài khoản, xác minh 2 lớp, dữ liệu trên thiết bị</small></span></div>
          </div>
          <div className="gate-welcome-actions">
            <Button variant="primary" size="lg" icon={<ArrowRight />} onClick={() => setStage('role')}>
              Bắt đầu thiết lập
            </Button>
            <Button variant="ghost" size="lg" onClick={skipQuestionnaire}>
              Bỏ qua câu hỏi
            </Button>
          </div>
          <div className="gate-team-line">
            <Users size={14} /> Đội ngũ Rynrie Studio | VN — Không thu phí ẩn, đối xử công bằng với mọi người dùng.
          </div>
        </div>
      </div>
    );
  }

  /* ---------- Onboarding steps ---------- */
  if (stage === 'role') {
    return (
      <div className="gate-shell">
        {wrapOnboarding(
          'Bạn hiện tại đang là gì?',
          'Bước 1 / 7 · Giới thiệu bản thân',
          <div className="gate-choice-grid">
            {ROLE_OPTIONS.map((item) =>
              renderChoice(draft.role, item.id, item.label, item.desc, () => {
                patchDraft({ role: item.id, grade: '', year: '' });
                setStage('school');
              }, item.id)
            )}
          </div>,
          <Button variant="primary" icon={<ArrowRight />} onClick={() => setStage('school')} disabled={!draft.role}>
            Tiếp tục
          </Button>,
          false
        )}
      </div>
    );
  }

  if (stage === 'school') {
    const mapUrl = schoolMapQuery
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(schoolMapQuery)}`
      : 'https://www.google.com/maps';
    return (
      <div className="gate-shell">
        {wrapOnboarding(
          'Trường của bạn là trường nào?',
          'Bước 2 / 7 · Trường học',
          <div className="stack">
            <p className="small muted">
              Bạn có thể chọn trường trên Google Map hoặc tự nhập tên trường. Thông tin này chỉ dùng để cá nhân hóa trải nghiệm học tập trên thiết bị.
            </p>
            <div className="grid grid-2" style={{ gap: 12 }}>
              <Field label="Tên trường" hint="Ví dụ: THPT Chuyên Lê Hồng Phong, Đại học Bách khoa Hà Nội...">
                <Input
                  value={draft.schoolName}
                  onChange={(event) => patchDraft({ schoolName: event.target.value })}
                  placeholder="Tự nhập tên trường..."
                  autoFocus
                />
              </Field>
              <Field label="Địa chỉ / khu vực" hint="Tỉnh/thành phố hoặc địa chỉ giúp tìm đúng trường trên bản đồ.">
                <Input
                  value={draft.schoolAddress}
                  onChange={(event) => patchDraft({ schoolAddress: event.target.value })}
                  placeholder="Ví dụ: Quận 5, TP. Hồ Chí Minh"
                />
              </Field>
            </div>
            <Field label="Link Google Maps (tùy chọn)" hint="Dán link trường bạn đã chọn trên Google Maps để lưu lại.">
              <Input
                value={draft.schoolMapUrl}
                onChange={(event) => patchDraft({ schoolMapUrl: event.target.value })}
                placeholder="https://www.google.com/maps/place/..."
              />
            </Field>
            <div className="gate-map-box">
              <div className="between wrap" style={{ gap: 8 }}>
                <div className="row" style={{ gap: 8 }}><MapPin size={16} /><span className="small strong">Bản đồ Google Maps</span></div>
                <div className="row wrap" style={{ gap: 6 }}>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<MapPin />}
                    onClick={() => window.open(mapUrl, '_blank', 'noopener,noreferrer')}
                  >
                    {schoolMapQuery ? 'Mở Google Maps để chọn trường' : 'Mở Google Maps'}
                  </Button>
                </div>
              </div>
              {schoolMapQuery ? (
                <iframe
                  className="gate-map-frame"
                  title="Bản đồ trường học"
                  src={`https://maps.google.com/maps?q=${encodeURIComponent(schoolMapQuery)}&z=14&output=embed`}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              ) : (
                <div className="gate-map-empty">
                  <MapPin size={22} />
                  <span>Nhập tên trường hoặc địa chỉ để xem bản đồ gợi ý. Bạn cũng có thể mở Google Maps ở nút trên rồi quay lại dán link.</span>
                </div>
              )}
            </div>
          </div>,
          <Button
            variant="primary"
            icon={<ArrowRight />}
            onClick={() => setStage('schoolType')}
            disabled={!draft.schoolName.trim() && !draft.schoolAddress.trim() && !draft.schoolMapUrl.trim()}
          >
            Tiếp tục
          </Button>
        )}
      </div>
    );
  }

  if (stage === 'schoolType') {
    return (
      <div className="gate-shell">
        {wrapOnboarding(
          'Trường bạn là loại trường nào?',
          'Bước 3 / 7 · Loại trường',
          <div className="stack">
            <div className="pill-note" style={{ alignItems: 'flex-start' }}>
              <ShieldCheck size={16} style={{ flex: '0 0 auto', marginTop: 2 }} />
              <span>
                <strong>Chú thích:</strong> Chúng tôi không hỏi nhằm đánh giá hay phân biệt trường của bạn. Dù bạn học trường nào,
                chúng tôi vẫn đối xử như nhau. Không thu phí, đối xử công bằng với tất cả người dùng.
              </span>
            </div>
            <div className="gate-choice-grid">
              {SCHOOL_TYPES.map((item) =>
                renderChoice(draft.schoolType, item.id, item.label, '', () => {
                  patchDraft({ schoolType: item.id });
                  setStage('grade');
                }, item.id)
              )}
            </div>
          </div>,
          <Button variant="primary" icon={<ArrowRight />} onClick={() => setStage('grade')} disabled={!draft.schoolType}>
            Tiếp tục
          </Button>
        )}
      </div>
    );
  }

  if (stage === 'grade') {
    const grades = gradeOptions(draft.role);
    const years = yearOptions(draft.role);
    const isUniversityLike = years.length > 0;
    const noGrade = !grades.length && !years.length;
    return (
      <div className="gate-shell">
        {wrapOnboarding(
          isUniversityLike ? 'Bạn đang học năm mấy?' : noGrade ? 'Bạn đang học lớp / trình độ nào?' : 'Bạn đang học lớp mấy?',
          'Bước 4 / 7 · Lớp / năm học',
          <div className="stack">
            {grades.length > 0 && (
              <div className="gate-choice-grid gate-choice-compact">
                {grades.map((item) =>
                  renderChoice(draft.grade, item, item, '', () => {
                    patchDraft({ grade: item });
                    setStage('subject');
                  }, item)
                )}
              </div>
            )}
            {years.length > 0 && (
              <div className="gate-choice-grid gate-choice-compact">
                {years.map((item) =>
                  renderChoice(draft.year, item, item, '', () => {
                    patchDraft({ year: item });
                    setStage('subject');
                  }, item)
                )}
              </div>
            )}
            {noGrade && (
              <div className="stack">
                <p className="small muted">Bạn có thể chọn trình độ hiện tại hoặc để trống rồi tiếp tục.</p>
                <div className="gate-choice-grid gate-choice-compact">
                  {['Đang tự học', 'Đã tốt nghiệp', 'Giáo viên / phụ huynh'].map((item) =>
                    renderChoice(draft.year, item, item, '', () => {
                      patchDraft({ year: item });
                      setStage('subject');
                    }, item)
                  )}
                </div>
              </div>
            )}
          </div>,
          <Button
            variant="primary"
            icon={<ArrowRight />}
            onClick={() => setStage('subject')}
            disabled={!draft.grade && !draft.year}
          >
            Tiếp tục
          </Button>
        )}
      </div>
    );
  }

  if (stage === 'subject') {
    const toggleSubject = (name: string) => {
      setDraft((prev) => ({
        ...prev,
        favoriteSubjects: prev.favoriteSubjects.includes(name)
          ? prev.favoriteSubjects.filter((item) => item !== name)
          : [...prev.favoriteSubjects, name],
      }));
    };
    return (
      <div className="gate-shell">
        {wrapOnboarding(
          'Môn học nào bạn giỏi nhất?',
          'Bước 5 / 7 · Môn yêu thích',
          <div className="stack">
            <p className="small muted">
              Chọn một hoặc nhiều môn bạn giỏi / yêu thích. Các môn này sẽ được ưu tiên đề xuất ở trang chủ và tự động gợi ý trong phòng luyện tập.
            </p>
            <div className="gate-subject-grid">
              {SUBJECT_OPTIONS.map((subject) => {
                const active = draft.favoriteSubjects.includes(subject.name);
                return (
                  <button
                    key={subject.id}
                    type="button"
                    className={`gate-subject-chip ${active ? 'active' : ''}`}
                    onClick={() => toggleSubject(subject.name)}
                  >
                    <span className="gate-subject-dot" style={{ background: `linear-gradient(135deg, ${subject.color}, ${subject.color2})` }} />
                    <span className="grow">{subject.shortName}</span>
                    {active && <Check size={14} />}
                  </button>
                );
              })}
            </div>
            {draft.favoriteSubjects.length > 0 && (
              <div className="tiny muted">Đã chọn: <strong>{draft.favoriteSubjects.join(', ')}</strong></div>
            )}
          </div>,
          <Button variant="primary" icon={<ArrowRight />} onClick={() => setStage('exam')}>
            {draft.favoriteSubjects.length ? 'Tiếp tục' : 'Bỏ qua bước này'}
          </Button>
        )}
      </div>
    );
  }

  if (stage === 'exam') {
    return (
      <div className="gate-shell">
        {wrapOnboarding(
          'Bạn có chuẩn bị cho kì thi nào sắp tới không?',
          'Bước 6 / 7 · Kế hoạch ôn thi',
          <div className="stack">
            <div className="gate-choice-grid gate-choice-compact">
              {renderChoice(draft.examPrep.hasExam ? 'yes' : 'no', 'yes', 'Có, mình sắp thi', 'Tự động tạo kế hoạch, lộ trình và nhiệm vụ ôn thi', () =>
                patchExamPrep({ hasExam: true }), 'yes')}
              {renderChoice(draft.examPrep.hasExam ? 'yes' : 'no', 'no', 'Chưa có kì thi sắp tới', 'Bạn có thể thêm sau trong mục Mục tiêu / Nhiệm vụ', () =>
                patchExamPrep({ hasExam: false }), 'no')}
            </div>
            {draft.examPrep.hasExam && (
              <div className="grid grid-2" style={{ gap: 12 }}>
                <Field label="Tên kì thi" required hint="Ví dụ: Thi tuyển sinh vào 10, Thi THPT Quốc gia, IELTS, Học kì 1...">
                  <Input
                    value={draft.examPrep.examName}
                    onChange={(event) => patchExamPrep({ examName: event.target.value })}
                    placeholder="Nhập tên kì thi..."
                  />
                </Field>
                <Field label="Ngày thi (nếu đã biết)" hint="Hệ thống dùng ngày này để xếp hạn nhiệm vụ và đếm ngược.">
                  <Input
                    type="date"
                    value={draft.examPrep.examDate}
                    onChange={(event) => patchExamPrep({ examDate: event.target.value })}
                  />
                </Field>
              </div>
            )}
          </div>,
          <Button
            variant="primary"
            icon={<ArrowRight />}
            onClick={() => setStage('terms')}
            disabled={draft.examPrep.hasExam && !draft.examPrep.examName.trim()}
          >
            Tiếp tục
          </Button>
        )}
      </div>
    );
  }

  const renderLegalModal = () => {
    if (!legalDoc) return null;
    const isPrivacy = legalDoc === 'privacy';
    const url = legalUrls[legalDoc];
    return (
      <Modal
        open
        onClose={() => setLegalDoc(null)}
        title={isPrivacy ? 'Chính sách quyền riêng tư' : 'Điều khoản sử dụng'}
        subtitle="Rynrie Studio · Exam With Me · Cập nhật 27/12/2026"
        size="lg"
        footer={
          <div className="between wrap" style={{ gap: 10, width: '100%' }}>
            <a className="gate-legal-url" href={url} target="_blank" rel="noreferrer">
              <ExternalLink size={13} /> {url}
            </a>
            <Button variant="secondary" onClick={() => setLegalDoc(null)}>Đã đọc</Button>
          </div>
        }
      >
        <div className="gate-legal-doc">
          {isPrivacy ? (
            <>
              <h4>1. Dữ liệu được lưu trên thiết bị của bạn</h4>
              <p>
                Tài khoản (họ tên, tên hiển thị, email, mật khẩu đã băm), thông tin onboarding (vai trò, trường, lớp/năm học,
                môn yêu thích), đề thi, bài làm, ghi chú, lịch sử làm bài và cài đặt được lưu cục bộ trên thiết bị bạn dùng.
                Chúng tôi không có máy chủ lưu hồ sơ học tập cá nhân của bạn.
              </p>
              <h4>2. Khi nào dữ liệu được gửi ra bên ngoài</h4>
              <p>
                Chỉ khi bạn chủ động dùng tính năng cần mạng: gọi nhà cung cấp AI bạn chọn (nội dung bạn gửi), đăng nhập Google
                (chúng tôi chỉ nhận email, tên và ảnh đại diện cơ bản), tìm kiếm Web/YouTube hoặc đọc trang trong Phòng học tập
                (từ khóa/địa chỉ trang được gửi tới máy chủ trung gian để lấy kết quả), gửi mã xác minh qua email nếu dịch vụ mail đã cấu hình.
              </p>
              <h4>3. Bảo mật</h4>
              <p>
                Mật khẩu được băm một chiều bằng PBKDF2-SHA256 kèm muối ngẫu nhiên và không lưu dạng văn bản thường. Bạn có thể bật
                xác minh 2 lớp, dùng mã dự phòng, đổi hoặc đặt lại mật khẩu, liên kết Google và đăng xuất mọi lúc trong Cài đặt → Tài khoản &amp; bảo mật.
              </p>
              <h4>4. Quyền của bạn</h4>
              <p>
                Bạn được xem và sửa thông tin tài khoản, xuất hoặc sao lưu dữ liệu, xóa dữ liệu ứng dụng và xóa tài khoản. Khi xóa dữ liệu
                hoặc gỡ ứng dụng, dữ liệu lưu trên thiết bị sẽ bị xóa và không thể khôi phục.
              </p>
              <h4>5. Người dùng chưa thành niên</h4>
              <p>
                Học sinh THCS, THPT nên hỏi ý kiến cha mẹ hoặc người giám hộ trước khi dùng tài khoản Google hoặc tính năng có phí của bên thứ ba.
              </p>
              <h4>6. Liên hệ</h4>
              <p>Đội ngũ phát triển Rynrie Studio | VN. Mọi câu hỏi về quyền riêng tư, vui lòng liên hệ qua kênh hỗ trợ của ứng dụng.</p>
            </>
          ) : (
            <>
              <h4>1. Phạm vi sử dụng</h4>
              <p>
                Exam With Me là công cụ học tập, ôn luyện và tự đánh giá do đội ngũ Rynrie Studio | VN phát triển. Ứng dụng dành cho học sinh,
                sinh viên, giáo viên, phụ huynh và mọi người có nhu cầu học tập.
              </p>
              <h4>2. Tài khoản và bảo mật</h4>
              <p>
                Bạn chịu trách nhiệm bảo mật mật khẩu và thiết bị của mình. Không chia sẻ tài khoản với người khác. Hãy bật xác minh 2 lớp nếu
                thiết bị được dùng chung.
              </p>
              <h4>3. Nội dung do AI tạo</h4>
              <p>
                Đề thi, lời giải, câu hỏi luyện tập và tóm tắt do AI tạo có thể sai sót. Bạn cần kiểm chứng thông tin quan trọng với sách giáo khoa
                và giáo viên. Ứng dụng không bảo đảm điểm số hay kết quả thi.
              </p>
              <h4>4. Hành vi không được phép</h4>
              <p>
                Không dùng ứng dụng để gian lận trong thi cử, đăng tải nội dung trái pháp luật, xúc phạm người khác hoặc xâm phạm bản quyền.
                Chúng tôi có thể từ chối hoặc ngưng cung cấp tính năng với hành vi vi phạm.
              </p>
              <h4>5. Miễn phí và công bằng</h4>
              <p>
                Chúng tôi không thu phí ẩn và đối xử công bằng với tất cả người dùng, không phân biệt trường học, vùng miền hay hoàn cảnh.
                Một số tính năng có thể cần khóa API hoặc dịch vụ bên thứ ba do bạn tự cấu hình.
              </p>
              <h4>6. Thay đổi điều khoản</h4>
              <p>
                Khi cập nhật điều khoản, chúng tôi sẽ hiển thị phiên bản mới trong ứng dụng để bạn xem và đồng ý trước khi tiếp tục sử dụng.
              </p>
            </>
          )}
        </div>
      </Modal>
    );
  };

  if (stage === 'terms') {
    return (
      <div className="gate-shell">
        <div className="gate-card gate-onboard">
          <div className="gate-head">
            <div className="gate-brand">
              <LogoMark size={34} />
              <div>
                <div className="strong">Exam With Me</div>
                <div className="tiny muted">Rynrie Studio · Hướng dẫn &amp; điều khoản</div>
              </div>
            </div>
            <div className="gate-step-label">Bước 7 / 7</div>
          </div>
          <div className="gate-progress"><span style={{ width: '100%' }} /></div>
          <div className="gate-body gate-terms">
            <div className="eyebrow">Trước khi vào ứng dụng</div>
            <h2>Hướng dẫn sử dụng, điều khoản &amp; bảo mật</h2>
            <div className="gate-term-grid">
              <section>
                <h4><BookOpenCheck size={16} /> Hướng dẫn nhanh</h4>
                <ul>
                  <li><strong>Tổng quan:</strong> xem tiến độ, môn yêu thích và việc cần làm hôm nay.</li>
                  <li><strong>Đề thi:</strong> tạo đề thủ công hoặc bằng AI, làm bài, nộp bài có CAPTCHA và xem kết quả.</li>
                  <li><strong>Luyện tập:</strong> chọn môn học trong các box môn, luyện Speaking, Reading, Listening, từ vựng.</li>
                  <li><strong>Phòng học tập:</strong> mở Trình duyệt Web/YouTube và Kho tài liệu (SGK AI, sách, tài liệu) ngay trong app.</li>
                  <li><strong>Gia sư AI:</strong> hỏi bài, xin lời giải từng bước, tạo câu hỏi ôn tập.</li>
                </ul>
              </section>
              <section>
                <h4><ShieldCheck size={16} /> Điều khoản sử dụng</h4>
                <ul>
                  <li>Ứng dụng dùng cho mục đích học tập, ôn luyện và tự đánh giá.</li>
                  <li>Không sử dụng để gian lận trong thi cử hoặc xâm phạm quyền của người khác.</li>
                  <li>Nội dung AI có thể sai sót; hãy kiểm chứng thông tin quan trọng.</li>
                  <li>Chúng tôi không thu phí ẩn và đối xử công bằng với mọi người dùng, không phân biệt trường học.</li>
                </ul>
              </section>
              <section>
                <h4><KeyRound size={16} /> Bảo mật &amp; quyền riêng tư</h4>
                <ul>
                  <li>Tài khoản, đề thi, bài làm và cài đặt được lưu trên thiết bị của bạn.</li>
                  <li>Mật khẩu được băm bằng PBKDF2-SHA256 kèm muối ngẫu nhiên, không lưu dạng văn bản thường.</li>
                  <li>API key AI chỉ lưu trên thiết bị; không tự động gửi cho bên thứ ba ngoài nhà cung cấp bạn chọn.</li>
                  <li>Bạn có thể bật xác minh 2 lớp, đổi/đặt lại mật khẩu và liên kết Google trong Cài đặt → Tài khoản &amp; bảo mật.</li>
                </ul>
              </section>
            </div>
            <div className="gate-consent-list">
              <div className="gate-agree">
                <input
                  id="gate-accept-terms"
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(event) => setAcceptedTerms(event.target.checked)}
                />
                <label htmlFor="gate-accept-terms">
                  Tôi chấp nhận <strong>Điều khoản sử dụng</strong> của Exam With Me.
                </label>
                <button type="button" className="gate-legal-link" onClick={() => setLegalDoc('terms')}>
                  Xem điều khoản
                </button>
              </div>
              <div className="gate-agree">
                <input
                  id="gate-accept-privacy"
                  type="checkbox"
                  checked={acceptedPrivacy}
                  onChange={(event) => setAcceptedPrivacy(event.target.checked)}
                />
                <label htmlFor="gate-accept-privacy">
                  Tôi chấp nhận <strong>Chính sách quyền riêng tư</strong> và đồng ý cách ứng dụng xử lý dữ liệu học tập.
                </label>
                <button type="button" className="gate-legal-link" onClick={() => setLegalDoc('privacy')}>
                  Xem chính sách
                </button>
              </div>
            </div>
            {(!acceptedTerms || !acceptedPrivacy) && (
              <div className="tiny muted" style={{ marginTop: 8 }}>
                Vui lòng tích cả hai ô để tiếp tục. Hai ô này không được tích sẵn.
              </div>
            )}
          </div>
          <div className="gate-footer">
            <Button variant="ghost" icon={<ArrowLeft />} onClick={() => setStage(prevStage || 'exam')}>
              Quay lại
            </Button>
            <Button variant="primary" icon={<ArrowRight />} onClick={finishOnboarding} disabled={!acceptedTerms || !acceptedPrivacy}>
              Đồng ý &amp; chọn cách đăng nhập
            </Button>
          </div>
        </div>
        {renderLegalModal()}
      </div>
    );
  }

  /* ---------- Auth screens ---------- */
  if (stage === 'forgot') {
    return (
      <div className="gate-shell">
        <div className="gate-card gate-auth">
          <div className="gate-head">
            <div className="gate-brand"><LogoMark size={34} /><div><div className="strong">Exam With Me</div><div className="tiny muted">Đặt lại mật khẩu</div></div></div>
          </div>
          <div className="gate-body">
            <div className="eyebrow">Khôi phục tài khoản</div>
            <h2>Đặt lại mật khẩu bằng mã xác minh</h2>
            <p className="small muted">Nhập email tài khoản, gửi mã xác minh rồi nhập mã và mật khẩu mới.</p>
            <div className="stack">
              <Field label="Email tài khoản" required>
                <Input type="email" value={forgotEmail} onChange={(event) => setForgotEmail(event.target.value)} placeholder="ban@example.com" autoComplete="email" />
              </Field>
              <div className="row wrap" style={{ gap: 8, alignItems: 'flex-end' }}>
                <div className="grow" style={{ minWidth: 180 }}>
                  <Field label="Mã xác minh (6 chữ số)" hint="Bấm gửi mã; nếu chưa cấu hình mail, mã sẽ hiện ngay bên dưới.">
                    <Input value={forgotCode} onChange={(event) => setForgotCode(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" inputMode="numeric" />
                  </Field>
                </div>
                <Button variant="secondary" icon={<Mail />} onClick={() => void submitForgotCode()} disabled={forgotBusy === 'code'}>
                  {forgotBusy === 'code' ? 'Đang gửi...' : 'Gửi mã xác minh'}
                </Button>
              </div>
              {forgotInfo && (
                <div className={`pill-note ${forgotInfo.sent ? 'success' : 'warning'}`}>
                  <span>
                    {forgotInfo.message}
                    {!forgotInfo.sent && <> Mã xác minh: <strong style={{ letterSpacing: 2 }}>{forgotInfo.code}</strong></>}
                  </span>
                </div>
              )}
              <div className="grid grid-2" style={{ gap: 12 }}>
                <Field label="Mật khẩu mới" required>
                  <Input type="password" value={forgotPassword} onChange={(event) => setForgotPassword(event.target.value)} placeholder="Ít nhất 6 kí tự" autoComplete="new-password" />
                </Field>
                <Field label="Nhập lại mật khẩu mới" required>
                  <Input type="password" value={forgotConfirm} onChange={(event) => setForgotConfirm(event.target.value)} placeholder="Nhập lại mật khẩu mới" autoComplete="new-password" />
                </Field>
              </div>
              {forgotPassword && (
                <div className="tiny muted">Độ mạnh: <strong>{passwordStrength(forgotPassword).label}</strong></div>
              )}
              {forgotError && <div className="pill-note danger" role="alert"><span>{forgotError}</span></div>}
            </div>
          </div>
          <div className="gate-footer">
            <Button variant="ghost" icon={<ArrowLeft />} onClick={() => { setStage('auth'); setAuthTab('login'); }}>
              Về đăng nhập
            </Button>
            <Button variant="primary" icon={<Check />} onClick={() => void submitForgot()} disabled={forgotBusy === 'reset'}>
              {forgotBusy === 'reset' ? 'Đang đặt lại...' : 'Đặt lại mật khẩu'}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (stage === 'twofa') {
    return (
      <div className="gate-shell">
        <div className="gate-card gate-auth">
          <div className="gate-head">
            <div className="gate-brand"><LogoMark size={34} /><div><div className="strong">Exam With Me</div><div className="tiny muted">Xác minh 2 lớp</div></div></div>
          </div>
          <div className="gate-body">
            <div className="eyebrow">Bảo mật tài khoản</div>
            <h2>Nhập mã xác minh 2 lớp</h2>
            <p className="small muted">
              Mở ứng dụng xác thực (Google Authenticator, Authy, Microsoft Authenticator...) và nhập mã 6 chữ số của
              <strong> {pendingTwoFa?.account.email}</strong>. Bạn cũng có thể nhập mã khôi phục.
            </p>
            <Field label="Mã xác minh 2 lớp" required>
              <Input
                value={twoFaCode}
                onChange={(event) => setTwoFaCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))}
                placeholder="123456"
                autoFocus
                style={{ textAlign: 'center', letterSpacing: '0.25em', fontWeight: 800, fontSize: 18 }}
                onKeyDown={(event) => { if (event.key === 'Enter') void submitTwoFa(); }}
              />
            </Field>
            {twoFaError && <div className="pill-note danger" role="alert"><span>{twoFaError}</span></div>}
          </div>
          <div className="gate-footer">
            <Button variant="ghost" icon={<ArrowLeft />} onClick={() => { setPendingTwoFa(null); setStage('auth'); }}>
              Quay lại
            </Button>
            <Button variant="primary" icon={<ShieldCheck />} onClick={() => void submitTwoFa()} disabled={twoFaBusy || !twoFaCode.trim()}>
              {twoFaBusy ? 'Đang xác minh...' : 'Xác minh & đăng nhập'}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  /* stage === 'auth' */
  return (
    <div className="gate-shell">
      <div className="gate-card gate-auth">
        <div className="gate-head">
          <div className="gate-brand">
            <LogoMark size={36} />
            <div>
              <div className="strong">Exam With Me</div>
              <div className="tiny muted">Rynrie Studio · Chào mừng bạn quay lại</div>
            </div>
          </div>
          <div className="badge badge-violet">Bước cuối để vào app</div>
        </div>
        <div className="gate-body">
          {onboardingDone || draft.completedAt ? (
            <>
              <div className="eyebrow">Đăng nhập</div>
              <h2>Tiếp tục không gian học tập của bạn</h2>
              <p className="small muted">Chọn Email, Gmail, tạo tài khoản mới hoặc vào với tư cách khách để bắt đầu.</p>
            </>
          ) : (
            <>
              <div className="eyebrow">Hoàn tất thiết lập</div>
              <h2>Chọn cách đăng nhập để vào ứng dụng</h2>
              <p className="small muted">Tài khoản được lưu an toàn trên thiết bị này.</p>
            </>
          )}

          <div className="auth-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={authTab === 'login'} className={authTab === 'login' ? 'active' : ''} onClick={() => { setAuthTab('login'); setLoginError(''); }}>
              <Mail size={15} /> Email
            </button>
            <button type="button" role="tab" aria-selected={authTab === 'google'} className={authTab === 'google' ? 'active' : ''} onClick={() => { setAuthTab('google'); setGoogleError(''); }}>
              <GoogleMark /> Gmail
            </button>
            <button type="button" role="tab" aria-selected={authTab === 'register'} className={authTab === 'register' ? 'active' : ''} onClick={() => { setAuthTab('register'); setRegError(''); }}>
              <UserRound size={15} /> Tạo tài khoản
            </button>
          </div>

          {authTab === 'login' && (
            <div className="stack" style={{ marginTop: 14 }}>
              <Field label="Email" required>
                <Input
                  type="email"
                  value={loginEmail}
                  onChange={(event) => setLoginEmail(event.target.value)}
                  placeholder="ban@example.com"
                  autoComplete="email"
                  onKeyDown={(event) => { if (event.key === 'Enter') void submitLogin(); }}
                />
              </Field>
              <Field label="Mật khẩu" required>
                <div style={{ position: 'relative' }}>
                  <Input
                    type={showLoginPassword ? 'text' : 'password'}
                    value={loginPassword}
                    onChange={(event) => setLoginPassword(event.target.value)}
                    placeholder="Nhập mật khẩu..."
                    autoComplete="current-password"
                    style={{ paddingRight: 44 }}
                    onKeyDown={(event) => { if (event.key === 'Enter') void submitLogin(); }}
                  />
                  <button type="button" className="gate-eye" onClick={() => setShowLoginPassword((v) => !v)} aria-label={showLoginPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>
                    {showLoginPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </Field>
              {loginError && <div className="pill-note danger" role="alert"><span>{loginError}</span></div>}
              <div className="between wrap" style={{ gap: 8 }}>
                <button type="button" className="gate-link" onClick={() => { setForgotEmail(loginEmail); setStage('forgot'); setForgotError(''); setForgotInfo(null); }}>
                  Quên mật khẩu?
                </button>
                <Button variant="primary" icon={<ArrowRight />} onClick={() => void submitLogin()} disabled={loginBusy || !loginEmail.trim() || !loginPassword}>
                  {loginBusy ? 'Đang đăng nhập...' : 'Đăng nhập'}
                </Button>
              </div>
            </div>
          )}

          {authTab === 'google' && (
            <div className="stack" style={{ marginTop: 14 }}>
              <div className="gate-google-hero">
                <span className="gate-google-icon"><GoogleMark /></span>
                <div>
                  <strong>Đăng nhập bằng tài khoản Google (Gmail)</strong>
                  <p className="tiny muted" style={{ marginTop: 4 }}>
                    {window.desktop
                      ? 'Bản .exe mở trình duyệt hệ thống để đăng nhập Google an toàn bằng OAuth PKCE, sau đó tự quay về ứng dụng.'
                      : 'Bản web mở cửa sổ đăng nhập Google chính thức. Chúng tôi chỉ nhận email, tên và ảnh đại diện cơ bản.'}
                  </p>
                </div>
              </div>
              <Button variant="primary" icon={<GoogleMark />} onClick={() => void submitGoogle()} disabled={googleBusy}>
                {googleBusy ? 'Đang chờ Google xác nhận...' : 'Tiếp tục với Google'}
              </Button>
              {googleError && <div className="pill-note danger" role="alert"><span>{googleError}</span></div>}
              <div className="tiny muted">
                Hệ thống tự kết nối Google — bạn không cần cấu hình gì thêm. Nếu chưa đăng nhập được bằng Google, hãy dùng Email hoặc vào với tư cách khách.
              </div>
            </div>
          )}

          {authTab === 'register' && (
            <div className="stack" style={{ marginTop: 14 }}>
              <div className="grid grid-2" style={{ gap: 12 }}>
                <Field label="Họ và tên" required>
                  <Input value={regName} onChange={(event) => setRegName(event.target.value)} placeholder="Nguyễn Văn A" autoComplete="name" />
                </Field>
                <Field label="Tên hiển thị" required hint="Tên hiện trên trang tổng quan và bài làm.">
                  <Input value={regDisplay} onChange={(event) => setRegDisplay(event.target.value)} placeholder="Ví dụ: Minh Anh" autoComplete="nickname" />
                </Field>
              </div>
              <Field label="Email" required hint="Mã xác thực 6 chữ số sẽ được gửi tới email này.">
                <Input type="email" value={regEmail} onChange={(event) => setRegEmail(event.target.value)} placeholder="ban@example.com" autoComplete="email" />
              </Field>
              <div className="grid grid-2" style={{ gap: 12 }}>
                <Field label="Mật khẩu" required>
                  <div style={{ position: 'relative' }}>
                    <Input
                      type={showRegPassword ? 'text' : 'password'}
                      value={regPassword}
                      onChange={(event) => setRegPassword(event.target.value)}
                      placeholder="Ít nhất 6 kí tự"
                      autoComplete="new-password"
                      style={{ paddingRight: 44 }}
                    />
                    <button type="button" className="gate-eye" onClick={() => setShowRegPassword((v) => !v)} aria-label={showRegPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>
                      {showRegPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </Field>
                <Field label="Nhập lại mật khẩu" required>
                  <Input type="password" value={regConfirm} onChange={(event) => setRegConfirm(event.target.value)} placeholder="Nhập lại mật khẩu" autoComplete="new-password" />
                </Field>
              </div>
              {regPassword && (
                <div className="tiny muted">
                  Độ mạnh mật khẩu: <strong>{passwordStrength(regPassword).label}</strong>
                  {regConfirm && regPassword !== regConfirm ? ' · Mật khẩu nhập lại chưa khớp' : ''}
                </div>
              )}
              <div className="gate-code-row">
                <div className="grow" style={{ minWidth: 180 }}>
                  <Field label="Mã xác thực (6 chữ số)" required hint="Bấm gửi mã xác nhận rồi nhập mã nhận được.">
                    <Input
                      value={regCode}
                      onChange={(event) => setRegCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                    />
                  </Field>
                </div>
                <Button variant="secondary" icon={<Mail />} onClick={() => void submitRegisterCode()} disabled={regBusy === 'code' || !regEmail.trim()}>
                  {regBusy === 'code' ? 'Đang gửi...' : regCodeSent ? 'Gửi lại mã' : 'Gửi mã xác nhận'}
                </Button>
              </div>
              {regCodeInfo && (
                <div className={`pill-note ${regCodeInfo.sent ? 'success' : 'warning'}`}>
                  <span>
                    {regCodeInfo.message}
                    {!regCodeInfo.sent && <> Mã xác thực: <strong style={{ letterSpacing: 2 }}>{regCodeInfo.code}</strong></>}
                  </span>
                </div>
              )}
              {regError && <div className="pill-note danger" role="alert"><span>{regError}</span></div>}
              <div className="row wrap between" style={{ gap: 8 }}>
                <span className="tiny muted">
                  Khi tạo tài khoản, bạn xác nhận đã đồng ý{' '}
                  <button type="button" className="gate-legal-inline" onClick={() => setLegalDoc('terms')}>Điều khoản sử dụng</button>{' '}
                  và{' '}
                  <button type="button" className="gate-legal-inline" onClick={() => setLegalDoc('privacy')}>Chính sách quyền riêng tư</button>.
                </span>
                <Button variant="primary" icon={<CheckCircle2 />} onClick={() => void submitRegister()} disabled={regBusy === 'create'}>
                  {regBusy === 'create' ? 'Đang tạo tài khoản...' : 'Tạo tài khoản'}
                </Button>
              </div>
            </div>
          )}
          <div className="gate-guest">
            <div>
              <div className="strong" style={{ fontSize: 14 }}>Chưa có tài khoản?</div>
              <div className="tiny muted" style={{ marginTop: 3 }}>
                Vào học ngay với tư cách khách — không cần email, mật khẩu, mã xác thực hay CAPTCHA khi nộp bài. Dữ liệu lưu trên máy này.
              </div>
            </div>
            <Button variant="secondary" icon={<UserRound />} onClick={submitGuest}>
              Vào với tư cách khách
            </Button>
          </div>
        </div>
        <div className="gate-auth-foot">
          <ShieldCheck size={14} /> Mật khẩu được mã hóa một chiều trên thiết bị. Không ai trong đội ngũ có thể xem mật khẩu của bạn.
        </div>
      </div>
      {renderLegalModal()}
    </div>
  );
}
