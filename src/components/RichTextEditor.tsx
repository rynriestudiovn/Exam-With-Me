import { useEffect, useImperativeHandle, useRef } from 'react';
import {
  Bold,
  Eraser,
  Highlighter,
  Italic,
  Palette,
  Underline as UnderlineIcon,
} from 'lucide-react';
import type { EssayPaper } from '../types';
import { FONT_OPTIONS, cn, essayPaperDefaults } from '../lib/utils';
import { SymbolPalette } from './SymbolPalette';
import { Select } from './ui';

export interface RichTextEditorHandle {
  insertText: (text: string) => void;
  focus: () => void;
}

const HIGHLIGHT_COLORS = ['#fef08a', '#bbf7d0', '#bfdbfe', '#fbcfe8', '#fed7aa', 'transparent'];
const TEXT_COLORS = ['#1a2233', '#dc2626', '#2563eb', '#16a34a', '#9333ea', '#ea580c', '#ffffff'];

export function RichTextEditor({
  value,
  onChange,
  paper,
  minHeight = 420,
  placeholder,
  handleRef,
  readOnly,
}: {
  value: string;
  onChange: (html: string, text: string) => void;
  paper?: EssayPaper;
  minHeight?: number;
  placeholder?: string;
  handleRef?: React.MutableRefObject<RichTextEditorHandle | null>;
  readOnly?: boolean;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastHtml = useRef(value || '');
  const resolvedPaper = essayPaperDefaults(paper);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value !== lastHtml.current && document.activeElement !== el) {
      el.innerHTML = value || '';
      lastHtml.current = value || '';
    }
  }, [value]);

  const emit = () => {
    const el = editorRef.current;
    if (!el) return;
    const html = el.innerHTML;
    lastHtml.current = html;
    const text = String(el.innerText || '').replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    onChange(html, text);
  };

  const normalizeFontTags = (tag: 'face' | 'size', cssProp: string, cssValue: string) => {
    const el = editorRef.current;
    if (!el) return;
    el.querySelectorAll(tag === 'face' ? 'font[face]' : 'font[size="7"]').forEach((node) => {
      const font = node as HTMLElement;
      const span = document.createElement('span');
      span.style.setProperty(cssProp, cssValue);
      while (font.firstChild) span.appendChild(font.firstChild);
      font.replaceWith(span);
    });
  };

  const exec = (command: string, cssValue?: string) => {
    const el = editorRef.current;
    if (!el || readOnly) return;
    el.focus();
    try {
      document.execCommand('styleWithCSS', false, 'true');
      document.execCommand(command, false, cssValue);
    } catch {
      // ignore unsupported commands
    }
    if (command === 'fontName' && cssValue) normalizeFontTags('face', 'font-family', cssValue);
    if (command === 'fontSize') normalizeFontTags('size', 'font-size', cssValue || '18px');
    emit();
  };

  const applyFontFamily = (family: string) => {
    if (!family) return;
    const el = editorRef.current;
    if (!el || readOnly) return;
    el.focus();
    try {
      document.execCommand('styleWithCSS', false, 'false');
      document.execCommand('fontName', false, family);
    } catch {
      // ignore
    }
    normalizeFontTags('face', 'font-family', family);
    emit();
  };

  const applyFontSize = (size: number) => {
    const el = editorRef.current;
    if (!el || readOnly) return;
    el.focus();
    const selection = window.getSelection();
    if (selection && selection.isCollapsed) {
      // Không có vùng chọn: đổi cỡ chữ cho đoạn đang đặt con trỏ.
      const block = (selection.anchorNode?.parentElement || el).closest('div,p,span') as HTMLElement | null;
      const target = block && el.contains(block) ? block : el;
      target.style.fontSize = `${size}px`;
      emit();
      return;
    }
    try {
      document.execCommand('styleWithCSS', false, 'false');
      document.execCommand('fontSize', false, '7');
    } catch {
      // ignore
    }
    normalizeFontTags('size', 'font-size', `${size}px`);
    emit();
  };

  useImperativeHandle(handleRef, () => ({
    insertText: (text: string) => {
      const el = editorRef.current;
      if (!el || readOnly) return;
      el.focus();
      try {
        document.execCommand('insertText', false, text);
      } catch {
        el.textContent = `${el.textContent || ''}${text}`;
      }
      emit();
    },
    focus: () => editorRef.current?.focus(),
  }));

  return (
    <div className="rte-shell">
      <div className="rte-toolbar">
        <Select
          value=""
          onChange={(event) => applyFontFamily(event.target.value)}
          title="Phông chữ"
          style={{ width: 138, padding: '6px 8px', fontSize: 12 }}
        >
          <option value="">Phông chữ</option>
          {FONT_OPTIONS.filter((font) => font.value).map((font) => (
            <option key={font.value} value={font.value}>
              {font.label}
            </option>
          ))}
        </Select>
        <Select
          value=""
          onChange={(event) => {
            if (event.target.value) applyFontSize(Number(event.target.value));
          }}
          title="Cỡ chữ"
          style={{ width: 92, padding: '6px 8px', fontSize: 12 }}
        >
          <option value="">Cỡ chữ</option>
          {[12, 14, 16, 18, 20, 22, 24, 28, 32].map((size) => (
            <option key={size} value={size}>
              {size}px
            </option>
          ))}
        </Select>
        <span className="rte-sep" />
        <button type="button" className="rte-btn" title="In đậm" onMouseDown={(e) => { e.preventDefault(); exec('bold'); }}>
          <Bold size={15} />
        </button>
        <button type="button" className="rte-btn" title="In nghiêng" onMouseDown={(e) => { e.preventDefault(); exec('italic'); }}>
          <Italic size={15} />
        </button>
        <button type="button" className="rte-btn" title="Gạch chân" onMouseDown={(e) => { e.preventDefault(); exec('underline'); }}>
          <UnderlineIcon size={15} />
        </button>
        <span className="rte-sep" />
        <span className="rte-color-group" title="Màu chữ">
          <Palette size={13} />
          {TEXT_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              className="rte-swatch"
              style={{ background: color }}
              title={`Màu chữ ${color}`}
              onMouseDown={(e) => { e.preventDefault(); exec('foreColor', color); }}
            />
          ))}
          <input
            type="color"
            className="rte-color-input"
            title="Chọn màu chữ khác"
            onMouseDown={(e) => e.stopPropagation()}
            onChange={(e) => exec('foreColor', e.target.value)}
          />
        </span>
        <span className="rte-sep" />
        <span className="rte-color-group" title="Tô nền (highlight)">
          <Highlighter size={13} />
          {HIGHLIGHT_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              className={cn('rte-swatch', color === 'transparent' && 'swatch-none')}
              style={{ background: color === 'transparent' ? 'transparent' : color }}
              title={color === 'transparent' ? 'Bỏ tô nền' : `Tô nền ${color}`}
              onMouseDown={(e) => { e.preventDefault(); exec('hiliteColor', color === 'transparent' ? 'transparent' : color); }}
            />
          ))}
        </span>
        <span className="rte-sep" />
        <button
          type="button"
          className="rte-btn"
          title="Xóa định dạng"
          onMouseDown={(e) => { e.preventDefault(); exec('removeFormat'); }}
        >
          <Eraser size={15} />
        </button>
      </div>
      <SymbolPalette onInsert={(text) => handleRef?.current?.insertText(text)} className="rte-symbols" />
      <div
        ref={editorRef}
        className={cn('rte-paper', `paper-${resolvedPaper.kind}`)}
        contentEditable={!readOnly}
        suppressContentEditableWarning
        spellCheck={false}
        data-placeholder={placeholder || 'Viết bài làm của bạn tại đây...'}
        onInput={emit}
        onPaste={(event) => {
          // Chỉ dán văn bản thuần để tránh dán định dạng lạ.
          event.preventDefault();
          const text = event.clipboardData.getData('text/plain');
          if (readOnly) return;
          try {
            document.execCommand('insertText', false, text);
          } catch {
            // ignore
          }
          emit();
        }}
        style={{
          minHeight,
          background: resolvedPaper.background,
          color: resolvedPaper.textColor,
          fontFamily: resolvedPaper.fontFamily,
          fontSize: resolvedPaper.fontSize,
          lineHeight: resolvedPaper.kind === 'grid' ? '28px' : 1.75,
          backgroundImage:
            resolvedPaper.kind === 'grid'
              ? 'linear-gradient(rgba(59,130,246,.15) 1px, transparent 1px), linear-gradient(90deg, rgba(59,130,246,.15) 1px, transparent 1px)'
              : resolvedPaper.kind === 'lined' || resolvedPaper.kind === 'exam' || resolvedPaper.kind === 'note'
                ? 'linear-gradient(transparent 27px, rgba(74,144,226,.22) 28px)'
                : undefined,
          backgroundSize: resolvedPaper.kind === 'grid' ? '28px 28px' : undefined,
        }}
      />
    </div>
  );
}
