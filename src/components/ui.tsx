import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import katex from 'katex';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Info,
  X,
} from 'lucide-react';
import type { MediaItem } from '../types';
import { cn, copyText, escapeHtml } from '../lib/utils';
import { useAppStore } from '../store';

/* ---------- Logo ---------- */
export function LogoMark({ size = 42, className }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      className={className}
      style={{ borderRadius: size * 0.3, flex: '0 0 auto', display: 'block' }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`bg-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7c5cff" />
          <stop offset="0.55" stopColor="#4f7cff" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
        <linearGradient id={`card-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#121a3a" />
          <stop offset="1" stopColor="#070b1a" />
        </linearGradient>
        <linearGradient id={`tick-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#a78bfa" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <rect x="20" y="20" width="472" height="472" rx="116" fill={`url(#bg-${id})`} />
      <circle cx="408" cy="104" r="70" fill="#ffffff" opacity="0.1" />
      <circle cx="104" cy="420" r="96" fill="#ffffff" opacity="0.08" />
      <rect x="108" y="108" width="296" height="296" rx="76" fill={`url(#card-${id})`} stroke="#ffffff" strokeOpacity="0.16" strokeWidth="4" />
      <path d="M178 190h132" stroke="#ffffff" strokeWidth="34" strokeLinecap="round" />
      <path d="M178 256h92" stroke="#ffffff" strokeWidth="34" strokeLinecap="round" opacity="0.92" />
      <path d="M178 322h64" stroke="#ffffff" strokeWidth="34" strokeLinecap="round" opacity="0.84" />
      <circle cx="342" cy="322" r="62" fill={`url(#tick-${id})`} />
      <path d="M314 322l20 21 38-43" fill="none" stroke="#07101f" strokeWidth="17" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M372 146l9 22 22 9-22 9-9 22-9-22-22-9 22-9z" fill="#ffffff" opacity="0.95" />
    </svg>
  );
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="sidebar-brand">
      <LogoMark size={42} className="brand-mark" />
      {!compact && (
        <div className="brand-text">
          <div className="brand-name">Exam With Me</div>
          <div className="brand-sub">Rynrie Studio</div>
        </div>
      )}
    </div>
  );
}

/* ---------- Buttons ---------- */
type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: React.ReactNode;
}

export function Button({ variant = 'secondary', size = 'md', icon, children, className, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn('btn', `btn-${variant}`, size === 'sm' && 'btn-sm', size === 'lg' && 'btn-lg', className)}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
}

export function IconButton({ label, children, className, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button type={type} className={cn('btn-icon', className)} title={label} aria-label={label} {...rest}>
      {children}
    </button>
  );
}

/* ---------- Form ---------- */
export function Field({
  label,
  hint,
  children,
  className,
  required,
}: {
  label?: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
  required?: boolean;
}) {
  return (
    <label className={cn('field', className)}>
      {label && (
        <span className="label">
          {label} {required && <span className="text-danger">*</span>}
        </span>
      )}
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...rest }, ref) {
    return <input ref={ref} className={cn('input', className)} {...rest} />;
  }
);

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...rest }, ref) {
    return <textarea ref={ref} className={cn('textarea', className)} {...rest} />;
  }
);

export function Select({ className, children, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn('select', className)} {...rest}>
      {children}
    </select>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={cn('toggle', checked && 'on')}
      onClick={() => !disabled && onChange(!checked)}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      style={{ border: 'none', background: 'transparent', padding: 0, opacity: disabled ? 0.55 : 1 }}
    >
      <span className="toggle-track" />
      {label && <span style={{ fontSize: 13, fontWeight: 500 }}>{label}</span>}
    </button>
  );
}

/* ---------- Badge / Tabs / Progress ---------- */
export function Badge({
  children,
  tone = 'slate',
  icon,
  className,
}: {
  children: React.ReactNode;
  tone?: string;
  icon?: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={cn('badge', `badge-${tone}`, className)}>
      {icon}
      {children}
    </span>
  );
}

export interface TabItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
}

export function Tabs({ tabs, value, onChange }: { tabs: TabItem[]; value: string; onChange: (id: string) => void }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={value === tab.id}
          className={cn('tab', value === tab.id && 'active')}
          onClick={() => onChange(tab.id)}
        >
          {tab.icon}
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export function ProgressBar({
  value,
  max = 100,
  tone,
  thin,
}: {
  value: number;
  max?: number;
  tone?: 'success' | 'warning' | 'danger';
  thin?: boolean;
}) {
  const percent = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className={cn('progress', tone, thin && 'thin')}>
      <span style={{ width: `${percent}%` }} />
    </div>
  );
}

