import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ExternalLink as ExternalIcon,
  Image as ImageIcon,
  Link2,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  UserRound,
} from 'lucide-react';
import type { ProfileCover, UserProfile } from '../types';
import { useAppStore } from '../store';
import { defaultProfile, uid } from '../lib/utils';
import { compressImageFile } from '../lib/announcements';
import { AvatarPicker, ProfileAvatar } from '../components/AvatarPicker';
import { Badge, Button, ExternalLink, Field, Input, PageHead, Textarea } from '../components/ui';

const COVER_PRESETS: Array<{ id: string; label: string; color: string; color2: string }> = [
  { id: 'violet', label: 'Tím – Lam', color: '#7c5cff', color2: '#22d3ee' },
  { id: 'sunset', label: 'Hoàng hôn', color: '#f97316', color2: '#ec4899' },
  { id: 'ocean', label: 'Đại dương', color: '#0ea5e9', color2: '#14b8a6' },
  { id: 'forest', label: 'Rừng xanh', color: '#22c55e', color2: '#84cc16' },
  { id: 'royal', label: 'Hoàng gia', color: '#6366f1', color2: '#a855f7' },
  { id: 'rose', label: 'Hồng đào', color: '#fb7185', color2: '#facc15' },
];

const BIO_MAX = 300;

function renderBio(text: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const regex = /(https?:\/\/[^\s<>()]+[^\s<>().,;:!?]|(?:www\.)[^\s<>()]+[^\s<>().,;:!?])/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let index = 0;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) out.push(text.slice(last, match.index));
    const raw = match[0];
    const href = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    out.push(
      <ExternalLink key={`bio-${index}`} href={href}>
        {raw}
      </ExternalLink>
    );
    last = match.index + raw.length;
    index += 1;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function coverStyle(cover: ProfileCover): React.CSSProperties {
  if (cover.type === 'image' && cover.dataUrl) {
    return {
      backgroundImage: `linear-gradient(180deg, rgba(6,10,24,.18), rgba(6,10,24,.62)), url("${cover.dataUrl}")`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    };
  }
  return {
    backgroundImage: `linear-gradient(135deg, ${cover.color || '#7c5cff'}, ${cover.color2 || cover.color || '#22d3ee'})`,
  };
}

