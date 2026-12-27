import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpenCheck,
  Bug,
  CheckCheck,
  CheckCircle2,
  CheckSquare,
  CloudDownload,
  DownloadCloud,
  Dumbbell,
  FileText,
  FolderOpen,
  Globe2,
  History as HistoryIcon,
  Info,
  LayoutDashboard,
  Map as MapIcon,
  Megaphone,
  Menu,
  Moon,
  Network,
  Plus,
  Search,
  Settings as SettingsIcon,
  Sparkles,
  Sun,
  Target,
  Trash2,
  TriangleAlert,
  UserRound,
  X,
} from 'lucide-react';
import type { PageName } from './types';
import type { UpdateStatusPayload } from './types/global';
import { useAppStore } from './store';
import { createEmptyExam, formatDateTime } from './lib/utils';
import { Button, IconButton, LogoMark, Modal, ToastHost, useClickOutside } from './components/ui';
import { VocabPanel } from './components/Vocab';
import { Dashboard } from './pages/Dashboard';
import { Exams } from './pages/Exams';
import { ExamBuilder } from './pages/ExamBuilder';
import { ExamRunner } from './pages/ExamRunner';
import { Result } from './pages/Result';
import { History } from './pages/History';
import { Roadmaps } from './pages/Roadmaps';
import { Mindmaps } from './pages/Mindmaps';
import { Tasks } from './pages/Tasks';
import { Goals } from './pages/Goals';
import { Documents } from './pages/Documents';
import { Assistant } from './pages/Assistant';
import { Settings } from './pages/Settings';
import { Community } from './pages/Community';
import { Practice } from './pages/Practice';
import { Profile } from './pages/Profile';
import { Announcements } from './pages/Announcements';
import { TeamDashboard } from './pages/TeamDashboard';
import { Study } from './pages/Study';
import { ProfileAvatar } from './components/AvatarPicker';
import { WelcomeGate } from './components/WelcomeGate';
import { BugReportModal } from './components/BugReportModal';
import { listAnnouncements } from './lib/announcements';
import { ensureLegacySession, loadAccounts, useAuthAccount } from './lib/accounts';
import { syncApp, trackActivity } from './lib/appPublic';

const PAGE_META: Record<PageName, { title: string; subtitle: string }> = {
  dashboard: { title: 'Tổng quan', subtitle: 'Không gian học tập của bạn' },
  exams: { title: 'Đề thi', subtitle: 'Tạo, quản lý và bắt đầu luyện thi' },
  community: { title: 'Kho đề cộng đồng', subtitle: 'Chia sẻ đề thi, xem trước, làm bài và leo bảng xếp hạng' },
  practice: { title: 'Luyện tập', subtitle: 'Box môn học đầy đủ, Speaking, Reading, Listening, từ vựng và prompt AI' },
  study: { title: 'Phòng học tập', subtitle: 'Trình duyệt YouTube/Web và Kho tài liệu: SGK AI, sách giáo khoa, tài liệu, sách truyện' },
  announcements: { title: 'Bảng tin', subtitle: 'Thông báo cập nhật, giải đấu và gỡ lỗi từ Rynrie Studio | VN' },
  profile: { title: 'Hồ sơ', subtitle: 'Ảnh đại diện, ảnh nền, tên, mô tả và liên kết của bạn' },
  'exam-builder': { title: 'Trình tạo đề', subtitle: 'Thiết kế đề thi theo ý bạn' },
  'exam-runner': { title: 'Làm bài', subtitle: 'Tập trung và hoàn thành bài thi' },
  result: { title: 'Kết quả bài làm', subtitle: 'Xem điểm, nhận xét và xuất bài làm' },
  history: { title: 'Lịch sử làm bài', subtitle: 'Theo dõi tiến bộ qua từng lần thi' },
  roadmaps: { title: 'Lộ trình học tập', subtitle: 'Chia mục tiêu lớn thành từng bước nhỏ' },
  mindmaps: { title: 'Mindmap', subtitle: 'Hệ thống hóa kiến thức bằng sơ đồ tư duy' },
  tasks: { title: 'Nhiệm vụ', subtitle: 'Quản lý việc cần làm và hạn hoàn thành' },
  goals: { title: 'Mục tiêu', subtitle: 'Đặt mục tiêu và theo dõi tiến độ' },
  documents: { title: 'Tài liệu', subtitle: 'Lưu trữ và khai thác tài liệu học tập' },
  assistant: { title: 'Gia sư AI', subtitle: 'Hỏi đáp, giải thích và luyện tập cùng AI' },
  settings: { title: 'Cài đặt', subtitle: 'AI, chấm điểm, thông báo và cập nhật' },
};