export function ProgressRing({
  value,
  size = 120,
  stroke = 10,
  label,
  sub,
  color,
}: {
  value: number;
  size?: number;
  stroke?: number;
  label?: React.ReactNode;
  sub?: React.ReactNode;
  color?: string;
}) {
  const id = useId().replace(/:/g, '');
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const percent = Math.min(100, Math.max(0, value));
  const offset = circumference - (percent / 100) * circumference;
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: '0 0 auto' }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <defs>
          <linearGradient id={`ring-${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={color || 'var(--accent)'} />
            <stop offset="1" stopColor="var(--accent-2)" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#ring-${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.6s ease' }}
        />
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          lineHeight: 1.2,
        }}
      >
        {label !== undefined && <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: size * 0.22 }}>{label}</div>}
        {sub !== undefined && <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>{sub}</div>}
      </div>
    </div>
  );
}

/* ---------- Modal ---------- */
export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div
      className="modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={cn('modal', size === 'sm' && 'modal-sm', size === 'lg' && 'modal-lg', size === 'xl' && 'modal-xl')} role="dialog" aria-modal="true">
        {(title || subtitle) && (
          <div className="modal-head">
            <div>
              {title && <h3>{title}</h3>}
              {subtitle && <p>{subtitle}</p>}
            </div>
            <IconButton label="Đóng" onClick={onClose}>
              <X />
            </IconButton>
          </div>
        )}
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  onConfirm,
  onCancel,
  tone = 'primary',
}: {
  open: boolean;
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  tone?: 'primary' | 'danger';
}) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div style={{ color: 'var(--muted)', lineHeight: 1.7 }}>{message}</div>
    </Modal>
  );
}

/* ---------- Empty / Spinner / Toast ---------- */
export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}

export function Spinner({ large }: { large?: boolean }) {
  return <span className={cn('spinner', large && 'lg')} aria-label="Đang tải" />;
}

export function ToastHost() {
  const toasts = useAppStore((state) => state.toasts);
  const removeToast = useAppStore((state) => state.removeToast);
  if (!toasts.length) return null;
  return createPortal(
    <div className="toast-host">
      {toasts.map((toast) => (
        <div key={toast.id} className={cn('toast', toast.kind)}>
          {toast.kind === 'success' ? <CheckCircle2 /> : toast.kind === 'error' ? <AlertCircle /> : <Info />}
          <div className="grow">{toast.message}</div>
          <button
            type="button"
            onClick={() => removeToast(toast.id)}
            style={{ border: 'none', background: 'transparent', color: 'var(--muted)', padding: 0, display: 'grid', placeItems: 'center' }}
            aria-label="Đóng thông báo"
          >
            <X size={15} />
          </button>
        </div>
      ))}
    </div>,
    document.body
  );
}

/* ---------- Rich text with LaTeX ---------- */
const MATH_RE = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$[^$\n]+?\$)/g;

function renderMath(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
      output: 'html',
    });
  } catch {
    return escapeHtml(tex);
  }
}

export function ExternalLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn('rt-link', className)}
      onClick={(event) => {
        if (window.desktop) {
          event.preventDefault();
          void window.desktop.openExternal?.(href);
        }
      }}
    >
      {children}
    </a>
  );
}

const INLINE_RE =
  /(`[^`\n]+`|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>()]+)|(\*\*[^*\n]+\*\*)|(__[^_\n]+__)|(\*[^*\n]+\*)|(?<![\p{L}\p{N}_])_([^_\n]+)_(?![\p{L}\p{N}_])|~~[^~\n]+~~)/gu;

function stripTrailingPunct(url: string): { url: string; tail: string } {
  const match = /[.,;:!?]+$/.exec(url);
  if (!match) return { url, tail: '' };
  return { url: url.slice(0, -match[0].length), tail: match[0] };
}

