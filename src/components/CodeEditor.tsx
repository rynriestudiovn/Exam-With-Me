import { useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { copyText } from '../lib/utils';

export function CodeEditor({
  value,
  onChange,
  language = 'python',
  filename,
  minHeight = 190,
  readOnly = false,
  showCopy = true,
}: {
  value: string;
  onChange?: (value: string) => void;
  language?: string;
  filename?: string;
  minHeight?: number;
  readOnly?: boolean;
  showCopy?: boolean;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const lines = Math.max(1, String(value || '').split('\n').length);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Tab' && !readOnly && onChange) {
      event.preventDefault();
      const target = event.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next = `${value.slice(0, start)}  ${value.slice(end)}`;
      onChange(next);
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = start + 2;
          textareaRef.current.selectionEnd = start + 2;
        }
      });
    }
  };

  return (
    <div className="code-shell">
      <div className="code-head">
        <span className="code-dots">
          <i />
          <i />
          <i />
        </span>
        <span style={{ color: '#cbd5e1' }}>{filename || `main.${language}`}</span>
        <span style={{ opacity: 0.65 }}>· {language}</span>
        <span style={{ flex: 1 }} />
        {showCopy && (
          <button
            type="button"
            onClick={async () => {
              const ok = await copyText(value);
              if (ok) {
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              }
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              border: '1px solid rgba(148,163,184,.25)',
              background: 'rgba(148,163,184,.1)',
              color: copied ? '#6ee7b7' : '#cbd5e1',
              borderRadius: 8,
              padding: '4px 8px',
              fontSize: 11,
              cursor: 'pointer',
            }}
          >
            {copied ? <Check size={12} /> : <Copy size={12} />}
            {copied ? 'Đã chép' : 'Sao chép'}
          </button>
        )}
      </div>
      <div className="code-body">
        <div className="code-gutter" ref={gutterRef} aria-hidden="true">
          {Array.from({ length: lines }, (_, index) => (
            <div key={index}>{index + 1}</div>
          ))}
        </div>
        <textarea
          ref={textareaRef}
          className="code-area"
          value={value}
          onChange={(event) => onChange?.(event.target.value)}
          onKeyDown={handleKeyDown}
          onScroll={(event) => {
            if (gutterRef.current) gutterRef.current.scrollTop = event.currentTarget.scrollTop;
          }}
          readOnly={readOnly}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          wrap="off"
          placeholder={readOnly ? '' : '# Viết code của bạn ở đây...'}
          style={{ minHeight, height: Math.min(460, Math.max(minHeight, lines * 21.45 + 28)) }}
        />
      </div>
    </div>
  );
}
