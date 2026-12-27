import { useEffect, useState } from 'react';
import {
  Bug,
  ExternalLink,
  Megaphone,
  Pin,
  Play,
  RefreshCw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { Announcement, AnnouncementStyle } from '../types';
import { Badge, ExternalLink as ExternalAnchor, LogoMark, RichText } from './ui';
import {
  fetchTikTokThumbnail,
  linkHost,
  linkLogo,
  parseVideoLink,
} from '../lib/announcements';

export const ANNOUNCEMENT_CATEGORY_META: Record<
  Announcement['category'],
  { label: string; tone: string; icon: React.ReactNode }
> = {
  update: { label: 'Cập nhật', tone: 'cyan', icon: <Sparkles size={12} /> },
  tournament: { label: 'Giải đấu', tone: 'amber', icon: <Trophy size={12} /> },
  bugfix: { label: 'Gỡ lỗi', tone: 'rose', icon: <Bug size={12} /> },
  announcement: { label: 'Thông báo', tone: 'violet', icon: <Megaphone size={12} /> },
};

export const FONT_CHOICES: Array<{ id: string; label: string; css: string }> = [
  { id: '', label: 'Mặc định ứng dụng', css: '' },
  { id: 'Noto Sans', label: 'Noto Sans', css: '"Noto Sans", "Be Vietnam Pro", sans-serif' },
  { id: 'Be Vietnam Pro', label: 'Be Vietnam Pro', css: '"Be Vietnam Pro", sans-serif' },
  { id: 'Sora', label: 'Sora', css: '"Sora", sans-serif' },
  { id: 'Georgia', label: 'Georgia (có chân)', css: 'Georgia, "Times New Roman", serif' },
  { id: 'JetBrains Mono', label: 'JetBrains Mono (đơn cách)', css: '"JetBrains Mono", Consolas, monospace' },
];

export function fontCss(family?: string): string | undefined {
  if (!family) return undefined;
  const found = FONT_CHOICES.find((item) => item.id === family);
  return found?.css || family;
}

export function announcementStyleToCss(style?: AnnouncementStyle): React.CSSProperties {
  if (!style) return {};
  const out: React.CSSProperties = {};
  if (style.fontFamily) out.fontFamily = fontCss(style.fontFamily);
  if (style.fontSize) out.fontSize = style.fontSize;
  if (style.color) out.color = style.color;
  if (style.bold) out.fontWeight = 800;
  if (style.italic) out.fontStyle = 'italic';
  return out;
}

function formatDate(value?: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function AnnouncementCard({
  item,
  actions,
  compact,
}: {
  item: Announcement;
  actions?: React.ReactNode;
  compact?: boolean;
}) {
  const meta = ANNOUNCEMENT_CATEGORY_META[item.category] || ANNOUNCEMENT_CATEGORY_META.announcement;
  const accent = item.accentColor || '#7c5cff';
  const video = item.videoUrl ? parseVideoLink(item.videoUrl) : null;
  const [tiktokThumb, setTiktokThumb] = useState('');

  useEffect(() => {
    if (video && video.provider === 'tiktok' && !video.thumbnail) {
      let alive = true;
      void fetchTikTokThumbnail(video.url).then((thumb) => {
        if (alive) setTiktokThumb(thumb);
      });
      return () => {
        alive = false;
      };
    }
    setTiktokThumb('');
    return undefined;
  }, [video?.url, video?.provider, video?.thumbnail]);

  const coverThumb = video ? (video.provider === 'youtube' ? video.thumbnail : tiktokThumb) : '';
  const backgroundStyle: React.CSSProperties = {
    borderColor: `color-mix(in srgb, ${accent} 42%, transparent)`,
    backgroundColor: item.backgroundColor || undefined,
    backgroundImage: item.backgroundImage
      ? `linear-gradient(180deg, rgba(6,10,24,.72), rgba(6,10,24,.9)), url("${item.backgroundImage}")`
      : undefined,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  };

  return (
    <article
      className={`card ann-card ${compact ? 'compact' : ''}`}
      style={backgroundStyle}
    >
      <div className="ann-head">
        <div className="ann-team">
          <span className="ann-logo">
            {item.logoUrl ? <img src={item.logoUrl} alt="Logo đội ngũ" /> : <LogoMark size={34} />}
          </span>
          <div className="ann-team-text">
            <div className="ann-team-name">Rynrie Studio | VN</div>
            <div className="ann-team-tag">
              <Badge tone="violet">Đội ngũ nhà phát triển</Badge>
            </div>
          </div>
        </div>
        <div className="row wrap" style={{ gap: 6 }}>
          {item.pinned && (
            <span className="ann-pin"><Pin size={12} /> Ghim</span>
          )}
          <Badge tone={meta.tone} icon={meta.icon}>{meta.label}</Badge>
          {!item.published && <Badge tone="slate">Bản nháp</Badge>}
        </div>
      </div>

      {item.imageUrl && (
        <div className="ann-image">
          <img src={item.imageUrl} alt={item.title} loading="lazy" />
        </div>
      )}

      <h3 className="ann-title" style={announcementStyleToCss(item.titleStyle)}>{item.title}</h3>
      {item.summary && <p className="ann-summary">{item.summary}</p>}

      {item.body && (
        <div className="ann-body" style={announcementStyleToCss(item.bodyStyle)}>
          <RichText text={item.body} />
        </div>
      )}

      {item.videoUrl && (
        <a
          className="ann-video"
          href={item.videoUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(event) => {
            if (window.desktop) {
              event.preventDefault();
              void window.desktop.openExternal?.(item.videoUrl!);
            }
          }}
        >
          {coverThumb ? (
            <img src={coverThumb} alt="Video" loading="lazy" />
          ) : (
            <span className="ann-video-fallback">
              {video?.provider === 'tiktok' ? 'TikTok' : 'Video'}
            </span>
          )}
          <span className="ann-video-play"><Play size={22} fill="currentColor" /></span>
          <span className="ann-video-label">
            {video?.provider === 'youtube' ? 'Xem trên YouTube' : video?.provider === 'tiktok' ? 'Xem trên TikTok' : 'Mở video'}
          </span>
        </a>
      )}

      {item.links.length > 0 && (
        <div className="ann-links">
          {item.links.map((link) => {
            const videoLink = parseVideoLink(link.url);
            const logo = linkLogo(link.url);
            return (
              <ExternalAnchor key={link.id} href={link.url} className="ann-link">
                {logo ? (
                  <img className="ann-link-logo" src={logo} alt="" loading="lazy" />
                ) : (
                  <ExternalLink size={14} />
                )}
                <span className="ann-link-text">
                  <span className="ann-link-host">
                    {videoLink ? (videoLink.provider === 'youtube' ? 'YouTube' : 'TikTok') : linkHost(link.url)}
                  </span>
                  <span className="ann-link-url">{link.url}</span>
                </span>
                <ExternalLink size={13} className="ann-link-go" />
              </ExternalAnchor>
            );
          })}
        </div>
      )}

      <div className="ann-foot">
        <span className="tiny muted">
          {item.author || 'Rynrie Studio | VN'} · {formatDate(item.updatedAt || item.createdAt)}
        </span>
        {actions && <div className="row" style={{ gap: 6 }}>{actions}</div>}
      </div>
    </article>
  );
}

export function AnnouncementRefreshButton({ onClick, busy }: { onClick: () => void; busy?: boolean }) {
  return (
    <button type="button" className="btn btn-secondary btn-sm" onClick={onClick} disabled={busy}>
      <RefreshCw size={14} className={busy ? 'spin' : ''} /> Tải lại
    </button>
  );
}
