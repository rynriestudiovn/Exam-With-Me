import { useState } from 'react';
import { CloudDownload, Pencil, Plus, RefreshCw, Save, Trash2, X } from 'lucide-react';
import { Button, Field, Input, Select, Textarea, Toggle } from '../ui';
import {
  createAdminRelease,
  deleteAdminRelease,
  listAdminReleases,
  updateAdminRelease,
  type AdminRelease,
} from '../../lib/adminApi';
import {
  AdminLoading,
  AdminNotice,
  CHANNEL_LABEL,
  Chip,
  PanelHead,
  formatDateTimeMs,
  useAdminData,
} from './adminUi';

interface ReleaseDraft {
  id?: string;
  version: string;
  channel: 'stable' | 'beta';
  title: string;
  notes: string;
  downloadUrl: string;
  published: boolean;
}

const EMPTY_DRAFT: ReleaseDraft = {
  version: '',
  channel: 'stable',
  title: '',
  notes: '',
  downloadUrl: '',
  published: true,
};

function draftFrom(item: AdminRelease): ReleaseDraft {
  return {
    id: item.id,
    version: item.version,
    channel: item.channel,
    title: item.title,
    notes: item.notes || '',
    downloadUrl: item.downloadUrl || '',
    published: item.published,
  };
}