function renderInline(text: string, keyPrefix: string, depth = 0): React.ReactNode[] {
  if (depth > 3) return [text];
  const out: React.ReactNode[] = [];
  let last = 0;
  let index = 0;
  // Dùng regex cục bộ cho từng lời gọi để đệ quy (in đậm/nghiêng lồng nhau) không làm hỏng lastIndex.
  const re = new RegExp(INLINE_RE.source, INLINE_RE.flags);
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) out.push(text.slice(last, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${index}`;
    index += 1;
    if (token.startsWith('`')) {
      out.push(<code key={key}>{token.slice(1, -1)}</code>);
    } else if (match[2] && match[3]) {
      out.push(
        <ExternalLink key={key} href={match[3]}>
          {renderInline(match[2], key, depth + 1)}
        </ExternalLink>
      );
    } else if (match[4]) {
      const { url, tail } = stripTrailingPunct(match[4]);
      out.push(
        <React.Fragment key={key}>
          <ExternalLink href={url}>{url}</ExternalLink>
          {tail}
        </React.Fragment>
      );
      if (tail) {
        // URL regex already consumed the punctuation; nothing more to add.
      }
    } else if (token.startsWith('**') || token.startsWith('__')) {
      out.push(<strong key={key}>{renderInline(token.slice(2, -2), key, depth + 1)}</strong>);
    } else if (token.startsWith('~~')) {
      out.push(<del key={key}>{renderInline(token.slice(2, -2), key, depth + 1)}</del>);
    } else if (token.startsWith('*')) {
      out.push(<em key={key}>{renderInline(token.slice(1, -1), key, depth + 1)}</em>);
    } else if (token.startsWith('_')) {
      out.push(<em key={key}>{renderInline(token.slice(1, -1), key, depth + 1)}</em>);
    } else {
      out.push(token);
    }
    last = match.index + token.length;
    if (match[0].length === 0) re.lastIndex += 1;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function splitTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((cell) => cell.trim());
}

const TABLE_SEP_RE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/;

function isMathToken(part: string): boolean {
  return (
    (part.startsWith('$$') && part.endsWith('$$') && part.length > 4) ||
    (part.startsWith('\\[') && part.endsWith('\\]')) ||
    (part.startsWith('\\(') && part.endsWith('\\)')) ||
    (part.startsWith('$') && part.endsWith('$') && part.length > 2)
  );
}

function renderMathToken(part: string, key: React.Key): React.ReactNode {
  if (part.startsWith('$$') && part.endsWith('$$') && part.length > 4) {
    return <span key={key} className="rt-math-block" dangerouslySetInnerHTML={{ __html: renderMath(part.slice(2, -2), true) }} />;
  }
  if (part.startsWith('\\[') && part.endsWith('\\]')) {
    return <span key={key} className="rt-math-block" dangerouslySetInnerHTML={{ __html: renderMath(part.slice(2, -2), true) }} />;
  }
  if (part.startsWith('\\(') && part.endsWith('\\)')) {
    return <span key={key} dangerouslySetInnerHTML={{ __html: renderMath(part.slice(2, -2), false) }} />;
  }
  return <span key={key} dangerouslySetInnerHTML={{ __html: renderMath(part.slice(1, -1), false) }} />;
}

/** Render văn bản inline: LaTeX ($...$, $$...$$, \(...\), \[...\]) + markdown nhẹ. */
export function renderRichInline(text: string, keyPrefix: string): React.ReactNode[] {
  const parts = text.split(MATH_RE);
  const out: React.ReactNode[] = [];
  parts.forEach((part, index) => {
    if (!part) return;
    if (isMathToken(part)) {
      out.push(renderMathToken(part, `${keyPrefix}-m${index}`));
    } else {
      out.push(
        <React.Fragment key={`${keyPrefix}-t${index}`}>{renderInline(part, `${keyPrefix}-i${index}`)}</React.Fragment>
      );
    }
  });
  return out;
}

