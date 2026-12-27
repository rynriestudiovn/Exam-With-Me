import { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, RotateCcw, RotateCw, Sparkles, Upload, ZoomIn } from 'lucide-react';
import type { AvatarStyle } from '../types';
import { Button, Modal } from './ui';
import { cn } from '../lib/utils';

export const AVATAR_PRESETS: Array<{ id: string; name: string; emoji: string; bg: string }> = [
  { id: 'aurora', name: 'Cực quang', emoji: '🌌', bg: 'linear-gradient(135deg,#7c5cff,#22d3ee)' },
  { id: 'comet', name: 'Sao chổi', emoji: '🚀', bg: 'linear-gradient(135deg,#0ea5e9,#6366f1)' },
  { id: 'paw', name: 'Mèo con', emoji: '🐾', bg: 'linear-gradient(135deg,#f472b6,#fb923c)' },
  { id: 'book', name: 'Mọt sách', emoji: '📚', bg: 'linear-gradient(135deg,#f59e0b,#ef4444)' },
  { id: 'star', name: 'Ngôi sao', emoji: '⭐', bg: 'linear-gradient(135deg,#facc15,#f97316)' },
  { id: 'wave', name: 'Đại dương', emoji: '🌊', bg: 'linear-gradient(135deg,#06b6d4,#3b82f6)' },
  { id: 'leaf', name: 'Lá xanh', emoji: '🌿', bg: 'linear-gradient(135deg,#22c55e,#14b8a6)' },
  { id: 'flame', name: 'Ngọn lửa', emoji: '🔥', bg: 'linear-gradient(135deg,#f97316,#dc2626)' },
  { id: 'bulb', name: 'Ý tưởng', emoji: '💡', bg: 'linear-gradient(135deg,#eab308,#84cc16)' },
  { id: 'music', name: 'Âm nhạc', emoji: '🎧', bg: 'linear-gradient(135deg,#a855f7,#ec4899)' },
  { id: 'code', name: 'Lập trình', emoji: '💻', bg: 'linear-gradient(135deg,#334155,#0ea5e9)' },
  { id: 'crown', name: 'Vương miện', emoji: '👑', bg: 'linear-gradient(135deg,#fbbf24,#a855f7)' },
];

export function presetById(id?: string) {
  return AVATAR_PRESETS.find((item) => item.id === id) || AVATAR_PRESETS[0];
}

export function ProfileAvatar({
  avatar,
  size = 44,
  className,
  style,
}: {
  avatar: AvatarStyle;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  if (avatar.type === 'image' && avatar.dataUrl) {
    return (
      <span
        className={cn('profile-avatar', className)}
        style={{ width: size, height: size, ...style }}
      >
        <img src={avatar.dataUrl} alt="Ảnh đại diện" />
      </span>
    );
  }
  const preset = presetById(avatar.type === 'preset' ? avatar.preset : undefined);
  return (
    <span
      className={cn('profile-avatar', className)}
      style={{ width: size, height: size, background: preset.bg, fontSize: size * 0.46, ...style }}
      aria-label={`Ảnh đại diện mẫu: ${preset.name}`}
    >
      <span className="profile-avatar-emoji">{preset.emoji}</span>
    </span>
  );
}

interface CropState {
  rawDataUrl: string;
  zoom: number;
  rotation: number;
  offsetX: number;
  offsetY: number;
}

const PREVIEW_SIZE = 300;
const OUTPUT_SIZE = 512;

function drawAvatar(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  size: number,
  zoom: number,
  rotation: number,
  offsetX: number,
  offsetY: number
) {
  ctx.save();
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#10162e';
  ctx.fillRect(0, 0, size, size);
  ctx.translate(size / 2 + offsetX * size, size / 2 + offsetY * size);
  ctx.rotate((rotation * Math.PI) / 180);
  const baseScale = size / Math.min(image.width, image.height);
  const scale = baseScale * zoom;
  ctx.drawImage(image, (-image.width * scale) / 2, (-image.height * scale) / 2, image.width * scale, image.height * scale);
  ctx.restore();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Không tải được ảnh.'));
    image.src = src;
  });
}

