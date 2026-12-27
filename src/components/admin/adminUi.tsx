import { useCallback, useEffect, useRef, useState } from 'react';

export type AdminTabId = 'overview' | 'live' | 'accounts' | 'announcements' | 'events' | 'clients' | 'releases' | 'bugs' | 'captcha' | 'security';

export const PROVIDER_LABEL: Record<string, string> = {
  google: 'Google',
  email: 'Email',
  local: 'Cục bộ',
};

export const PROVIDER_TONE: Record<string, string> = {
  google: 'cyan',
  email: 'violet',
  local: 'muted',
};

export const ACCOUNT_STATUS_LABEL: Record<string, string> = {
  online: 'Đang trực tuyến',
  active: 'Hoạt động gần đây',
  idle: 'Ít hoạt động',
  inactive: 'Không hoạt động',
};

export const ACCOUNT_STATUS_TONE: Record<string, string> = {
  online: 'green',
  active: 'cyan',
  idle: 'amber',
  inactive: 'muted',
};

export const EVENT_TYPE_LABEL: Record<string, string> = {
  event: 'Sự kiện',
  exam: 'Kỳ thi',
  tournament: 'Giải đấu',
  workshop: 'Hội thảo',
  other: 'Khác',
};

export const BUG_STATUS_LABEL: Record<string, string> = {
  new: 'Mới',
  investigating: 'Đang xử lý',
  fixed: 'Đã sửa',
  closed: 'Đã đóng',
};

export const BUG_STATUS_TONE: Record<string, string> = {
  new: 'rose',
  investigating: 'amber',
  fixed: 'green',
  closed: 'muted',
};

export const BUG_CATEGORY_LABEL: Record<string, string> = {
  bug: 'Lỗi ứng dụng',
  ui: 'Giao diện',
  feature: 'Tính năng',
  other: 'Khác',
};

export const SEVERITY_LABEL: Record<string, string> = {
  low: 'Thấp',
  medium: 'Trung bình',
  high: 'Cao',
  critical: 'Nghiêm trọng',
};

export const SEVERITY_TONE: Record<string, string> = {
  low: 'muted',
  medium: 'cyan',
  high: 'amber',
  critical: 'rose',
};

export const CHANNEL_LABEL: Record<string, string> = {
  stable: 'Ổn định',
  beta: 'Beta',
};

export const PAGE_LABEL: Record<string, string> = {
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

export function usageLabel(key: string): string {
  if (key.startsWith('page:')) {
    const page = key.slice(5);
    return PAGE_LABEL[page] || page;
  }
  if (key.startsWith('event:')) return key.slice(6);
  return key;
}

export function formatDateTimeMs(value: number | string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatEventDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso || '—';
  const hasTime = date.getHours() !== 0 || date.getMinutes() !== 0;
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(hasTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

export function timeAgo(value: number): string {
  const diff = Date.now() - Number(value || 0);
  if (!Number.isFinite(diff) || diff < 0) return 'vừa xong';
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'vừa xong';
  if (mins < 60) return `${mins} phút trước`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} ngày trước`;
  return formatDateTimeMs(value);
}

export function toLocalInput(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromLocalInput(value: string): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

export function Chip({ tone = 'muted', children }: { tone?: string; children: React.ReactNode }) {
  return <span className={`admin-chip admin-chip-${tone}`}>{children}</span>;
}

export function AdminNotice({ kind = 'info', children }: { kind?: 'info' | 'success' | 'danger'; children: React.ReactNode }) {
  return <div className={`pill-note admin-notice ${kind === 'danger' ? 'danger' : ''} ${kind === 'success' ? 'ok' : ''}`}>{children}</div>;
}

interface LoadState<T> {
  data: T | null;
  loading: boolean;
  error: string;
  reload: (silent?: boolean) => Promise<void>;
  setData: React.Dispatch<React.SetStateAction<T | null>>;
}

/**
 * Tải dữ liệu quản trị khi mở tab; có thể gọi reload() sau khi lưu/xóa.
 * Nếu truyền pollMs > 0, dữ liệu tự làm mới im lặng theo chu kỳ (thời gian thực).
 */
export function useAdminData<T>(loader: () => Promise<T>, pollMs = 0): LoadState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const run = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const value = await loaderRef.current();
      setData(value);
      setError('');
    } catch (err) {
      setError(String((err as Error).message || err));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);
  useEffect(() => {
    void run();
  }, [run]);
  useEffect(() => {
    if (!pollMs) return;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void run(true);
    }, pollMs);
    return () => window.clearInterval(timer);
  }, [pollMs, run]);
  return { data, loading, error, reload: run, setData };
}

export function PanelHead({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="admin-panel-head">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h2 style={{ fontSize: 21, marginTop: 3 }}>{title}</h2>
        {description && <p className="small muted" style={{ marginTop: 5, maxWidth: 760 }}>{description}</p>}
      </div>
      {actions && <div className="row wrap" style={{ gap: 8 }}>{actions}</div>}
    </div>
  );
}

export function AdminLoading({ text = 'Đang tải dữ liệu...' }: { text?: string }) {
  return (
    <div className="admin-loading">
      <span className="spinner" /> <span className="small muted">{text}</span>
    </div>
  );
}
