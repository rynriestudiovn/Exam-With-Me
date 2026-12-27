import { useMemo, useState } from 'react';
import { Bug, RefreshCw, Save, Trash2 } from 'lucide-react';
import { Button, Input, Select, Textarea } from '../ui';
import { deleteAdminBug, listAdminBugs, updateAdminBug, type AdminBug } from '../../lib/adminApi';
import {
  AdminLoading,
  AdminNotice,
  BUG_CATEGORY_LABEL,
  BUG_STATUS_LABEL,
  BUG_STATUS_TONE,
  Chip,
  PAGE_LABEL,
  PanelHead,
  SEVERITY_LABEL,
  SEVERITY_TONE,
  formatDateTimeMs,
  timeAgo,
  useAdminData,
} from './adminUi';

export function BugsPanel() {
  const { data, loading, error, reload, setData } = useAdminData(listAdminBugs);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [statusDraft, setStatusDraft] = useState<Record<string, AdminBug['status']>>({});
  const [savingId, setSavingId] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [noticeKind, setNoticeKind] = useState<'success' | 'danger'>('success');

  const bugs = data || [];
  const counts = useMemo(() => {
    const out = { new: 0, investigating: 0, fixed: 0, closed: 0 };
    for (const item of bugs) out[item.status] += 1;
    return out;
  }, [bugs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bugs.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.reporterRef || '').toLowerCase().includes(q) ||
        (item.page || '').toLowerCase().includes(q)
      );
    });
  }, [bugs, search, statusFilter]);

  const saveBug = async (bug: AdminBug) => {
    setSavingId(bug.id);
    setNotice('');
    try {
      const nextStatus = statusDraft[bug.id] || bug.status;
      const nextNote = notes[bug.id] !== undefined ? notes[bug.id] : bug.adminNote || '';
      const updated = await updateAdminBug(bug.id, { status: nextStatus, adminNote: nextNote });
      setData((prev) => (prev ? prev.map((item) => (item.id === bug.id ? updated : item)) : prev));
      setNoticeKind('success');
      setNotice('Đã lưu trạng thái xử lý báo lỗi.');
    } catch (err) {
      setNoticeKind('danger');
      setNotice(String((err as Error).message || err));
    } finally {
      setSavingId('');
    }
  };

  const removeBug = async (id: string) => {
    setNotice('');
    try {
      await deleteAdminBug(id);
      setData((prev) => (prev ? prev.filter((item) => item.id !== id) : prev));
      setConfirmId(null);
      setNoticeKind('success');
      setNotice('Đã xóa báo lỗi.');
    } catch (err) {
      setNoticeKind('danger');
      setNotice(String((err as Error).message || err));
    }
  };

  return (
    <div className="stack" style={{ gap: 14 }}>
      <PanelHead
        eyebrow="Báo lỗi"
        title="Báo lỗi & góp ý từ người dùng"
        description="Người dùng gửi báo lỗi từ nút “Báo lỗi” trên thanh công cụ ứng dụng. Tại đây bạn xem, phân loại, ghi chú và cập nhật trạng thái xử lý."
        actions={
          <Button variant="secondary" icon={<RefreshCw />} onClick={() => void reload()} disabled={loading}>
            {loading ? 'Đang tải...' : 'Tải lại'}
          </Button>
        }
      />

      <div className="admin-filter-row">
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Tìm tiêu đề, mô tả, mã người gửi..."
          style={{ maxWidth: 300 }}
        />
        <Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} style={{ maxWidth: 190 }} aria-label="Lọc trạng thái báo lỗi">
          <option value="all">Tất cả trạng thái</option>
          <option value="new">Mới ({counts.new})</option>
          <option value="investigating">Đang xử lý ({counts.investigating})</option>
          <option value="fixed">Đã sửa ({counts.fixed})</option>
          <option value="closed">Đã đóng ({counts.closed})</option>
        </Select>
        <div className="row wrap" style={{ gap: 6 }}>
          <Chip tone="rose">Mới {counts.new}</Chip>
          <Chip tone="amber">Đang xử lý {counts.investigating}</Chip>
          <Chip tone="green">Đã sửa {counts.fixed}</Chip>
          <Chip>Đã đóng {counts.closed}</Chip>
        </div>
      </div>

      {notice && <AdminNotice kind={noticeKind}>{notice}</AdminNotice>}
      {error && <AdminNotice kind="danger">{error}</AdminNotice>}

      {loading && !data ? (
        <AdminLoading text="Đang tải báo lỗi..." />
      ) : filtered.length === 0 ? (
        <div className="card card-pad small muted" style={{ textAlign: 'center', padding: '32px 20px' }}>
          {bugs.length === 0 ? 'Chưa có báo lỗi nào. Khi người dùng gửi báo lỗi, chúng sẽ xuất hiện tại đây.' : 'Không có báo lỗi nào khớp bộ lọc.'}
        </div>
      ) : (
        <div className="admin-item-list">
          {filtered.map((bug) => {
            const expanded = expandedId === bug.id;
            const currentStatus = statusDraft[bug.id] || bug.status;
            return (
              <div key={bug.id} className="admin-item admin-item-col">
                <div className="admin-item-row">
                  <div className="admin-item-icon"><Bug size={18} /></div>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
                      <strong>{bug.title}</strong>
                      <Chip tone={BUG_STATUS_TONE[bug.status]}>{BUG_STATUS_LABEL[bug.status]}</Chip>
                      <Chip tone={SEVERITY_TONE[bug.severity]}>{SEVERITY_LABEL[bug.severity]}</Chip>
                      <Chip>{BUG_CATEGORY_LABEL[bug.category]}</Chip>
                    </div>
                    <div className="tiny muted" style={{ marginTop: 4 }}>
                      {timeAgo(bug.createdAt)} · {formatDateTimeMs(bug.createdAt)}
                      {bug.reporterRef ? ` · Người gửi ${bug.reporterRef}` : ''}
                      {bug.platform ? ` · ${bug.platform === 'desktop' ? 'Desktop' : bug.platform === 'web' ? 'Web' : bug.platform}` : ''}
                      {bug.appVersion ? ` v${bug.appVersion}` : ''}
                      {bug.page ? ` · Trang: ${PAGE_LABEL[bug.page] || bug.page}` : ''}
                    </div>
                  </div>
                  <div className="row wrap" style={{ gap: 6, alignItems: 'flex-start' }}>
                    <Button size="sm" variant="secondary" onClick={() => setExpandedId(expanded ? null : bug.id)}>
                      {expanded ? 'Thu gọn' : 'Xem & xử lý'}
                    </Button>
                    {confirmId === bug.id ? (
                      <>
                        <Button size="sm" variant="danger" onClick={() => void removeBug(bug.id)}>Xác nhận xóa</Button>
                        <Button size="sm" variant="ghost" onClick={() => setConfirmId(null)}>Hủy</Button>
                      </>
                    ) : (
                      <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => setConfirmId(bug.id)}>Xóa</Button>
                    )}
                  </div>
                </div>
                {expanded && (
                  <div className="admin-bug-body">
                    <div>
                      <div className="tiny muted" style={{ marginBottom: 4 }}>Mô tả của người dùng</div>
                      <p className="small" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65 }}>{bug.description}</p>
                    </div>
                    <div className="grid grid-2" style={{ gap: 12 }}>
                      <div className="stack-sm">
                        <label className="label" htmlFor={`bug-status-${bug.id}`}>Trạng thái xử lý</label>
                        <Select
                          id={`bug-status-${bug.id}`}
                          value={currentStatus}
                          onChange={(event) => setStatusDraft((prev) => ({ ...prev, [bug.id]: event.target.value as AdminBug['status'] }))}
                        >
                          <option value="new">Mới</option>
                          <option value="investigating">Đang xử lý</option>
                          <option value="fixed">Đã sửa</option>
                          <option value="closed">Đã đóng</option>
                        </Select>
                      </div>
                      <div className="stack-sm">
                        <label className="label" htmlFor={`bug-note-${bug.id}`}>Ghi chú nội bộ</label>
                        <Textarea
                          id={`bug-note-${bug.id}`}
                          rows={2}
                          value={notes[bug.id] !== undefined ? notes[bug.id] : bug.adminNote || ''}
                          onChange={(event) => setNotes((prev) => ({ ...prev, [bug.id]: event.target.value }))}
                          placeholder="Nguyên nhân, cách khắc phục, người phụ trách..."
                        />
                      </div>
                    </div>
                    <div className="row wrap" style={{ gap: 8 }}>
                      <Button size="sm" variant="primary" icon={<Save />} onClick={() => void saveBug(bug)} disabled={savingId === bug.id}>
                        {savingId === bug.id ? 'Đang lưu...' : 'Lưu xử lý'}
                      </Button>
                      {bug.updatedAt && bug.updatedAt !== bug.createdAt && (
                        <span className="tiny muted">Cập nhật lần cuối: {formatDateTimeMs(bug.updatedAt)}</span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
