import { useRef, useState } from 'react';
import { FileAudio, FileVideo, Image as ImageIcon, Link2, Plus, Trash2, Upload } from 'lucide-react';
import type { MediaItem, MediaKind } from '../types';
import { fileToDataUrl, uid } from '../lib/utils';
import { useAppStore } from '../store';
import { Button, IconButton, Input, Select } from './ui';

const MAX_MEDIA_SIZE = 25 * 1024 * 1024;

export function MediaManager({
  media,
  onChange,
  label = 'Học liệu đính kèm',
  hint,
}: {
  media: MediaItem[];
  onChange: (media: MediaItem[]) => void;
  label?: string;
  hint?: string;
}) {
  const toast = useAppStore((state) => state.toast);
  const imageInput = useRef<HTMLInputElement>(null);
  const audioInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const [showUrl, setShowUrl] = useState(false);
  const [url, setUrl] = useState('');
  const [urlKind, setUrlKind] = useState<MediaKind>('image');

  const addFiles = async (files: FileList | null, kind: MediaKind) => {
    if (!files || !files.length) return;
    const next = [...media];
    for (const file of Array.from(files)) {
      if (file.size > MAX_MEDIA_SIZE) {
        toast(`Tệp "${file.name}" vượt quá 25 MB. Hãy dùng URL thay thế.`, 'error');
        continue;
      }
      try {
        const data = await fileToDataUrl(file);
        next.push({ id: uid('media'), kind, name: file.name, data });
      } catch {
        toast(`Không đọc được tệp "${file.name}".`, 'error');
      }
    }
    onChange(next);
    if (imageInput.current) imageInput.current.value = '';
    if (audioInput.current) audioInput.current.value = '';
    if (videoInput.current) videoInput.current.value = '';
  };

  const addUrl = () => {
    const value = url.trim();
    if (!value) return;
    if (!/^https?:\/\//i.test(value) && !value.startsWith('data:')) {
      toast('URL cần bắt đầu bằng http:// hoặc https://.', 'error');
      return;
    }
    onChange([...media, { id: uid('media'), kind: urlKind, name: 'Liên kết', url: value }]);
    setUrl('');
    setShowUrl(false);
  };

  const remove = (id: string) => onChange(media.filter((item) => item.id !== id));

  return (
    <div className="media-manager">
      <div className="between">
        <div>
          <div className="label">{label}</div>
          <div className="hint">{hint || 'Thêm ảnh, audio hoặc video bằng tệp từ máy hoặc dán liên kết. Tối đa 25 MB mỗi tệp.'}</div>
        </div>
        <div className="row wrap">
          <Button size="sm" variant="secondary" icon={<ImageIcon />} onClick={() => imageInput.current?.click()}>
            Ảnh
          </Button>
          <Button size="sm" variant="secondary" icon={<FileAudio />} onClick={() => audioInput.current?.click()}>
            Audio
          </Button>
          <Button size="sm" variant="secondary" icon={<FileVideo />} onClick={() => videoInput.current?.click()}>
            Video
          </Button>
          <Button size="sm" variant="ghost" icon={<Link2 />} onClick={() => setShowUrl((v) => !v)}>
            URL
          </Button>
        </div>
      </div>

      <input
        ref={imageInput}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(event) => void addFiles(event.target.files, 'image')}
      />
      <input
        ref={audioInput}
        type="file"
        accept="audio/*"
        hidden
        onChange={(event) => void addFiles(event.target.files, 'audio')}
      />
      <input
        ref={videoInput}
        type="file"
        accept="video/*"
        hidden
        onChange={(event) => void addFiles(event.target.files, 'video')}
      />

      {showUrl && (
        <div className="row wrap" style={{ alignItems: 'flex-end' }}>
          <div style={{ width: 120 }}>
            <Select value={urlKind} onChange={(event) => setUrlKind(event.target.value as MediaKind)}>
              <option value="image">Ảnh</option>
              <option value="audio">Audio</option>
              <option value="video">Video</option>
            </Select>
          </div>
          <div className="grow" style={{ minWidth: 200 }}>
            <Input
              placeholder="https://... (ảnh, audio hoặc video)"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  addUrl();
                }
              }}
            />
          </div>
          <Button size="sm" variant="primary" icon={<Plus />} onClick={addUrl}>
            Thêm
          </Button>
        </div>
      )}

      {media.length > 0 && (
        <div className="stack-sm">
          {media.map((item) => (
            <div key={item.id} className="media-item-row">
              {item.kind === 'image' && (item.url || item.data) ? (
                <img src={item.url || item.data} alt={item.name || 'Ảnh'} />
              ) : (
                <span className="doc-icon" style={{ width: 36, height: 36 }}>
                  {item.kind === 'audio' ? <FileAudio /> : item.kind === 'video' ? <FileVideo /> : <ImageIcon />}
                </span>
              )}
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="strong line-clamp-1">{item.name || (item.kind === 'image' ? 'Hình ảnh' : item.kind === 'audio' ? 'Audio' : 'Video')}</div>
                <div className="tiny muted line-clamp-1">
                  {item.url || (item.data ? `Tệp đính kèm (${item.kind})` : '')}
                </div>
              </div>
              {item.kind === 'audio' && (item.url || item.data) && (
                <audio controls src={item.url || item.data} style={{ height: 32, maxWidth: 180 }} />
              )}
              <IconButton label="Xóa học liệu" onClick={() => remove(item.id)}>
                <Trash2 />
              </IconButton>
            </div>
          ))}
        </div>
      )}

      {media.length === 0 && (
        <div className="tiny muted" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Upload size={13} /> Chưa có học liệu nào. Bạn có thể thêm ảnh minh họa, file nghe hoặc video.
        </div>
      )}
    </div>
  );
}
