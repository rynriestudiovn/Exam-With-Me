import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Mic,
  MicOff,
  Square,
} from 'lucide-react';
import type {
  AppSettings,
  ExamLanguage,
  SpeakingAnswer,
  SpeakingQuestion,
} from '../types';
import {
  cn,
  fileToDataUrl,
  formatDuration,
  getGreeting,
  sanitizeFilename,
  saveFile,
} from '../lib/utils';
import { transcribeAudio } from '../lib/ai';
import { buildSpeakingTranscriptMarkdown } from '../lib/export';
import { useActiveProvider, useAppStore } from '../store';
import { Button, RichText, Textarea } from './ui';
import { SpeakingExamStage } from './SpeakingExamStage';

interface SpeechResultLike {
  isFinal: boolean;
  0?: { transcript?: string };
  length: number;
  [index: number]: { transcript?: string } | undefined;
}

interface SpeechEventLike {
  resultIndex: number;
  results: { length: number; [index: number]: SpeechResultLike | undefined };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function SpeakingRecorder({
  question,
  value,
  onChange,
  settings,
  examTitle,
  questionIndex,
  language = 'en',
  onRequestSubmit,
}: {
  question: SpeakingQuestion;
  value?: SpeakingAnswer;
  onChange: (answer: SpeakingAnswer) => void;
  settings: AppSettings;
  examTitle: string;
  questionIndex: number;
  language?: ExamLanguage;
  onRequestSubmit?: () => void;
}) {
  const activeProvider = useActiveProvider();
  const toast = useAppStore((state) => state.toast);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [liveFinal, setLiveFinal] = useState('');
  const [interim, setInterim] = useState('');
  const [transcribing, setTranscribing] = useState(false);
  const [error, setError] = useState('');
  const [speechNote, setSpeechNote] = useState('');

  const valueRef = useRef(value);
  valueRef.current = value;
  const questionRef = useRef(question);
  questionRef.current = question;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const providerRef = useRef(activeProvider);
  providerRef.current = activeProvider;

  const recordingRef = useRef(false);
  const stoppingRef = useRef(false);
  const mountedRef = useRef(true);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalRef = useRef('');
  const interimRef = useRef('');
  const startTimeRef = useRef(0);
  const stopRef = useRef<() => Promise<void>>(async () => {});

  const current: SpeakingAnswer = value || { transcript: '', durationSec: 0 };
  const greeting = getGreeting(settings, question.greetingId);
  const cuePoints = question.cuePoints.filter((item) => item.trim());
  const followUps = question.followUps.filter((item) => item.trim());

  const hasThreePart = Boolean(question.speakingConfig?.enabled);

  const stopRecognition = () => {
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) {
      recognition.onend = null;
      recognition.onresult = null;
      recognition.onerror = null;
      try {
        recognition.stop();
      } catch {
        // ignore
      }
    }
  };