export function Profile() {
  const profile = useAppStore((state) => state.profile);
  const updateProfile = useAppStore((state) => state.updateProfile);
  const toast = useAppStore((state) => state.toast);
  const [draft, setDraft] = useState<UserProfile>(profile);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [error, setError] = useState('');
  const coverFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(profile);
  }, [profile.updatedAt]);

  const patch = (value: Partial<UserProfile>) => setDraft((prev) => ({ ...prev, ...value }));

  const addLink = () => patch({ links: [...draft.links, { id: uid('lnk'), label: '', url: '' }] });

  const save = () => {
    const name = draft.displayName.trim();
    if (!name) {
      setError('Tên hiển thị không được để trống.');
      return;
    }
    if (draft.bio.length > BIO_MAX) {
      setError(`Mô tả tối đa ${BIO_MAX} kí tự.`);
      return;
    }
    setError('');
    const cleanLinks = draft.links
      .map((link) => ({ ...link, label: link.label.trim(), url: link.url.trim() }))
      .filter((link) => link.url && /^https?:\/\//i.test(link.url));
    updateProfile({
      ...draft,
      displayName: name,
      tagline: (draft.tagline || '').trim(),
      bio: draft.bio.slice(0, BIO_MAX),
      links: cleanLinks,
    });
    toast('Đã lưu hồ sơ cá nhân.', 'success');
  };

  const reset = () => {
    setDraft(profile);
    setError('');
  };

  const uploadCover = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      if (!file.type.startsWith('image/')) throw new Error('Hãy chọn tệp ảnh.');
      const dataUrl = await compressImageFile(file, 1500, 0.82);
      patch({ cover: { type: 'image', dataUrl } });
    } catch (err) {
      setError(String((err as Error).message || err));
    }
  };

  const bioRemaining = BIO_MAX - draft.bio.length;

  return (
    <div>
      <PageHead
        eyebrow="Hồ sơ cá nhân"
        title="Hồ sơ của bạn"
        description="Tùy chỉnh ảnh đại diện, ảnh nền, tên, mô tả và liên kết. Hồ sơ được lưu trên thiết bị của bạn."
        actions={
          <>
            <Button variant="ghost" icon={<RotateCcw />} onClick={reset}>Hoàn tác</Button>
            <Button variant="primary" icon={<Save />} onClick={save}>Lưu hồ sơ</Button>
          </>
        }
      />

      {error && (
        <div className="pill-note danger" style={{ marginBottom: 14 }}>
          <span>{error}</span>
        </div>
      )}

      <div className="profile-layout">
        {/* Live preview */}
        <aside className="profile-preview-wrap">
          <div className="eyebrow" style={{ marginBottom: 8 }}>Xem trước</div>
          <div className="profile-card">
            <div className="profile-cover" style={coverStyle(draft.cover)} />
            <div className="profile-body">
              <button
                type="button"
                className="profile-avatar-wrap"
                onClick={() => setAvatarOpen(true)}
                title="Đổi ảnh đại diện"
              >
                <ProfileAvatar avatar={draft.avatar} size={96} />
                <span className="profile-avatar-edit"><Camera size={15} /></span>
              </button>
              <div className="profile-display-name">{draft.displayName.trim() || 'Tên của bạn'}</div>
              {draft.tagline?.trim() && <div className="profile-tagline">{draft.tagline}</div>}
              {draft.bio.trim() && <p className="profile-bio">{renderBio(draft.bio)}</p>}
              {draft.links.filter((link) => link.url.trim()).length > 0 && (
                <div className="profile-links">
                  {draft.links
                    .filter((link) => link.url.trim())
                    .map((link) => {
                      const url = /^https?:\/\//i.test(link.url.trim()) ? link.url.trim() : `https://${link.url.trim()}`;
                      return (
                        <ExternalLink key={link.id} href={url} className="profile-link">
                          <ExternalIcon size={13} />
                          <span>{link.label.trim() || link.url.trim()}</span>
                        </ExternalLink>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
          <p className="tiny muted" style={{ marginTop: 10, lineHeight: 1.6 }}>
            Tên luôn hiển thị <strong>in đậm</strong> với font Noto Sans. Liên kết và địa chỉ web trong mô tả được gạch chân, bấm để mở.
          </p>
        </aside>

        {/* Editor */}
        <div className="stack">
          <section className="card card-pad stack">
            <div className="row" style={{ gap: 8 }}>
              <span className="stat-icon"><UserRound /></span>
              <div>
                <div className="eyebrow">Thông tin</div>
                <h3 style={{ fontSize: 18, marginTop: 2 }}>Tên và mô tả</h3>
              </div>
            </div>
            <div className="grid grid-2" style={{ gap: 12 }}>
              <Field label="Tên hiển thị" required hint="Luôn in đậm, font Noto Sans (Google Fonts).">
                <Input
                  value={draft.displayName}
                  maxLength={60}
                  onChange={(event) => patch({ displayName: event.target.value })}
                  placeholder="Nhập tên của bạn..."
                />
              </Field>
              <Field label="Dòng giới thiệu ngắn" hint="Ví dụ: Học sinh lớp 12 · Mục tiêu IELTS 7.5">
                <Input
                  value={draft.tagline || ''}
                  maxLength={80}
                  onChange={(event) => patch({ tagline: event.target.value })}
                  placeholder="Vai trò hoặc mục tiêu của bạn..."
                />
              </Field>
            </div>
            <Field
              label="Mô tả"
              hint={`Tối đa ${BIO_MAX} kí tự. Dán link https://... để link được gạch chân và bấm được.`}
            >
              <Textarea
                rows={4}
                value={draft.bio}
                maxLength={BIO_MAX}
                onChange={(event) => patch({ bio: event.target.value.slice(0, BIO_MAX) })}
                placeholder="Giới thiệu ngắn về bạn, sở thích, mục tiêu học tập..."
              />
              <span className={`tiny ${bioRemaining < 30 ? 'text-warning' : 'muted'}`} style={{ alignSelf: 'flex-end' }}>
                {draft.bio.length}/{BIO_MAX} kí tự
              </span>
            </Field>
          </section>

          <section className="card card-pad stack">
            <div className="between wrap">
              <div className="row" style={{ gap: 8 }}>
                <span className="stat-icon"><Link2 /></span>
                <div>
                  <div className="eyebrow">Liên kết</div>
                  <h3 style={{ fontSize: 18, marginTop: 2 }}>Trang web, mạng xã hội</h3>
                </div>
              </div>
              <Button size="sm" variant="secondary" icon={<Plus />} onClick={addLink}>Thêm liên kết</Button>
            </div>
            {draft.links.length === 0 && (
              <p className="small muted">Chưa có liên kết. Thêm link để hiển thị trên hồ sơ (gạch chân, bấm mở được).</p>
            )}
            {draft.links.map((link, idx) => (
              <div key={link.id} className="profile-link-row">
                <span className="builder-qnum">{idx + 1}</span>
                <Input
                  placeholder="Tên hiển thị (ví dụ: Facebook)"
                  value={link.label}
                  onChange={(event) => patch({ links: draft.links.map((item) => (item.id === link.id ? { ...item, label: event.target.value } : item)) })}
                />
                <Input
                  placeholder="https://..."
                  value={link.url}
                  onChange={(event) => patch({ links: draft.links.map((item) => (item.id === link.id ? { ...item, url: event.target.value } : item)) })}
                />
                <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => patch({ links: draft.links.filter((item) => item.id !== link.id) })}>
                  Xóa
                </Button>
              </div>
            ))}
          </section>

          <section className="card card-pad stack">
            <div className="row" style={{ gap: 8 }}>
              <span className="stat-icon"><ImageIcon /></span>
              <div>
                <div className="eyebrow">Hình ảnh</div>
                <h3 style={{ fontSize: 18, marginTop: 2 }}>Ảnh đại diện và ảnh nền</h3>
              </div>
            </div>

            <div className="row wrap" style={{ gap: 16, alignItems: 'center' }}>
              <ProfileAvatar avatar={draft.avatar} size={72} />
              <div className="grow" style={{ minWidth: 220 }}>
                <div className="strong">Ảnh đại diện</div>
                <div className="small muted" style={{ marginTop: 3 }}>
                  Dùng mẫu có sẵn hoặc tải ảnh lên để cắt, phóng to, xoay.
                </div>
              </div>
              <Button variant="secondary" icon={<Camera />} onClick={() => setAvatarOpen(true)}>
                Chỉnh ảnh đại diện
              </Button>
            </div>

            <div className="divider" />

            <div>
              <div className="strong"><Palette size={15} /> Ảnh nền phía sau ảnh đại diện và tên</div>
              <div className="small muted" style={{ marginTop: 3 }}>Chọn một dải màu có sẵn, tự phối hai màu, hoặc dùng ảnh của bạn.</div>
              <div className="cover-preset-grid">
                {COVER_PRESETS.map((preset) => {
                  const active = draft.cover.type === 'color' && draft.cover.color === preset.color && draft.cover.color2 === preset.color2;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={`cover-preset ${active ? 'active' : ''}`}
                      style={{ background: `linear-gradient(135deg, ${preset.color}, ${preset.color2})` }}
                      title={preset.label}
                      onClick={() => patch({ cover: { type: 'color', color: preset.color, color2: preset.color2 } })}
                    >
                      {active && <Check size={16} />}
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-2" style={{ gap: 12, marginTop: 12 }}>
                <Field label="Màu 1 (gradient)">
                  <div className="row" style={{ gap: 8 }}>
                    <input
                      type="color"
                      className="color-input"
                      value={draft.cover.type === 'color' ? draft.cover.color || '#7c5cff' : '#7c5cff'}
                      onChange={(event) => patch({ cover: { type: 'color', color: event.target.value, color2: draft.cover.color2 || '#22d3ee' } })}
                    />
                    <Input
                      value={draft.cover.type === 'color' ? draft.cover.color || '' : ''}
                      placeholder="#7c5cff"
                      onChange={(event) => patch({ cover: { type: 'color', color: event.target.value, color2: draft.cover.color2 || '#22d3ee' } })}
                    />
                  </div>
                </Field>
                <Field label="Màu 2 (gradient)">
                  <div className="row" style={{ gap: 8 }}>
                    <input
                      type="color"
                      className="color-input"
                      value={draft.cover.type === 'color' ? draft.cover.color2 || '#22d3ee' : '#22d3ee'}
                      onChange={(event) => patch({ cover: { type: 'color', color: draft.cover.color || '#7c5cff', color2: event.target.value } })}
                    />
                    <Input
                      value={draft.cover.type === 'color' ? draft.cover.color2 || '' : ''}
                      placeholder="#22d3ee"
                      onChange={(event) => patch({ cover: { type: 'color', color: draft.cover.color || '#7c5cff', color2: event.target.value } })}
                    />
                  </div>
                </Field>
              </div>
              <div className="row wrap" style={{ gap: 8, marginTop: 12 }}>
                <input
                  ref={coverFileRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(event) => {
                    void uploadCover(event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
                <Button variant="secondary" icon={<ImageIcon />} onClick={() => coverFileRef.current?.click()}>
                  {draft.cover.type === 'image' ? 'Đổi ảnh nền' : 'Dùng ảnh nền'}
                </Button>
                {draft.cover.type === 'image' && (
                  <Button variant="ghost" icon={<Trash2 />} onClick={() => patch({ cover: { type: 'color', color: '#7c5cff', color2: '#22d3ee' } })}>
                    Bỏ ảnh nền
                  </Button>
                )}
                <Badge tone="violet">Ảnh nền hiện sau ảnh đại diện và tên</Badge>
              </div>
            </div>
          </section>

          <div className="row wrap between">
            <span className="tiny muted">Mẹo: bấm vào ảnh đại diện ở khung xem trước để đổi nhanh.</span>
            <Button variant="primary" icon={<Save />} onClick={save}>Lưu hồ sơ</Button>
          </div>
        </div>
      </div>

      <AvatarPicker
        open={avatarOpen}
        onClose={() => setAvatarOpen(false)}
        value={draft.avatar}
        onChange={(avatar) => patch({ avatar })}
      />
    </div>
  );
}

export function resetProfileDraft(): UserProfile {
  return defaultProfile();
}
