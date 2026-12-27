import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Headphones, Mic, Play, SkipForward, Square, Volume2, XCircle } from 'lucide-react';
import { Badge, Button } from './ui';

export interface DeviceCheckResult {
  mic: boolean;
  speaker: boolean;
  skipped: boolean;
}

/** Kiểm tra thiết bị trước khi thi Listening / Speaking. Có nút bỏ qua. */
export function DeviceCheck({ onDone }: { onDone: (result: DeviceCheckResult) => void }) {
  const [micState, setMicState] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle');
  const [speakerState, setSpeakerState] = useState<'idle' | 'ok'>('idle');
  const [level, setLevel] = useState(0);
  const [message, setMessage] = useState('');
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);

  const stopMic = () => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    setLevel(0);
    setMicState((state) => (state === 'testing' ? 'idle' : state));
  };

  useEffect(() => () => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if (audioCtxRef.current) void audioCtxRef.current.close().catch(() => undefined);
    window.speechSynthesis?.cancel();
  }, []);

  const testMic = async () => {
    setMessage('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicState('error');
      setMessage('Trình duyệt không hỗ trợ truy cập micro.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      streamRef.current = stream;
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) {
        setMicState('ok');
        return;
      }
      const ctx = new Ctx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      setMicState('testing');
      const tick = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i += 1) sum += data[i];
        const nextLevel = Math.min(100, Math.round((sum / data.length) * 1.8));
        setLevel(nextLevel);
        if (nextLevel > 8) setMicState('ok');
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
      setMessage('Hãy nói “Hello, testing one two three” để kiểm tra micro.');
    } catch (err) {
      const name = (err as Error)?.name || '';
      setMicState('error');
      setMessage(
        name === 'NotAllowedError' || name === 'SecurityError'
          ? 'Bạn chưa cho phép dùng micro. Hãy cho phép trong trình duyệt/hệ điều hành rồi thử lại.'
          : name === 'NotFoundError'
            ? 'Không tìm thấy micro. Hãy kết nối micro rồi thử lại.'
            : `Không mở được micro: ${(err as Error)?.message || 'lỗi không xác định'}`
      );
    }
  };

  const testSpeaker = () => {
    setMessage('');
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        const ctx = new Ctx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = 440;
        gain.gain.value = 0.08;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.5);
        setTimeout(() => void ctx.close().catch(() => undefined), 900);
      }
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance('This is a sound test. Can you hear me clearly?');
        utter.lang = 'en-US';
        utter.rate = 0.95;
        window.speechSynthesis.speak(utter);
      }
      setSpeakerState('ok');
    } catch {
      setMessage('Không phát được âm thanh thử. Hãy kiểm tra loa/tai nghe.');
    }
  };

  const finish = (skipped: boolean) => {
    stopMic();
    window.speechSynthesis?.cancel();
    onDone({ mic: micState === 'ok', speaker: speakerState === 'ok', skipped });
  };

  const micBadge =
    micState === 'ok' ? (
      <Badge tone="success" icon={<CheckCircle2 />}>Micro hoạt động</Badge>
    ) : micState === 'error' ? (
      <Badge tone="rose" icon={<XCircle />}>Lỗi micro</Badge>
    ) : micState === 'testing' ? (
      <Badge tone="cyan">Đang kiểm tra micro…</Badge>
    ) : (
      <Badge tone="slate">Chưa kiểm tra micro</Badge>
    );

  return (
    <div className="device-check stack">
      <div>
        <div className="eyebrow">Kiểm tra thiết bị</div>
        <h3 style={{ marginTop: 4 }}>Kiểm tra micro và âm thanh trước khi thi</h3>
        <p className="small muted" style={{ marginTop: 4 }}>
          Bạn có thể kiểm tra nhanh để chắc chắn phần Nghe và Nói hoạt động tốt. Nếu không muốn, bấm <strong>Bỏ qua</strong> để vào phòng thi ngay.
        </p>
      </div>
      <div className="device-check-grid">
        <section className="device-check-card">
          <div className="row" style={{ gap: 8 }}>
            <span className="stat-icon"><Mic /></span>
            <div className="grow">
              <div className="strong">Micro</div>
              <div className="tiny muted">Dùng cho Speaking và ghi âm bài nói.</div>
            </div>
            {micBadge}
          </div>
          <div className="device-meter" aria-hidden="true">
            <span style={{ width: `${level}%` }} />
          </div>
          <div className="row wrap" style={{ gap: 8 }}>
            {micState !== 'testing' ? (
              <Button variant="secondary" icon={<Mic />} onClick={() => void testMic()}>Kiểm tra micro</Button>
            ) : (
              <Button variant="ghost" icon={<Square />} onClick={stopMic}>Dừng kiểm tra</Button>
            )}
          </div>
        </section>
        <section className="device-check-card">
          <div className="row" style={{ gap: 8 }}>
            <span className="stat-icon"><Headphones /></span>
            <div className="grow">
              <div className="strong">Loa / tai nghe</div>
              <div className="tiny muted">Dùng cho phần Listening và câu hỏi Speaking.</div>
            </div>
            {speakerState === 'ok' ? (
              <Badge tone="success" icon={<CheckCircle2 />}>Đã phát thử</Badge>
            ) : (
              <Badge tone="slate">Chưa kiểm tra</Badge>
            )}
          </div>
          <div className="row wrap" style={{ gap: 8 }}>
            <Button variant="secondary" icon={<Volume2 />} onClick={testSpeaker}>
              <Play size={0} /> Phát âm thanh thử
            </Button>
          </div>
        </section>
      </div>
      {message && <div className="pill-note"><span>{message}</span></div>}
      <div className="row wrap between">
        <Button variant="ghost" icon={<SkipForward />} onClick={() => finish(true)}>
          Bỏ qua kiểm tra
        </Button>
        <Button variant="primary" icon={<CheckCircle2 />} onClick={() => finish(false)}>
          Tiếp tục vào phòng thi
        </Button>
      </div>
    </div>
  );
}
