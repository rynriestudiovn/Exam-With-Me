import { useMemo, useRef, useState } from 'react';
import {
  Camera,
  ImagePlus,
  PencilRuler,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import type { EssayAnswer as EssayAnswerType, EssayPaper, EssayQuestion, PaperKind } from '../types';
import {
  FONT_OPTIONS,
  PAPER_LABELS,
  cn,
  countWords,
  essayPaperDefaults,
  fileToDataUrl,
  sanitizeRichHtml,
} from '../lib/utils';
import { Badge, Button, RichText, Select } from './ui';
import { RichTextEditor, type RichTextEditorHandle } from './RichTextEditor';
import { DrawingPad } from './DrawingPad';
import { PhoneSnap } from './PhoneSnap';

const MAX_IMAGE_SIZE = 15 * 1024 * 1024;
const PAPER_KINDS: PaperKind[] = ['a4', 'lined', 'grid', 'exam', 'note'];

function paperBackgroundFor(kind: PaperKind): string {
  if (kind === 'note') return '#fff9c4';
  if (kind === 'exam') return '#fffdf6';
  return '#ffffff';
}

function paperClass(kind: PaperKind): string {
  return `paper-thumb paper-thumb-${kind}`;
}

function textToHtml(text: string): string {
  if (!text.trim()) return '';
  return text
    .split(/\n{2,}/)
    .map((block) =>
      `<div>${block
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\n/g, '<br>')}</div>`
    )
    .join('');
}

export function EssayAnswer({
  question,
  value,
  onChange,
  defaultPaper,
}: {
  question: EssayQuestion;
  value: EssayAnswerType | undefined;
  onChange: (answer: EssayAnswerType) => void;
  defaultPaper?: EssayPaper;
}) {
  const essay: EssayAnswerType = value && typeof value === 'object' ? value : { text: '', images: [] };
  const images = essay.images || [];
  const hasStarted = Boolean(essay.paper || essay.html || essay.text?.trim());
  const paper = essayPaperDefaults(essay.paper || defaultPaper);

  const [showDrawing, setShowDrawing] = useState(false);
  const [showPhone, setShowPhone] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<RichTextEditorHandle | null>(null);

  const words = useMemo(() => countWords(essay.text || ''), [essay.text]);

  const patch = (next: Partial<EssayAnswerType>) => onChange({ ...essay, images, ...next });

  const choosePaper = (kind: PaperKind) => {
    const nextPaper: EssayPaper = {
      ...paper,
      kind,
      background: paperBackgroundFor(kind),
    };
    patch({ paper: nextPaper });
  };

  const patchPaper = (next: Partial<EssayPaper>) => {
    patch({ paper: { ...paper, ...next } });
  };

  const addImages = (dataUrls: string[]) => {
    if (!dataUrls.length) return;
    patch({ images: [...images, ...dataUrls] });
  };

  const addFiles = async (files: FileList | null) => {
    if (!files || !files.length) return;
    const accepted: string[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      if (file.size > MAX_IMAGE_SIZE) continue;
      try {
        accepted.push(await fileToDataUrl(file));
      } catch {
        // bỏ qua tệp lỗi
      }
    }
    addImages(accepted);
    if (fileRef.current) fileRef.current.value = '';
    if (cameraRef.current) cameraRef.current.value = '';
  };

  const initialHtml = essay.html || textToHtml(essay.text || '');

  return (
    <div className="stack" style={{ marginTop: 18 }}>
      {!hasStarted ? (
        <div className="paper-chooser">
          <div className="between wrap" style={{ gap: 8 }}>
            <div>
              <div className="label">Chọn giấy viết trước khi làm bài</div>
              <div className="hint">Chọn loại giấy phù hợp (A4, kẻ ngang, ô ly, giấy thi, giấy note). Bạn có thể đổi màu giấy, phông chữ sau khi bắt đầu viết.</div>
            </div>
          </div>
          <div className="paper-grid">
            {PAPER_KINDS.map((kind) => (
              <button key={kind} type="button" className={paperClass(kind)} onClick={() => choosePaper(kind)}>
                <span className="paper-thumb-sheet" style={{ background: paperBackgroundFor(kind) }} />
                <span className="small strong">{PAPER_LABELS[kind]}</span>
              </button>
            ))}
          </div>
          <div className="tiny muted">Bấm vào một loại giấy để mở trang viết.</div>
        </div>
      ) : (
        <>
          <div className="paper-options">
            <Select
              value={paper.kind}
              onChange={(event) => choosePaper(event.target.value as PaperKind)}
              style={{ width: 150, padding: '6px 9px', fontSize: 12.5 }}
              title="Loại giấy"
            >
              {PAPER_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {PAPER_LABELS[kind]}
                </option>
              ))}
            </Select>
            <label className="row" style={{ gap: 5, fontSize: 12 }}>
              <span className="muted">Màu giấy</span>
              <input
                type="color"
                value={paper.background || '#ffffff'}
                onChange={(event) => patchPaper({ background: event.target.value })}
                style={{ width: 30, height: 26, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
              />
            </label>
            <Select
              value={paper.fontFamily || ''}
              onChange={(event) => patchPaper({ fontFamily: event.target.value })}
              style={{ width: 140, padding: '6px 9px', fontSize: 12.5 }}
              title="Phông chữ mặc định"
            >
              {FONT_OPTIONS.filter((font) => font.value).map((font) => (
                <option key={font.value} value={font.value}>
                  {font.label}
                </option>
              ))}
            </Select>
            <label className="row" style={{ gap: 5, fontSize: 12 }}>
              <span className="muted">Chữ</span>
              <input
                type="color"
                value={paper.textColor || '#1a2233'}
                onChange={(event) => patchPaper({ textColor: event.target.value })}
                style={{ width: 30, height: 26, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
              />
            </label>
            <div className="row grow" style={{ justifyContent: 'flex-end', gap: 8 }}>
              {question.minWords ? (
                <span className={cn('tiny', words >= question.minWords ? 'text-success' : 'muted')}>
                  {words}/{question.minWords} từ {words >= question.minWords ? '✓' : ''}
                </span>
              ) : (
                <span className="tiny muted">{words} từ</span>
              )}
            </div>
          </div>

          <RichTextEditor
            value={initialHtml}
            paper={paper}
            minHeight={420}
            placeholder="Viết bài làm của bạn tại đây. Hỗ trợ công thức LaTeX trong $...$ hoặc $$...$$."
            handleRef={editorRef}
            onChange={(html, text) =>
              patch({ html: sanitizeRichHtml(html), text })
            }
          />

          {/\$|\\\(|\\\[/.test(essay.text || '') && (
            <div className="essay-preview">
              <span className="label">Xem trước công thức LaTeX</span>
              <RichText text={essay.text} />
            </div>
          )}
        </>
      )}

      <div className="media-manager">
        <div className="between wrap">
          <div>
            <div className="label row" style={{ gap: 6 }}>
              Hình ảnh / hình vẽ bài làm {question.requireImage && <Badge tone="rose">Bắt buộc</Badge>}
            </div>
            <div className="hint">
              Với môn cần vẽ hình hoặc viết tay: vẽ trực tiếp trên bảng vẽ, chụp từ điện thoại qua mã QR, tải ảnh lên hoặc chụp bằng webcam. Ảnh được lưu kèm bài nộp.
            </div>
          </div>
          <div className="row wrap">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(event) => void addFiles(event.target.files)}
            />
            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={(event) => void addFiles(event.target.files)}
            />
            <Button size="sm" variant="secondary" icon={<PencilRuler />} onClick={() => setShowDrawing(true)}>
              Vẽ hình
            </Button>
            <Button size="sm" variant="secondary" icon={<Smartphone />} onClick={() => setShowPhone(true)}>
              Chụp từ điện thoại
            </Button>
            <Button size="sm" variant="secondary" icon={<ImagePlus />} onClick={() => fileRef.current?.click()}>
              Tải ảnh lên
            </Button>
            <Button size="sm" variant="secondary" icon={<Camera />} onClick={() => cameraRef.current?.click()}>
              Chụp ảnh
            </Button>
          </div>
        </div>

        {images.length > 0 ? (
          <div className="media-grid">
            {images.map((image, index) => (
              <div key={index} style={{ position: 'relative' }}>
                <img
                  src={image}
                  alt={`Ảnh bài làm ${index + 1}`}
                  style={{ width: 130, height: 96, objectFit: 'cover', borderRadius: 12, border: '1px solid var(--border)' }}
                />
                <button
                  type="button"
                  onClick={() => patch({ images: images.filter((_, imageIndex) => imageIndex !== index) })}
                  style={{
                    position: 'absolute',
                    top: -7,
                    right: -7,
                    width: 24,
                    height: 24,
                    borderRadius: '50%',
                    border: '2px solid var(--surface-solid)',
                    background: 'var(--danger)',
                    color: '#fff',
                    display: 'grid',
                    placeItems: 'center',
                    cursor: 'pointer',
                  }}
                  title="Xóa ảnh"
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          question.requireImage && (
            <div className="pill-note warning">
              <Trash2 style={{ display: 'none' }} />
              <span>Câu hỏi này yêu cầu gửi ảnh hoặc chụp ảnh bài vẽ. Hãy thêm ít nhất một ảnh trước khi nộp.</span>
            </div>
          )
        )}
      </div>

      <DrawingPad open={showDrawing} onClose={() => setShowDrawing(false)} onSave={(dataUrl) => addImages([dataUrl])} />
      <PhoneSnap open={showPhone} onClose={() => setShowPhone(false)} onCapture={(dataUrl) => addImages([dataUrl])} />
    </div>
  );
}
