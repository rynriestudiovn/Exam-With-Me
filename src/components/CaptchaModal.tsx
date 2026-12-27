import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react';
import { Button, Input, Modal } from './ui';
import { useAppStore } from '../store';
import { verifyTurnstileToken } from '../lib/studyApi';
import { getPublicConfig, trackLocalCaptcha } from '../lib/appPublic';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          theme?: 'light' | 'dark' | 'auto';
          callback?: (token: string) => void;
          'error-callback'?: () => void;
          'expired-callback'?: () => void;
        }
      ) => string;
      remove?: (widgetId: string) => void;
      reset?: (widgetId?: string) => void;
    };
  }
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;

function randomCode(): string {
  let out = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

/** Vẽ mã xác thực lên canvas với nhiễu, xoay nhẹ và đường cắt để chống bot đơn giản. */
function drawCaptcha(canvas: HTMLCanvasElement, code: string) {
  const width = 264;
  const height = 84;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#141b38');
  grad.addColorStop(1, '#1c264d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  for (let i = 0; i < 70; i += 1) {
    ctx.fillStyle = `rgba(${150 + Math.random() * 105}, ${160 + Math.random() * 95}, 255, ${0.08 + Math.random() * 0.22})`;
    ctx.beginPath();
    ctx.arc(Math.random() * width, Math.random() * height, Math.random() * 2.2 + 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 5; i += 1) {
    ctx.strokeStyle = `rgba(${160 + Math.random() * 95}, ${180 + Math.random() * 75}, 255, ${0.18 + Math.random() * 0.22})`;
    ctx.lineWidth = 1 + Math.random() * 1.6;
    ctx.beginPath();
    ctx.moveTo(Math.random() * width, Math.random() * height);
    ctx.bezierCurveTo(Math.random() * width, Math.random() * height, Math.random() * width, Math.random() * height, Math.random() * width, Math.random() * height);
    ctx.stroke();
  }

  const colors = ['#e0e7ff', '#a5f3fc', '#fbcfe8', '#fde68a', '#c4b5fd', '#bbf7d0'];
  const step = (width - 40) / CODE_LENGTH;
  for (let i = 0; i < code.length; i += 1) {
    const char = code[i];
    const x = 24 + i * step + step / 2 + (Math.random() * 6 - 3);
    const y = height / 2 + 11 + (Math.random() * 10 - 5);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((Math.random() * 26 - 13) * (Math.PI / 180));
    ctx.font = `800 ${34 + Math.floor(Math.random() * 8)}px "Noto Sans", "Be Vietnam Pro", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colors[Math.floor(Math.random() * colors.length)];
    ctx.shadowColor = 'rgba(0,0,0,.45)';
    ctx.shadowBlur = 4;
    ctx.fillText(char, 0, 0);
    ctx.restore();
  }
  ctx.strokeStyle = 'rgba(124, 92, 255, .55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(10, height * (0.35 + Math.random() * 0.3));
  ctx.bezierCurveTo(width * 0.35, 10 + Math.random() * 40, width * 0.65, height - 10 - Math.random() * 40, width - 10, height * (0.4 + Math.random() * 0.25));
  ctx.stroke();
}

function loadTurnstileScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-ewm-turnstile]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Không tải được Cloudflare Turnstile.')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.dataset.ewmTurnstile = '1';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Không tải được Cloudflare Turnstile.'));
    document.head.appendChild(script);
  });
}

export function CaptchaModal({
  open,
  onClose,
  onVerified,
  title = 'Xác thực trước khi nộp bài',
  subtitle = 'Xác nhận bạn là người thật để hoàn tất nộp bài.',
  confirmLabel = 'Nộp bài',
}: {
  open: boolean;
  onClose: () => void;
  onVerified: () => void;
  title?: string;
  subtitle?: string;
  confirmLabel?: string;
}) {
  const localSiteKey = useAppStore((state) => String(state.settings.integrations?.turnstileSiteKey || '').trim());
  const [remote, setRemote] = useState<{ siteKey: string; provider: 'auto' | 'local' | 'turnstile' }>({ siteKey: '', provider: 'auto' });
  const siteKey = remote.provider === 'local' ? '' : localSiteKey || remote.siteKey;
  const [mode, setMode] = useState<'turnstile' | 'local'>('local');
  const [code, setCode] = useState('');
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileNote, setTurnstileNote] = useState('');
  const [verifying, setVerifying] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const turnstileContainerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);

  const regenerate = useCallback(() => {
    const next = randomCode();
    setCode(next);
    setInput('');
    setError('');
    window.setTimeout(() => {
      if (canvasRef.current) drawCaptcha(canvasRef.current, next);
      inputRef.current?.focus();
    }, 0);
  }, []);

  const switchToLocal = useCallback(
    (note = '') => {
      setMode('local');
      setTurnstileToken('');
      setError(note);
      regenerate();
    },
    [regenerate]
  );

  useEffect(() => {
    if (!open) {
      setVerifying(false);
      setTurnstileNote('');
      return;
    }
    void getPublicConfig()
      .then((config) => {
        setRemote({ siteKey: String(config.turnstileSiteKey || '').trim(), provider: config.captchaProvider || 'auto' });
      })
      .catch(() => undefined);
    setAttempts(0);
    setTurnstileToken('');
    setTurnstileNote('');
    setError('');
    if (siteKey) {
      setMode('turnstile');
    } else {
      setMode('local');
      regenerate();
    }
  }, [open, siteKey, regenerate]);

  /* Khởi tạo widget Cloudflare Turnstile. Nếu script bị chặn (ví dụ trong app offline), tự về mã nội bộ. */
  useEffect(() => {
    if (!open || mode !== 'turnstile' || !siteKey) return;
    let cancelled = false;
    let removeTimer = 0;
    const boot = async () => {
      try {
        await loadTurnstileScript();
        if (cancelled || !turnstileContainerRef.current || !window.turnstile) return;
        if (widgetIdRef.current && window.turnstile.remove) {
          try {
            window.turnstile.remove(widgetIdRef.current);
          } catch {
            // ignore
          }
          widgetIdRef.current = null;
        }
        turnstileContainerRef.current.innerHTML = '';
        widgetIdRef.current = window.turnstile.render(turnstileContainerRef.current, {
          sitekey: siteKey,
          theme: 'dark',
          callback: (token) => {
            if (cancelled) return;
            setTurnstileToken(token);
            setTurnstileNote('');
          },
          'error-callback': () => {
            if (cancelled) return;
            setTurnstileToken('');
            setTurnstileNote('Turnstile báo lỗi. Bạn có thể thử lại hoặc dùng mã xác thực trong ứng dụng.');
          },
          'expired-callback': () => {
            if (!cancelled) setTurnstileToken('');
          },
        });
        removeTimer = window.setTimeout(() => {
          if (!cancelled && !widgetIdRef.current) {
            switchToLocal('Không tải được CAPTCHA trực tuyến. Đã tự chuyển sang mã xác thực trong ứng dụng.');
          }
        }, 12000);
      } catch {
        if (!cancelled) {
          switchToLocal('Không kết nối được CAPTCHA trực tuyến. Đã tự chuyển sang mã xác thực trong ứng dụng để bạn không bị kẹt.');
        }
      }
    };
    void boot();
    return () => {
      cancelled = true;
      window.clearTimeout(removeTimer);
      const id = widgetIdRef.current;
      if (id && window.turnstile?.remove) {
        try {
          window.turnstile.remove(id);
        } catch {
          // ignore
        }
      }
      widgetIdRef.current = null;
    };
  }, [open, mode, siteKey, switchToLocal]);

  const verifyLocal = () => {
    const typed = input.replace(/\s+/g, '').toUpperCase();
    if (!typed) {
      setError('Hãy nhập mã xác thực.');
      return;
    }
    if (typed === code) {
      setError('');
      trackLocalCaptcha(true);
      onVerified();
      return;
    }
    setAttempts((prev) => prev + 1);
    trackLocalCaptcha(false);
    setError('Mã xác thực không đúng. Hãy nhập lại mã mới.');
    regenerate();
  };

  const verifyOnline = async () => {
    if (!turnstileToken || verifying) return;
    setVerifying(true);
    setError('');
    try {
      const result = await verifyTurnstileToken(turnstileToken);
      if (result.ok) {
        onVerified();
        return;
      }
      if (!result.configured) {
        switchToLocal('Máy chủ chưa cấu hình khóa bí mật Turnstile. Đã tự chuyển sang mã xác thực trong ứng dụng.');
        return;
      }
      setError(result.error || 'CAPTCHA chưa hợp lệ. Hãy xác nhận lại hoặc dùng mã trong ứng dụng.');
      setTurnstileToken('');
      const id = widgetIdRef.current;
      if (id && window.turnstile?.reset) {
        try {
          window.turnstile.reset(id);
        } catch {
          // ignore
        }
      }
      setTurnstileNote('Hãy thử lại CAPTCHA hoặc chọn “Dùng mã xác thực trong app” nếu dịch vụ ngoài bị chặn.');
    } catch {
      setError('Không kiểm tra được CAPTCHA trực tuyến. Hãy dùng mã xác thực trong ứng dụng.');
    } finally {
      setVerifying(false);
    }
  };

  const footer =
    mode === 'turnstile' ? (
      <>
        <Button variant="ghost" onClick={onClose}>
          Quay lại làm bài
        </Button>
        <Button variant="ghost" onClick={() => switchToLocal('')}>
          Dùng mã xác thực trong app
        </Button>
        <Button variant="primary" icon={<ShieldCheck />} onClick={() => void verifyOnline()} disabled={!turnstileToken || verifying}>
          {verifying ? 'Đang xác thực...' : `Xác nhận & ${confirmLabel.toLowerCase()}`}
        </Button>
      </>
    ) : (
      <>
        <Button variant="ghost" onClick={onClose}>
          Quay lại làm bài
        </Button>
        {siteKey && (
          <Button variant="ghost" onClick={() => setMode('turnstile')}>
            Thử CAPTCHA trực tuyến
          </Button>
        )}
        <Button variant="primary" icon={<ShieldCheck />} onClick={verifyLocal} disabled={!input.trim()}>
          Xác thực & {confirmLabel.toLowerCase()}
        </Button>
      </>
    );

  return (
    <Modal open={open} onClose={onClose} title={title} subtitle={subtitle} size="sm" footer={footer}>
      <div className="captcha-box">
        {mode === 'turnstile' ? (
          <>
            <div className="captcha-card" style={{ minHeight: 86, alignItems: 'center', flexDirection: 'column', gap: 8 }}>
              <div ref={turnstileContainerRef} className="captcha-turnstile" />
              {!turnstileToken && !turnstileNote && (
                <div className="row" style={{ gap: 6, alignItems: 'center' }}>
                  <span className="spinner" /> <span className="tiny muted">Đang tải CAPTCHA Cloudflare Turnstile...</span>
                </div>
              )}
            </div>
            <div className="tiny muted" style={{ textAlign: 'center' }}>
              CAPTCHA miễn phí của Cloudflare Turnstile. Xác nhận xong rồi bấm nút bên dưới để nộp bài.
            </div>
            {turnstileToken && (
              <div className="pill-note" style={{ color: 'var(--success)' }}>
                <CheckCircle2 size={14} /> <span>Đã xác nhận bạn là người thật. Bấm nút xác nhận để nộp bài.</span>
              </div>
            )}
            {(turnstileNote || error) && (
              <div className="pill-note danger" role="alert">
                <span>{error || turnstileNote}</span>
              </div>
            )}
          </>
        ) : (
          <>
            {siteKey && (
              <div className="pill-note" style={{ fontSize: 12 }}>
                <span>Đang dùng mã xác thực nội bộ của ứng dụng. Cách này hoạt động cả khi máy chủ CAPTCHA bên ngoài bị chặn.</span>
              </div>
            )}
            <div className="captcha-card">
              <canvas ref={canvasRef} className="captcha-canvas" aria-label="Mã xác thực" />
              <button type="button" className="captcha-refresh" onClick={regenerate} title="Đổi mã khác" aria-label="Đổi mã khác">
                <RefreshCw size={16} />
              </button>
            </div>
            <div className="tiny muted" style={{ textAlign: 'center' }}>
              Không phân biệt chữ hoa/thường · Không đọc được? Bấm nút làm mới để đổi mã.
            </div>
            <Input
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, CODE_LENGTH))}
              placeholder="Nhập mã trong ảnh..."
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={CODE_LENGTH}
              onKeyDown={(event) => {
                if (event.key === 'Enter') verifyLocal();
              }}
              style={{ textAlign: 'center', letterSpacing: '0.28em', fontWeight: 800, fontSize: 18, textTransform: 'uppercase' }}
              aria-label="Mã xác thực"
            />
            {error && (
              <div className="pill-note danger" role="alert">
                <span>
                  {error}
                  {attempts >= 2 ? ' Nếu vẫn sai, hãy kiểm tra kỹ chữ và số (tránh nhầm O/0, I/1).' : ''}
                </span>
              </div>
            )}
            {input.replace(/\s+/g, '').toUpperCase() === code && code && (
              <div className="pill-note" style={{ color: 'var(--success)' }}>
                <CheckCircle2 size={14} /> <span>Đã khớp mã. Bấm nút xác thực để nộp bài.</span>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