  const startSpeechRecognition = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      setSpeechNote('Thiết bị không hỗ trợ nhận dạng giọng nói trực tiếp. Hệ thống vẫn ghi âm và sẽ chuyển thành chữ bằng AI sau khi dừng.');
      return;
    }
    try {
      const recognition = new Ctor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = language === 'en' ? 'en-US' : 'vi-VN';
      recognition.onresult = (event) => {
        let interimText = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          if (!result) continue;
          const text = result[0]?.transcript || '';
          if (result.isFinal) {
            finalRef.current = `${finalRef.current} ${text}`.replace(/\s+/g, ' ').trim();
          } else {
            interimText += text;
          }
        }
        interimRef.current = interimText;
        setLiveFinal(finalRef.current);
        setInterim(interimText);
      };
      recognition.onerror = (event) => {
        if (event.error === 'no-speech' || event.error === 'aborted') return;
        setSpeechNote('Nhận dạng trực tiếp tạm thời không khả dụng. Hệ thống vẫn ghi âm để chuyển thành chữ bằng AI.');
      };
      recognition.onend = () => {
        if (recordingRef.current && !stoppingRef.current) {
          try {
            recognition.start();
          } catch {
            // ignore restart errors
          }
        }
      };
      recognition.start();
      recognitionRef.current = recognition;
    } catch {
      setSpeechNote('Không bật được nhận dạng trực tiếp. Hệ thống vẫn ghi âm để chuyển thành chữ bằng AI.');
    }
  };

  const startRecording = async () => {
    if (recordingRef.current || transcribing) return;
    setError('');
    setSpeechNote('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Thiết bị hoặc trình duyệt không hỗ trợ ghi âm. Bạn có thể nhập bản chép lời thủ công bên dưới.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
      const preferred = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      const mimeType = preferred.find((type) => MediaRecorder.isTypeSupported?.(type)) || '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onerror = () => setError('Có lỗi khi ghi âm. Hãy thử lại.');
      mediaRecorderRef.current = recorder;
      recorder.start(1000);

      finalRef.current = '';
      interimRef.current = '';
      setLiveFinal('');
      setInterim('');
      startTimeRef.current = Date.now();
      setElapsed(0);
      recordingRef.current = true;
      stoppingRef.current = false;
      setRecording(true);
      startSpeechRecognition();
    } catch (err) {
      const name = (err as Error)?.name || '';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        setError('Quyền truy cập micro bị từ chối. Hãy cho phép micro trong cài đặt hệ thống hoặc trình duyệt, rồi thử lại.');
      } else if (name === 'NotFoundError') {
        setError('Không tìm thấy micro. Hãy kết nối micro và thử lại.');
      } else {
        setError(`Không mở được micro: ${(err as Error)?.message || 'lỗi không xác định'}`);
      }
    }
  };

  const stopRecording = async () => {
    if (!recordingRef.current || stoppingRef.current) return;
    stoppingRef.current = true;
    recordingRef.current = false;
    const recorder = mediaRecorderRef.current;
    const q = questionRef.current;
    const duration = Math.min(q.speakSeconds, Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000)));
    setElapsed(duration);
    stopRecognition();

    const audioPromise = new Promise<string>((resolve) => {
      if (!recorder || recorder.state === 'inactive') {
        resolve('');
        return;
      }
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        fileToDataUrl(blob).then(resolve).catch(() => resolve(''));
      };
      try {
        recorder.stop();
      } catch {
        resolve('');
      }
    });
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setRecording(false);

    const audioDataUrl = await audioPromise;
    const live = finalRef.current.trim();
    let transcript = live;
    let warning = '';
    const provider = providerRef.current;

    if (provider) {
      setTranscribing(true);
      try {
        const text = await transcribeAudio(provider, audioDataUrl, language);
        if (text) transcript = text;
      } catch (err) {
        warning = String((err as Error)?.message || err);
      } finally {
        setTranscribing(false);
      }
    } else if (!live) {
      warning = 'Chưa có nhà cung cấp AI để chuyển giọng nói thành chữ. Hãy cấu hình AI trong Cài đặt hoặc nhập bản chép lời thủ công.';
    }

    if (!mountedRef.current) return;
    const prev = valueRef.current;
    const answer: SpeakingAnswer = {
      transcript,
      liveTranscript: live,
      audioDataUrl: audioDataUrl || prev?.audioDataUrl,
      durationSec: duration,
      followUpNotes: prev?.followUpNotes || '',
      stoppedAt: new Date().toISOString(),
      transcriptDownloaded: false,
    };

    if (transcript.trim()) {
      const md = buildSpeakingTranscriptMarkdown(q, answer, settingsRef.current, examTitle, questionIndex);
      const filename = `${sanitizeFilename(examTitle)}-cau-${questionIndex + 1}-speaking-transcript.md`;
      const res = await saveFile(filename, md, { encoding: 'utf8', mime: 'text/markdown;charset=utf-8' });
      if (res.ok) {
        answer.transcriptDownloaded = true;
        toast(`Đã tự động tải bản chép lời: ${filename}`, 'success');
      } else {
        warning = warning || `Không tự động tải được bản chép lời: ${res.error || 'lỗi không xác định'}`;
      }
    }

    onChange(answer);
    if (warning) setError(warning);
    stoppingRef.current = false;
  };
  stopRef.current = stopRecording;

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      const seconds = Math.floor((Date.now() - startTimeRef.current) / 1000);
      setElapsed(seconds);
      if (seconds >= question.speakSeconds) {
        void stopRef.current();
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [recording, question.speakSeconds]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      recordingRef.current = false;
      stoppingRef.current = true;
      stopRecognition();
      streamRef.current?.getTracks().forEach((track) => track.stop());
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateAnswer = (patch: Partial<SpeakingAnswer>) => {
    onChange({ ...current, ...patch });
  };

  const downloadTranscript = async () => {
    if (!current.transcript?.trim()) {
      toast('Chưa có bản chép lời để tải.', 'info');
      return;
    }
    const md = buildSpeakingTranscriptMarkdown(question, current, settings, examTitle, questionIndex);
    const filename = `${sanitizeFilename(examTitle)}-cau-${questionIndex + 1}-speaking-transcript.md`;
    const res = await saveFile(filename, md, { encoding: 'utf8', mime: 'text/markdown;charset=utf-8' });
    if (res.ok) {
      updateAnswer({ transcriptDownloaded: true });
      toast(`Đã tải bản chép lời: ${filename}`, 'success');
    } else {
      toast(`Không tải được bản chép lời: ${res.error || 'lỗi không xác định'}`, 'error');
    }
  };

  return (
    <div className="stack">
      {hasThreePart && question.speakingConfig ? (
        <SpeakingExamStage
          question={question}
          value={value}
          onChange={onChange}
          settings={settings}
          examTitle={examTitle}
          questionIndex={questionIndex}
          language={language}
          onRequestSubmit={onRequestSubmit}
        />
      ) : (
        <>
      {greeting && (
        <div className="greeting-card">
          <strong>Thư viện câu chào · {greeting.label}</strong>
          {greeting.text}
        </div>
      )}

      {(question.topic || cuePoints.length > 0) && (
        <div className="card" style={{ padding: 16, boxShadow: 'none', background: 'var(--surface)' }}>
          {question.topic && (
            <div style={{ marginBottom: cuePoints.length ? 10 : 0 }}>
              <div className="eyebrow" style={{ marginBottom: 4 }}>Chủ đề speaking</div>
              <RichText text={question.topic} />
            </div>
          )}
          {cuePoints.length > 0 && (
            <div>
              <div className="label" style={{ marginBottom: 6 }}>Gợi ý nội dung</div>
              <ul style={{ margin: 0, paddingLeft: 20, color: 'var(--muted)', lineHeight: 1.8 }}>
                {cuePoints.map((point, index) => (
                  <li key={index}>{point}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className={cn('recorder', recording && 'recording')}>
        <div className="rec-top">
          <span className={cn('rec-dot', recording && 'live')} />
          <div>
            <div className="strong">
              {recording ? 'Đang ghi âm...' : transcribing ? 'Đang chuyển giọng nói thành chữ...' : 'Sẵn sàng ghi âm'}
            </div>
            <div className="tiny muted">
              {recording
                ? 'Nói liên tục. Hệ thống ghi lại toàn bộ bài nói.'
                : transcribing
                  ? 'Vui lòng chờ trong giây lát...'
                  : `Thời gian tối đa ${formatDuration(question.speakSeconds)} · Chuẩn bị ${question.prepSeconds || 0} giây`}
            </div>
          </div>
          <div className={cn('rec-wave', recording && 'live')} aria-hidden="true">
            {Array.from({ length: 16 }, (_, index) => (
              <span key={index} />
            ))}
          </div>
          <div className="rec-time" style={{ marginLeft: 'auto' }}>
            {formatDuration(elapsed)} <span className="muted" style={{ fontSize: 12, fontWeight: 500 }}>/ {formatDuration(question.speakSeconds)}</span>
          </div>
        </div>

        <div className="row wrap">
          {!recording ? (
            <Button
              variant="primary"
              icon={transcribing ? undefined : <Mic />}
              onClick={() => void startRecording()}
              disabled={transcribing}
            >
              {transcribing ? (
                <>
                  <span className="spinner" /> Đang chuyển thành chữ...
                </>
              ) : (
                'Bắt đầu ghi âm'
              )}
            </Button>
          ) : (
            <>
              <Button variant="danger" icon={<Square />} onClick={() => void stopRecording()}>
                Dừng ghi & chuyển thành chữ
              </Button>
              <Button
                variant="secondary"
                icon={<MicOff />}
                onClick={async () => {
                  await stopRecording();
                  onRequestSubmit?.();
                }}
              >
                Tắt mic & nộp bài
              </Button>
            </>
          )}
          {!recording && onRequestSubmit && (
            <Button variant="secondary" icon={<MicOff />} onClick={onRequestSubmit}>
              Nộp bài
            </Button>
          )}
        </div>

        {recording && (
          <div className="transcript-box">
            {liveFinal || <span className="muted">Đang nghe... Hãy bắt đầu nói.</span>}
            {interim && <span className="muted"> {interim}</span>}
          </div>
        )}

        {speechNote && <div className="hint">{speechNote}</div>}
        {error && (
          <div className="pill-note warning">
            <AlertTriangle />
            <span>{error}</span>
          </div>
        )}
      </div>

      {!recording && (
        <div className="stack-sm">
          <div className="between wrap">
            <span className="label">Bản chép lời (có thể chỉnh sửa)</span>
            {current.transcript?.trim() && (
              <Button size="sm" variant="ghost" icon={<Download />} onClick={() => void downloadTranscript()}>
                Tải bản chép lời (.md)
              </Button>
            )}
          </div>
          <Textarea
            rows={6}
            value={current.transcript || ''}
            onChange={(event) => updateAnswer({ transcript: event.target.value })}
            placeholder="Bản chép lời sẽ xuất hiện ở đây sau khi ghi âm. Bạn cũng có thể nhập thủ công nếu chưa cấu hình AI."
          />
          {current.audioDataUrl && <audio className="media-audio" controls src={current.audioDataUrl} />}
          {current.durationSec > 0 && (
            <div className="tiny muted">Đã ghi {formatDuration(current.durationSec)} · Audio được lưu kèm bài làm khi nộp.</div>
          )}
        </div>
      )}

      {followUps.length > 0 && (
        <div className="card" style={{ padding: 16, boxShadow: 'none', background: 'var(--surface)' }}>
          <div className="label" style={{ marginBottom: 8 }}>Câu hỏi follow-up</div>
          <ol style={{ margin: 0, paddingLeft: 20, lineHeight: 1.8 }}>
            {followUps.map((item, index) => (
              <li key={index}>
                <RichText text={item} />
              </li>
            ))}
          </ol>
          <div className="field" style={{ marginTop: 12 }}>
            <span className="hint">Ghi chú câu trả lời follow-up (không bắt buộc)</span>
            <Textarea
              rows={2}
              value={current.followUpNotes || ''}
              onChange={(event) => updateAnswer({ followUpNotes: event.target.value })}
              placeholder="Bạn có thể ghi lại ý chính cho các câu hỏi mở rộng..."
            />
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
