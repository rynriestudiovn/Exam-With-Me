import { Bold, Italic, RotateCcw, Underline as UnderlineIcon } from 'lucide-react';
import type { TextStyle } from '../types';
import { FONT_OPTIONS, cn, textStyleToCss } from '../lib/utils';
import { Input, Select } from './ui';

/** Bộ chỉnh định dạng chữ dùng chung cho tiêu đề, phần thi, hướng dẫn bài nghe... */
export function TextStyleEditor({
  value,
  onChange,
  label,
  previewText = 'Xem trước định dạng chữ',
  compact,
}: {
  value?: TextStyle;
  onChange: (next: TextStyle) => void;
  label?: string;
  previewText?: string;
  compact?: boolean;
}) {
  const style = value || {};
  const patch = (next: Partial<TextStyle>) => onChange({ ...style, ...next });

  return (
    <div className={cn('text-style-editor', compact && 'compact')}>
      {label && <div className="label" style={{ marginBottom: 6 }}>{label}</div>}
      <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
        <Select
          value={style.fontFamily || ''}
          onChange={(event) => patch({ fontFamily: event.target.value })}
          style={{ width: 150, padding: '7px 9px', fontSize: 12.5 }}
          title="Phông chữ"
        >
          {FONT_OPTIONS.map((font) => (
            <option key={font.value} value={font.value}>
              {font.label}
            </option>
          ))}
        </Select>
        <Input
          type="number"
          min={9}
          max={72}
          placeholder="Cỡ"
          value={style.fontSize || ''}
          onChange={(event) => patch({ fontSize: Number(event.target.value) || undefined })}
          style={{ width: 72, padding: '7px 9px', fontSize: 12.5 }}
          title="Cỡ chữ (px)"
        />
        <label className="row" style={{ gap: 5, fontSize: 12 }} title="Màu chữ">
          <span className="muted">Màu</span>
          <input
            type="color"
            value={style.color || '#7c5cff'}
            onChange={(event) => patch({ color: event.target.value })}
            style={{ width: 34, height: 28, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
          />
        </label>
        <div className="row" style={{ gap: 4 }}>
          <button
            type="button"
            className={cn('rte-btn', style.bold && 'active')}
            title="In đậm"
            onClick={() => patch({ bold: !style.bold })}
          >
            <Bold size={14} />
          </button>
          <button
            type="button"
            className={cn('rte-btn', style.italic && 'active')}
            title="In nghiêng"
            onClick={() => patch({ italic: !style.italic })}
          >
            <Italic size={14} />
          </button>
          <button
            type="button"
            className={cn('rte-btn', style.underline && 'active')}
            title="Gạch chân"
            onClick={() => patch({ underline: !style.underline })}
          >
            <UnderlineIcon size={14} />
          </button>
          <button
            type="button"
            className="rte-btn"
            title="Đặt lại định dạng"
            onClick={() => onChange({})}
          >
            <RotateCcw size={13} />
          </button>
        </div>
      </div>
      <div className="text-style-preview" style={textStyleToCss(style, 15)}>
        {previewText}
      </div>
    </div>
  );
}
