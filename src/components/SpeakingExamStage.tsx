import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  FileText,
  GraduationCap,
  Mic,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  Square,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AppSettings,
  ExamLanguage,
  SpeakingAnswer,
  SpeakingConfig,
  SpeakingQuestion,
  SpeakingTurnRecord,
} from '../types';
import {
  buildSpeakingSteps,
  examinerReaction,
  generateSpeakingFeedback,
  offlineAcknowledgement,
  partTitle,
  type SpeakingStep,
} from '../lib/speaking';
import { transcribeAudio } from '../lib/ai';
import { formatDuration } from '../lib/utils';
import { useActiveProvider, useAppStore } from '../store';
import { Badge, Button, RichText, Textarea } from './ui';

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

export function buildTurnsTranscript(turns: SpeakingTurnRecord[]): string {
  return turns
    .map((turn) => `[Part ${turn.part}] ${turn.question}\n${turn.answer || ''}`.trim())
    .join('\n\n');
}

function pickVoice(lang: string): SpeechSynthesisVoice | null {
  try {
    const voices = window.speechSynthesis?.getVoices() || [];
    if (!voices.length) return null;
    const prefix = lang.split('-')[0].toLowerCase();
    return (
      voices.find((voice) => voice.lang.toLowerCase() === lang.toLowerCase()) ||
      voices.find((voice) => voice.lang.toLowerCase().startsWith(prefix)) ||
      null
    );
  } catch {
    return null;
  }
}