const NAV_GROUPS: Array<{
  label: string;
  items: Array<{ id: PageName; label: string; icon: React.ReactNode }>;
}> = [
  {
    label: 'Không gian',
    items: [{ id: 'dashboard', label: 'Tổng quan', icon: <LayoutDashboard /> }],
  },
  {
    label: 'Luyện thi',
    items: [
      { id: 'exams', label: 'Đề thi', icon: <FileText /> },
      { id: 'practice', label: 'Luyện tập', icon: <Dumbbell /> },
      { id: 'community', label: 'Kho đề cộng đồng', icon: <Globe2 /> },
      { id: 'announcements', label: 'Bảng tin', icon: <Megaphone /> },
      { id: 'history', label: 'Lịch sử làm bài', icon: <HistoryIcon /> },
      { id: 'documents', label: 'Tài liệu', icon: <FolderOpen /> },
    ],
  },
  {
    label: 'Học tập',
    items: [
      { id: 'study', label: 'Phòng học tập', icon: <BookOpenCheck /> },
      { id: 'roadmaps', label: 'Lộ trình', icon: <MapIcon /> },
      { id: 'mindmaps', label: 'Mindmap', icon: <Network /> },
      { id: 'tasks', label: 'Nhiệm vụ', icon: <CheckSquare /> },
      { id: 'goals', label: 'Mục tiêu', icon: <Target /> },
    ],
  },
  {
    label: 'Trợ lý',
    items: [{ id: 'assistant', label: 'Gia sư AI', icon: <Sparkles /> }],
  },
  {
    label: 'Hệ thống',
    items: [
      { id: 'profile', label: 'Hồ sơ cá nhân', icon: <UserRound /> },
      { id: 'settings', label: 'Cài đặt', icon: <SettingsIcon /> },
    ],
  },
];

