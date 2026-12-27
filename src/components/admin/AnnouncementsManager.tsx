import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  Link2,
  Megaphone,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { Announcement, AnnouncementStyle } from '../../types';
import {
  compressImageFile,
  deleteAnnouncement,
  listAnnouncements,
  saveAnnouncement,
} from '../../lib/announcements';
import {
  ANNOUNCEMENT_CATEGORY_META,
  AnnouncementCard,
  FONT_CHOICES,
} from '../AnnouncementCard';
import { Button, Field, Input, Select, Textarea, Toggle } from '../ui';
import { uid } from '../../lib/utils';
import { AdminNotice, AdminLoading, PanelHead } from './adminUi';

interface Draft {
  id?: string;
  title: string;
  category: Announcement['category'];
  summary: string;
  body: string;
  author: string;
  published: boolean;
  pinned: boolean;
  accentColor: string;
  backgroundColor: string;
  backgroundImage: string;
  logoUrl: string;
  imageUrl: string;
  videoUrl: string;
  links: Array<{ id: string; url: string }>;
  titleStyle: AnnouncementStyle;
  bodyStyle: AnnouncementStyle;
}

const EMPTY_DRAFT: Draft = {
  title: '',
  category: 'update',
  summary: '',
  body: '',
  author: 'Rynrie Studio | VN',
  published: true,
  pinned: false,
  accentColor: '#7c5cff',
  backgroundColor: '',
  backgroundImage: '',
  logoUrl: '',
  imageUrl: '',
  videoUrl: '',
  links: [],
  titleStyle: { fontFamily: '', fontSize: 26, color: '#f5f7ff', bold: true, italic: false },
  bodyStyle: { fontFamily: '', fontSize: 14, color: '#dfe6ff', bold: false, italic: false },
};

function draftFrom(item: Announcement): Draft {
  return {
    id: item.id,
    title: item.title,
    category: item.category,
    summary: item.summary || '',
    body: item.body || '',
    author: item.author || 'Rynrie Studio | VN',
    published: item.published,
    pinned: Boolean(item.pinned),
    accentColor: item.accentColor || '#7c5cff',
    backgroundColor: item.backgroundColor || '',
    backgroundImage: item.backgroundImage || '',
    logoUrl: item.logoUrl || '',
    imageUrl: item.imageUrl || '',
    videoUrl: item.videoUrl || '',
    links: item.links || [],
    titleStyle: { ...EMPTY_DRAFT.titleStyle, ...(item.titleStyle || {}) },
    bodyStyle: { ...EMPTY_DRAFT.bodyStyle, ...(item.bodyStyle || {}) },
  };
}

function draftToAnnouncement(draft: Draft): Announcement {
  const now = new Date().toISOString();
  return {
    id: draft.id || 'preview',
    title: draft.title || 'Tiêu đề thông báo',
    category: draft.category,
    summary: draft.summary,
    body: draft.body,
    author: draft.author,
    published: draft.published,
    pinned: draft.pinned,
    accentColor: draft.accentColor,
    backgroundColor: draft.backgroundColor,
    backgroundImage: draft.backgroundImage,
    logoUrl: draft.logoUrl,
    imageUrl: draft.imageUrl,
    videoUrl: draft.videoUrl,
    links: draft.links,
    titleStyle: draft.titleStyle,
    bodyStyle: draft.bodyStyle,
    createdAt: now,
    updatedAt: now,
  };
}

type StyleKey = 'titleStyle' | 'bodyStyle';

