import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Copy, Link2, RefreshCw, Smartphone } from 'lucide-react';
import { copyText } from '../lib/utils';
import { createPhotoSession, photoPageUrl, pollPhoto } from '../lib/community';
import { Button, Modal } from './ui';

export function PhoneSnap({
  open,
  onClose,
  onCapture,
}: {
  open: boolean;
  onClose: () => void;
  onCapture: (dataUrl: string) => void;
}) {
  const [session, setSession] = useState('');
  const [qr, setQr] = useState('');
  const [status, setStatus] = useState('Đang chờ điện thoại gửi ảnh...');
  const [received, setReceived] = useState<string | null>(null);
  const deliveredRef = useRef(false);
  const onCaptureRef = useRef(onCapture);
  const onCloseRef = useRef(onClose);
  onCaptureRef.current = onCapture;
  onCloseRef.current = onClose;

  const startSession = async () => {
    const next = createPhotoSession();
    setSession(next);
    setReceived(null);
    setStatus('Đang chờ điện thoại gửi ảnh...');
    deliveredRef.current = false;
    try {
      const dataUrl = await QRCode.toDataURL(photoPageUrl(next), {
        width: 240,
        margin: 1,
        color: { dark: '#0b1020', light: '#ffffff' },
      });
      setQr(dataUrl);
    } catch {
      setQr('');
    }
  };

  useEffect(() => {
    if (open) void startSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!received) return;
    const timer = window.setTimeout(() => onCloseRef.current(), 900);
    return () => window.clearTimeout(timer);
  }, [received]);

  useEffect(() => {
    if (!open || !session || received) return;
    let stopped = false;
    const tick = async () => {
      if (stopped || deliveredRef.current) return;
      const dataUrl = await pollPhoto(session);
      if (dataUrl && !stopped && !deliveredRef.current) {
        deliveredRef.current = true;
        setReceived(dataUrl);
        setStatus('Đã nhận ảnh từ điện thoại!');
        onCaptureRef.current(dataUrl);
      }
    };
    // Gọi ngay một lần rồi lặp lại mỗi 2 giây (không phụ thuộc callback từ component cha).
    const first = window.setTimeout(() => void tick(), 1200);
    const timer = window.setInterval(() => void tick(), 2000);
    return () => {
      stopped = true;
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [open, session, received]);

  const url = session ? photoPageUrl(session) : '';
  const isLocal = /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(window.location.hostname);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Chụp ảnh từ điện thoại"
      subtitle="Quét mã QR bằng điện thoại để chụp bài làm và gửi về máy tính."
      size="md"
      footer={
        <>
          <Button variant="ghost" icon={<RefreshCw />} onClick={() => void startSession()}>
            Tạo mã mới
          </Button>
          <Button variant="secondary" icon={<Copy />} onClick={() => void copyText(url)}>
            Sao chép liên kết
          </Button>
        </>
      }
    >
      <div className="phone-snap">
        <div className="phone-qr-card">
          {qr ? (
            <img src={qr} alt="Mã QR mở trang chụp ảnh trên điện thoại" />
          ) : (
            <div className="empty" style={{ padding: 20 }}>
              <Smartphone />
            </div>
          )}
          <div className="row" style={{ gap: 6, justifyContent: 'center', marginTop: 10 }}>
            <Smartphone size={15} />
            <span className="small strong">Quét mã bằng camera điện thoại</span>
          </div>
        </div>
        <div className="stack-sm grow" style={{ minWidth: 220 }}>
          <div className="label row" style={{ gap: 6 }}>
            <Link2 size={14} /> Hoặc mở liên kết này trên điện thoại
          </div>
          <div className="copy-link-box">
            <span className="grow line-clamp-1" title={url}>{url || '...'}</span>
            <Button size="sm" variant="ghost" icon={<Copy />} onClick={() => void copyText(url)}>
              Chép
            </Button>
          </div>
          <div className="pill-note">
            <CheckCircle2 />
            <span>{status}</span>
          </div>
          {isLocal && (
            <div className="pill-note warning">
              <span>Trên máy tính này, tính năng chụp từ điện thoại cần bản web đã triển khai (không dùng localhost).</span>
            </div>
          )}
          <div className="tiny muted">
            Quy trình: điện thoại mở trang chụp ảnh → chụp ảnh bài vẽ → bấm “Gửi về máy tính” → ảnh tự xuất hiện trong bài làm. Ảnh chỉ lưu tạm và bị xóa ngay sau khi nhận.
          </div>
        </div>
      </div>
    </Modal>
  );
}