export default function App() {
  const hydrated = useAppStore((state) => state.hydrated);
  const account = useAuthAccount();
  const onboardingDone = useAppStore((state) => state.onboardingDone);
  const page = useAppStore((state) => state.page);
  const settings = useAppStore((state) => state.settings);
  const profile = useAppStore((state) => state.profile);
  const sidebarOpen = useAppStore((state) => state.sidebarOpen);
  const updateState = useAppStore((state) => state.updateState);
  const navigate = useAppStore((state) => state.navigate);
  const setSidebarOpen = useAppStore((state) => state.setSidebarOpen);
  const updateSettings = useAppStore((state) => state.updateSettings);
  const setUpdateState = useAppStore((state) => state.setUpdateState);
  const saveExam = useAppStore((state) => state.saveExam);
  const examsCount = useAppStore((state) => state.exams.length);
  const pendingTasks = useAppStore((state) => state.tasks.filter((task) => !task.done).length);
  const notifications = useAppStore((state) => state.notifications);
  const unreadCount = notifications.filter((item) => !item.read).length;
  const markNotificationRead = useAppStore((state) => state.markNotificationRead);
  const markAllNotificationsRead = useAppStore((state) => state.markAllNotificationsRead);
  const clearNotifications = useAppStore((state) => state.clearNotifications);

  const [notifOpen, setNotifOpen] = useState(false);
  const [vocabOpen, setVocabOpen] = useState(false);
  const [bugOpen, setBugOpen] = useState(false);
  const accountId = account?.id || '';
  const accountProvider = account?.provider || '';
  const [appInfo, setAppInfo] = useState<{ version: string; platform: string; isPackaged: boolean } | null>(null);
  const notifRef = useClickOutside<HTMLDivElement>(() => setNotifOpen(false));
  const notifiedRef = useRef<Set<string>>(new Set());
  const examRoomId = useMemo(() => {
    const match = /exam-room=([^&]+)/.exec(window.location.hash);
    return match ? decodeURIComponent(match[1]) : null;
  }, []);
  const examRoomRandom = useMemo(() => /[#&]random=1/.test(window.location.hash), []);

  /* Theme + accent */
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.dataset.accent = settings.accent;
  }, [settings.theme, settings.accent]);

  useEffect(() => {
    document.title = 'Exam With Me | Rynrie Studio';
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [page.name, page.examId, page.attemptId]);

  /* Hydration fallback */
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!useAppStore.getState().hydrated) useAppStore.getState().setHydrated(true);
    }, 3500);
    return () => window.clearTimeout(timer);
  }, []);

  /* Bản cũ đã có dữ liệu: tự tạo phiên cục bộ để bản cập nhật không hỏi lại onboarding. */
  useEffect(() => {
    if (!hydrated || account || onboardingDone) return;
    try {
      if (localStorage.getItem('ewm-legacy-migrated-v1')) return;
      const state = useAppStore.getState();
      const hasLegacyData =
        Boolean(state.profile.updatedAt) ||
        state.exams.length > 0 ||
        state.attempts.length > 0 ||
        state.documents.length > 0 ||
        state.chat.length > 0 ||
        state.vocabulary.length > 0 ||
        state.tasks.length > 0 ||
        state.goals.length > 0;
      if (hasLegacyData && loadAccounts().length === 0) {
        ensureLegacySession(state.settings.displayName || 'Học viên');
        state.setOnboardingDone(true);
        localStorage.setItem('ewm-legacy-migrated-v1', '1');
      }
    } catch {
      // bỏ qua nếu localStorage không khả dụng
    }
  }, [hydrated, account, onboardingDone]);

  /* Desktop info + auto-update listener */
  useEffect(() => {
    if (!window.desktop) return;
    void window.desktop.getInfo().then((info) => setAppInfo(info)).catch(() => undefined);
    const off = window.desktop.onUpdateStatus((data: UpdateStatusPayload) => {
      const store = useAppStore.getState();
      store.setUpdateState({
        status: data.status,
        version: data.version,
        percent: data.percent,
        message: data.message,
      });
      const notifyOnce = (key: string, title: string, body: string, kind: 'info' | 'success' | 'warning' | 'update') => {
        if (notifiedRef.current.has(key)) return;
        notifiedRef.current.add(key);
        const recent = store.notifications.some(
          (item) => item.title === title && Date.now() - new Date(item.createdAt).getTime() < 10 * 60 * 1000
        );
        if (!recent) store.pushNotification({ title, body, kind, link: 'settings' });
      };
      if (data.status === 'available') {
        store.toast(`Có bản cập nhật ${data.version || ''}. Đang tải về tự động...`, 'info');
        notifyOnce(`available-${data.version}`, 'Có bản cập nhật mới', `Phiên bản ${data.version || ''} đang được tải về tự động.`, 'update');
      } else if (data.status === 'downloaded') {
        store.toast(`Bản cập nhật ${data.version || ''} đã sẵn sàng. Hãy khởi động lại để cài đặt.`, 'success');
        notifyOnce(`downloaded-${data.version}`, 'Cập nhật đã sẵn sàng', `Phiên bản ${data.version || ''} đã tải xong. Khởi động lại ứng dụng để cài đặt.`, 'update');
      } else if (data.status === 'not-available') {
        // Silent when automatic.
      } else if (data.status === 'error') {
        // Errors are shown in Settings; avoid noisy toasts on automatic checks.
      }
    });
    return off;
  }, []);

  /* Desktop: nhận kết quả từ phòng thi riêng sau khi nộp / rời phòng */
  useEffect(() => {
    if (!window.desktop?.onExamFinished) return;
    const offFinished = window.desktop.onExamFinished(({ attemptId }) => {
      const store = useAppStore.getState();
      const goToResult = async () => {
        // Chờ cửa sổ phòng thi ghi bài làm vào IndexedDB rồi đọc lại.
        for (let i = 0; i < 8; i += 1) {
          await new Promise((resolve) => setTimeout(resolve, 250));
          try {
            await useAppStore.persist.rehydrate();
          } catch {
            // thử lại
          }
          const state = useAppStore.getState();
          if (attemptId && state.attempts.some((item) => item.id === attemptId)) {
            state.navigate({ name: 'result', attemptId });
            return;
          }
        }
        const state = useAppStore.getState();
        state.navigate(attemptId ? 'history' : 'exams');
        if (attemptId) state.toast('Đã nộp bài. Hãy mở lịch sử để xem kết quả.', 'info');
      };
      void goToResult();
    });
    const offLeft = window.desktop.onExamLeft(() => {
      const store = useAppStore.getState();
      store.navigate('exams');
      void useAppStore.persist.rehydrate().catch(() => undefined);
    });
    return () => {
      offFinished();
      offLeft();
    };
  }, []);

  /* Bảng tin từ đội ngũ: thông báo cho bài đăng mới (tự kiểm tra lại mỗi 45 giây) */
  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    const check = () => {
      void listAnnouncements(false)
        .then((items) => {
          if (cancelled || !items.length) return;
          const seenKey = 'ewm-seen-announcements';
          let seen: string[] = [];
          try {
            const raw = localStorage.getItem(seenKey);
            seen = raw ? (JSON.parse(raw) as string[]) : [];
            if (!Array.isArray(seen)) seen = [];
          } catch {
            seen = [];
          }
          const store = useAppStore.getState();
          const fresh = items
            .filter((item) => item.published && !seen.includes(item.id))
            .slice(0, 3)
            .reverse();
          fresh.forEach((item) => {
            store.pushNotification({
              id: `ann-${item.id}`,
              title: `Rynrie Studio | VN · ${item.title}`,
              body: item.summary || 'Đội ngũ nhà phát triển vừa đăng thông báo mới. Bấm để xem chi tiết.',
              kind: item.category === 'bugfix' ? 'warning' : item.category === 'update' ? 'update' : 'info',
              link: 'announcements',
            });
          });
          const nextSeen = Array.from(new Set([...seen, ...items.map((item) => item.id)])).slice(-200);
          try {
            localStorage.setItem(seenKey, JSON.stringify(nextSeen));
          } catch {
            // ignore
          }
        })
        .catch(() => undefined);
    };
    const first = window.setTimeout(check, 2500);
    const timer = window.setInterval(check, 45000);
    return () => {
      cancelled = true;
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [hydrated]);

  /* Liên kết thời gian thực với App Dashboard: gửi nhịp hiện diện mỗi 25 giây và nhận thông báo trực tiếp. */
  useEffect(() => {
    if (!hydrated || !accountId) return;
    if (/^\/(team|admin)\/?$/i.test(window.location.pathname) || window.location.hash === '#team-dashboard') return;
    let cancelled = false;
    const sync = () => {
      void syncApp({ accountId, provider: accountProvider, page: page.name }).then((res) => {
        if (cancelled || !res || !res.broadcast) return;
        const item = res.broadcast;
        if (!item.active || !item.id) return;
        const seenKey = 'ewm-seen-broadcast';
        let lastId = '';
        try {
          lastId = localStorage.getItem(seenKey) || '';
        } catch {
          lastId = '';
        }
        if (item.id === lastId) return;
        try {
          localStorage.setItem(seenKey, item.id);
        } catch {
          // ignore
        }
        const store = useAppStore.getState();
        store.pushNotification({
          id: `bcast-${item.id}`,
          title: 'Rynrie Studio | VN',
          body: item.message,
          kind: item.level === 'warning' ? 'warning' : item.level === 'success' ? 'update' : 'info',
          link: 'announcements',
        });
        store.toast(item.message, item.level === 'warning' ? 'error' : item.level === 'success' ? 'success' : 'info');
      });
    };
    sync();
    const timer = window.setInterval(sync, 25000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [hydrated, accountId, accountProvider, page.name]);

  /* Theo dõi hoạt động ẩn danh cho App Dashboard (không gửi email, tên hay mã tài khoản). */
  useEffect(() => {
    if (!hydrated || !accountId) return;
    if (/^\/(team|admin)\/?$/i.test(window.location.pathname) || window.location.hash === '#team-dashboard') return;
    trackActivity({ accountId, provider: accountProvider, event: 'session' });
  }, [hydrated, accountId, accountProvider]);

  useEffect(() => {
    if (!hydrated || !accountId) return;
    if (/^\/(team|admin)\/?$/i.test(window.location.pathname) || window.location.hash === '#team-dashboard') return;
    trackActivity({ accountId, provider: accountProvider, event: 'page', page: page.name });
  }, [hydrated, accountId, accountProvider, page.name]);

  /* Automatic update check */
  useEffect(() => {
    if (!hydrated || !window.desktop || !settings.autoCheckUpdates) return;
    const timer = window.setTimeout(() => {
      void window.desktop?.checkForUpdates({ feedUrl: settings.updateFeedUrl });
    }, 2600);
    return () => window.clearTimeout(timer);
  }, [hydrated, settings.autoCheckUpdates, settings.updateFeedUrl]);

  /* Deadline reminders */
  useEffect(() => {
    if (!hydrated) return;
    const run = () => {
      const store = useAppStore.getState();
      const now = Date.now();
      const within24h = (value?: string) => {
        if (!value) return false;
        const time = new Date(value).getTime();
        return Number.isFinite(time) && time > now && time - now <= 24 * 60 * 60 * 1000;
      };
      const exists = (title: string, body: string) =>
        store.notifications.some(
          (item) => item.title === title && item.body === body && now - new Date(item.createdAt).getTime() < 24 * 60 * 60 * 1000
        );
      store.tasks
        .filter((task) => !task.done && within24h(task.dueDate))
        .forEach((task) => {
          const title = 'Nhiệm vụ sắp đến hạn';
          const body = `"${task.title}" đến hạn lúc ${formatDateTime(task.dueDate)}.`;
          if (!exists(title, body)) store.pushNotification({ title, body, kind: 'warning', link: 'tasks' });
        });
      store.exams
        .filter((exam) => exam.timeMode === 'deadline' && within24h(exam.deadline))
        .forEach((exam) => {
          const title = 'Đề thi sắp hết hạn';
          const body = `"${exam.title}" có hạn làm bài lúc ${formatDateTime(exam.deadline)}.`;
          if (!exists(title, body)) store.pushNotification({ title, body, kind: 'warning', link: 'exams' });
        });
      store.goals
        .filter((goal) => !goal.done && within24h(goal.targetDate))
        .forEach((goal) => {
          const title = 'Mục tiêu sắp đến hạn';
          const body = `"${goal.title}" có hạn hoàn thành lúc ${formatDateTime(goal.targetDate)}.`;
          if (!exists(title, body)) store.pushNotification({ title, body, kind: 'warning', link: 'goals' });
        });
      store.events
        .filter((event) => {
          const time = new Date(event.date).getTime();
          return Number.isFinite(time) && time > now && time - now <= 7 * 24 * 60 * 60 * 1000;
        })
        .forEach((event) => {
          const time = new Date(event.date).getTime();
          const days = Math.ceil((time - now) / (24 * 60 * 60 * 1000));
          const title = days <= 1 ? 'Thông báo: ngày thi/sự kiện sắp tới' : 'Sắp tới ngày thi/sự kiện';
          const body = `"${event.title}" còn ${days <= 1 ? 'dưới 1 ngày' : `${days} ngày`} (${formatDateTime(event.date)}).`;
          if (!exists(title, body)) store.pushNotification({ title, body, kind: 'warning', link: 'dashboard' });
        });
    };
    const first = window.setTimeout(run, 4500);
    const timer = window.setInterval(run, 60000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [hydrated]);

  if (!hydrated) {
    return (
      <div className="loading-screen">
        <LogoMark size={70} className="loading-logo" />
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 20 }}>Exam With Me</div>
          <div className="tiny muted" style={{ letterSpacing: '0.16em', textTransform: 'uppercase', marginTop: 4 }}>
            Rynrie Studio
          </div>
        </div>
        <span className="spinner" />
        <div className="small muted">Đang chuẩn bị không gian học tập...</div>
      </div>
    );
  }

  /* App Dashboard quản trị (đội ngũ): /admin, /team hoặc #team-dashboard */
  const isTeamRoute = /^\/(team|admin)\/?$/i.test(window.location.pathname) || window.location.hash === '#team-dashboard';
  if (isTeamRoute) {
    return (
      <>
        <TeamDashboard />
        <ToastHost />
      </>
    );
  }

  /* Cửa sổ phòng thi riêng (desktop): chỉ hiển thị ExamRunner khóa toàn màn hình */
  if (examRoomId && window.desktop) {
    return (
      <>
        <ExamRunner key={`room-${examRoomId}`} examId={examRoomId} examRoom random={examRoomRandom} />
        <ToastHost />
      </>
    );
  }

  /* Chưa đăng nhập: lời chào lần đầu + onboarding + điều khoản + đăng nhập/tạo tài khoản */
  if (!account) {
    return (
      <>
        <WelcomeGate />
        <ToastHost />
      </>
    );
  }

  if (page.name === 'exam-runner' && page.examId) {
    if (window.desktop?.enterExamRoom) {
      return <ExamRoomLauncher examId={page.examId} random={Boolean(page.random)} />;
    }
    return (
      <>
        <ExamRunner key={`${page.examId}${page.random ? '-random' : ''}`} examId={page.examId} random={Boolean(page.random)} />
        <ToastHost />
      </>
    );
  }

  const meta = PAGE_META[page.name] || PAGE_META.dashboard;
  const currentName = profile.displayName || settings.displayName || 'Học viên';
  const coverBackground =
    profile.cover.type === 'image' && profile.cover.dataUrl
      ? `linear-gradient(180deg, rgba(6,10,24,.35), rgba(6,10,24,.75)), url("${profile.cover.dataUrl}") center/cover`
      : `linear-gradient(135deg, ${profile.cover.color || '#7c5cff'}, ${profile.cover.color2 || profile.cover.color || '#22d3ee'})`;

  const isNavActive = (id: PageName) => {
    if (page.name === id) return true;
    if (id === 'exams' && page.name === 'exam-builder') return true;
    if (id === 'history' && page.name === 'result') return true;
    return false;
  };

  const quickCreateExam = () => {
    const exam = createEmptyExam('vi');
    saveExam(exam);
    navigate({ name: 'exam-builder', examId: exam.id });
  };

  const checkUpdates = () => {
    if (!window.desktop) {
      useAppStore.getState().toast('Tự động cập nhật hoạt động trong bản cài đặt .exe.', 'info');
      return;
    }
    void window.desktop.checkForUpdates({ feedUrl: settings.updateFeedUrl });
  };

  const renderUpdateCard = () => {
    const status = updateState.status;
    if (status === 'dev') {
      return (
        <div className="update-card">
          <strong>Bản phát triển</strong>
          Tự động cập nhật bật khi chạy bản cài đặt.
        </div>
      );
    }
    if (status === 'checking') {
      return (
        <div className="update-card">
          <strong>Đang kiểm tra cập nhật</strong>
          <div className="row" style={{ gap: 6, marginTop: 4 }}>
            <span className="spinner" /> <span>Vui lòng chờ...</span>
          </div>
        </div>
      );
    }
    if (status === 'available' || status === 'downloading') {
      return (
        <div className="update-card">
          <strong>Có bản mới {updateState.version ? `v${updateState.version}` : ''}</strong>
          Đang tải về... {typeof updateState.percent === 'number' ? `${updateState.percent}%` : ''}
          <div className="progress thin" style={{ marginTop: 7 }}>
            <span style={{ width: `${updateState.percent || 8}%` }} />
          </div>
        </div>
      );
    }
    if (status === 'downloaded') {
      return (
        <div className="update-card">
          <strong>Bản mới đã sẵn sàng</strong>
          v{updateState.version} đã tải xong.
          <div className="update-actions">
            <Button size="sm" variant="primary" icon={<CloudDownload />} onClick={() => void window.desktop?.installUpdate()}>
              Khởi động lại
            </Button>
          </div>
        </div>
      );
    }
    if (status === 'not-available') {
      return (
        <div className="update-card">
          <strong>Đã là bản mới nhất</strong>
          {appInfo?.version ? `Phiên bản v${appInfo.version}` : 'Không có bản cập nhật mới.'}
          <div className="update-actions">
            <Button size="sm" variant="ghost" onClick={checkUpdates}>
              Kiểm tra lại
            </Button>
          </div>
        </div>
      );
    }
    if (status === 'error') {
      return (
        <div className="update-card">
          <strong>Lỗi kiểm tra cập nhật</strong>
          <span className="line-clamp-2">{updateState.message || 'Không kết nối được máy chủ cập nhật.'}</span>
          <div className="update-actions">
            <Button size="sm" variant="secondary" onClick={checkUpdates}>
              Thử lại
            </Button>
          </div>
        </div>
      );
    }
    return (
      <div className="update-card">
        <strong>Exam With Me {appInfo?.version ? `v${appInfo.version}` : ''}</strong>
        Luôn cập nhật phiên bản mới nhất.
        <div className="update-actions">
          <Button size="sm" variant="ghost" icon={<DownloadCloud />} onClick={checkUpdates}>
            Kiểm tra cập nhật
          </Button>
        </div>
      </div>
    );
  };

  const renderPage = () => {
    switch (page.name) {
      case 'dashboard':
        return <Dashboard />;
      case 'exams':
        return <Exams />;
      case 'community':
        return <Community />;
      case 'practice':
        return <Practice />;
      case 'study':
        return <Study />;
      case 'announcements':
        return <Announcements />;
      case 'profile':
        return <Profile />;
      case 'exam-builder':
        return page.examId ? <ExamBuilder examId={page.examId} /> : <Exams />;
      case 'result':
        return page.attemptId ? <Result attemptId={page.attemptId} /> : <History />;
      case 'history':
        return <History />;
      case 'roadmaps':
        return <Roadmaps />;
      case 'mindmaps':
        return <Mindmaps initialMindmapId={page.mindmapId} />;
      case 'tasks':
        return <Tasks />;
      case 'goals':
        return <Goals />;
      case 'documents':
        return <Documents />;
      case 'assistant':
        return <Assistant />;
      case 'settings':
        return <Settings appInfo={appInfo} />;
      default:
        return <Dashboard />;
    }
  };

  return (
    <div className="app-shell">
      {sidebarOpen && <div className="sidebar-scrim" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <button
          type="button"
          onClick={() => navigate('dashboard')}
          style={{ border: 'none', background: 'transparent', padding: 0, textAlign: 'left', width: '100%' }}
          aria-label="Về trang tổng quan"
        >
          <div className="sidebar-brand">
            <LogoMark size={42} className="brand-mark" />
            <div className="brand-text">
              <div className="brand-name">Exam With Me</div>
              <div className="brand-sub">Rynrie Studio</div>
            </div>
          </div>
        </button>

        <nav className="sidebar-nav">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="nav-section">{group.label}</div>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item ${isNavActive(item.id) ? 'active' : ''}`}
                  onClick={() => navigate(item.id)}
                  title={item.label}
                >
                  {item.icon}
                  <span className="nav-label">{item.label}</span>
                  {item.id === 'exams' && examsCount > 0 && <span className="nav-count">{examsCount}</span>}
                  {item.id === 'tasks' && pendingTasks > 0 && <span className="nav-count">{pendingTasks}</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          {renderUpdateCard()}
          <button
            type="button"
            className="profile-chip sidebar-profile-chip"
            onClick={() => navigate('profile')}
            style={{ textAlign: 'left', cursor: 'pointer', backgroundImage: profile.cover.type === 'image' ? coverBackground : undefined }}
            title="Mở hồ sơ cá nhân"
          >
            <ProfileAvatar avatar={profile.avatar} size={44} />
            <span className="profile-info grow" style={{ minWidth: 0 }}>
              <span className="profile-name profile-noto" style={{ display: 'block' }}>{currentName}</span>
              <span className="profile-role" style={{ display: 'block' }}>{profile.tagline || 'Hồ sơ học tập'}</span>
            </span>
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <IconButton label="Mở menu" className="menu-btn" onClick={() => setSidebarOpen(!sidebarOpen)}>
            <Menu />
          </IconButton>
          <div className="topbar-title">
            <h1>{meta.title}</h1>
            <p>{meta.subtitle}</p>
          </div>
          <div className="topbar-spacer" />
          <div className="topbar-actions">
            <IconButton label="Báo lỗi & góp ý" onClick={() => setBugOpen(true)}>
              <Bug />
            </IconButton>
            <IconButton label="Tra cứu từ vựng" onClick={() => setVocabOpen(true)}>
              <Search />
            </IconButton>
            <IconButton
              label={settings.theme === 'dark' ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'}
              onClick={() => updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
            >
              {settings.theme === 'dark' ? <Sun /> : <Moon />}
            </IconButton>
            <div className="notif-wrap" ref={notifRef}>
              <IconButton label="Thông báo" onClick={() => setNotifOpen((open) => !open)}>
                <Bell />
              </IconButton>
              {unreadCount > 0 && <span className="notif-dot">{unreadCount > 9 ? '9+' : unreadCount}</span>}
              {notifOpen && (
                <div className="notif-panel">
                  <div className="notif-head">
                    <strong style={{ fontSize: 13.5 }}>Thông báo</strong>
                    <div className="row" style={{ gap: 4 }}>
                      {notifications.length > 0 && (
                        <>
                          <Button size="sm" variant="ghost" icon={<CheckCheck />} onClick={markAllNotificationsRead}>
                            Đã đọc
                          </Button>
                          <IconButton label="Xóa tất cả thông báo" onClick={clearNotifications} style={{ width: 30, height: 30 }}>
                            <Trash2 size={14} />
                          </IconButton>
                        </>
                      )}
                      <IconButton label="Đóng" onClick={() => setNotifOpen(false)} style={{ width: 30, height: 30 }}>
                        <X size={14} />
                      </IconButton>
                    </div>
                  </div>
                  <div className="notif-list">
                    {notifications.length === 0 && (
                      <div className="empty" style={{ padding: '28px 16px', border: 'none', background: 'transparent' }}>
                        <div className="empty-icon" style={{ width: 44, height: 44 }}>
                          <Bell />
                        </div>
                        <h3 style={{ fontSize: 14 }}>Chưa có thông báo</h3>
                        <p style={{ fontSize: 12 }}>Nhắc nhở nhiệm vụ, hạn làm bài và cập nhật sẽ xuất hiện ở đây.</p>
                      </div>
                    )}
                    {notifications.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={`notif-item ${item.read ? '' : 'unread'}`}
                        onClick={() => {
                          markNotificationRead(item.id);
                          if (item.link) {
                            navigate(item.link as PageName);
                            setNotifOpen(false);
                          }
                        }}
                      >
                        <span className="notif-icon">
                          {item.kind === 'success' ? (
                            <CheckCircle2 />
                          ) : item.kind === 'warning' ? (
                            <TriangleAlert />
                          ) : item.kind === 'update' ? (
                            <DownloadCloud />
                          ) : (
                            <Info />
                          )}
                        </span>
                        <span className="grow" style={{ minWidth: 0 }}>
                          <strong>{item.title}</strong>
                          <p>{item.body}</p>
                          <span className="tiny muted-2">{formatDateTime(item.createdAt)}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <Button variant="primary" icon={<Plus />} onClick={quickCreateExam}>
              Tạo đề
            </Button>
          </div>
        </header>

        <main className="page">{renderPage()}</main>
      </div>
      <Modal
        open={vocabOpen}
        onClose={() => setVocabOpen(false)}
        title="Tra cứu từ vựng"
        subtitle="Tra từ/cụm từ tiếng Anh ở mọi trang. Lưu từ vào từ điển để tự động gạch chân khi luyện tập."
        size="xl"
      >
        <VocabPanel compact />
      </Modal>
      <BugReportModal open={bugOpen} onClose={() => setBugOpen(false)} />
      <ToastHost />
    </div>
  );
}

/** Màn hình chờ khi bản desktop mở phòng thi riêng (cửa sổ toàn màn hình khóa). */
function ExamRoomLauncher({ examId, random = false }: { examId: string; random?: boolean }) {
  const navigate = useAppStore((state) => state.navigate);
  const enteredRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    // Chờ một nhịp để đề vừa lưu chắc chắn đã ghi vào IndexedDB trước khi cửa sổ thi đọc lại.
    const timer = window.setTimeout(() => {
      if (cancelled || !window.desktop?.enterExamRoom) return;
      enteredRef.current = true;
      window.desktop
        .enterExamRoom(examId, random)
        .then((result) => {
          if (!cancelled && !result.ok) {
            useAppStore.getState().toast(result.error || 'Không mở được phòng thi.', 'error');
            navigate('exams');
          }
        })
        .catch(() => {
          if (!cancelled) navigate('exams');
        });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [examId, random, navigate]);

  return (
    <div className="loading-screen">
      <LogoMark size={70} className="loading-logo" />
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 20 }}>Đang mở phòng thi</div>
        <div className="small muted" style={{ marginTop: 6, maxWidth: 360 }}>
          Bài thi sẽ mở trong một cửa sổ riêng, toàn màn hình và khóa thao tác cho đến khi bạn nộp bài.
        </div>
      </div>
      <span className="spinner" />
      <Button
        variant="ghost"
        onClick={() => {
          if (enteredRef.current && window.desktop?.leaveExamRoom) void window.desktop.leaveExamRoom();
          navigate('exams');
        }}
      >
        Hủy và quay lại
      </Button>
    </div>
  );
}