export function AnnouncementsManager() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [listError, setListError] = useState('');
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const fileRefs = {
    image: useRef<HTMLInputElement>(null),
    logo: useRef<HTMLInputElement>(null),
    background: useRef<HTMLInputElement>(null),
  };

  const refreshList = async () => {
    setLoading(true);
    setListError('');
    try {
      setItems(await listAnnouncements(true));
    } catch (err) {
      setListError(String((err as Error).message || err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshList();
  }, []);

  const patchDraft = (patch: Partial<Draft>) => setDraft((prev) => (prev ? { ...prev, ...patch } : prev));

  const patchStyle = (key: StyleKey, patch: Partial<AnnouncementStyle>) =>
    setDraft((prev) => (prev ? { ...prev, [key]: { ...prev[key], ...patch } } : prev));

  const uploadImage = async (kind: 'image' | 'logo' | 'background', file: File | undefined) => {
    if (!file) return;
    setNotice('');
    try {
      const dataUrl = await compressImageFile(file, kind === 'background' ? 1400 : 1100, 0.8);
      if (kind === 'image') patchDraft({ imageUrl: dataUrl });
      if (kind === 'logo') patchDraft({ logoUrl: dataUrl });
      if (kind === 'background') patchDraft({ backgroundImage: dataUrl });
    } catch (err) {
      setNotice(String((err as Error).message || err));
    }
  };

  const save = async () => {
    if (!draft) return;
    if (!draft.title.trim()) {
      setNotice('Hãy nhập tiêu đề thông báo.');
      return;
    }
    setSaving(true);
    setNotice('');
    try {
      const payload = draftToAnnouncement(draft);
      await saveAnnouncement(payload, draft.id);
      setDraft(null);
      setNotice(draft.id ? 'Đã cập nhật thông báo.' : 'Đã đăng thông báo.');
      await refreshList();
    } catch (err) {
      setNotice(String((err as Error).message || err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    setNotice('');
    try {
      await deleteAnnouncement(id);
      setConfirmDelete(null);
      setNotice('Đã xóa thông báo.');
      await refreshList();
    } catch (err) {
      setNotice(String((err as Error).message || err));
    }
  };

  return (
    <div className="stack" style={{ gap: 14 }}>
      {draft ? (
        <>
          <PanelHead
            eyebrow="Thông báo"
            title={draft.id ? 'Chỉnh sửa thông báo' : 'Soạn thông báo mới'}
            description="Đăng cập nhật, giải đấu, thông tin gỡ lỗi tới mọi người dùng ứng dụng. Nội dung hỗ trợ markdown, ảnh, logo, màu nền, liên kết và video."
            actions={
              <>
                <Button variant="ghost" icon={<X />} onClick={() => setDraft(null)}>Hủy</Button>
                <Button variant="primary" icon={<Save />} onClick={() => void save()} disabled={saving}>
                  {saving ? 'Đang lưu...' : draft.id ? 'Lưu thay đổi' : 'Đăng thông báo'}
                </Button>
              </>
            }
          />
          {notice && <AdminNotice>{notice}</AdminNotice>}
          <div className="team-editor">
            <section className="card card-pad stack">
              <div className="grid grid-2" style={{ gap: 12 }}>
                <Field label="Tiêu đề" required>
                  <Input value={draft.title} onChange={(event) => patchDraft({ title: event.target.value })} placeholder="Ví dụ: Bản cập nhật 1.1.0..." />
                </Field>
                <Field label="Loại thông báo">
                  <Select value={draft.category} onChange={(event) => patchDraft({ category: event.target.value as Announcement['category'] })}>
                    {Object.entries(ANNOUNCEMENT_CATEGORY_META).map(([key, meta]) => (
                      <option key={key} value={key}>{meta.label}</option>
                    ))}
                  </Select>
                </Field>
              </div>

              <Field label="Mô tả ngắn" hint="Hiện dưới tiêu đề và trong thông báo đẩy.">
                <Input value={draft.summary} onChange={(event) => patchDraft({ summary: event.target.value })} placeholder="Tóm tắt 1–2 câu..." />
              </Field>

              <Field label="Nội dung" hint="Hỗ trợ **đậm**, *nghiêng*, `code`, bảng markdown, $công thức LaTeX$, link https://... (tự gạch chân, bấm được).">
                <Textarea rows={8} value={draft.body} onChange={(event) => patchDraft({ body: event.target.value })} placeholder="Nội dung thông báo..." />
              </Field>

              <div className="grid grid-2" style={{ gap: 12 }}>
                <Field label="Người đăng">
                  <Input value={draft.author} onChange={(event) => patchDraft({ author: event.target.value })} />
                </Field>
                <div className="row wrap" style={{ gap: 16, alignItems: 'center', paddingTop: 24 }}>
                  <Toggle checked={draft.published} onChange={(value) => patchDraft({ published: value })} label="Xuất bản" />
                  <Toggle checked={draft.pinned} onChange={(value) => patchDraft({ pinned: value })} label="Ghim lên đầu" />
                </div>
              </div>

              <div className="team-section">
                <div className="strong"><ImageIcon size={15} /> Ảnh, logo, nền</div>
                <div className="grid grid-3" style={{ gap: 12, marginTop: 10 }}>
                  {([
                    { key: 'logo' as const, label: 'Logo đội ngũ', value: draft.logoUrl },
                    { key: 'image' as const, label: 'Ảnh minh họa', value: draft.imageUrl },
                    { key: 'background' as const, label: 'Ảnh nền thẻ', value: draft.backgroundImage },
                  ]).map((media) => (
                    <div key={media.key} className="team-media-box">
                      <div className="label">{media.label}</div>
                      {media.value ? (
                        <img className="team-media-preview" src={media.value} alt={media.label} />
                      ) : (
                        <div className="team-media-empty">Chưa có ảnh</div>
                      )}
                      <div className="row" style={{ gap: 6, marginTop: 8 }}>
                        <input
                          ref={fileRefs[media.key]}
                          type="file"
                          accept="image/*"
                          style={{ display: 'none' }}
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            void uploadImage(media.key, file);
                            event.target.value = '';
                          }}
                        />
                        <Button size="sm" variant="secondary" onClick={() => fileRefs[media.key].current?.click()}>
                          {media.value ? 'Đổi ảnh' : 'Tải ảnh lên'}
                        </Button>
                        {media.value && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => patchDraft(media.key === 'logo' ? { logoUrl: '' } : media.key === 'image' ? { imageUrl: '' } : { backgroundImage: '' })}
                          >
                            Bỏ ảnh
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="grid grid-3" style={{ gap: 12, marginTop: 12 }}>
                  <Field label="Màu nhấn">
                    <div className="row" style={{ gap: 8 }}>
                      <input type="color" value={/^#[0-9a-f]{6}$/i.test(draft.accentColor) ? draft.accentColor : '#7c5cff'} onChange={(event) => patchDraft({ accentColor: event.target.value })} className="color-input" />
                      <Input value={draft.accentColor} onChange={(event) => patchDraft({ accentColor: event.target.value })} placeholder="#7c5cff" />
                    </div>
                  </Field>
                  <Field label="Màu nền thẻ" hint="Để trống = màu mặc định của ứng dụng.">
                    <div className="row" style={{ gap: 8 }}>
                      <input type="color" value={/^#[0-9a-f]{6}$/i.test(draft.backgroundColor) ? draft.backgroundColor : '#10162e'} onChange={(event) => patchDraft({ backgroundColor: event.target.value })} className="color-input" />
                      <Input value={draft.backgroundColor} onChange={(event) => patchDraft({ backgroundColor: event.target.value })} placeholder="#10162e" />
                    </div>
                  </Field>
                  <Field label="Link video (YouTube / TikTok)" hint="YouTube và TikTok sẽ hiện ảnh thumbnail; bấm vào để mở.">
                    <Input value={draft.videoUrl} onChange={(event) => patchDraft({ videoUrl: event.target.value })} placeholder="https://www.youtube.com/watch?v=..." />
                  </Field>
                </div>
              </div>

              <div className="team-section">
                <div className="between wrap">
                  <div className="strong"><Link2 size={15} /> Liên kết</div>
                  <Button size="sm" variant="ghost" icon={<Plus />} onClick={() => patchDraft({ links: [...draft.links, { id: uid('lnk'), url: '' }] })}>
                    Thêm link
                  </Button>
                </div>
                <p className="tiny muted" style={{ marginTop: 4 }}>
                  YouTube/TikTok hiện thumbnail; link khác hiện logo trang web. Link luôn được gạch chân và bấm được.
                </p>
                <div className="stack-sm" style={{ marginTop: 8 }}>
                  {draft.links.length === 0 && <div className="tiny muted">Chưa có liên kết.</div>}
                  {draft.links.map((link, idx) => (
                    <div key={link.id} className="option-row">
                      <span className="builder-qnum">{idx + 1}</span>
                      <Input
                        value={link.url}
                        placeholder="https://..."
                        onChange={(event) => {
                          const links = draft.links.map((item) => (item.id === link.id ? { ...item, url: event.target.value } : item));
                          patchDraft({ links });
                        }}
                      />
                      <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => patchDraft({ links: draft.links.filter((item) => item.id !== link.id) })}>
                        Xóa
                      </Button>
                    </div>
                  ))}
                </div>
              </div>

              {(['titleStyle', 'bodyStyle'] as StyleKey[]).map((key) => {
                const style = draft[key];
                const label = key === 'titleStyle' ? 'Định dạng tiêu đề' : 'Định dạng nội dung';
                return (
                  <div key={key} className="team-section">
                    <div className="strong">{label}</div>
                    <div className="grid grid-4" style={{ gap: 10, marginTop: 10 }}>
                      <Field label="Font">
                        <Select value={style.fontFamily || ''} onChange={(event) => patchStyle(key, { fontFamily: event.target.value })}>
                          {FONT_CHOICES.map((font) => (
                            <option key={font.id} value={font.id}>{font.label}</option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Cỡ chữ (px)">
                        <Input
                          type="number"
                          min={10}
                          max={72}
                          value={style.fontSize || 14}
                          onChange={(event) => patchStyle(key, { fontSize: Math.max(10, Math.min(72, Number(event.target.value) || 14)) })}
                        />
                      </Field>
                      <Field label="Màu chữ">
                        <div className="row" style={{ gap: 8 }}>
                          <input type="color" value={/^#[0-9a-f]{6}$/i.test(style.color || '') ? style.color : '#f5f7ff'} onChange={(event) => patchStyle(key, { color: event.target.value })} className="color-input" />
                          <Input value={style.color || ''} onChange={(event) => patchStyle(key, { color: event.target.value })} placeholder="#f5f7ff" />
                        </div>
                      </Field>
                      <div className="row wrap" style={{ gap: 12, alignItems: 'center', paddingTop: 24 }}>
                        <Toggle checked={Boolean(style.bold)} onChange={(value) => patchStyle(key, { bold: value })} label="Đậm" />
                        <Toggle checked={Boolean(style.italic)} onChange={(value) => patchStyle(key, { italic: value })} label="Nghiêng" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>

            <aside className="team-preview">
              <div className="eyebrow" style={{ marginBottom: 8 }}>Xem trước trực tiếp</div>
              <AnnouncementCard item={draftToAnnouncement(draft)} />
            </aside>
          </div>
        </>
      ) : (
        <>
          <PanelHead
            eyebrow="Thông báo"
            title="Quản lý thông báo"
            description="Đăng cập nhật, giải đấu, thông tin gỡ lỗi tới mọi người dùng ứng dụng."
            actions={
              <>
                <Button variant="secondary" onClick={() => void refreshList()} disabled={loading}>
                  {loading ? 'Đang tải...' : 'Tải lại'}
                </Button>
                <Button variant="primary" icon={<Plus />} onClick={() => { setNotice(''); setDraft({ ...EMPTY_DRAFT }); }}>
                  Thông báo mới
                </Button>
              </>
            }
          />

          {notice && (
            <div className="pill-note">
              <Check size={14} /><span>{notice}</span>
            </div>
          )}
          {listError && <AdminNotice kind="danger">{listError}</AdminNotice>}

          {loading && items.length === 0 && <AdminLoading text="Đang tải thông báo..." />}

          {!loading && !listError && items.length === 0 && (
            <div className="card card-pad stack" style={{ alignItems: 'center', textAlign: 'center', padding: '40px 24px' }}>
              <div className="empty-icon"><Megaphone /></div>
              <h3 style={{ fontSize: 18 }}>Chưa có thông báo</h3>
              <p className="muted small">Bấm “Thông báo mới” để đăng thông báo đầu tiên.</p>
            </div>
          )}

          <div className="ann-list">
            {items.map((item) => (
              <div key={item.id}>
                <AnnouncementCard
                  item={item}
                  actions={
                    <>
                      <Button size="sm" variant="secondary" icon={<Pencil />} onClick={() => { setNotice(''); setDraft(draftFrom(item)); }}>
                        Sửa
                      </Button>
                      {confirmDelete === item.id ? (
                        <>
                          <Button size="sm" variant="danger" onClick={() => void remove(item.id)}>Xác nhận xóa</Button>
                          <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(null)}>Hủy</Button>
                        </>
                      ) : (
                        <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => setConfirmDelete(item.id)}>
                          Xóa
                        </Button>
                      )}
                    </>
                  }
                />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