export function AvatarPicker({
  open,
  onClose,
  value,
  onChange,
}: {
  open: boolean;
  onClose: () => void;
  value: AvatarStyle;
  onChange: (next: AvatarStyle) => void;
}) {
  const [tab, setTab] = useState<'preset' | 'upload'>('preset');
  const [crop, setCrop] = useState<CropState | null>(null);
  const [error, setError] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const cropImageRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (value.type === 'image') {
      setTab('upload');
      if (value.rawDataUrl) {
        setCrop({
          rawDataUrl: value.rawDataUrl,
          zoom: value.zoom || 1,
          rotation: value.rotation || 0,
          offsetX: value.offsetX || 0,
          offsetY: value.offsetY || 0,
        });
      } else {
        setCrop(null);
      }
    } else {
      setTab('preset');
      setCrop(null);
    }
  }, [open]);

  /* Vẽ ảnh xem trước khi thông số crop đổi */
  useEffect(() => {
    if (!crop || !canvasRef.current) return;
    let cancelled = false;
    void loadImage(crop.rawDataUrl)
      .then((image) => {
        if (cancelled || !canvasRef.current) return;
        cropImageRef.current = image;
        const ctx = canvasRef.current.getContext('2d');
        if (!ctx) return;
        drawAvatar(ctx, image, PREVIEW_SIZE, crop.zoom, crop.rotation, crop.offsetX, crop.offsetY);
      })
      .catch((err) => setError(String((err as Error).message || err)));
    return () => {
      cancelled = true;
    };
  }, [crop?.rawDataUrl, crop?.zoom, crop?.rotation, crop?.offsetX, crop?.offsetY]);

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    if (!file.type.startsWith('image/')) {
      setError('Hãy chọn tệp ảnh (PNG, JPG, WEBP...).');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError('Ảnh quá lớn (tối đa 12 MB).');
      return;
    }
    try {
      const rawDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Không đọc được ảnh.'));
        reader.readAsDataURL(file);
      });
      await loadImage(rawDataUrl);
      setCrop({ rawDataUrl, zoom: 1, rotation: 0, offsetX: 0, offsetY: 0 });
    } catch (err) {
      setError(String((err as Error).message || err));
    }
  };

  const applyCrop = async () => {
    if (!crop) {
      setError('Hãy tải ảnh lên trước.');
      return;
    }
    try {
      const image = cropImageRef.current || (await loadImage(crop.rawDataUrl));
      const canvas = document.createElement('canvas');
      canvas.width = OUTPUT_SIZE;
      canvas.height = OUTPUT_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Thiết bị không hỗ trợ xử lý ảnh.');
      drawAvatar(ctx, image, OUTPUT_SIZE, crop.zoom, crop.rotation, crop.offsetX, crop.offsetY);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      onChange({
        type: 'image',
        dataUrl,
        rawDataUrl: crop.rawDataUrl,
        zoom: crop.zoom,
        rotation: crop.rotation,
        offsetX: crop.offsetX,
        offsetY: crop.offsetY,
      });
      onClose();
    } catch (err) {
      setError(String((err as Error).message || err));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Ảnh đại diện"
      subtitle="Chọn mẫu có sẵn hoặc tải ảnh của bạn lên để cắt, phóng to, xoay."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Đóng</Button>
          {tab === 'upload' && (
            <Button variant="primary" icon={<Sparkles />} onClick={() => void applyCrop()} disabled={!crop}>
              Dùng ảnh này
            </Button>
          )}
        </>
      }
    >
      <div className="stack">
        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'preset'} className={cn('tab', tab === 'preset' && 'active')} onClick={() => setTab('preset')}>
            <Sparkles size={14} /> Mẫu có sẵn
          </button>
          <button type="button" role="tab" aria-selected={tab === 'upload'} className={cn('tab', tab === 'upload' && 'active')} onClick={() => setTab('upload')}>
            <Upload size={14} /> Tải ảnh lên
          </button>
        </div>

        {tab === 'preset' && (
          <div className="avatar-preset-grid">
            {AVATAR_PRESETS.map((preset) => {
              const selected = value.type === 'preset' && value.preset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={cn('avatar-preset', selected && 'active')}
                  onClick={() => {
                    onChange({ type: 'preset', preset: preset.id });
                    onClose();
                  }}
                  title={preset.name}
                >
                  <span className="profile-avatar" style={{ width: 66, height: 66, background: preset.bg, fontSize: 30 }}>
                    <span className="profile-avatar-emoji">{preset.emoji}</span>
                  </span>
                  <span className="tiny">{preset.name}</span>
                </button>
              );
            })}
          </div>
        )}

        {tab === 'upload' && (
          <div className="avatar-crop-layout">
            <div className="avatar-crop-stage">
              {crop ? (
                <>
                  <canvas
                    ref={canvasRef}
                    width={PREVIEW_SIZE}
                    height={PREVIEW_SIZE}
                    className="avatar-crop-canvas"
                    onPointerDown={(event) => {
                      event.currentTarget.setPointerCapture(event.pointerId);
                      dragRef.current = { x: event.clientX, y: event.clientY, ox: crop.offsetX, oy: crop.offsetY };
                    }}
                    onPointerMove={(event) => {
                      if (!dragRef.current) return;
                      const dx = (event.clientX - dragRef.current.x) / PREVIEW_SIZE;
                      const dy = (event.clientY - dragRef.current.y) / PREVIEW_SIZE;
                      setCrop((prev) =>
                        prev
                          ? {
                              ...prev,
                              offsetX: Math.max(-1.5, Math.min(1.5, dragRef.current!.ox + dx)),
                              offsetY: Math.max(-1.5, Math.min(1.5, dragRef.current!.oy + dy)),
                            }
                          : prev
                      );
                    }}
                    onPointerUp={() => {
                      dragRef.current = null;
                    }}
                    onPointerCancel={() => {
                      dragRef.current = null;
                    }}
                  />
                  <span className="avatar-crop-ring" aria-hidden="true" />
                  <div className="tiny muted" style={{ textAlign: 'center', marginTop: 6 }}>Kéo ảnh để căn vị trí · vùng tròn là ảnh đại diện</div>
                </>
              ) : (
                <div className="avatar-crop-empty">
                  <ImageIcon size={28} />
                  <div className="small muted">Chưa có ảnh. Hãy tải ảnh của bạn lên.</div>
                </div>
              )}
            </div>

            <div className="stack">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(event) => {
                  void pickFile(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
              <Button variant="secondary" icon={<Upload />} onClick={() => fileRef.current?.click()}>
                {crop ? 'Chọn ảnh khác' : 'Tải ảnh lên'}
              </Button>

              <div className="field">
                <span className="label"><ZoomIn size={13} /> Phóng to ({Math.round((crop?.zoom || 1) * 100)}%)</span>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.01}
                  value={crop?.zoom || 1}
                  disabled={!crop}
                  onChange={(event) => setCrop((prev) => (prev ? { ...prev, zoom: Number(event.target.value) } : prev))}
                />
              </div>

              <div className="field">
                <span className="label">Xoay ({crop?.rotation || 0}°)</span>
                <div className="row" style={{ gap: 8 }}>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<RotateCcw />}
                    disabled={!crop}
                    onClick={() => setCrop((prev) => (prev ? { ...prev, rotation: prev.rotation - 90 } : prev))}
                  >
                    Trái 90°
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<RotateCw />}
                    disabled={!crop}
                    onClick={() => setCrop((prev) => (prev ? { ...prev, rotation: prev.rotation + 90 } : prev))}
                  >
                    Phải 90°
                  </Button>
                </div>
              </div>

              <div className="field">
                <span className="label">Vị trí</span>
                <div className="grid grid-2" style={{ gap: 10 }}>
                  <label className="tiny muted">
                    Ngang
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.01}
                      value={crop?.offsetX || 0}
                      disabled={!crop}
                      onChange={(event) => setCrop((prev) => (prev ? { ...prev, offsetX: Number(event.target.value) } : prev))}
                    />
                  </label>
                  <label className="tiny muted">
                    Dọc
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.01}
                      value={crop?.offsetY || 0}
                      disabled={!crop}
                      onChange={(event) => setCrop((prev) => (prev ? { ...prev, offsetY: Number(event.target.value) } : prev))}
                    />
                  </label>
                </div>
              </div>

              <Button
                size="sm"
                variant="ghost"
                disabled={!crop}
                onClick={() => setCrop((prev) => (prev ? { ...prev, zoom: 1, rotation: 0, offsetX: 0, offsetY: 0 } : prev))}
              >
                Đặt lại vị trí
              </Button>
              {error && <div className="pill-note danger"><span>{error}</span></div>}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
