import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BookOpenCheck,
  Contrast,
  Globe2,
  Leaf,
  Volume2,
  Check,
  CheckCircle2,
  CloudDownload,
  Database,
  Download,
  Eye,
  EyeOff,
  FileJson,
  Info,
  KeyRound,
  Mic,
  Moon,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  TriangleAlert,
  Upload,
  User,
  X,
} from 'lucide-react';
import type {
  AIProvider,
  AIProviderKind,
  AppData,
  Greeting,
  QuestionType,
} from '../types';
import { useAppStore } from '../store';
import {
  QUESTION_TYPE_LABEL,
  clamp,
  providerPresets,
  sanitizeFilename,
  saveFile,
  uid,
} from '../lib/utils';
import { testProvider } from '../lib/ai';
import { getPublicConfig, type PublicRelease } from '../lib/appPublic';
import { englishVoices, speakText } from '../lib/vocab';
import { AiNote } from '../components/Vocab';
import { AccountSettings } from '../components/AccountSettings';
import {
  Badge,
  Button,
  ConfirmDialog,
  Field,
  IconButton,
  Input,
  Modal,
  PageHead,
  Select,
  Textarea,
  Toggle,
} from '../components/ui';

type SectionId = 'account' | 'profile' | 'ai' | 'grading' | 'speaking' | 'vocab' | 'system' | 'data';

const KIND_LABEL: Record<AIProviderKind, string> = {
  openai: 'OpenAI-compatible',
  gemini: 'Google Gemini',
  anthropic: 'Anthropic Claude',
};

const ACCENTS: Array<{ id: 'violet' | 'cyan' | 'rose' | 'amber'; label: string; gradient: string }> = [
  { id: 'violet', label: 'Tím thiên hà', gradient: 'linear-gradient(135deg, #7c5cff, #22d3ee)' },
  { id: 'cyan', label: 'Xanh đại dương', gradient: 'linear-gradient(135deg, #06b6d4, #6366f1)' },
  { id: 'rose', label: 'Hồng hoàng hôn', gradient: 'linear-gradient(135deg, #f43f5e, #fb923c)' },
  { id: 'amber', label: 'Cam nắng mai', gradient: 'linear-gradient(135deg, #f59e0b, #f43f5e)' },
];

const SECTIONS: Array<{ id: SectionId; label: string; icon: React.ReactNode }> = [
  { id: 'account', label: 'Tài khoản & bảo mật', icon: <ShieldCheck /> },
  { id: 'profile', label: 'Hồ sơ & giao diện', icon: <User /> },
  { id: 'ai', label: 'Nhà cung cấp AI', icon: <KeyRound /> },
  { id: 'grading', label: 'Hệ thống điểm', icon: <SlidersHorizontal /> },
  { id: 'speaking', label: 'Speaking', icon: <Mic /> },
  { id: 'vocab', label: 'Từ vựng & giọng đọc', icon: <BookOpenCheck /> },
  { id: 'system', label: 'Thông báo & cập nhật', icon: <Bell /> },
  { id: 'data', label: 'Dữ liệu & sao lưu', icon: <Database /> },
];

function maskKey(key: string): string {
  if (!key) return 'Chưa có API key';
  if (key.length <= 8) return '••••••••';
  return `${key.slice(0, 3)}••••••${key.slice(-4)}`;
}