export function MarkdownTable({ rows, header, keyPrefix }: { rows: string[][]; header: string[]; keyPrefix: string }) {
  return (
    <div className="md-table-wrap">
      <table className="md-table">
        <thead>
          <tr>
            {header.map((cell, i) => (
              <th key={i}>{renderRichInline(cell, `${keyPrefix}-h-${i}`)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              {header.map((_, c) => (
                <td key={c}>{renderRichInline(row[c] ?? '', `${keyPrefix}-${r}-${c}`)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Tách văn bản thành các đoạn và bảng markdown. */
export function splitMarkdownTables(source: string): Array<{ kind: 'text'; text: string } | { kind: 'table'; header: string[]; rows: string[][] }> {
  const lines = source.split('\n');
  const blocks: Array<{ kind: 'text'; text: string } | { kind: 'table'; header: string[]; rows: string[][] }> = [];
  let buffer: string[] = [];
  const flush = () => {
    if (buffer.length) {
      blocks.push({ kind: 'text', text: buffer.join('\n') });
      buffer = [];
    }
  };
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const next = lines[i + 1];
    if (line.includes('|') && next !== undefined && TABLE_SEP_RE.test(next)) {
      flush();
      const header = splitTableRow(line);
      const rows: string[][] = [];
      let j = i + 2;
      while (j < lines.length && lines[j].includes('|') && lines[j].trim()) {
        rows.push(splitTableRow(lines[j]));
        j += 1;
      }
      blocks.push({ kind: 'table', header, rows });
      i = j - 1;
      continue;
    }
    buffer.push(line);
  }
  flush();
  return blocks;
}

type MarkdownBlock =
  | { kind: 'table'; header: string[]; rows: string[][] }
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'quote'; text: string }
  | { kind: 'hr' }
  | { kind: 'paragraph'; text: string };

// Cho phép “####Câu 1” (không có dấu cách sau #) lẫn “#### Câu 1”.
const HEADING_RE = /^\s{0,3}(#{1,6})(?:\s+|(?=[\p{L}]))(.+?)\s*#*\s*$/u;
const UL_RE = /^\s{0,3}[-*+]\s+(.*)$/;
const OL_RE = /^\s{0,3}(\d+)[.)]\s+(.*)$/;
const QUOTE_RE = /^\s{0,3}>\s?(.*)$/;
const HR_RE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;

function splitMarkdownBlocks(source: string): MarkdownBlock[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let paragraph: string[] = [];
  const flushParagraph = () => {
    if (!paragraph.length) return;
    const text = paragraph.join('\n').replace(/^\n+|\n+$/g, '');
    if (text.trim()) blocks.push({ kind: 'paragraph', text });
    paragraph = [];
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const next = lines[i + 1];

    if (!line.trim()) {
      flushParagraph();
      continue;
    }

    // Bảng markdown
    if (line.includes('|') && next !== undefined && TABLE_SEP_RE.test(next)) {
      flushParagraph();
      const header = splitTableRow(line);
      const rows: string[][] = [];
      let j = i + 2;
      while (j < lines.length && lines[j].includes('|') && lines[j].trim()) {
        rows.push(splitTableRow(lines[j]));
        j += 1;
      }
      blocks.push({ kind: 'table', header, rows });
      i = j - 1;
      continue;
    }

    // Tiêu đề # ... ######
    const heading = HEADING_RE.exec(line);
    if (heading) {
      flushParagraph();
      blocks.push({ kind: 'heading', level: heading[1].length, text: heading[2].trim() });
      continue;
    }

    if (HR_RE.test(line)) {
      flushParagraph();
      blocks.push({ kind: 'hr' });
      continue;
    }

    // Trích dẫn > ...
    const quote = QUOTE_RE.exec(line);
    if (quote) {
      flushParagraph();
      const quoteLines = [quote[1]];
      while (i + 1 < lines.length) {
        const q = QUOTE_RE.exec(lines[i + 1]);
        if (!q) break;
        quoteLines.push(q[1]);
        i += 1;
      }
      blocks.push({ kind: 'quote', text: quoteLines.join('\n').trim() });
      continue;
    }

    // Danh sách gạch đầu dòng / đánh số
    const ul = UL_RE.exec(line);
    const ol = OL_RE.exec(line);
    if (ul || ol) {
      flushParagraph();
      const ordered = Boolean(ol);
      const items: string[] = [ordered ? ol![2] : ul![1]];
      while (i + 1 < lines.length) {
        const nextLine = lines[i + 1];
        if (!nextLine.trim()) break;
        const nextUl = UL_RE.exec(nextLine);
        const nextOl = OL_RE.exec(nextLine);
        if (ordered && nextOl) {
          items.push(nextOl[2]);
          i += 1;
        } else if (!ordered && nextUl) {
          items.push(nextUl[1]);
          i += 1;
        } else if (/^\s{2,}\S/.test(nextLine)) {
          items[items.length - 1] += `\n${nextLine.trim()}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ kind: 'list', ordered, items });
      continue;
    }

    paragraph.push(line);
  }
  flushParagraph();
  return blocks;
}

function RichTextChunk({ text, inline, className }: { text: string; inline?: boolean; className?: string }) {
  const Wrapper = inline ? 'span' : 'div';
  return (
    <Wrapper className={cn('rich-text', inline && 'rich-text-inline', className)}>
      {renderRichInline(text, 'c')}
    </Wrapper>
  );
}

export function RichText({ text, className, inline }: { text: string; className?: string; inline?: boolean }) {
  const source = String(text || '');
  if (inline) return <RichTextChunk text={source} inline className={className} />;
  const blocks = splitMarkdownBlocks(source);
  return (
    <div className={cn('rich-text', className)}>
      {blocks.map((block, index) => {
        if (block.kind === 'table') {
          return <MarkdownTable key={index} header={block.header} rows={block.rows} keyPrefix={`t${index}`} />;
        }
        if (block.kind === 'heading') {
          return (
            <div key={index} className={`rt-heading rt-h${block.level}`}>
              {renderRichInline(block.text, `h${index}`)}
            </div>
          );
        }
        if (block.kind === 'list') {
          const Tag = block.ordered ? 'ol' : 'ul';
          return (
            <Tag key={index} className="rt-list">
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{renderRichInline(item, `l${index}-${itemIndex}`)}</li>
              ))}
            </Tag>
          );
        }
        if (block.kind === 'quote') {
          return (
            <blockquote key={index} className="rt-quote">
              {renderRichInline(block.text, `q${index}`)}
            </blockquote>
          );
        }
        if (block.kind === 'hr') {
          return <hr key={index} className="rt-hr" />;
        }
        return (
          <div key={index} className="rt-paragraph">
            {renderRichInline(block.text, `p${index}`)}
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Media ---------- */
export function MediaView({ media, className }: { media?: MediaItem[]; className?: string }) {
  const [lightbox, setLightbox] = useState<string | null>(null);
  const items = (media || []).filter((item) => item.url || item.data);
  if (!items.length) return null;
  const images = items.filter((item) => item.kind === 'image');
  const audios = items.filter((item) => item.kind === 'audio');
  const videos = items.filter((item) => item.kind === 'video');

  return (
    <div className={cn('stack-sm', className)} style={{ marginTop: 12 }}>
      {images.length > 0 && (
        <div className="media-grid">
          {images.map((item) => {
            const src = item.url || item.data || '';
            return (
              <button
                key={item.id}
                type="button"
                className="media-thumb"
                onClick={() => setLightbox(src)}
                title={item.name || 'Xem ảnh'}
              >
                <img src={src} alt={item.name || 'Hình ảnh câu hỏi'} loading="lazy" />
              </button>
            );
          })}
        </div>
      )}
      {audios.map((item) => (
        <div key={item.id} className="stack-sm">
          {item.name && <span className="tiny muted">{item.name}</span>}
          <audio className="media-audio" controls preload="metadata" src={item.url || item.data} />
        </div>
      ))}
      {videos.map((item) => (
        <div key={item.id} className="stack-sm">
          {item.name && <span className="tiny muted">{item.name}</span>}
          <video className="media-video" controls playsInline preload="metadata" src={item.url || item.data} />
        </div>
      ))}
      {lightbox &&
        createPortal(
          <div className="lightbox" onClick={() => setLightbox(null)}>
            <img src={lightbox} alt="Hình ảnh phóng to" />
          </div>,
          document.body
        )}
    </div>
  );
}

/* ---------- Copy button ---------- */
export function CopyButton({ text, label = 'Sao chép', size = 'sm' }: { text: string; label?: string; size?: 'sm' | 'md' }) {
  const toast = useAppStore((state) => state.toast);
  const [copied, setCopied] = useState(false);
  return (
    <Button
      size={size}
      variant="secondary"
      icon={copied ? <Check /> : <Copy />}
      onClick={async () => {
        const ok = await copyText(text);
        if (ok) {
          setCopied(true);
          toast('Đã sao chép vào bộ nhớ tạm.', 'success');
          setTimeout(() => setCopied(false), 1800);
        } else {
          toast('Không sao chép được. Hãy chọn văn bản và sao chép thủ công.', 'error');
        }
      }}
    >
      {copied ? 'Đã chép' : label}
    </Button>
  );
}

/* ---------- Page header ---------- */
export function PageHead({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="page-head">
      <div>
        {eyebrow && <div className="eyebrow" style={{ marginBottom: 6 }}>{eyebrow}</div>}
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="row wrap">{actions}</div>}
    </div>
  );
}

/* ---------- Hook: click outside ---------- */
export function useClickOutside<T extends HTMLElement>(onOutside: () => void) {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    const handler = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onOutside();
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onOutside]);
  return ref;
}