export function ReleasesPanel() {
  const { data, loading, error, reload } = useAdminData(listAdminReleases);
  const [draft, setDraft] = useState<ReleaseDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const releases = data || [];
  const latest = releases.find((item) => item.published) || null;
  const patch = (value: Partial<ReleaseDraft>) => setDraft((prev) => (prev ? { ...prev, ...value } : prev));

  const save = async () => {
    if (!draft) return;
    setNotice('');
    if (!draft.version.trim()) {
      setNotice('Hãy nhập số phiên bản (ví dụ 1.1.0).');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        version: draft.version,
        channel: draft.channel,
        title: draft.title,
        notes: draft.notes,
        downloadUrl: draft.downloadUrl,
        published: draft.published,
      };
      if (draft.id) await updateAdminRelease(draft.id, payload);
      else await createAdminRelease(payload);
      setNotice(draft.id ? 'Đã cập nhật bản phát hành.' : 'Đã thêm bản phát hành mới.');
      setDraft(null);
      await reload();
    } catch (err) {
      setNotice(String((err as Error).message || err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    setNotice('');
    try {
      await deleteAdminRelease(id);
      setConfirmId(null);
      setNotice('Đã xóa bản phát hành.');
      await reload();
    } catch (err) {
      setNotice(String((err as Error).message || err));
    }
  };

  return (
    <div className="stack" style={{ gap: 14 }}>
      <PanelHead
        eyebrow="Cập nhật"
        title="Bản phát hành & cập nhật ứng dụng"
        description="Quản lý phiên bản, ghi chú cập nhật và liên kết tải. Bản đã xuất bản mới nhất được gửi tới ứng dụng để hiển thị tại Cài đặt → Thông báo & cập nhật."
        actions={
          <>
            <Button variant="secondary" icon={<RefreshCw />} onClick={() => void reload()} disabled={loading}>
              {loading ? 'Đang tải...' : 'Tải lại'}
            </Button>
            <Button variant="primary" icon={<Plus />} onClick={() => { setNotice(''); setDraft({ ...EMPTY_DRAFT }); }}>
              Thêm bản cập nhật
            </Button>
          </>
        }
      />

      {notice && <AdminNotice kind={notice.includes('Hãy') || notice.includes('Không') ? 'danger' : 'success'}>{notice}</AdminNotice>}
      {error && <AdminNotice kind="danger">{error}</AdminNotice>}

      {latest && (
        <section className="card card-pad admin-latest">
          <div className="row wrap" style={{ gap: 10, alignItems: 'center' }}>
            <div className="admin-item-icon"><CloudDownload size={18} /></div>
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="tiny muted">Bản phát hành mới nhất đang hiển thị trong ứng dụng</div>
              <div className="row wrap" style={{ gap: 8, alignItems: 'center', marginTop: 3 }}>
                <strong style={{ fontSize: 17 }}>v{latest.version} — {latest.title}</strong>
                <Chip tone={latest.channel === 'beta' ? 'amber' : 'green'}>{CHANNEL_LABEL[latest.channel]}</Chip>
              </div>
            </div>
            {latest.downloadUrl && (
              <a className="admin-link" href={latest.downloadUrl} target="_blank" rel="noreferrer">Mở liên kết tải</a>
            )}
          </div>
        </section>
      )}

      {draft && (
        <section className="card card-pad stack">
          <div className="between wrap">
            <div>
              <div className="eyebrow">Soạn bản phát hành</div>
              <h3 style={{ fontSize: 18, marginTop: 3 }}>{draft.id ? 'Chỉnh sửa bản phát hành' : 'Bản phát hành mới'}</h3>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <Button variant="ghost" icon={<X />} onClick={() => setDraft(null)}>Hủy</Button>
              <Button variant="primary" icon={<Save />} onClick={() => void save()} disabled={saving}>
                {saving ? 'Đang lưu...' : draft.id ? 'Lưu thay đổi' : 'Thêm bản cập nhật'}
              </Button>
            </div>
          </div>
          <div className="grid grid-3" style={{ gap: 12 }}>
            <Field label="Phiên bản" required hint="Nhập theo dạng 1.1.0 (tự bỏ chữ v).">
              <Input value={draft.version} onChange={(event) => patch({ version: event.target.value })} placeholder="1.1.0" />
            </Field>
            <Field label="Kênh phát hành">
              <Select value={draft.channel} onChange={(event) => patch({ channel: event.target.value as 'stable' | 'beta' })}>
                <option value="stable">Ổn định</option>
                <option value="beta">Beta</option>
              </Select>
            </Field>
            <Field label="Tiêu đề">
              <Input value={draft.title} onChange={(event) => patch({ title: event.target.value })} placeholder="Ví dụ: Thêm App Dashboard" />
            </Field>
          </div>
          <Field label="Liên kết tải (tùy chọn)">
            <Input value={draft.downloadUrl} onChange={(event) => patch({ downloadUrl: event.target.value })} placeholder="https://.../Exam-With-Me-Setup-1.1.0.exe" />
          </Field>
          <Field label="Ghi chú cập nhật" hint="Hỗ trợ văn bản nhiều dòng. Nội dung này hiển thị cho người dùng trong ứng dụng.">
            <Textarea rows={6} value={draft.notes} onChange={(event) => patch({ notes: event.target.value })} placeholder="Có gì mới trong bản này..." />
          </Field>
          <Toggle checked={draft.published} onChange={(value) => patch({ published: value })} label={draft.published ? 'Xuất bản (gửi tới ứng dụng)' : 'Lưu nháp'} />
          <div className="pill-note">
            <span>Ứng dụng .exe vẫn tự cập nhật qua máy chủ phát hành (GitHub Releases hoặc URL riêng ở Cài đặt). Mục này quản lý thông tin phiên bản và ghi chú hiển thị cho người dùng.</span>
          </div>
        </section>
      )}

      {loading && !data ? (
        <AdminLoading text="Đang tải bản phát hành..." />
      ) : releases.length === 0 ? (
        <div className="card card-pad small muted">Chưa có bản phát hành nào. Bấm “Thêm bản cập nhật” để tạo bản đầu tiên.</div>
      ) : (
        <div className="admin-item-list">
          {releases.map((item) => (
            <div key={item.id} className="admin-item">
              <div className="admin-version-badge">v{item.version}</div>
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
                  <strong>{item.title || `Bản cập nhật ${item.version}`}</strong>
                  <Chip tone={item.channel === 'beta' ? 'amber' : 'green'}>{CHANNEL_LABEL[item.channel]}</Chip>
                  {item.published ? <Chip tone="cyan">Đã xuất bản</Chip> : <Chip tone="amber">Bản nháp</Chip>}
                </div>
                <div className="tiny muted" style={{ marginTop: 4 }}>
                  Tạo lúc {formatDateTimeMs(item.createdAt)}
                  {item.downloadUrl ? ' · Có liên kết tải' : ''}
                </div>
                {item.notes && (
                  <p className="small" style={{ marginTop: 6, whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{item.notes.slice(0, 400)}{item.notes.length > 400 ? '…' : ''}</p>
                )}
              </div>
              <div className="row wrap" style={{ gap: 6, alignItems: 'flex-start' }}>
                <Button size="sm" variant="secondary" icon={<Pencil />} onClick={() => { setNotice(''); setDraft(draftFrom(item)); }}>Sửa</Button>
                {confirmId === item.id ? (
                  <>
                    <Button size="sm" variant="danger" onClick={() => void remove(item.id)}>Xác nhận xóa</Button>
                    <Button size="sm" variant="ghost" onClick={() => setConfirmId(null)}>Hủy</Button>
                  </>
                ) : (
                  <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => setConfirmId(item.id)}>Xóa</Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