export function Settings({ appInfo }: { appInfo: { version: string; platform: string; isPackaged: boolean } | null }) {
  const settings = useAppStore((state) => state.settings);
  const providers = useAppStore((state) => state.providers);
  const activeProviderId = useAppStore((state) => state.activeProviderId);
  const updateState = useAppStore((state) => state.updateState);
  const examsCount = useAppStore((state) => state.exams.length);
  const attemptsCount = useAppStore((state) => state.attempts.length);
  const documentsCount = useAppStore((state) => state.documents.length);
  const updateSettings = useAppStore((state) => state.updateSettings);
  const updateGrading = useAppStore((state) => state.updateGrading);
  const addProvider = useAppStore((state) => state.addProvider);
  const updateProvider = useAppStore((state) => state.updateProvider);
  const removeProvider = useAppStore((state) => state.removeProvider);
  const setActiveProvider = useAppStore((state) => state.setActiveProvider);
  const importData = useAppStore((state) => state.importData);
  const resetData = useAppStore((state) => state.resetData);
  const navigate = useAppStore((state) => state.navigate);
  const toast = useAppStore((state) => state.toast);
  const pushNotification = useAppStore((state) => state.pushNotification);
  const [latestRelease, setLatestRelease] = useState<PublicRelease | null>(null);

  useEffect(() => {
    void getPublicConfig()
      .then((config) => setLatestRelease(config.latestRelease || null))
      .catch(() => undefined);
  }, []);
  const setUpdateState = useAppStore((state) => state.setUpdateState);

  const [section, setSection] = useState<SectionId>('profile');

  /* Provider modal */
  const presets = providerPresets();
  const [providerModalOpen, setProviderModalOpen] = useState(false);
  const [editingProvider, setEditingProvider] = useState<AIProvider | null>(null);
  const [formName, setFormName] = useState('');
  const [formKind, setFormKind] = useState<AIProviderKind>('openai');
  const [formBaseUrl, setFormBaseUrl] = useState('https://api.openai.com/v1');
  const [formModel, setFormModel] = useState('gpt-4o-mini');
  const [formApiKey, setFormApiKey] = useState('');
  const [formTranscriptionModel, setFormTranscriptionModel] = useState('whisper-1');
  const [formTemperature, setFormTemperature] = useState(0.4);
  const [showKey, setShowKey] = useState(false);
  const [providerTest, setProviderTest] = useState<{ ok: boolean; message: string } | null>(null);
  const [providerTesting, setProviderTesting] = useState(false);
  const [deleteProviderTarget, setDeleteProviderTarget] = useState<AIProvider | null>(null);
  const [cardTestingId, setCardTestingId] = useState<string | null>(null);
  const [cardTestResults, setCardTestResults] = useState<Record<string, { ok: boolean; message: string }>>({});

  /* Greeting modal */
  const [greetModalOpen, setGreetModalOpen] = useState(false);
  const [editingGreeting, setEditingGreeting] = useState<Greeting | null>(null);
  const [greetLabel, setGreetLabel] = useState('');
  const [greetText, setGreetText] = useState('');

  /* Data */
  const importInputRef = useRef<HTMLInputElement>(null);
  const [pendingImport, setPendingImport] = useState<Partial<AppData> | null>(null);
  const [backupIncludeKeys, setBackupIncludeKeys] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  /* Notifications */
  const [permission, setPermission] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  /* English voices for vocabulary pronunciation */
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => englishVoices());
  useEffect(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    const refresh = () => setVoices(englishVoices());
    refresh();
    window.speechSynthesis.addEventListener?.('voiceschanged', refresh);
    const timer = window.setTimeout(refresh, 600);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', refresh);
      window.clearTimeout(timer);
    };
  }, []);

  const activeProvider = providers.find((item) => item.id === activeProviderId) || null;

  /* ---------- Provider handlers ---------- */
  const openAddProvider = (presetName?: string) => {
    const preset = presets.find((item) => item.name === presetName) || presets[0];
    setEditingProvider(null);
    setFormName(preset?.name || '');
    setFormKind(preset?.kind || 'openai');
    setFormBaseUrl(preset?.baseUrl || 'https://api.openai.com/v1');
    setFormModel(preset?.model || '');
    setFormApiKey('');
    setFormTranscriptionModel(preset?.transcriptionModel || '');
    setFormTemperature(0.4);
    setShowKey(false);
    setProviderTest(null);
    setProviderModalOpen(true);
  };

  const openEditProvider = (provider: AIProvider) => {
    setEditingProvider(provider);
    setFormName(provider.name);
    setFormKind(provider.kind);
    setFormBaseUrl(provider.baseUrl);
    setFormModel(provider.model);
    setFormApiKey(provider.apiKey);
    setFormTranscriptionModel(provider.transcriptionModel || '');
    setFormTemperature(provider.temperature ?? 0.4);
    setShowKey(false);
    setProviderTest(null);
    setProviderModalOpen(true);
  };

  const applyPreset = (name: string) => {
    if (name === 'custom') return;
    const preset = presets.find((item) => item.name === name);
    if (!preset) return;
    setFormName(preset.name);
    setFormKind(preset.kind);
    setFormBaseUrl(preset.baseUrl);
    setFormModel(preset.model);
    setFormTranscriptionModel(preset.transcriptionModel || '');
    setProviderTest(null);
  };

  const formProviderObject = (): AIProvider => ({
    id: editingProvider?.id || 'test',
    name: formName.trim() || 'Kiểm tra',
    kind: formKind,
    baseUrl: formBaseUrl.trim(),
    apiKey: formApiKey.trim(),
    model: formModel.trim(),
    transcriptionModel: formTranscriptionModel.trim(),
    temperature: formTemperature,
    createdAt: editingProvider?.createdAt || new Date().toISOString(),
  });

  const validateProviderForm = (): string | null => {
    if (!formName.trim()) return 'Hãy nhập tên nhà cung cấp.';
    if (!/^https?:\/\//i.test(formBaseUrl.trim())) return 'Base URL cần bắt đầu bằng http:// hoặc https://.';
    if (!formModel.trim()) return 'Hãy nhập tên mô hình (model).';
    return null;
  };

  const runModalTest = async () => {
    const problem = validateProviderForm();
    if (problem) {
      setProviderTest({ ok: false, message: problem });
      return;
    }
    setProviderTesting(true);
    setProviderTest(null);
    try {
      const reply = await testProvider(formProviderObject());
      setProviderTest({ ok: true, message: `Kết nối thành công. Phản hồi thử: "${reply.slice(0, 80)}"` });
    } catch (error) {
      setProviderTest({ ok: false, message: String((error as Error).message || error) });
    } finally {
      setProviderTesting(false);
    }
  };

  const saveProvider = () => {
    const problem = validateProviderForm();
    if (problem) {
      toast(problem, 'error');
      return;
    }
    const data = formProviderObject();
    if (editingProvider) {
      updateProvider(editingProvider.id, data);
      toast(`Đã cập nhật nhà cung cấp "${data.name}".`, 'success');
    } else {
      const provider: AIProvider = { ...data, id: uid('provider'), createdAt: new Date().toISOString() };
      addProvider(provider);
      toast(`Đã thêm nhà cung cấp "${provider.name}".`, 'success');
    }
    setProviderModalOpen(false);
  };

  const testCardProvider = async (provider: AIProvider) => {
    setCardTestingId(provider.id);
    try {
      const reply = await testProvider(provider);
      setCardTestResults((prev) => ({ ...prev, [provider.id]: { ok: true, message: `Kết nối thành công: ${reply.slice(0, 60)}` } }));
    } catch (error) {
      setCardTestResults((prev) => ({ ...prev, [provider.id]: { ok: false, message: String((error as Error).message || error) } }));
    } finally {
      setCardTestingId(null);
    }
  };

  /* ---------- Greeting handlers ---------- */
  const openAddGreeting = () => {
    setEditingGreeting(null);
    setGreetLabel('');
    setGreetText('');
    setGreetModalOpen(true);
  };

  const openEditGreeting = (greeting: Greeting) => {
    setEditingGreeting(greeting);
    setGreetLabel(greeting.label);
    setGreetText(greeting.text);
    setGreetModalOpen(true);
  };

  const saveGreeting = () => {
    if (!greetLabel.trim() || !greetText.trim()) {
      toast('Hãy nhập đủ tên và nội dung câu chào.', 'error');
      return;
    }
    if (editingGreeting) {
      updateSettings({
        greetings: settings.greetings.map((item) =>
          item.id === editingGreeting.id ? { ...item, label: greetLabel.trim(), text: greetText.trim() } : item
        ),
      });
      toast('Đã cập nhật câu chào.', 'success');
    } else {
      updateSettings({
        greetings: [...settings.greetings, { id: uid('greet'), label: greetLabel.trim(), text: greetText.trim() }],
      });
      toast('Đã thêm câu chào mới.', 'success');
    }
    setGreetModalOpen(false);
  };

  /* ---------- Update handlers ---------- */
  const checkUpdates = async () => {
    if (!window.desktop) {
      toast('Tự động cập nhật chỉ hoạt động trong bản cài đặt .exe.', 'info');
      return;
    }
    setUpdateState({ status: 'checking' });
    const result = await window.desktop.checkForUpdates({ feedUrl: settings.updateFeedUrl });
    if (result.status === 'dev') {
      setUpdateState({ status: 'dev', message: result.message });
      toast(result.message || 'Bản phát triển chưa hỗ trợ tự động cập nhật.', 'info');
    } else if (result.status === 'error') {
      toast(result.message || 'Không kiểm tra được cập nhật.', 'error');
    }
  };

  /* ---------- Data handlers ---------- */
  const exportBackup = async () => {
    try {
      const state = useAppStore.getState();
      const backup = {
        app: 'Exam With Me | Rynrie Studio',
        schema: 1,
        exportedAt: new Date().toISOString(),
        includesApiKeys: backupIncludeKeys,
        data: {
          settings: state.settings,
          profile: state.profile,
          providers: state.providers.map((provider) => ({
            ...provider,
            apiKey: backupIncludeKeys ? provider.apiKey : '',
          })),
          activeProviderId: state.activeProviderId,
          exams: state.exams,
          attempts: state.attempts,
          roadmaps: state.roadmaps,
          mindmaps: state.mindmaps,
          tasks: state.tasks,
          goals: state.goals,
          documents: state.documents,
          notifications: state.notifications,
          chat: state.chat,
        },
      };
      const now = new Date();
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
      const filename = `exam-with-me-backup-${stamp}.json`;
      const res = await saveFile(filename, JSON.stringify(backup, null, 2), {
        encoding: 'utf8',
        mime: 'application/json;charset=utf-8',
      });
      if (res.ok) {
        toast(
          backupIncludeKeys
            ? `Đã xuất bản sao lưu ${filename} (có API key, hãy giữ kín tệp này).`
            : `Đã xuất bản sao lưu ${filename} (không gồm API key).`,
          'success'
        );
      } else {
        toast(`Không xuất được bản sao lưu: ${res.error || 'lỗi không xác định'}`, 'error');
      }
    } catch (error) {
      toast(`Không xuất được bản sao lưu: ${(error as Error).message}`, 'error');
    }
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const data = parsed?.data || parsed;
      if (!data || typeof data !== 'object') throw new Error('Tệp không đúng định dạng sao lưu.');
      const knownKeys = ['settings', 'profile', 'providers', 'exams', 'attempts', 'roadmaps', 'mindmaps', 'tasks', 'goals', 'documents'];
      if (!knownKeys.some((key) => key in data)) throw new Error('Không tìm thấy dữ liệu Exam With Me trong tệp.');
      setPendingImport(data as Partial<AppData>);
    } catch (error) {
      toast(`Không đọc được tệp sao lưu: ${(error as Error).message}`, 'error');
    } finally {
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  const requestNotificationPermission = async () => {
    if (typeof Notification === 'undefined') {
      toast('Trình duyệt này không hỗ trợ thông báo hệ thống.', 'info');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') toast('Đã bật quyền thông báo.', 'success');
      else toast('Bạn chưa cho phép thông báo. Hãy bật lại trong cài đặt trình duyệt/hệ điều hành.', 'info');
    } catch {
      toast('Không xin được quyền thông báo.', 'error');
    }
  };

  const renderUpdateStatus = () => {
    const status = updateState.status;
    if (status === 'checking') {
      return (
        <div className="pill-note">
          <span className="spinner" />
          <span>Đang kiểm tra bản cập nhật...</span>
        </div>
      );
    }
    if (status === 'available' || status === 'downloading') {
      return (
        <div className="pill-note">
          <CloudDownload />
          <span>
            {status === 'available' ? 'Đã tìm thấy bản mới' : 'Đang tải bản mới'} {updateState.version ? `v${updateState.version}` : ''}{' '}
            {typeof updateState.percent === 'number' ? `· ${updateState.percent}%` : '· tự động tải về...'}
          </span>
        </div>
      );
    }
    if (status === 'downloaded') {
      return (
        <div className="pill-note success" style={{ alignItems: 'center' }}>
          <CheckCircle2 />
          <span className="grow">Bản cập nhật v{updateState.version} đã tải xong và sẵn sàng cài đặt.</span>
          <Button size="sm" variant="primary" icon={<RefreshCw />} onClick={() => void window.desktop?.installUpdate()}>
            Khởi động lại & cập nhật
          </Button>
        </div>
      );
    }
    if (status === 'not-available') {
      return (
        <div className="pill-note success">
          <CheckCircle2 />
          <span>Bạn đang dùng phiên bản mới nhất{updateState.version ? ` (v${updateState.version})` : ''}.</span>
        </div>
      );
    }
    if (status === 'error') {
      return (
        <div className="pill-note danger">
          <TriangleAlert />
          <span>Lỗi kiểm tra cập nhật: {updateState.message || 'Không kết nối được máy chủ cập nhật.'}</span>
        </div>
      );
    }
    if (status === 'dev') {
      return (
        <div className="pill-note">
          <Info />
          <span>{updateState.message || 'Tự động cập nhật chỉ hoạt động trong bản cài đặt đã đóng gói (.exe).'}</span>
        </div>
      );
    }
    return (
      <div className="pill-note">
        <Info />
        <span>
          {window.desktop
            ? 'Bấm "Kiểm tra cập nhật" để xem có phiên bản mới. Bản mới sẽ được tải và cài đặt tự động.'
            : 'Tự động cập nhật hoạt động trong bản cài đặt .exe. Bản xem trước trên trình duyệt không có tính năng này.'}
        </span>
      </div>
    );
  };

  return (
    <div>
      <PageHead
        eyebrow="Cá nhân hóa"
        title="Cài đặt"
        description="Mọi thay đổi được lưu tự động trên thiết bị. API key và dữ liệu học tập của bạn không được gửi đi đâu ngoài nhà cung cấp AI bạn chọn."
        actions={<Badge tone="success" icon={<Save />}>Tự động lưu</Badge>}
      />

      <div className="settings-layout">
        <nav className="card settings-nav">
          {SECTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={section === item.id ? 'active' : ''}
              onClick={() => setSection(item.id)}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>

        <div className="stack">
          {/* ---------------- ACCOUNT ---------------- */}
          {section === 'account' && <AccountSettings />}

          {/* ---------------- PROFILE ---------------- */}
          {section === 'profile' && (
            <>
              <section className="card card-pad stack">
                <div>
                  <div className="eyebrow">Hồ sơ</div>
                  <h3 style={{ fontSize: 19, marginTop: 3 }}>Thông tin học viên</h3>
                </div>
                <div className="row wrap" style={{ gap: 16 }}>
                  <span className="avatar" style={{ width: 58, height: 58, borderRadius: 18, fontSize: 20 }}>
                    {settings.displayName
                      .trim()
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((word) => word[0])
                      .join('')
                      .toUpperCase() || 'HV'}
                  </span>
                  <div className="grow" style={{ minWidth: 220 }}>
                    <Field label="Tên hiển thị" hint="Tên này xuất hiện trên trang tổng quan và trong tệp bài làm xuất ra.">
                      <Input
                        value={settings.displayName}
                        onChange={(event) => updateSettings({ displayName: event.target.value })}
                        placeholder="Nhập tên của bạn..."
                      />
                    </Field>
                  </div>
                </div>
                <div className="pill-note">
                  <span>
                    Muốn đổi ảnh đại diện (mẫu có sẵn hoặc ảnh tự tải lên có cắt/xoay/phóng to), ảnh nền, mô tả tối đa 300 kí tự và liên kết? Mở trang Hồ sơ cá nhân.{' '}
                    <button
                      type="button"
                      className="text-accent"
                      style={{ border: 'none', background: 'transparent', fontWeight: 700, cursor: 'pointer', padding: 0, textDecoration: 'underline' }}
                      onClick={() => useAppStore.getState().navigate('profile')}
                    >
                      Mở hồ sơ cá nhân
                    </button>
                  </span>
                </div>
              </section>

              <section className="card card-pad stack">
                <div>
                  <div className="eyebrow">Giao diện</div>
                  <h3 style={{ fontSize: 19, marginTop: 3 }}>Chế độ hiển thị</h3>
                  <p className="small muted" style={{ marginTop: 4 }}>Chọn tông màu phù hợp với không gian học tập của bạn.</p>
                </div>
                <div className="grid grid-auto" style={{ gap: 12 }}>
                  {([
                    { id: 'dark' as const, label: 'Tối huyền bí', desc: 'Dịu mắt, phù hợp học buổi tối', icon: <Moon />, bg: 'linear-gradient(135deg, #10162e, #070b1a)', line: 'linear-gradient(90deg,#7c5cff,#22d3ee)', bar: 'rgba(255,255,255,.14)', border: 'rgba(255,255,255,.12)' },
                    { id: 'light' as const, label: 'Sáng trong trẻo', desc: 'Tươi sáng, phù hợp học ban ngày', icon: <Sun />, bg: 'linear-gradient(135deg, #ffffff, #eef2ff)', line: 'linear-gradient(90deg,#7c5cff,#22d3ee)', bar: 'rgba(20,30,70,.14)', border: 'rgba(20,30,70,.12)' },
                    { id: 'matcha' as const, label: 'Matcha', desc: 'Xanh trà dịu mắt, thư giãn', icon: <Leaf />, bg: 'linear-gradient(135deg, #f4f8ec, #dfeccb)', line: 'linear-gradient(90deg,#4f8a5b,#a7c957)', bar: 'rgba(60,90,50,.18)', border: 'rgba(60,90,50,.16)' },
                    { id: 'mono' as const, label: 'Simple (đen trắng)', desc: 'Tối giản, đen trắng, tập trung', icon: <Contrast />, bg: 'linear-gradient(135deg, #ffffff, #f1f1f1)', line: 'linear-gradient(90deg,#111,#666)', bar: 'rgba(0,0,0,.14)', border: 'rgba(0,0,0,.14)' },
                    { id: 'glass' as const, label: 'Liquid Glass', desc: 'Trong veo, kính lỏng, nhiều ánh sáng', icon: <Sparkles />, bg: 'linear-gradient(135deg, #bfe3ff, #e7d4ff 55%, #ffd9ec)', line: 'linear-gradient(90deg,#38bdf8,#a78bfa)', bar: 'rgba(255,255,255,.55)', border: 'rgba(255,255,255,.6)' },
                  ]).map((theme) => (
                    <button
                      key={theme.id}
                      type="button"
                      className="card card-pad card-hover"
                      onClick={() => updateSettings({ theme: theme.id })}
                      style={{
                        textAlign: 'left',
                        cursor: 'pointer',
                        borderColor: settings.theme === theme.id ? 'var(--accent)' : undefined,
                        boxShadow: settings.theme === theme.id ? '0 0 0 2px color-mix(in srgb, var(--accent) 30%, transparent)' : undefined,
                      }}
                    >
                      <div className="row" style={{ marginBottom: 10 }}>
                        <span className="stat-icon">{theme.icon}</span>
                        <div className="grow">
                          <div className="strong">{theme.label}</div>
                          <div className="tiny muted">{theme.desc}</div>
                        </div>
                        {settings.theme === theme.id && <Badge tone="success" icon={<Check />}>Đang dùng</Badge>}
                      </div>
                      <div style={{ height: 54, borderRadius: 12, background: theme.bg, border: `1px solid ${theme.border}`, padding: 10 }}>
                        <div style={{ width: '55%', height: 7, borderRadius: 99, background: theme.line }} />
                        <div style={{ width: '80%', height: 6, borderRadius: 99, background: theme.bar, marginTop: 8 }} />
                      </div>
                    </button>
                  ))}
                </div>

                <div className="divider" />
                <div className="field">
                  <span className="label">Màu nhấn</span>
                  <div className="row wrap" style={{ gap: 10 }}>
                    {ACCENTS.map((accent) => (
                      <button
                        key={accent.id}
                        type="button"
                        onClick={() => updateSettings({ accent: accent.id })}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 9,
                          padding: '7px 12px 7px 8px',
                          borderRadius: 12,
                          border: `1px solid ${settings.accent === accent.id ? 'var(--accent)' : 'var(--border)'}`,
                          background: settings.accent === accent.id ? 'var(--accent-soft)' : 'var(--surface)',
                          cursor: 'pointer',
                          fontWeight: 600,
                          fontSize: 12.5,
                        }}
                      >
                        <span style={{ width: 24, height: 24, borderRadius: 8, background: accent.gradient, flex: '0 0 auto' }} />
                        {accent.label}
                        {settings.accent === accent.id && <Check size={14} color="var(--accent-2)" />}
                      </button>
                    ))}
                  </div>
                  <span className="hint">Màu nhấn áp dụng cho nút, thanh tiến độ, biểu đồ và điểm nhấn trong toàn ứng dụng.</span>
                </div>
              </section>
            </>
          )}

          {/* ---------------- AI PROVIDERS ---------------- */}
          {section === 'ai' && (
            <>
              <section className="card card-pad stack">
                <div className="between wrap">
                  <div>
                    <div className="eyebrow">Kết nối AI</div>
                    <h3 style={{ fontSize: 19, marginTop: 3 }}>Nhà cung cấp AI & API key</h3>
                    <p className="small muted" style={{ marginTop: 5, maxWidth: 660 }}>
                      Thêm nhiều nhà cung cấp và chọn một nhà cung cấp đang dùng. Hỗ trợ OpenAI, Gemini, Claude, Groq, OpenRouter,
                      DeepSeek, Ollama hoặc bất kỳ dịch vụ tương thích OpenAI.
                    </p>
                  </div>
                  <Button variant="primary" icon={<Plus />} onClick={() => openAddProvider()}>
                    Thêm nhà cung cấp
                  </Button>
                </div>

                <div className="row wrap" style={{ gap: 6 }}>
                  <span className="tiny muted" style={{ marginRight: 2 }}>Thêm nhanh theo mẫu:</span>
                  {presets.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      className="badge badge-slate"
                      style={{ cursor: 'pointer', padding: '5px 10px', fontSize: 11.5 }}
                      onClick={() => openAddProvider(preset.name)}
                    >
                      + {preset.name}
                    </button>
                  ))}
                </div>

                <div className="pill-note">
                  <ShieldCheck />
                  <span>
                    API key chỉ được lưu trên thiết bị của bạn (IndexedDB). Bản .exe gọi trực tiếp tới nhà cung cấp AI.{' '}
                    {window.desktop
                      ? ''
                      : 'Bản web gửi yêu cầu qua Worker proxy của ứng dụng để tránh lỗi CORS; proxy chỉ chuyển tiếp yêu cầu kèm API key của bạn trong phiên đó, không lưu, không ghi log và không lưu dữ liệu người dùng.'}
                  </span>
                </div>
              </section>

              {providers.length === 0 ? (
                <section className="card card-pad stack" style={{ alignItems: 'center', textAlign: 'center', padding: '36px 24px' }}>
                  <span className="empty-icon"><KeyRound /></span>
                  <h3 style={{ fontSize: 18 }}>Chưa có nhà cung cấp AI nào</h3>
                  <p className="small muted" style={{ maxWidth: 520 }}>
                    Thêm API key đầu tiên để mở khóa Gia sư AI, tạo đề từ PDF/DOCX/TXT, chấm bài tự luận và chuyển giọng nói speaking thành chữ.
                  </p>
                  <Button variant="primary" icon={<Plus />} onClick={() => openAddProvider()}>
                    Thêm nhà cung cấp đầu tiên
                  </Button>
                </section>
              ) : (
                <div className="grid grid-2" style={{ alignItems: 'start' }}>
                  {providers.map((provider) => {
                    const isActive = provider.id === activeProviderId;
                    const testResult = cardTestResults[provider.id];
                    return (
                      <article key={provider.id} className={`provider-card ${isActive ? 'active' : ''}`}>
                        <div className="between" style={{ alignItems: 'flex-start' }}>
                          <div className="row" style={{ gap: 11, minWidth: 0 }}>
                            <span className="stat-icon" style={{ width: 42, height: 42, background: isActive ? 'linear-gradient(135deg, var(--accent), var(--accent-2))' : 'var(--accent-soft)', color: isActive ? '#fff' : 'var(--accent-2)' }}>
                              <Sparkles />
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div className="row wrap" style={{ gap: 6 }}>
                                <span className="strong" style={{ fontSize: 15 }}>{provider.name}</span>
                                {isActive && <Badge tone="success" icon={<Check />}>Đang dùng</Badge>}
                              </div>
                              <div className="tiny muted">{KIND_LABEL[provider.kind]} · {provider.model}</div>
                            </div>
                          </div>
                          <div className="row" style={{ gap: 4, flex: '0 0 auto' }}>
                            <IconButton label="Sửa nhà cung cấp" onClick={() => openEditProvider(provider)} style={{ width: 32, height: 32 }}>
                              <Pencil size={15} />
                            </IconButton>
                            <IconButton label="Xóa nhà cung cấp" onClick={() => setDeleteProviderTarget(provider)} style={{ width: 32, height: 32 }}>
                              <Trash2 size={15} />
                            </IconButton>
                          </div>
                        </div>

                        <div className="stack-sm" style={{ gap: 5 }}>
                          <div className="row between"><span className="tiny muted">Base URL</span><span className="tiny mono line-clamp-1" style={{ maxWidth: '72%', textAlign: 'right' }}>{provider.baseUrl}</span></div>
                          <div className="row between"><span className="tiny muted">API key</span><span className="tiny mono">{maskKey(provider.apiKey)}</span></div>
                          <div className="row between"><span className="tiny muted">Chuyển giọng nói</span><span className="tiny">{provider.kind === 'anthropic' ? 'Không hỗ trợ' : provider.kind === 'gemini' ? 'Dùng model chính' : provider.transcriptionModel || 'whisper-1'}</span></div>
                          <div className="row between"><span className="tiny muted">Temperature</span><span className="tiny">{provider.temperature ?? 0.4}</span></div>
                        </div>

                        {testResult && (
                          <div className={`pill-note ${testResult.ok ? 'success' : 'danger'}`} style={{ fontSize: 11.5, padding: '8px 10px' }}>
                            {testResult.ok ? <CheckCircle2 /> : <TriangleAlert />}
                            <span>{testResult.message}</span>
                          </div>
                        )}

                        <div className="row wrap" style={{ marginTop: 'auto', paddingTop: 4 }}>
                          {!isActive && (
                            <Button
                              size="sm"
                              variant="primary"
                              icon={<Check />}
                              onClick={() => {
                                setActiveProvider(provider.id);
                                toast(`Đã chọn "${provider.name}" làm nhà cung cấp AI đang dùng.`, 'success');
                              }}
                            >
                              Dùng nhà cung cấp này
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={cardTestingId === provider.id ? undefined : <RefreshCw />}
                            onClick={() => void testCardProvider(provider)}
                            disabled={cardTestingId === provider.id}
                          >
                            {cardTestingId === provider.id ? (
                              <>
                                <span className="spinner" /> Đang kiểm tra...
                              </>
                            ) : (
                              'Kiểm tra kết nối'
                            )}
                          </Button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* ---------------- GRADING ---------------- */}
          {section === 'grading' && (
            <>
              <section className="card card-pad stack">
                <div>
                  <div className="eyebrow">Thang điểm</div>
                  <h3 style={{ fontSize: 19, marginTop: 3 }}>Điểm mặc định cho câu hỏi mới</h3>
                  <p className="small muted" style={{ marginTop: 4 }}>
                    Khi bạn thêm câu hỏi mới, hệ thống dùng điểm mặc định theo dạng. Bạn vẫn có thể đổi điểm từng câu trong trình tạo đề.
                  </p>
                </div>
                <div className="grid grid-3" style={{ gap: 12 }}>
                  {(Object.keys(QUESTION_TYPE_LABEL) as QuestionType[]).map((type) => (
                    <Field key={type} label={QUESTION_TYPE_LABEL[type]}>
                      <Input
                        type="number"
                        min={0.25}
                        step={0.25}
                        value={settings.grading.defaultPoints[type] ?? 1}
                        onChange={(event) =>
                          updateGrading({
                            defaultPoints: {
                              ...settings.grading.defaultPoints,
                              [type]: Math.max(0.25, Number(event.target.value) || 0.25),
                            },
                          })
                        }
                      />
                    </Field>
                  ))}
                </div>
              </section>

              <section className="card card-pad stack">
                <div>
                  <div className="eyebrow">Quy tắc chấm</div>
                  <h3 style={{ fontSize: 19, marginTop: 3 }}>Trừ điểm & thang quy đổi</h3>
                </div>
                <div className="grid grid-2" style={{ gap: 14 }}>
                  <Field label="Trừ điểm câu sai (%)" hint="0% = không trừ. 25% = trừ 1/4 số điểm của câu đó. Áp dụng cho trắc nghiệm, đúng/sai, trả lời ngắn.">
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      step={5}
                      value={Math.round((settings.grading.negativeMarking || 0) * 100)}
                      onChange={(event) => updateGrading({ negativeMarking: clamp(Number(event.target.value) || 0, 0, 100) / 100 })}
                    />
                  </Field>
                  <Field label="Ngưỡng đạt (%)" hint="Học viên được xem là Đạt khi tổng điểm đạt từ ngưỡng này.">
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={settings.grading.passPercent}
                      onChange={(event) => updateGrading({ passPercent: clamp(Number(event.target.value) || 0, 0, 100) })}
                    />
                  </Field>
                  <Field label="Thang điểm hiển thị" hint="Điểm quy đổi hiển thị trên trang kết quả và file xuất.">
                    <Select
                      value={String(settings.grading.scoreScale)}
                      onChange={(event) => updateGrading({ scoreScale: Number(event.target.value) === 100 ? 100 : 10 })}
                    >
                      <option value="10">Thang 10</option>
                      <option value="100">Thang 100</option>
                    </Select>
                  </Field>
                  <Field label="Tự động tải bài làm khi nộp" hint="Bản .exe tự lưu file .md vào thư mục Downloads ngay khi nộp bài.">
                    <div style={{ paddingTop: 8 }}>
                      <Toggle
                        checked={settings.grading.autoDownloadOnSubmit}
                        onChange={(value) => updateGrading({ autoDownloadOnSubmit: value })}
                        label={settings.grading.autoDownloadOnSubmit ? 'Bật tự động tải bài làm' : 'Tắt tự động tải bài làm'}
                      />
                    </div>
                  </Field>
                </div>
                <div className="pill-note">
                  <Info />
                  <span>
                    <strong>Ví dụ hiện tại:</strong> câu trắc nghiệm 1 điểm — đúng +1 điểm, sai {settings.grading.negativeMarking > 0 ? `-${settings.grading.negativeMarking} điểm` : 'không bị trừ'}. Bài đạt khi tổng điểm từ {settings.grading.passPercent}% trở lên, hiển thị trên thang {settings.grading.scoreScale}.
                  </span>
                </div>
                <div className="pill-note">
                  <Sparkles />
                  <span>Câu tự luận, speaking và coding được chấm bởi AI hoặc bạn tự nhập điểm ở trang kết quả. Điểm các câu này cộng dồn với điểm tự động.</span>
                </div>
              </section>
            </>
          )}

          {/* ---------------- SPEAKING ---------------- */}
          {section === 'speaking' && (
            <>
              <section className="card card-pad stack">
                <div className="between wrap">
                  <div>
                    <div className="eyebrow">Speaking</div>
                    <h3 style={{ fontSize: 19, marginTop: 3 }}>Thư viện câu chào</h3>
                    <p className="small muted" style={{ marginTop: 4 }}>
                      Gợi ý câu mở đầu cho học viên khi luyện nói. Trong trình tạo đề, bạn có thể chọn một câu chào cho từng câu speaking.
                    </p>
                  </div>
                  <Button variant="primary" icon={<Plus />} onClick={openAddGreeting}>
                    Thêm câu chào
                  </Button>
                </div>
                {settings.greetings.length === 0 ? (
                  <div className="pill-note">
                    <Mic />
                    <span>Chưa có câu chào nào. Thêm câu chào để học viên có thêm gợi ý khi bắt đầu bài nói.</span>
                  </div>
                ) : (
                  <div className="stack-sm">
                    {settings.greetings.map((greeting) => (
                      <div key={greeting.id} className="doc-row" style={{ alignItems: 'flex-start' }}>
                        <span className="doc-icon"><Mic /></span>
                        <div className="grow" style={{ minWidth: 0 }}>
                          <div className="row wrap" style={{ gap: 6 }}>
                            <span className="strong">{greeting.label}</span>
                            <Badge tone="cyan">Câu chào</Badge>
                          </div>
                          <p className="small muted" style={{ marginTop: 3, lineHeight: 1.65, whiteSpace: 'pre-wrap' }}>{greeting.text}</p>
                        </div>
                        <div className="row" style={{ gap: 4, flex: '0 0 auto' }}>
                          <IconButton label="Sửa câu chào" onClick={() => openEditGreeting(greeting)} style={{ width: 32, height: 32 }}>
                            <Pencil size={15} />
                          </IconButton>
                          <IconButton
                            label="Xóa câu chào"
                            onClick={() => {
                              updateSettings({ greetings: settings.greetings.filter((item) => item.id !== greeting.id) });
                              toast(`Đã xóa câu chào "${greeting.label}".`, 'success');
                            }}
                            style={{ width: 32, height: 32 }}
                          >
                            <Trash2 size={15} />
                          </IconButton>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="card card-pad stack">
                <div>
                  <div className="eyebrow">Ghi âm & chuyển thành chữ</div>
                  <h3 style={{ fontSize: 19, marginTop: 3 }}>Cách hoạt động của Speaking</h3>
                </div>
                <div className="grid grid-3" style={{ gap: 12 }}>
                  {[
                    { step: '1', title: 'Ghi âm liên tục', desc: 'Học viên bấm bắt đầu và nói. Toàn bộ bài nói được ghi lại, có thể bấm tắt mic để nộp bài.' },
                    { step: '2', title: 'Chuyển giọng nói thành chữ', desc: 'Hệ thống dùng nhà cung cấp AI đang chọn để chép lời (Whisper, Groq, Gemini...). Nếu chưa có AI, bản chép trực tiếp hoặc nhập tay vẫn dùng được.' },
                    { step: '3', title: 'Tự động tải bản chép lời', desc: 'Sau khi dừng ghi, file .md chứa chủ đề, câu chào, bản chép lời và follow-up được tự động tải về máy.' },
                  ].map((item) => (
                    <div key={item.step} className="card card-pad" style={{ boxShadow: 'none', background: 'var(--surface)' }}>
                      <span className="builder-qnum" style={{ width: 30, height: 30, display: 'grid', placeItems: 'center', borderRadius: 10, background: 'var(--accent-soft)', color: 'var(--accent-2)', fontWeight: 700, marginBottom: 8 }}>
                        {item.step}
                      </span>
                      <div className="strong">{item.title}</div>
                      <div className="small muted" style={{ marginTop: 4, lineHeight: 1.65 }}>{item.desc}</div>
                    </div>
                  ))}
                </div>
                <div className="pill-note">
                  {activeProvider ? (
                    activeProvider.kind === 'anthropic' ? (
                      <>
                        <TriangleAlert />
                        <span>
                          Nhà cung cấp đang dùng là <strong>{activeProvider.name}</strong> (Anthropic) chưa hỗ trợ chuyển giọng nói thành chữ.
                          Speaking vẫn ghi âm và dùng bản chép trực tiếp nếu có; để chép lời bằng AI, hãy thêm OpenAI, Groq hoặc Gemini.
                        </span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 />
                        <span>
                          Nhà cung cấp đang dùng: <strong>{activeProvider.name}</strong>
                          {activeProvider.kind === 'gemini'
                            ? ` — dùng model ${activeProvider.model} để chép lời.`
                            : ` — dùng model chép lời ${activeProvider.transcriptionModel || 'whisper-1'}.`}
                        </span>
                      </>
                    )
                  ) : (
                    <>
                      <TriangleAlert />
                      <span>Chưa có nhà cung cấp AI. Hãy thêm ít nhất một nhà cung cấp hỗ trợ chép lời (OpenAI, Groq hoặc Gemini) để tự động chuyển giọng nói thành chữ.</span>
                    </>
                  )}
                </div>
                {!activeProvider || activeProvider.kind === 'anthropic' ? (
                  <div>
                    <Button variant="secondary" icon={<KeyRound />} onClick={() => setSection('ai')}>
                      Quản lý nhà cung cấp AI
                    </Button>
                  </div>
                ) : null}
              </section>
            </>
          )}

          {/* ---------------- SYSTEM ---------------- */}
          {section === 'system' && (
            <>
              <section className="card card-pad stack">
                <div>
                  <div className="eyebrow">Nhắc nhở</div>
                  <h3 style={{ fontSize: 19, marginTop: 3 }}>Thông báo</h3>
                  <p className="small muted" style={{ marginTop: 4 }}>
                    Nhận nhắc nhở khi nhiệm vụ, mục tiêu hoặc đề thi còn dưới 24 giờ là đến hạn, khi nộp bài và khi có bản cập nhật mới.
                  </p>
                </div>
                <div className="between wrap" style={{ gap: 12 }}>
                  <Toggle
                    checked={settings.notificationsEnabled}
                    onChange={(value) => updateSettings({ notificationsEnabled: value })}
                    label={settings.notificationsEnabled ? 'Đang bật thông báo' : 'Đang tắt thông báo'}
                  />
                  <div className="row wrap">
                    {!window.desktop && (
                      <Button variant="secondary" icon={<Bell />} onClick={() => void requestNotificationPermission()}>
                        {permission === 'granted' ? 'Đã có quyền thông báo' : 'Xin quyền thông báo'}
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      icon={<Bell />}
                      onClick={() =>
                        pushNotification({
                          title: 'Thông báo thử',
                          body: 'Thông báo của Exam With Me đang hoạt động tốt. Chúc bạn học hiệu quả!',
                          kind: 'info',
                        })
                      }
                    >
                      Gửi thông báo thử
                    </Button>
                  </div>
                </div>
                {!window.desktop && permission !== 'granted' && (
                  <div className="pill-note">
                    <Info />
                    <span>Trên trình duyệt, bạn cần bấm "Xin quyền thông báo" và cho phép thì hệ điều hành mới hiển thị thông báo. Trong ứng dụng .exe, thông báo hệ thống đã sẵn sàng.</span>
                  </div>
                )}
              </section>

              <section className="card card-pad stack">
                <div>
                  <div className="eyebrow">Tự động cập nhật</div>
                  <h3 style={{ fontSize: 19, marginTop: 3 }}>Phiên bản & cập nhật</h3>
                  <p className="small muted" style={{ marginTop: 4 }}>
                    Ứng dụng tự kiểm tra bản mới khi khởi động, tải về nền và cài đặt khi bạn khởi động lại.
                  </p>
                </div>
                <div className="grid grid-3" style={{ gap: 12 }}>
                  <div className="answer-line">
                    <div className="tiny muted">Phiên bản hiện tại</div>
                    <div className="strong">v{appInfo?.version || '1.0.0'}</div>
                  </div>
                  <div className="answer-line">
                    <div className="tiny muted">Nền tảng</div>
                    <div className="strong">{appInfo ? (appInfo.platform === 'win32' ? 'Windows' : appInfo.platform === 'darwin' ? 'macOS' : 'Linux') : 'Trình duyệt'}</div>
                  </div>
                  <div className="answer-line">
                    <div className="tiny muted">Chế độ chạy</div>
                    <div className="strong">{appInfo ? (appInfo.isPackaged ? 'Bản cài đặt' : 'Bản phát triển') : 'Bản xem trước'}</div>
                  </div>
                </div>

                {latestRelease && (
                  <div className="answer-line" style={{ border: '1px solid var(--border, rgba(255,255,255,.1))' }}>
                    <div className="between wrap" style={{ gap: 8 }}>
                      <div>
                        <div className="tiny muted">Bản phát hành mới nhất từ đội ngũ</div>
                        <div className="strong">v{latestRelease.version} — {latestRelease.title}</div>
                      </div>
                      {latestRelease.downloadUrl && (
                        <a className="admin-link" href={latestRelease.downloadUrl} target="_blank" rel="noreferrer" style={{ marginTop: 0, textDecoration: 'underline' }}>
                          Mở liên kết tải
                        </a>
                      )}
                    </div>
                    {latestRelease.notes && (
                      <p className="small muted" style={{ marginTop: 6, whiteSpace: 'pre-line', lineHeight: 1.6 }}>{latestRelease.notes}</p>
                    )}
                  </div>
                )}

                <Toggle
                  checked={settings.autoCheckUpdates}
                  onChange={(value) => updateSettings({ autoCheckUpdates: value })}
                  label={settings.autoCheckUpdates ? 'Tự kiểm tra cập nhật khi khởi động' : 'Không tự kiểm tra cập nhật'}
                />

                <Field
                  label="URL máy chủ cập nhật (tùy chọn)"
                  hint="Để trống để dùng GitHub Releases mặc định (rynriestudiovn/Exam-With-Me). Nếu báo lỗi 404, hãy tạo Release từ tab Actions của kho GitHub, hoặc nhập URL thư mục chứa tệp latest.yml của máy chủ riêng."
                >
                  <Input
                    placeholder="https://releases.example.com/exam-with-me/"
                    value={settings.updateFeedUrl}
                    onChange={(event) => updateSettings({ updateFeedUrl: event.target.value })}
                  />
                </Field>

                {renderUpdateStatus()}

                <div className="row wrap">
                  <Button variant="primary" icon={<RefreshCw />} onClick={() => void checkUpdates()} disabled={updateState.status === 'checking'}>
                    {updateState.status === 'checking' ? 'Đang kiểm tra...' : 'Kiểm tra cập nhật ngay'}
                  </Button>
                  {updateState.status === 'downloaded' && (
                    <Button variant="success" icon={<CloudDownload />} onClick={() => void window.desktop?.installUpdate()}>
                      Khởi động lại & cài đặt
                    </Button>
                  )}
                </div>

                <div className="pill-note">
                  <Info />
                  <span>
                    <strong>Dành cho nhà phát hành:</strong> kho GitHub chính thức là <span className="kbd">rynriestudiovn/Exam-With-Me</span>. Tăng số <span className="kbd">version</span> trong package.json, đẩy mã lên nhánh <span className="kbd">main</span>, rồi vào tab <strong>Actions</strong> của kho và bấm <strong>Run workflow</strong> ở mục "Release Windows app". Workflow tự build bộ cài và tạo GitHub Release kèm <span className="kbd">latest.yml</span> và tệp <span className="kbd">.blockmap</span>. Ứng dụng đã cài sẽ tự phát hiện, tải và cài bản mới. Lỗi 404 nghĩa là kho chưa có Release công khai nào.
                  </span>
                </div>
              </section>
            </>
          )}

          {/* ---------------- DATA ---------------- */}
          {section === 'data' && (
            <>
              <section className="card card-pad stack">
                <div>
                  <div className="eyebrow">Sao lưu</div>
                  <h3 style={{ fontSize: 19, marginTop: 3 }}>Xuất & nhập dữ liệu</h3>
                  <p className="small muted" style={{ marginTop: 4 }}>
                    Sao lưu toàn bộ đề thi, bài làm, lộ trình, mindmap, nhiệm vụ, mục tiêu, tài liệu và cài đặt thành một tệp JSON để chuyển máy hoặc khôi phục khi cần.
                  </p>
                </div>
                <div className="grid grid-4" style={{ gap: 12 }}>
                  <div className="answer-line"><div className="tiny muted">Đề thi</div><div className="strong">{examsCount}</div></div>
                  <div className="answer-line"><div className="tiny muted">Bài làm</div><div className="strong">{attemptsCount}</div></div>
                  <div className="answer-line"><div className="tiny muted">Tài liệu</div><div className="strong">{documentsCount}</div></div>
                  <div className="answer-line"><div className="tiny muted">Nhà cung cấp AI</div><div className="strong">{providers.length}</div></div>
                </div>

                <div className="card card-pad" style={{ boxShadow: 'none', background: 'var(--surface)' }}>
                  <Toggle
                    checked={backupIncludeKeys}
                    onChange={setBackupIncludeKeys}
                    label={backupIncludeKeys ? 'Bản sao lưu có bao gồm API key' : 'Không bao gồm API key (an toàn hơn)'}
                  />
                  <p className="hint" style={{ marginTop: 8 }}>
                    {backupIncludeKeys
                      ? 'Cảnh báo: tệp sao lưu sẽ chứa API key ở dạng văn bản. Hãy cất giữ tệp cẩn thận và không gửi cho người khác.'
                      : 'API key sẽ được để trống trong bản sao lưu. Sau khi khôi phục, bạn cần nhập lại API key cho từng nhà cung cấp.'}
                  </p>
                </div>
                <div className="row wrap">
                  <Button variant="primary" icon={<Download />} onClick={() => void exportBackup()}>
                    Xuất bản sao lưu (.json)
                  </Button>
                  <Button variant="secondary" icon={<Upload />} onClick={() => importInputRef.current?.click()}>
                    Nhập từ tệp sao lưu
                  </Button>
                  <input
                    ref={importInputRef}
                    type="file"
                    accept=".json,application/json"
                    hidden
                    onChange={(event) => void handleImportFile(event.target.files?.[0])}
                  />
                </div>
                <div className="pill-note">
                  <FileJson />
                  <span>Bản sao lưu có thể khá lớn nếu bạn có nhiều ảnh, audio hoặc video trong tài liệu và bài làm. Hãy đợi thông báo "Đã xuất" trước khi đóng ứng dụng.</span>
                </div>
              </section>

              <section className="card card-pad stack" style={{ borderColor: 'rgba(251,113,133,.28)' }}>
                <div>
                  <div className="eyebrow" style={{ color: 'var(--danger)' }}>Vùng nguy hiểm</div>
                  <h3 style={{ fontSize: 19, marginTop: 3 }}>Xóa toàn bộ dữ liệu</h3>
                  <p className="small muted" style={{ marginTop: 4 }}>
                    Xóa vĩnh viễn toàn bộ đề thi, bài làm, lộ trình, mindmap, nhiệm vụ, mục tiêu, tài liệu, lịch sử trò chuyện, API key và cài đặt trên thiết bị này. Không thể hoàn tác.
                  </p>
                </div>
                <div>
                  <Button variant="danger" icon={<Trash2 />} onClick={() => setResetOpen(true)}>
                    Xóa toàn bộ dữ liệu
                  </Button>
                </div>
              </section>
            </>
          )}

          {/* ---------------- VOCABULARY & VOICE ---------------- */}
          {section === 'vocab' && (
            <>
              <section className="card card-pad stack">
                <div>
                  <div className="eyebrow">Từ vựng</div>
                  <h3 style={{ fontSize: 19, marginTop: 3 }}>Tra cứu &amp; hiển thị từ vựng</h3>
                  <p className="small muted" style={{ marginTop: 4 }}>
                    Tùy chỉnh thẻ từ vựng khi tra từ: trình độ tiếng Anh, phiên âm IPA, tự phát âm và gạch chân từ đã lưu khi luyện tập. Trong phòng thi, tính năng gạch chân luôn bị tắt.
                  </p>
                </div>
                <div className="stack-sm">
                  <Toggle
                    checked={settings.vocab.showLevel}
                    onChange={(showLevel) => updateSettings({ vocab: { ...settings.vocab, showLevel } })}
                    label={settings.vocab.showLevel ? 'Hiển thị trình độ tiếng Anh của từ (A1–C2)' : 'Ẩn trình độ tiếng Anh của từ'}
                  />
                  <Toggle
                    checked={settings.vocab.showIpa}
                    onChange={(showIpa) => updateSettings({ vocab: { ...settings.vocab, showIpa } })}
                    label={settings.vocab.showIpa ? 'Hiển thị phiên âm IPA' : 'Ẩn phiên âm IPA'}
                  />
                  <Toggle
                    checked={settings.vocab.autoSpeak}
                    onChange={(autoSpeak) => updateSettings({ vocab: { ...settings.vocab, autoSpeak } })}
                    label={settings.vocab.autoSpeak ? 'Tự phát âm khi tra từ và bấm từ gạch chân' : 'Không tự phát âm'}
                  />
                  <Toggle
                    checked={settings.vocab.underlineWords}
                    onChange={(underlineWords) => updateSettings({ vocab: { ...settings.vocab, underlineWords } })}
                    label={settings.vocab.underlineWords ? 'Gạch chân từ mới / đang học khi luyện tập' : 'Tắt gạch chân từ khi luyện tập'}
                  />
                  <Toggle
                    checked={settings.vocab.webTools}
                    onChange={(webTools) => updateSettings({ vocab: { ...settings.vocab, webTools } })}
                    label={settings.vocab.webTools ? 'Bật liên kết tra cứu web nhanh (Google / YouTube)' : 'Tắt liên kết tra cứu web nhanh (Google / YouTube)'}
                  />
                </div>
              </section>

              <section className="card card-pad stack">
                <div>
                  <div className="eyebrow">Giọng đọc &amp; tốc độ</div>
                  <h3 style={{ fontSize: 19, marginTop: 3 }}>Phát âm từ, cụm từ và câu ví dụ</h3>
                  <p className="small muted" style={{ marginTop: 4 }}>Giọng đọc lấy từ hệ thống/trình duyệt. Tốc độ chậm giúp nghe rõ âm cuối.</p>
                </div>
                <div className="grid grid-2" style={{ gap: 14 }}>
                  <Field label="Giọng phát âm tiếng Anh" hint="Để mặc định nếu không rõ. Một số giọng chỉ có sau khi trình duyệt/hệ điều hành tải xong.">
                    <Select
                      value={settings.vocab.voice}
                      onChange={(event) => updateSettings({ vocab: { ...settings.vocab, voice: event.target.value } })}
                    >
                      <option value="">Mặc định (English)</option>
                      {voices.map((voice) => (
                        <option key={`${voice.name}-${voice.lang}`} value={voice.name}>
                          {voice.name} ({voice.lang}){voice.default ? ' · mặc định' : ''}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label={`Tốc độ đọc: ${settings.vocab.rate.toFixed(2)}x`} hint="0.6x = chậm, 1.0x = bình thường, 1.4x = nhanh.">
                    <input
                      type="range"
                      min={0.6}
                      max={1.4}
                      step={0.05}
                      value={settings.vocab.rate}
                      onChange={(event) => updateSettings({ vocab: { ...settings.vocab, rate: Number(event.target.value) || 1 } })}
                      style={{ width: '100%', accentColor: 'var(--accent)', marginTop: 12, cursor: 'pointer' }}
                    />
                  </Field>
                </div>
                <div className="row wrap" style={{ gap: 8 }}>
                  <Button variant="secondary" icon={<Volume2 />} onClick={() => speakText('Hello, this is your selected pronunciation voice. Happy means hanh phuc.', settings.vocab)}>
                    Nghe thử giọng
                  </Button>
                  {voices.length === 0 && <span className="tiny muted">Chưa tải được danh sách giọng. Trình duyệt sẽ dùng giọng mặc định.</span>}
                </div>
              </section>

              <section className="card card-pad stack">
                <div className="row wrap between">
                  <div className="row" style={{ gap: 8 }}>
                    <Globe2 size={16} />
                    <div className="strong">Công cụ web trong ứng dụng</div>
                  </div>
                  <Button variant="secondary" icon={<BookOpenCheck />} onClick={() => navigate('study')}>
                    Mở phòng học tập
                  </Button>
                </div>
                <div className="hint">
                  YouTube và Web đã được chuyển sang Phòng học tập → Trình duyệt để hoạt động ổn định trên cả web và bản .exe (không còn lỗi 404 hay kẹt CAPTCHA Google). Các lối tắt tra cứu nhanh trong thẻ từ vựng và bài nghe vẫn dùng công tắc này.
                </div>
              </section>
              <AiNote />
            </>
          )}
        </div>
      </div>

      {/* ---------------- PROVIDER MODAL ---------------- */}
      <Modal
        open={providerModalOpen}
        onClose={() => setProviderModalOpen(false)}
        title={editingProvider ? 'Sửa nhà cung cấp AI' : 'Thêm nhà cung cấp AI'}
        subtitle="Chọn mẫu có sẵn hoặc tự nhập thông tin dịch vụ của bạn. API key chỉ lưu trên thiết bị."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setProviderModalOpen(false)}>Hủy</Button>
            <Button
              variant="secondary"
              icon={providerTesting ? undefined : <RefreshCw />}
              onClick={() => void runModalTest()}
              disabled={providerTesting}
            >
              {providerTesting ? (
                <>
                  <span className="spinner" /> Đang kiểm tra...
                </>
              ) : (
                'Kiểm tra kết nối'
              )}
            </Button>
            <Button variant="primary" icon={<Check />} onClick={saveProvider}>
              {editingProvider ? 'Lưu thay đổi' : 'Thêm nhà cung cấp'}
            </Button>
          </>
        }
      >
        <div className="stack">
          {providerTest && (
            <div className={`pill-note ${providerTest.ok ? 'success' : 'danger'}`}>
              {providerTest.ok ? <CheckCircle2 /> : <TriangleAlert />}
              <span>{providerTest.message}</span>
            </div>
          )}

          <Field label="Mẫu nhà cung cấp" hint="Chọn để điền sẵn thông tin. Chọn 'Tùy chỉnh' nếu bạn muốn tự nhập hoàn toàn.">
            <Select
              value={presets.some((preset) => preset.name === formName) ? formName : 'custom'}
              onChange={(event) => applyPreset(event.target.value)}
            >
              <option value="custom">Tùy chỉnh</option>
              {presets.map((preset) => (
                <option key={preset.name} value={preset.name}>
                  {preset.name} — {preset.kind === 'openai' ? 'OpenAI-compatible' : preset.kind === 'gemini' ? 'Gemini' : 'Claude'}
                </option>
              ))}
            </Select>
          </Field>

          <div className="grid grid-2" style={{ gap: 14 }}>
            <Field label="Tên nhà cung cấp" required>
              <Input
                placeholder="Ví dụ: OpenAI công ty, DeepSeek cá nhân..."
                value={formName}
                onChange={(event) => {
                  setFormName(event.target.value);
                  setProviderTest(null);
                }}
                autoFocus
              />
            </Field>
            <Field label="Loại API" hint="Chọn Gemini hoặc Anthropic nếu dùng đúng dịch vụ đó. Các dịch vụ còn lại chọn OpenAI-compatible.">
              <Select value={formKind} onChange={(event) => { setFormKind(event.target.value as AIProviderKind); setProviderTest(null); }}>
                <option value="openai">OpenAI-compatible (OpenAI, Groq, OpenRouter, DeepSeek, Ollama...)</option>
                <option value="gemini">Google Gemini</option>
                <option value="anthropic">Anthropic Claude</option>
              </Select>
            </Field>
          </div>

          <Field label="Base URL" required hint="OpenAI: https://api.openai.com/v1 · Gemini: https://generativelanguage.googleapis.com/v1beta · Anthropic: https://api.anthropic.com/v1">
            <Input
              placeholder="https://api.openai.com/v1"
              value={formBaseUrl}
              onChange={(event) => { setFormBaseUrl(event.target.value); setProviderTest(null); }}
            />
          </Field>

          <div className="grid grid-2" style={{ gap: 14 }}>
            <Field label="Tên mô hình (model)" required hint="Ví dụ: gpt-4o-mini, gemini-2.0-flash, claude-3-5-sonnet-latest, llama-3.3-70b-versatile.">
              <Input
                placeholder="Nhập tên model..."
                value={formModel}
                onChange={(event) => { setFormModel(event.target.value); setProviderTest(null); }}
              />
            </Field>
            <Field label="API key" hint="Ollama local có thể để trống hoặc nhập 'ollama'.">
              <div style={{ position: 'relative' }}>
                <Input
                  type={showKey ? 'text' : 'password'}
                  placeholder="sk-..."
                  value={formApiKey}
                  onChange={(event) => { setFormApiKey(event.target.value); setProviderTest(null); }}
                  style={{ paddingRight: 44 }}
                  autoComplete="off"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((value) => !value)}
                  style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', color: 'var(--muted)', display: 'grid', placeItems: 'center', cursor: 'pointer', padding: 4 }}
                  aria-label={showKey ? 'Ẩn API key' : 'Hiện API key'}
                >
                  {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </Field>
          </div>

          <div className="grid grid-2" style={{ gap: 14 }}>
            <Field label="Model chuyển giọng nói thành chữ" hint="Dùng cho Speaking. OpenAI: whisper-1 · Groq: whisper-large-v3. Gemini dùng model chính. Để trống nếu không dùng.">
              <Input
                placeholder="whisper-1"
                value={formTranscriptionModel}
                onChange={(event) => setFormTranscriptionModel(event.target.value)}
              />
            </Field>
            <Field label={`Temperature: ${formTemperature}`} hint="Thấp = ổn định, chính xác. Cao = sáng tạo hơn. Khuyên dùng 0.2–0.7.">
              <input
                type="range"
                min={0}
                max={1}
                step={0.1}
                value={formTemperature}
                onChange={(event) => setFormTemperature(Number(event.target.value))}
                style={{ width: '100%', accentColor: 'var(--accent)', marginTop: 12, cursor: 'pointer' }}
              />
            </Field>
          </div>

          <div className="pill-note">
            <ShieldCheck />
            <span>Nhấn "Kiểm tra kết nối" để gửi một câu hỏi ngắn tới nhà cung cấp. Nếu thành công, bạn có thể lưu lại. Lỗi 401 thường do API key sai; lỗi 404 thường do Base URL hoặc model sai.</span>
          </div>
        </div>
      </Modal>

      {/* ---------------- GREETING MODAL ---------------- */}
      <Modal
        open={greetModalOpen}
        onClose={() => setGreetModalOpen(false)}
        title={editingGreeting ? 'Sửa câu chào' : 'Thêm câu chào speaking'}
        subtitle="Câu chào sẽ hiển thị gợi ý cho học viên khi bắt đầu câu speaking có chọn câu chào này."
        footer={
          <>
            <Button variant="ghost" onClick={() => setGreetModalOpen(false)}>Hủy</Button>
            <Button variant="primary" icon={<Save />} onClick={saveGreeting}>
              {editingGreeting ? 'Lưu thay đổi' : 'Thêm câu chào'}
            </Button>
          </>
        }
      >
        <div className="stack">
          <Field label="Tên câu chào" required>
            <Input placeholder="Ví dụ: Chào thân thiện, Mở đầu IELTS..." value={greetLabel} onChange={(event) => setGreetLabel(event.target.value)} autoFocus />
          </Field>
          <Field label="Nội dung câu chào" required hint="Có thể dùng tiếng Anh hoặc tiếng Việt tùy chủ đề speaking.">
            <Textarea
              rows={5}
              placeholder="Good morning! My name is ... Today I would like to talk about ..."
              value={greetText}
              onChange={(event) => setGreetText(event.target.value)}
            />
          </Field>
        </div>
      </Modal>

      {/* ---------------- CONFIRM DIALOGS ---------------- */}
      <ConfirmDialog
        open={Boolean(deleteProviderTarget)}
        title="Xóa nhà cung cấp AI?"
        message={
          <>
            Nhà cung cấp <strong>{deleteProviderTarget?.name}</strong> và API key đã lưu sẽ bị xóa khỏi thiết bị.
            {deleteProviderTarget?.id === activeProviderId && <> Đây đang là nhà cung cấp được chọn, hệ thống sẽ tự chuyển sang nhà cung cấp khác nếu có.</>}
          </>
        }
        confirmLabel="Xóa nhà cung cấp"
        tone="danger"
        onCancel={() => setDeleteProviderTarget(null)}
        onConfirm={() => {
          if (deleteProviderTarget) {
            removeProvider(deleteProviderTarget.id);
            toast(`Đã xóa nhà cung cấp "${deleteProviderTarget.name}".`, 'success');
          }
          setDeleteProviderTarget(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingImport)}
        title="Nhập dữ liệu sao lưu?"
        message="Dữ liệu hiện tại (đề thi, bài làm, lộ trình, mindmap, nhiệm vụ, mục tiêu, tài liệu, cài đặt) sẽ được thay thế bằng dữ liệu trong tệp sao lưu. API key không có trong tệp sẽ bị xóa khỏi danh sách nhà cung cấp."
        confirmLabel="Nhập và thay thế"
        cancelLabel="Hủy"
        tone="danger"
        onCancel={() => setPendingImport(null)}
        onConfirm={() => {
          if (pendingImport) {
            importData(pendingImport);
            toast('Đã nhập dữ liệu từ tệp sao lưu.', 'success');
          }
          setPendingImport(null);
        }}
      />

      <ConfirmDialog
        open={resetOpen}
        title="Xóa toàn bộ dữ liệu?"
        message="Toàn bộ đề thi, bài làm, lộ trình, mindmap, nhiệm vụ, mục tiêu, tài liệu, hội thoại AI, API key và cài đặt sẽ bị xóa vĩnh viễn khỏi thiết bị này. Hành động này không thể hoàn tác."
        confirmLabel="Xóa tất cả"
        tone="danger"
        onCancel={() => setResetOpen(false)}
        onConfirm={() => {
          resetData();
          setResetOpen(false);
          toast('Đã xóa toàn bộ dữ liệu trên thiết bị.', 'success');
          navigate('dashboard');
        }}
      />
    </div>
  );
}
