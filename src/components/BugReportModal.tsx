import { useEffect, useState } from 'react';
import { Bug, CheckCircle2, Send } from 'lucide-react';
import { useAppStore } from '../store';
import { useAuthAccount } from '../lib/accounts';
import { accountReporterRef, submitBugReport } from '../lib/appPublic';
import { Button, Field, Input, Modal, Select, Textarea } from './ui';

const CATEGORIES = [
  { value: 'bug', label: 'Lỗi ứng dụng' },
  { value: 'ui', label: 'Giao diện / hiển thị' },
  { value: 'feature', label: 'Góp ý tính năng' },
  { value: 'other', label: 'Khác' },
];

const SEVERITIES = [
  { value: 'low', label: 'Thấp — không ảnh hưởng nhiều' },
  { value: 'medium', label: 'Trung bình' },
  { value: 'high', label: 'Cao — ảnh hưởng việc học' },
  { value: 'critical', label: 'Nghiêm trọng — không dùng được' },
];

export function BugReportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const account = useAuthAccount();
  const page = useAppStore((state) => state.page);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('bug');
  const [severity, setSeverity] = useState('medium');
  const [description, setDescription] = useState('');
  const [version, setVersion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDone(false);
    setError('');
    if (window.desktop?.getInfo) {
      void window.desktop
        .getInfo()
        .then((info) => setVersion(String(info.version || '')))
        .catch(() => undefined);
    }
  }, [open]);

  const submit = async () => {
    setError('');
    if (title.trim().length < 3) {
      setError('Hãy nhập tiêu đề lỗi (ít nhất 3 kí tự).');
      return;
    }
    if (description.trim().length < 5) {
      setError('Hãy mô tả lỗi (ít nhất 5 kí tự).');
      return;
    }
    setBusy(true);
    try {
      const res = await submitBugReport({
        title: title.trim(),
        description: description.trim(),
        category,
        severity,
        page: page.name,
        platform: window.desktop ? 'desktop' : 'web',
        appVersion: version,
        reporterRef: account ? accountReporterRef(account.id, account.provider) : '',
      });
      if (!res.ok) {
        setError(res.error || 'Không gửi được báo lỗi. Hãy thử lại.');
        return;
      }
      setDone(true);
      setTitle('');
      setDescription('');
    } finally {
      setBusy(false);
    }
  };

  const footer = done ? (
    <Button variant="primary" onClick={onClose}>Đóng</Button>
  ) : (
    <>
      <Button variant="ghost" onClick={onClose}>Hủy</Button>
      <Button variant="primary" icon={<Send />} onClick={() => void submit()} disabled={busy}>
        {busy ? 'Đang gửi...' : 'Gửi báo lỗi'}
      </Button>
    </>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Báo lỗi & góp ý"
      subtitle="Báo lỗi bạn gặp phải hoặc góp ý tính năng mới. Đội ngũ Rynrie Studio | VN sẽ xem trong App Dashboard."
      size="md"
      footer={footer}
    >
      {done ? (
        <div className="stack" style={{ alignItems: 'center', textAlign: 'center', padding: '18px 8px' }}>
          <div className="empty-icon" style={{ color: 'var(--success, #34d399)' }}><CheckCircle2 /></div>
          <h3 style={{ fontSize: 18 }}>Đã gửi báo lỗi</h3>
          <p className="small muted" style={{ maxWidth: 420 }}>
            Cảm ơn bạn! Báo lỗi đã được gửi tới đội ngũ phát triển. Nếu cần, đội ngũ sẽ xem xét và cập nhật trạng thái xử lý.
          </p>
        </div>
      ) : (
        <div className="stack">
          <Field label="Tiêu đề" required>
            <Input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Ví dụ: Nút nộp bài không phản hồi khi làm đề Toán"
              maxLength={160}
            />
          </Field>
          <div className="grid grid-2" style={{ gap: 12 }}>
            <Field label="Loại">
              <Select value={category} onChange={(event) => setCategory(event.target.value)}>
                {CATEGORIES.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </Select>
            </Field>
            <Field label="Mức độ ảnh hưởng">
              <Select value={severity} onChange={(event) => setSeverity(event.target.value)}>
                {SEVERITIES.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Mô tả chi tiết" required hint="Bạn đang làm gì, thấy gì, mong đợi điều gì? Có thể ghi trang đang mở và các bước tái hiện lỗi.">
            <Textarea
              rows={6}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Mô tả lỗi hoặc góp ý của bạn..."
              maxLength={4000}
            />
          </Field>
          <div className="pill-note" style={{ fontSize: 12 }}>
            <Bug size={14} />
            <span>
              Kèm theo: trang <strong>{page.name}</strong>, nền tảng <strong>{window.desktop ? 'Desktop' : 'Web'}</strong>
              {version ? <> · phiên bản <strong>v{version}</strong></> : null}
              {account ? <> · mã người gửi ẩn danh <strong>{accountReporterRef(account.id, account.provider)}</strong></> : null}. Không gửi email hay tên của bạn.
            </span>
          </div>
          {error && <div className="pill-note danger"><span>{error}</span></div>}
        </div>
      )}
    </Modal>
  );
}