export function SpeakingExamStage({
  question,
  value,
  onChange,
  settings,
  examTitle,
  questionIndex,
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
  const config = question.speakingConfig as SpeakingConfig;
  const activeProvider = useActiveProvider();
  const profile = useAppStore((state) => state.profile);
  const toast = useAppStore((state) => state.toast);

  const steps = useMemo(() => buildSpeakingSteps(config), [config]);
  const [stepIndex, setStepIndex] = useState(0);
  const [started, setStarted] = useState(false);
  const [turns, setTurns] = useState<SpeakingTurnRecord[]>(() => value?.turns || []);
  const [examinerLine, setExaminerLine] = useState(steps[0]?.question || '');
  const [answerDraft, setAnswerDraft] = useState('');
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [liveFinal, setLiveFinal] = useState('');
  const [interim, setInterim] = useState('');
  const [busy, setBusy] = useState<'' | 'transcribe' | 'examiner' | 'feedback'>('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [talking, setTalking] = useState(false);
  const [prepLeft, setPrepLeft] = useState<number>(0);
  const [prepRunning, setPrepRunning] = useState(false);
  const [feedback, setFeedback] = useState(value?.feedback || '');
  const [finished, setFinished] = useState(Boolean(value?.completed));
  const [savedNotice, setSavedNotice] = useState(false);

  const step: SpeakingStep | undefined = steps[stepIndex];
  const isIntroOrQuestion = step?.kind === 'greeting' || step?.kind === 'question';
  const isPart2Prep = step?.kind === 'part2-prep';
  const isPart2Speak = step?.kind === 'part2-speak';
  const isClosing = step?.kind === 'closing';
  const stepTurns = turns.filter((turn) => turn.part === step?.part);
  const part1Total = steps.filter((item) => item.part === 1 && item.kind === 'greeting').length;
  const part1Index = steps.filter((item, index) => index <= stepIndex && item.part === 1 && item.kind === 'greeting').length;
  const part3Steps = steps.filter((item) => item.kind === 'question' || item.kind === 'closing');
  const stepNumber = step?.kind === 'greeting' ? part1Index : step?.kind === 'question' || step?.kind === 'closing' ? part1Total + part3Steps.findIndex((item) => item.key === step.key) + 1 : part1Total + 1;
  const totalAnswerSteps = part1Total + part3Steps.length;

  const valueRef = useRef(value);
  valueRef.current = value;
  const configRef = useRef(config);
  configRef.current = config;
  const turnsRef = useRef(turns);
  turnsRef.current = turns;
  const providerRef = useRef(activeProvider);
  providerRef.current = activeProvider;
  const recordingRef = useRef(false);
  const stoppingRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const finalRef = useRef('');
  const startTimeRef = useRef(0);
  const mountedRef = useRef(true);
  const stopRef = useRef<() => Promise<string>>(async () => '');
  const stepRef = useRef<SpeakingStep | undefined>(step);
  stepRef.current = step;

  const persist = (nextTurns: SpeakingTurnRecord[], extra: Partial<SpeakingAnswer> = {}) => {
    const prev = valueRef.current || { transcript: '', durationSec: 0 };
    const totalDuration = nextTurns.reduce((sum, item) => sum + (item.durationSec || 0), 0);
    onChange({
      ...prev,
      turns: nextTurns,
      transcript: buildTurnsTranscript(nextTurns),
      durationSec: totalDuration,
      ...extra,
    });
  };

  const stopSpeech = () => {
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
    setTalking(false);
  };

  const speak = (text: string) => {
    if (!text || !window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const lang = configRef.current.voice || 'en-US';
      utter.lang = lang;
      const voice = pickVoice(lang);
      if (voice) utter.voice = voice;
      utter.rate = 0.95;
      utter.pitch = 1;
      utter.onstart = () => setTalking(true);
      utter.onend = () => setTalking(false);
      utter.onerror = () => setTalking(false);
      window.speechSynthesis.speak(utter);
    } catch {
      setTalking(false);
    }
  };

  /* Tự đọc câu hỏi khi bước mới bắt đầu */
  useEffect(() => {
    if (!started || !step) return;
    if (step.kind === 'part2-prep') {
      setPrepLeft(step.prepSeconds || 60);
      setPrepRunning(true);
      return;
    }
    if (autoSpeak) speak(examinerLine || step.question);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepIndex, started, examinerLine]);

  /* Đồng hồ thời gian chuẩn bị Part 2 */
  useEffect(() => {
    if (!prepRunning || !isPart2Prep) return;
    if (prepLeft <= 0) {
      setPrepRunning(false);
      return;
    }
    const timer = window.setTimeout(() => setPrepLeft((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [prepRunning, prepLeft, isPart2Prep]);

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

  const startRecognition = () => {
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      setNote('Thiết bị không hỗ trợ nhận dạng giọng nói trực tiếp. Hệ thống vẫn ghi âm và chuyển thành chữ bằng AI sau khi bạn nói xong (hoặc bạn có thể gõ câu trả lời).');
      return;
    }
    try {
      const recognition = new Ctor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = configRef.current.voice || 'en-US';
      recognition.onresult = (event) => {
        let interimText = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          if (!result) continue;
          const text = result[0]?.transcript || '';
          if (result.isFinal) finalRef.current = `${finalRef.current} ${text}`.replace(/\s+/g, ' ').trim();
          else interimText += text;
        }
        setLiveFinal(finalRef.current);
        setInterim(interimText);
      };
      recognition.onerror = (event) => {
        if (event.error === 'no-speech' || event.error === 'aborted') return;
        setNote('Nhận dạng trực tiếp tạm thời không khả dụng. Hệ thống vẫn ghi âm để chuyển thành chữ bằng AI.');
      };
      recognition.onend = () => {
        if (recordingRef.current && !stoppingRef.current) {
          try {
            recognition.start();
          } catch {
            // ignore
          }
        }
      };
      recognition.start();
      recognitionRef.current = recognition;
    } catch {
      setNote('Không bật được nhận dạng trực tiếp. Hệ thống vẫn ghi âm để chuyển thành chữ bằng AI.');
    }
  };

  const startRecording = async () => {
    if (recordingRef.current || busy) return;
    setError('');
    setNote('');
    stopSpeech();
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Thiết bị hoặc trình duyệt không hỗ trợ ghi âm. Bạn có thể gõ câu trả lời vào ô bên dưới.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      streamRef.current = stream;
      const preferred = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      const mimeType = preferred.find((type) => MediaRecorder.isTypeSupported?.(type)) || '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };
      mediaRecorderRef.current = recorder;
      recorder.start(1000);
      finalRef.current = '';
      setLiveFinal('');
      setInterim('');
      startTimeRef.current = Date.now();
      setElapsed(0);
      recordingRef.current = true;
      stoppingRef.current = false;
      setRecording(true);
      startRecognition();
    } catch (err) {
      const name = (err as Error)?.name || '';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        setError('Quyền truy cập micro bị từ chối. Hãy cho phép micro rồi thử lại, hoặc gõ câu trả lời.');
      } else if (name === 'NotFoundError') {
        setError('Không tìm thấy micro. Hãy kết nối micro và thử lại, hoặc gõ câu trả lời.');
      } else {
        setError(`Không mở được micro: ${(err as Error)?.message || 'lỗi không xác định'}`);
      }
    }
  };

  const stopRecording = async (): Promise<string> => {
    if (!recordingRef.current || stoppingRef.current) return '';
    stoppingRef.current = true;
    recordingRef.current = false;
    const maxSeconds = stepRef.current?.speakSeconds || question.speakSeconds || 120;
    const duration = Math.min(maxSeconds, Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000)));
    setElapsed(duration);
    stopRecognition();

    const audioDataUrl = await new Promise<string>((resolve) => {
      const recorder = mediaRecorderRef.current;
      if (!recorder || recorder.state === 'inactive') {
        resolve('');
        return;
      }
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => resolve('');
        reader.readAsDataURL(blob);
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
    setInterim('');

    let text = finalRef.current.trim();
    let warning = '';
    const provider = providerRef.current;
    if (!text && audioDataUrl && provider) {
      setBusy('transcribe');
      try {
        const aiText = await transcribeAudio(provider, audioDataUrl, (configRef.current.voice || 'en-US').startsWith('vi') ? 'vi' : 'en');
        if (aiText) text = aiText;
      } catch (err) {
        warning = String((err as Error).message || err);
      } finally {
        setBusy('');
      }
    }
    if (warning) setError(warning);
    if (!text && !audioDataUrl) setError('Không ghi được âm thanh. Hãy kiểm tra micro hoặc gõ câu trả lời.');
    if (text) setAnswerDraft((prev) => (prev ? `${prev} ${text}` : text).trim());
    stoppingRef.current = false;
    return text;
  };
  stopRef.current = stopRecording;

  /* Tự dừng ghi khi hết giờ nói */
  useEffect(() => {
    if (!recording) return;
    const maxSeconds = stepRef.current?.speakSeconds || question.speakSeconds || 120;
    const timer = window.setInterval(() => {
      const seconds = Math.floor((Date.now() - startTimeRef.current) / 1000);
      setElapsed(seconds);
      if (seconds >= maxSeconds) void stopRef.current();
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
        window.speechSynthesis?.cancel();
      } catch {
        // ignore
      }
    };
  }, []);

  const begin = () => {
    setStarted(true);
    setExaminerLine(steps[0]?.question || '');
  };

  const advanceTo = async (nextIndex: number, nextExaminerLine: string) => {
    setExaminerLine(nextExaminerLine);
    setAnswerDraft('');
    setLiveFinal('');
    setInterim('');
    setElapsed(0);
    setError('');
    setNote('');
    setStepIndex(nextIndex);
    setSavedNotice(false);
  };

  const submitAnswer = async () => {
    if (!step || busy) return;
    if (recordingRef.current) await stopRecording();
    setBusy('examiner');
    const rawAnswer = answerDraft.trim();
    try {
      const prevTurns = turnsRef.current;
      const turn: SpeakingTurnRecord = {
        id: `turn_${Date.now()}_${prevTurns.length}`,
        part: step.part,
        question: step.question,
        examinerSay: examinerLine || step.question,
        answer: rawAnswer,
        durationSec: elapsed,
      };
      const nextTurns = [...prevTurns, turn];
      setTurns(nextTurns);
      persist(nextTurns, { completed: false });

      const nextStep = steps[stepIndex + 1];
      if (!nextStep || nextStep.kind === 'closing') {
        await advanceTo(steps.length - 1, nextStep?.question || config.closing || 'Thank you. That is the end of the speaking test.');
        setBusy('');
        return;
      }
      if (nextStep.kind === 'part2-prep') {
        await advanceTo(stepIndex + 1, `Now I am going to give you a topic to talk about. You have ${Math.round((nextStep.prepSeconds || 60) / 60)} minute to prepare.`);
        setBusy('');
        return;
      }
      const provider = providerRef.current;
      let reaction = '';
      if (provider && config.examinerMode === 'ai') {
        reaction = await examinerReaction(provider, config, {
          part: step.part,
          question: step.question,
          answer: rawAnswer,
          nextQuestion: nextStep.question,
          nextPart: nextStep.part,
        });
      }
      const line = reaction || `${offlineAcknowledgement(turns.length)} ${nextStep.question}`;
      await advanceTo(stepIndex + 1, line);
    } finally {
      setBusy('');
      if (mountedRef.current) stoppingRef.current = false;
    }
  };

  const skipQuestion = async () => {
    if (busy) return;
    if (recordingRef.current) {
      recordingRef.current = false;
      stopRecognition();
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setRecording(false);
    }
    stopSpeech();
    const nextStep = steps[stepIndex + 1];
    if (!nextStep) {
      setStepIndex(steps.length - 1);
      setExaminerLine(config.closing || 'Thank you. That is the end of the speaking test.');
      return;
    }
    if (nextStep.kind === 'closing') {
      setStepIndex(stepIndex + 1);
      setExaminerLine(nextStep.question);
      return;
    }
    if (nextStep.kind === 'part2-prep') {
      await advanceTo(stepIndex + 1, `Now I am going to give you a topic to talk about. You have ${Math.round((nextStep.prepSeconds || 60) / 60)} minute to prepare.`);
      return;
    }
    await advanceTo(stepIndex + 1, `${offlineAcknowledgement(turns.length)} ${nextStep.question}`);
  };

  const finishTest = async () => {
    if (busy) return;
    stopSpeech();
    const completedTurns = turnsRef.current;
    persist(completedTurns, { completed: true });
    setFinished(true);
    setSavedNotice(false);
    const provider = providerRef.current;
    if (provider && config.examinerMode === 'ai') {
      setBusy('feedback');
      try {
        const text = await generateSpeakingFeedback(provider, config, completedTurns, profile);
        if (!mountedRef.current) return;
        setFeedback(text);
        persist(completedTurns, { completed: true, feedback: text });
      } catch (err) {
        setError(`Không lấy được nhận xét AI: ${String((err as Error).message || err)}`);
      } finally {
        setBusy('');
      }
    }
  };

  const resetTest = () => {
    stopSpeech();
    setStepIndex(0);
    setStarted(false);
    setTurns([]);
    turnsRef.current = [];
    setExaminerLine(steps[0]?.question || '');
    setAnswerDraft('');
    setFeedback('');
    setFinished(false);
    setError('');
    setNote('');
    setPrepLeft(0);
    setPrepRunning(false);
    const prev = valueRef.current || { transcript: '', durationSec: 0 };
    onChange({ ...prev, turns: [], transcript: '', durationSec: 0, completed: false, feedback: '' });
  };

  const partBadgeTone = step?.part === 1 ? 'cyan' : step?.part === 2 ? 'violet' : 'amber';

  /* ---------- Intro screen ---------- */
  if (!started) {
    return (
      <div className="spx-shell">
        <div className="spx-intro card card-pad stack">
          <div className="spx-intro-head">
            <div className="spx-orb"><Bot size={30} /></div>
            <div>
              <div className="eyebrow">Phòng thi Speaking · 3 phần</div>
              <h3 style={{ fontSize: 22, marginTop: 3 }}>Giám khảo {config.examinerMode === 'ai' && activeProvider ? 'AI' : 'hệ thống'} đang chờ bạn</h3>
              <p className="small muted" style={{ marginTop: 4 }}>
                Bài thi nói gồm 3 phần theo trình tự. Giám khảo hỏi từng câu, bạn trả lời bằng micro (chuyển giọng nói thành chữ) hoặc gõ câu trả lời.
              </p>
            </div>
          </div>
          <div className="spx-parts">
            <div className="spx-part">
              <Badge tone="cyan">Phần 1</Badge>
              <div className="strong">Chào hỏi & giới thiệu bản thân</div>
              <div className="small muted">{partTitle(1)} · {part1Total} câu hỏi</div>
            </div>
            <div className="spx-part">
              <Badge tone="violet">Phần 2</Badge>
              <div className="strong">Nói theo chủ đề</div>
              <div className="small muted">Chuẩn bị {config.part2?.prepSeconds || 0} giây · nói {config.part2?.speakSeconds || 120} giây</div>
            </div>
            <div className="spx-part">
              <Badge tone="amber">Phần 3</Badge>
              <div className="strong">Trả lời câu hỏi thảo luận</div>
              <div className="small muted">{part3Steps.filter((item) => item.kind === 'question').length} câu hỏi</div>
            </div>
          </div>
          {(config.part2?.topic || '').trim() && (
            <div className="spx-cue">
              <div className="label">Chủ đề Phần 2</div>
              <div className="strong" style={{ marginTop: 4 }}>{config.part2.topic}</div>
            </div>
          )}
          {config.examinerMode === 'ai' && !activeProvider && (
            <div className="pill-note warning">
              <span>Chưa cấu hình AI trong ứng dụng nên giám khảo sẽ dẫn dắt theo kịch bản có sẵn và chưa có nhận xét cuối. Bạn vẫn thi bình thường.</span>
            </div>
          )}
          {config.examinerMode === 'offline' && (
            <div className="pill-note">
              <span>Chế độ giám khảo hiện tại: hệ thống tự dẫn dắt theo kịch bản (không cần AI). Có thể bật giám khảo AI trong trình tạo đề.</span>
            </div>
          )}
          <div className="row wrap between">
            <span className="tiny muted">Mẹo: bật âm thanh để nghe giám khảo đọc câu hỏi. Bạn có thể tắt tiếng bất cứ lúc nào.</span>
            <Button variant="primary" size="lg" icon={<Play />} onClick={begin}>
              Vào phòng thi nói
            </Button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- Finished / feedback screen ---------- */
  if (finished) {
    return (
      <div className="spx-shell">
        <div className="spx-done card card-pad stack">
          <div className="spx-intro-head">
            <div className="spx-orb done"><CheckCircle2 size={30} /></div>
            <div>
              <div className="eyebrow">Hoàn thành bài thi nói</div>
              <h3 style={{ fontSize: 22, marginTop: 3 }}>Bạn đã hoàn thành đủ 3 phần</h3>
              <p className="small muted" style={{ marginTop: 4 }}>
                {turns.filter((turn) => turn.answer.trim()).length}/{turns.length} lượt trả lời đã được ghi lại. Bản chép lời đầy đủ được lưu trong bài làm.
              </p>
            </div>
          </div>

          {busy === 'feedback' && (
            <div className="pill-note">
              <Sparkles size={14} />
              <span>Giám khảo AI đang tổng hợp nhận xét theo 4 tiêu chí... Vui lòng chờ.</span>
            </div>
          )}
          {error && <div className="pill-note warning"><span>{error}</span></div>}

          {feedback && (
            <div className="spx-feedback stack">
              <div className="row" style={{ gap: 8 }}>
                <span className="stat-icon"><GraduationCap /></span>
                <div>
                  <div className="eyebrow">Nhận xét của giám khảo AI</div>
                  <h4 style={{ fontSize: 17, marginTop: 2 }}>Đánh giá sau khi kết thúc bài thi</h4>
                </div>
              </div>
              <RichText text={feedback} />
            </div>
          )}

          {!feedback && busy !== 'feedback' && (
            <div className="pill-note">
              <span>
                {config.examinerMode === 'ai' && activeProvider
                  ? 'Chưa có nhận xét AI. Bạn có thể thử lại hoặc nộp bài.'
                  : 'Chế độ giám khảo hiện tại không chấm nhận xét tự động. Bạn có thể xem lại bản chép lời và nộp bài.'}
              </span>
            </div>
          )}

          {turns.length > 0 && (
            <details className="spx-transcript-details">
              <summary>Xem lại bản chép lời ({turns.length} lượt)</summary>
              <div className="stack-sm" style={{ marginTop: 10 }}>
                {turns.map((turn) => (
                  <div key={turn.id} className="spx-turn">
                    <div className="tiny muted">Part {turn.part} · {formatDuration(turn.durationSec || 0)}</div>
                    <div className="strong" style={{ marginTop: 2 }}>{turn.question}</div>
                    <div className="small" style={{ marginTop: 4, whiteSpace: 'pre-wrap' }}>{turn.answer || '(chưa trả lời)'}</div>
                  </div>
                ))}
              </div>
            </details>
          )}

          <div className="row wrap between">
            <Button variant="ghost" icon={<RotateCcw />} onClick={resetTest}>
              Thi lại từ đầu
            </Button>
            <div className="row wrap" style={{ gap: 8 }}>
              {onRequestSubmit && (
                <Button variant="primary" icon={<FileText />} onClick={onRequestSubmit}>
                  Nộp bài và xem kết quả
                </Button>
              )}
            </div>
          </div>
          {savedNotice && <div className="tiny muted">Đã lưu câu trả lời vào bài làm.</div>}
        </div>
      </div>
    );
  }

  const progressPercent = totalAnswerSteps > 0 ? Math.min(100, Math.round((stepNumber / totalAnswerSteps) * 100)) : 0;

  return (
    <div className="spx-shell">
      {config.documents && config.documents.length > 0 && (
        <div className="spx-docs tiny muted">
          <FileText size={12} /> Tài liệu giám khảo đã xem: {config.documents.map((doc) => doc.name).join(', ')}
        </div>
      )}

      <div className="spx-top">
        <Badge tone={partBadgeTone}>{partTitle(step?.part || 1)}</Badge>
        <div className="spx-progress">
          <span style={{ width: `${progressPercent}%` }} />
        </div>
        <span className="tiny muted">{step?.kind === 'part2-prep' || step?.kind === 'part2-speak' ? 'Phần 2' : `${stepNumber}/${totalAnswerSteps}`}</span>
      </div>

      <div className="spx-stage">
        {/* Examiner presence — no chat bubbles */}
        <div className="spx-examiner">
          <div className={`spx-orb ${talking ? 'talking' : ''} ${busy === 'examiner' ? 'thinking' : ''}`}>
            <Bot size={30} />
            {talking && <span className="spx-orb-waves"><i /><i /><i /><i /></span>}
          </div>
          <div className="spx-examiner-info">
            <div className="spx-examiner-name">Giám khảo {config.examinerMode === 'ai' && activeProvider ? 'AI' : 'hệ thống'}</div>
            <div className="spx-examiner-status tiny muted">
              {busy === 'examiner' ? 'Đang lắng nghe và phản hồi...' : talking ? 'Đang nói...' : recording ? 'Đang nghe bạn trả lời...' : 'Sẵn sàng'}
            </div>
          </div>
          <div className="row" style={{ gap: 6, marginLeft: 'auto' }}>
            <button
              type="button"
              className="chip-btn"
              onClick={() => speak(examinerLine || step?.question || '')}
              title="Nghe giám khảo đọc lại"
            >
              <Volume2 size={14} /> Nghe lại
            </button>
            <button
              type="button"
              className={`chip-btn ${autoSpeak ? 'active' : ''}`}
              onClick={() => {
                setAutoSpeak((prev) => {
                  if (prev) stopSpeech();
                  return !prev;
                });
              }}
              title="Tự động đọc câu hỏi"
            >
              {autoSpeak ? <Volume2 size={14} /> : <VolumeX size={14} />} {autoSpeak ? 'Tự đọc' : 'Tắt đọc'}
            </button>
          </div>
        </div>

        <div className="spx-say" aria-live="polite">
          {busy === 'examiner' ? (
            <span className="typing-dots"><i /><i /><i /></span>
          ) : (
            <p>{examinerLine || step?.question}</p>
          )}
        </div>

        {step?.topic && step.part === 1 && (
          <div className="tiny muted" style={{ marginTop: 4 }}>Chủ đề: {step.topic}</div>
        )}

        {/* Part 2 cue card + prep timer */}
        {(isPart2Prep || isPart2Speak) && (
          <div className="spx-cue">
            <div className="between wrap">
              <div>
                <div className="eyebrow">{isPart2Prep ? 'Phần 2 · Thời gian chuẩn bị' : 'Phần 2 · Thời gian nói'}</div>
                <h3 style={{ fontSize: 21, marginTop: 4 }}>{step?.question}</h3>
              </div>
              {isPart2Prep ? (
                <div className="spx-timer">
                  <Timer size={18} /> {formatDuration(prepLeft)}
                </div>
              ) : (
                <div className={`spx-timer ${recording ? 'live' : ''}`}>
                  <Timer size={18} /> {formatDuration(recording ? elapsed : step?.speakSeconds || 0)}
                </div>
              )}
            </div>
            {step?.cuePoints && step.cuePoints.filter((point) => point.trim()).length > 0 && (
              <div className="spx-cue-card">
                <div className="label" style={{ marginBottom: 6 }}>You should say:</div>
                <ul>
                  {step.cuePoints.filter((point) => point.trim()).map((point, index) => (
                    <li key={index}>{point}</li>
                  ))}
                </ul>
                {config.part2?.sampleTalk?.trim() && config.examinerMode === 'offline' ? (
                  <details style={{ marginTop: 8 }}>
                    <summary className="tiny muted">Xem bài nói mẫu / dàn ý</summary>
                    <p className="small" style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>{config.part2.sampleTalk}</p>
                  </details>
                ) : null}
              </div>
            )}
            {isPart2Prep ? (
              <div className="row wrap" style={{ gap: 8, marginTop: 12 }}>
                <Button
                  variant="primary"
                  icon={<ArrowRight />}
                  disabled={busy !== ''}
                  onClick={() => {
                    setPrepRunning(false);
                    void advanceTo(stepIndex + 1, `${step?.question || ''}. All right, you have ${formatDuration(step?.speakSeconds || 120)} to talk. Remember to speak for the full time if you can.`);
                  }}
                >
                  Tôi đã sẵn sàng — bắt đầu nói
                </Button>
                <span className="tiny muted">Hết giờ chuẩn bị, hệ thống sẽ tự chuyển sang phần nói.</span>
              </div>
            ) : null}
          </div>
        )}

        {isPart2Prep && prepRunning && prepLeft <= 0 && (
          <div className="pill-note">Hết giờ chuẩn bị! Hãy bấm “Tôi đã sẵn sàng — bắt đầu nói”.</div>
        )}

        {/* Answering area */}
        {(isIntroOrQuestion || isPart2Speak) && (
          <div className={`spx-answer ${recording ? 'recording' : ''}`}>
            <div className="spx-answer-head">
              <div className="row" style={{ gap: 8 }}>
                <span className={`rec-dot ${recording ? 'live' : ''}`} />
                <strong>
                  {recording
                    ? 'Đang ghi âm và chuyển giọng nói thành chữ...'
                    : busy === 'transcribe'
                      ? 'Đang chuyển giọng nói thành chữ...'
                      : step?.part === 2
                        ? 'Bạn hãy nói bài nói của mình'
                        : 'Câu trả lời của bạn'}
                </strong>
              </div>
              {(recording || elapsed > 0) && (
                <div className="rec-time">
                  {formatDuration(elapsed)} <span className="muted" style={{ fontSize: 12, fontWeight: 500 }}>/ {formatDuration(step?.speakSeconds || 120)}</span>
                </div>
              )}
            </div>

            <div className="row wrap" style={{ gap: 8 }}>
              {!recording ? (
                <Button variant="primary" icon={<Mic />} onClick={() => void startRecording()} disabled={busy !== ''}>
                  {step?.part === 2 ? 'Bắt đầu nói' : 'Trả lời bằng micro'}
                </Button>
              ) : (
                <Button
                  variant="danger"
                  icon={<Square />}
                  onClick={() => {
                    void stopRecording();
                  }}
                >
                  Nói xong
                </Button>
              )}
              <Button
                variant="secondary"
                icon={busy === 'examiner' ? undefined : <ArrowRight />}
                onClick={() => void submitAnswer()}
                disabled={busy !== '' || recording}
              >
                {busy === 'examiner' ? <><span className="spinner" /> Giám khảo đang phản hồi...</> : 'Gửi câu trả lời'}
              </Button>
              <Button variant="ghost" icon={<SkipForward />} onClick={() => void skipQuestion()} disabled={busy !== '' || recording}>
                Bỏ qua câu này
              </Button>
            </div>

            {recording && (
              <div className="transcript-box">
                {liveFinal || <span className="muted">Đang nghe... Hãy bắt đầu nói.</span>}
                {interim && <span className="muted"> {interim}</span>}
              </div>
            )}

            {note && <div className="hint">{note}</div>}
            {error && <div className="pill-note warning"><span>{error}</span></div>}

            <label className="spx-draft">
              <span className="tiny muted">
                Bản chép lời câu trả lời (tự động điền khi nói; có thể sửa hoặc gõ tay rồi bấm “Gửi câu trả lời”)
              </span>
              <Textarea
                rows={isPart2Speak ? 4 : 3}
                value={answerDraft}
                onChange={(event) => setAnswerDraft(event.target.value)}
                placeholder={isPart2Speak ? 'Bài nói Part 2 của bạn sẽ hiện ở đây...' : 'Câu trả lời của bạn sẽ hiện ở đây...'}
                disabled={recording}
              />
            </label>
          </div>
        )}

        {isClosing && (
          <div className="spx-closing row wrap" style={{ gap: 10 }}>
            <Button variant="primary" size="lg" icon={<CheckCircle2 />} onClick={() => void finishTest()} disabled={busy !== ''}>
              {busy === 'feedback' ? 'Đang lấy nhận xét...' : 'Kết thúc bài thi'}
            </Button>
            {config.examinerMode === 'ai' && activeProvider && (
              <span className="tiny muted">Giám khảo AI sẽ đưa ra nhận xét sau khi bạn kết thúc.</span>
            )}
          </div>
        )}
      </div>

      <div className="spx-foot tiny muted">
        <span>{examTitle} · Câu {questionIndex + 1} · Bạn có thể xem lại đáp án sau khi nộp bài.</span>
      </div>
    </div>
  );
}
