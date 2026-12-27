import {
  AlignmentType,
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import type {
  AnswerMap,
  AnswerValue,
  AppSettings,
  Attempt,
  CodingAnswer,
  CodingQuestion,
  EssayAnswer,
  Exam,
  Question,
  SpeakingAnswer,
  SpeakingQuestion,
} from '../types';
import {
  QUESTION_TYPE_LABEL,
  dataUrlToBase64,
  formatDateTime,
  formatDuration,
  getGreeting,
  sanitizeFilename,
  saveDataUrl,
  saveFile,
} from './utils';
import {
  answerSnippet,
  getBlankValue,
  getAttemptPercent,
  getAttemptTotal,
  getQuestionFinalScore,
  getScaledScore,
  isAttemptPassed,
  isObjectiveQuestion,
  scoreLabel,
} from './grading';

export type ExportFormat = 'md' | 'txt' | 'docx' | 'json';

function extFromMime(mime: string, fallback: string): string {
  if (mime.includes('png')) return 'png';
  if (mime.includes('jpeg') || mime.includes('jpg')) return 'jpg';
  if (mime.includes('webp')) return 'webp';
  if (mime.includes('gif')) return 'gif';
  if (mime.includes('wav')) return 'wav';
  if (mime.includes('mpeg') || mime.includes('mp3')) return 'mp3';
  if (mime.includes('mp4') || mime.includes('m4a')) return 'm4a';
  if (mime.includes('ogg')) return 'ogg';
  if (mime.includes('webm')) return 'webm';
  return fallback;
}

export function codeExtension(language: string): string {
  const lang = String(language || '').toLowerCase().trim();
  const map: Record<string, string> = {
    python: 'py',
    py: 'py',
    javascript: 'js',
    js: 'js',
    typescript: 'ts',
    ts: 'ts',
    c: 'c',
    'c++': 'cpp',
    cpp: 'cpp',
    cpp17: 'cpp',
    java: 'java',
    csharp: 'cs',
    'c#': 'cs',
    cs: 'cs',
    php: 'php',
    ruby: 'rb',
    go: 'go',
    golang: 'go',
    rust: 'rs',
    sql: 'sql',
    html: 'html',
    css: 'css',
    kotlin: 'kt',
    swift: 'swift',
    pascal: 'pas',
    r: 'r',
    bash: 'sh',
  };
  return map[lang] || 'txt';
}

export function exportBaseName(exam: Exam, attempt: Attempt): string {
  const date = new Date(attempt.submittedAt || Date.now());
  const stamp = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}-${String(date.getHours()).padStart(2, '0')}${String(date.getMinutes()).padStart(2, '0')}`;
  return `${sanitizeFilename(exam.title)}-bailam-${stamp}`;
}

export function essayImageFilename(base: string, qIndex: number, imgIndex: number, dataUrl: string): string {
  const { mime } = dataUrlToBase64(dataUrl);
  return `${base}-cau-${qIndex + 1}-anh-${imgIndex + 1}.${extFromMime(mime, 'png')}`;
}

export function codeFilename(base: string, qIndex: number, q: CodingQuestion): string {
  return `${base}-cau-${qIndex + 1}.${codeExtension(q.language)}`;
}

export function speakingAudioFilename(base: string, qIndex: number, answer: SpeakingAnswer): string {
  const mime = answer.audioDataUrl ? dataUrlToBase64(answer.audioDataUrl).mime : 'audio/webm';
  return `${base}-cau-${qIndex + 1}-audio.${extFromMime(mime, 'webm')}`;
}

export function speakingTranscriptFilename(base: string, qIndex: number): string {
  return `${base}-cau-${qIndex + 1}-speaking-transcript.md`;
}

export function buildSpeakingTranscriptMarkdown(
  q: SpeakingQuestion,
  answer: SpeakingAnswer,
  settings: AppSettings,
  examTitle: string,
  questionIndex: number
): string {
  const greeting = getGreeting(settings, q.greetingId);
  const lines: string[] = [];
  lines.push(`# Speaking Transcript — ${examTitle}`);
  lines.push('');
  lines.push(`- **Câu:** ${questionIndex + 1}`);
  lines.push(`- **Chủ đề:** ${q.topic || q.prompt}`);
  lines.push(`- **Thời gian ghi:** ${formatDuration(answer.durationSec || 0)}`);
  lines.push(`- **Thời điểm dừng:** ${formatDateTime(answer.stoppedAt || new Date().toISOString())}`);
  lines.push('');
  if (greeting) {
    lines.push(`## Câu chào gợi ý (${greeting.label})`);
    lines.push('');
    lines.push(greeting.text);
    lines.push('');
  }
  if (q.cuePoints.filter(Boolean).length) {
    lines.push('## Gợi ý nội dung');
    lines.push('');
    q.cuePoints.filter(Boolean).forEach((point) => lines.push(`- ${point}`));
    lines.push('');
  }
  lines.push('## Bài nói (đã chuyển thành chữ)');
  lines.push('');
  lines.push(answer.transcript?.trim() || '(Chưa có bản chép lời. Hãy bật mic và nói, hoặc nhập văn bản thủ công.)');
  lines.push('');
  if (q.followUps.filter(Boolean).length) {
    lines.push('## Câu hỏi follow-up');
    lines.push('');
    q.followUps.filter(Boolean).forEach((item, i) => lines.push(`${i + 1}. ${item}`));
    lines.push('');
  }
  if (answer.followUpNotes?.trim()) {
    lines.push('## Ghi chú trả lời follow-up');
    lines.push('');
    lines.push(answer.followUpNotes.trim());
    lines.push('');
  }
  return lines.join('\n');
}

function describeQuestionPrompt(q: Question): string[] {
  const lines: string[] = [];
  if (q.type === 'mcq' || q.type === 'listening') {
    q.options.forEach((opt, i) => lines.push(`- ${'ABCDEF'[i] || i + 1}. ${opt || '(trống)'}`));
  } else if (q.type === 'truefalse') {
    q.statements.forEach((st, i) => lines.push(`- Ý ${i + 1}: ${st.text || '(trống)'}`));
  } else if (q.type === 'short') {
    lines.push(`- Gợi ý: trả lời ngắn gọn, có thể chấp nhận: ${q.acceptedAnswers.filter(Boolean).join(' / ') || '(chưa có)'}`);
  } else if (q.type === 'fillblank') {
    lines.push(`- Số chỗ trống: ${q.blanks.length}`);
    if ((q.wordBank || []).length) lines.push(`- Ngân hàng từ (kéo thả): ${(q.wordBank || []).filter(Boolean).join(', ')}`);
  } else if (q.type === 'essay') {
    if (q.minWords) lines.push(`- Yêu cầu: tối thiểu ${q.minWords} từ.`);
    if (q.requireImage) lines.push('- Yêu cầu: có hình ảnh vẽ/chụp bài làm.');
  } else if (q.type === 'speaking') {
    if (q.topic) lines.push(`- Chủ đề: ${q.topic}`);
    if (q.cuePoints.filter(Boolean).length) lines.push(`- Gợi ý: ${q.cuePoints.filter(Boolean).join('; ')}`);
    lines.push(`- Thời gian nói: ${formatDuration(q.speakSeconds)} (chuẩn bị ${q.prepSeconds || 0} giây)`);
    if (q.followUps.filter(Boolean).length) lines.push(`- Follow-up: ${q.followUps.filter(Boolean).join(' | ')}`);
  } else if (q.type === 'coding') {
    lines.push(`- Ngôn ngữ: ${q.language}`);
    if (q.expectedOutput) lines.push(`- Kết quả mong đợi: ${q.expectedOutput}`);
  }
  return lines;
}

function describeAnswer(q: Question, value: AnswerValue | undefined, base: string, qIndex: number): string[] {
  const lines: string[] = [];
  if (value === null || value === undefined) return ['(Chưa trả lời)'];
  if (q.type === 'mcq' || q.type === 'listening') {
    if (typeof value !== 'number' || value < 0) return ['(Chưa trả lời)'];
    return [`${'ABCDEF'[value] || value + 1}. ${q.options[value] || ''}`];
  }
  if (q.type === 'truefalse') {
    const answers = value as Record<string, boolean | null>;
    q.statements.forEach((st, i) => {
      const picked = answers[st.id];
      lines.push(`- Ý ${i + 1}: ${picked === true ? 'Đúng' : picked === false ? 'Sai' : '(chưa làm)'}`);
    });
    return lines;
  }
  if (q.type === 'short') return [String(value || '(Chưa trả lời)')];
  if (q.type === 'fillblank') {
    q.blanks.forEach((blank, i) => {
      const picked = getBlankValue(value, blank.id);
      lines.push(`- Chỗ trống ${i + 1}: ${picked.trim() ? picked : '(chưa điền)'}`);
    });
    return lines;
  }
  if (q.type === 'essay') {
    const essay = value as EssayAnswer;
    if (essay.text?.trim()) lines.push(essay.text.trim());
    else lines.push('(Không có nội dung văn bản)');
    if (essay.images?.length) {
      lines.push('');
      essay.images.forEach((_, i) => {
        lines.push(`![Ảnh bài làm ${i + 1}](${essayImageFilename(base, qIndex, i, essay.images[i])})`);
      });
    }
    return lines;
  }
  if (q.type === 'speaking') {
    const speaking = value as SpeakingAnswer;
    lines.push(speaking.transcript?.trim() || '(Chưa có bản chép lời)');
    lines.push('');
    lines.push(`- Thời lượng ghi: ${formatDuration(speaking.durationSec || 0)}`);
    if (speaking.audioDataUrl) lines.push(`- Tệp audio: ${speakingAudioFilename(base, qIndex, speaking)}`);
    if (speaking.followUpNotes?.trim()) {
      lines.push('');
      lines.push(`**Ghi chú follow-up:** ${speaking.followUpNotes.trim()}`);
    }
    return lines;
  }
  if (q.type === 'coding') {
    const coding = value as CodingAnswer;
    lines.push('```' + q.language);
    lines.push(coding.code || '');
    lines.push('```');
    lines.push('');
    lines.push(`- Tệp code: ${codeFilename(base, qIndex, q)}`);
    return lines;
  }
  return lines;
}

function describeKey(q: Question): string[] {
  const lines: string[] = [];
  if (q.type === 'mcq' || q.type === 'listening') {
    lines.push(`Đáp án đúng: ${'ABCDEF'[q.correctIndex] || q.correctIndex + 1}. ${q.options[q.correctIndex] || ''}`);
  } else if (q.type === 'truefalse') {
    q.statements.forEach((st, i) => lines.push(`Ý ${i + 1}: ${st.correct ? 'Đúng' : 'Sai'}`));
  } else if (q.type === 'short') {
    lines.push(`Đáp án chấp nhận: ${q.acceptedAnswers.filter(Boolean).join(' / ') || '(chưa có)'}`);
  } else if (q.type === 'fillblank') {
    q.blanks.forEach((blank, i) => lines.push(`Chỗ trống ${i + 1}: ${blank.accepted.filter(Boolean).join(' / ') || '(chưa có)'}`));
  } else if (q.type === 'essay' && q.sampleAnswer) {
    lines.push(`Đáp án tham khảo:\n${q.sampleAnswer}`);
  } else if (q.type === 'speaking' && q.sampleAnswer) {
    lines.push(`Bài nói mẫu:\n${q.sampleAnswer}`);
  } else if (q.type === 'coding' && q.expectedOutput) {
    lines.push(`Kết quả mong đợi:\n${q.expectedOutput}`);
  }
  return lines;
}

export function buildAnswerMarkdown(
  exam: Exam,
  attempt: Attempt,
  settings: AppSettings,
  studentName = 'Học viên'
): string {
  const grading = settings.grading;
  const base = exportBaseName(exam, attempt);
  const total = getAttemptTotal(attempt);
  const percent = getAttemptPercent(attempt);
  const lines: string[] = [];
  lines.push(`# Bài làm: ${exam.title}`);
  lines.push('');
  lines.push(`- **Học viên:** ${attempt.candidate?.name || studentName}`);
  if (attempt.candidate?.sbd) lines.push(`- **Số báo danh (SBD):** ${attempt.candidate.sbd}`);
  if (attempt.candidate?.examCode) lines.push(`- **Mã đề:** ${attempt.candidate.examCode}`);
  if (attempt.candidate?.id) lines.push(`- **ID thí sinh:** ${attempt.candidate.id}`);
  lines.push(`- **Môn:** ${exam.subject || 'Tổng hợp'}`);
  lines.push(`- **Thời gian làm bài:** ${formatDuration(attempt.timeSpentSec)}`);
  lines.push(`- **Bắt đầu:** ${formatDateTime(attempt.startedAt)}`);
  lines.push(`- **Nộp bài:** ${formatDateTime(attempt.submittedAt)}`);
  lines.push(`- **Điểm tự động:** ${scoreLabel(attempt.autoScore)} / ${scoreLabel(attempt.maxScore)}`);
  lines.push(`- **Tổng điểm hiện tại:** ${scoreLabel(total)} / ${scoreLabel(attempt.maxScore)} (${percent.toFixed(1)}%)`);
  lines.push(`- **Thang ${grading.scoreScale}:** ${scoreLabel(getScaledScore(attempt, grading.scoreScale))} / ${grading.scoreScale}`);
  lines.push(`- **Kết quả tạm tính:** ${isAttemptPassed(attempt, grading) ? 'Đạt' : 'Chưa đạt'} (ngưỡng ${grading.passPercent}%)`);
  lines.push('');
  lines.push('> **Hướng dẫn cho AI / giáo viên:** Hãy chấm các câu tự luận, speaking và coding theo thang điểm từng câu. Kiểm tra kỹ nội dung, lập luận, ngữ pháp, phát âm (qua bản chép lời) và tính đúng đắn của code. Đưa ra nhận xét cụ thể và gợi ý cải thiện. Các câu trắc nghiệm, đúng/sai, trả lời ngắn đã có kết quả tự động để tham khảo.');
  lines.push('');
  lines.push('---');
  lines.push('');

  exam.questions.forEach((q, index) => {
    lines.push(`## Câu ${index + 1} · ${QUESTION_TYPE_LABEL[q.type]} (${scoreLabel(q.points)} điểm)`);
    lines.push('');
    lines.push(q.prompt || '(Chưa có nội dung câu hỏi)');
    lines.push('');
    if (q.media?.length) {
      q.media.forEach((m) => {
        if (m.kind === 'image') {
          if (m.url) lines.push(`![Hình ảnh](${m.url})`);
          else lines.push(`- [Hình ảnh đính kèm${m.name ? `: ${m.name}` : ''}]`);
        } else if (m.kind === 'audio') {
          lines.push(`- [Audio${m.name ? `: ${m.name}` : ''}]${m.url ? `(${m.url})` : ' (đính kèm trong đề)'}`);
        } else {
          lines.push(`- [Video${m.name ? `: ${m.name}` : ''}]${m.url ? `(${m.url})` : ' (đính kèm trong đề)'}`);
        }
      });
      lines.push('');
    }
    const promptLines = describeQuestionPrompt(q);
    if (promptLines.length) {
      lines.push(...promptLines);
      lines.push('');
    }
    lines.push('### Bài làm');
    lines.push('');
    lines.push(...describeAnswer(q, attempt.answers[q.id], base, index));
    lines.push('');
    const grade = isObjectiveQuestion(q);
    if (grade) {
      const score = getQuestionFinalScore(attempt, q);
      lines.push(`**Kết quả tự động:** ${scoreLabel(score)} / ${scoreLabel(q.points)} điểm`);
    } else {
      const manual = attempt.manualScores?.[q.id];
      lines.push(`**Điểm chấm:** ${manual !== undefined ? `${scoreLabel(manual)} / ${scoreLabel(q.points)}` : `Chưa chấm / ${scoreLabel(q.points)}`}`);
    }
    lines.push('');
    const keyLines = describeKey(q);
    if (keyLines.length) {
      lines.push('### Đáp án tham khảo');
      lines.push('');
      lines.push(...keyLines);
      lines.push('');
    }
    if (q.explanation) {
      lines.push('### Giải thích');
      lines.push('');
      lines.push(q.explanation);
      lines.push('');
    }
    if (attempt.aiFeedback?.[q.id]) {
      lines.push('### AI nhận xét');
      lines.push('');
      lines.push(attempt.aiFeedback[q.id]);
      lines.push('');
    }
    lines.push('---');
    lines.push('');
  });

  if (attempt.overallFeedback) {
    lines.push('## Nhận xét tổng thể từ AI');
    lines.push('');
    lines.push(attempt.overallFeedback);
    lines.push('');
  }
  lines.push(`_Xuất từ Exam With Me | Rynrie Studio — ${formatDateTime(new Date().toISOString())}_`);
  return lines.join('\n');
}

export function markdownToPlain(markdown: string): string {
  return markdown
    .replace(/```[a-zA-Z0-9+#-]*\n?/g, '')
    .replace(/^#{1,6}\s*(.+)$/gm, (_m, title) => `\n${String(title).toUpperCase()}\n${'='.repeat(Math.min(60, String(title).length))}`)
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '[$1: $2]')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^>\s?/gm, '')
    .replace(/^---$/gm, '----------------------------------------')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function buildAnswerTxt(exam: Exam, attempt: Attempt, settings: AppSettings, studentName = 'Học viên'): string {
  return markdownToPlain(buildAnswerMarkdown(exam, attempt, settings, studentName));
}

export function buildAnswerJson(exam: Exam, attempt: Attempt, settings: AppSettings): string {
  return JSON.stringify(
    {
      app: 'Exam With Me | Rynrie Studio',
      exportedAt: new Date().toISOString(),
      gradingSettings: settings,
      exam,
      attempt,
    },
    null,
    2
  );
}

async function imageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxW = 500;
      const maxH = 380;
      const ratio = Math.min(maxW / (img.naturalWidth || maxW), maxH / (img.naturalHeight || maxH), 1);
      resolve({ width: Math.max(1, Math.round((img.naturalWidth || maxW) * ratio)), height: Math.max(1, Math.round((img.naturalHeight || maxH) * ratio)) });
    };
    img.onerror = () => resolve({ width: 420, height: 280 });
    img.src = dataUrl;
  });
}

async function imageRunFromDataUrl(dataUrl: string): Promise<ImageRun | null> {
  const { base64, mime } = dataUrlToBase64(dataUrl);
  let type: 'png' | 'jpg' | 'gif' = 'png';
  if (mime.includes('jpeg') || mime.includes('jpg')) type = 'jpg';
  else if (mime.includes('gif')) type = 'gif';
  else if (!mime.includes('png')) return null;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  const dims = await imageDimensions(dataUrl);
  return new ImageRun({ type, data: bytes, transformation: dims });
}

export async function buildAnswerDocx(
  exam: Exam,
  attempt: Attempt,
  settings: AppSettings,
  studentName = 'Học viên'
): Promise<string> {
  const grading = settings.grading;
  const base = exportBaseName(exam, attempt);
  const children: Paragraph[] = [];
  const heading = (text: string, level: (typeof HeadingLevel)[keyof typeof HeadingLevel] = HeadingLevel.HEADING_2) =>
    new Paragraph({ text, heading: level, spacing: { before: 220, after: 100 } });
  const para = (text: string, opts: { bold?: boolean; italics?: boolean; mono?: boolean; color?: string } = {}) =>
    new Paragraph({
      spacing: { after: 80 },
      children: [
        new TextRun({
          text,
          bold: opts.bold,
          italics: opts.italics,
          font: opts.mono ? 'Consolas' : undefined,
          color: opts.color,
          size: opts.mono ? 19 : 22,
        }),
      ],
    });

  children.push(new Paragraph({ text: `Bài làm: ${exam.title}`, heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER }));
  children.push(para(`Thí sinh: ${attempt.candidate?.name || studentName}  |  Môn: ${exam.subject || 'Tổng hợp'}`, { bold: true }));
  children.push(
    para(
      [
        attempt.candidate?.sbd ? `SBD: ${attempt.candidate.sbd}` : '',
        attempt.candidate?.examCode ? `Mã đề: ${attempt.candidate.examCode}` : '',
        attempt.candidate?.id ? `ID thí sinh: ${attempt.candidate.id}` : '',
      ]
        .filter(Boolean)
        .join('  |  ') || 'Thông tin thí sinh: chưa nhập'
    )
  );
  children.push(para(`Thời gian làm bài: ${formatDuration(attempt.timeSpentSec)}  |  Nộp lúc: ${formatDateTime(attempt.submittedAt)}`));
  children.push(
    para(
      `Điểm tự động: ${scoreLabel(attempt.autoScore)}/${scoreLabel(attempt.maxScore)}  |  Tổng điểm: ${scoreLabel(getAttemptTotal(attempt))}/${scoreLabel(attempt.maxScore)} (${getAttemptPercent(attempt).toFixed(1)}%)  |  Thang ${grading.scoreScale}: ${scoreLabel(getScaledScore(attempt, grading.scoreScale))}`,
      { bold: true }
    )
  );
  children.push(para('Hướng dẫn cho AI / giáo viên: chấm các câu tự luận, speaking, coding theo thang điểm từng câu; nhận xét cụ thể và gợi ý cải thiện.', { italics: true }));

  for (let index = 0; index < exam.questions.length; index += 1) {
    const q = exam.questions[index];
    children.push(heading(`Câu ${index + 1} · ${QUESTION_TYPE_LABEL[q.type]} (${scoreLabel(q.points)} điểm)`));
    children.push(para(q.prompt || '(Chưa có nội dung câu hỏi)'));
    if (q.media?.length) {
      for (const m of q.media) {
        if (m.kind === 'image' && m.data) {
          const run = await imageRunFromDataUrl(m.data);
          if (run) children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 120 }, children: [run] }));
        } else if (m.kind === 'image' && m.url) {
          children.push(para(`[Hình ảnh] ${m.url}`, { italics: true }));
        } else {
          children.push(para(`[${m.kind === 'audio' ? 'Audio' : 'Video'}] ${m.url || m.name || 'đính kèm'}`, { italics: true }));
        }
      }
    }
    describeQuestionPrompt(q).forEach((line) => children.push(para(line.replace(/^- /, '• '))));
    children.push(para('Bài làm:', { bold: true }));

    const value = attempt.answers[q.id];
    if (q.type === 'essay') {
      const essay = (value || { text: '', images: [] }) as EssayAnswer;
      children.push(para(essay.text?.trim() || '(Không có nội dung văn bản)'));
      for (let i = 0; i < (essay.images?.length || 0); i += 1) {
        const run = await imageRunFromDataUrl(essay.images[i]);
        if (run) children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 120 }, children: [run] }));
        else children.push(para(`[Ảnh bài làm ${i + 1}: ${essayImageFilename(base, index, i, essay.images[i])}]`, { italics: true }));
      }
    } else if (q.type === 'coding') {
      const coding = (value || { code: '' }) as CodingAnswer;
      children.push(para(coding.code || '(Chưa trả lời)', { mono: true }));
      children.push(para(`Tệp code: ${codeFilename(base, index, q)}`, { italics: true }));
    } else if (q.type === 'speaking') {
      const speaking = (value || { transcript: '', durationSec: 0 }) as SpeakingAnswer;
      children.push(para(speaking.transcript?.trim() || '(Chưa có bản chép lời)'));
      children.push(para(`Thời lượng ghi: ${formatDuration(speaking.durationSec || 0)}${speaking.audioDataUrl ? `  |  Audio: ${speakingAudioFilename(base, index, speaking)}` : ''}`, { italics: true }));
      if (speaking.followUpNotes?.trim()) children.push(para(`Ghi chú follow-up: ${speaking.followUpNotes.trim()}`));
    } else {
      describeAnswer(q, value, base, index).forEach((line) => children.push(para(line.replace(/^- /, '• ').replace(/^```.*$/, ''))));
    }

    if (isObjectiveQuestion(q)) {
      children.push(para(`Kết quả tự động: ${scoreLabel(getQuestionFinalScore(attempt, q))}/${scoreLabel(q.points)} điểm`, { bold: true }));
    } else {
      const manual = attempt.manualScores?.[q.id];
      children.push(para(`Điểm chấm: ${manual !== undefined ? `${scoreLabel(manual)}/${scoreLabel(q.points)}` : `Chưa chấm / ${scoreLabel(q.points)}`}`, { bold: true }));
    }
    const keyLines = describeKey(q);
    if (keyLines.length) {
      children.push(para('Đáp án tham khảo:', { bold: true }));
      keyLines.forEach((line) => children.push(para(line)));
    }
    if (q.explanation) {
      children.push(para('Giải thích:', { bold: true }));
      children.push(para(q.explanation));
    }
    if (attempt.aiFeedback?.[q.id]) {
      children.push(para('AI nhận xét:', { bold: true }));
      children.push(para(attempt.aiFeedback[q.id]));
    }
  }

  if (attempt.overallFeedback) {
    children.push(heading('Nhận xét tổng thể từ AI', HeadingLevel.HEADING_1));
    children.push(para(attempt.overallFeedback));
  }
  children.push(para(`Xuất từ Exam With Me | Rynrie Studio — ${formatDateTime(new Date().toISOString())}`, { italics: true }));

  const doc = new Document({
    creator: 'Exam With Me | Rynrie Studio',
    title: `Bài làm - ${exam.title}`,
    description: 'Bài làm được xuất từ Exam With Me để AI hoặc giáo viên chấm.',
    sections: [{ properties: {}, children }],
  });
  return Packer.toBase64String(doc);
}

interface ExportTask {
  filename: string;
  run: () => Promise<{ ok: boolean; error?: string }>;
}

async function runExportTasks(tasks: ExportTask[]): Promise<{ saved: string[]; errors: string[] }> {
  // Chạy song song để nộp bài nhanh, không bị chậm bởi nhiều tệp.
  const results = await Promise.all(
    tasks.map(async (task) => {
      try {
        const res = await task.run();
        return { filename: task.filename, ok: Boolean(res?.ok), error: res?.error };
      } catch (error) {
        return { filename: task.filename, ok: false, error: String((error as Error)?.message || error) };
      }
    })
  );
  const saved = results.filter((item) => item.ok).map((item) => item.filename);
  const errors = results.filter((item) => !item.ok).map((item) => `${item.filename}: ${item.error || 'không lưu được'}`);
  return { saved, errors };
}

export async function saveAttemptAssets(
  exam: Exam,
  attempt: Attempt,
  settings: AppSettings
): Promise<{ saved: string[]; errors: string[] }> {
  const base = exportBaseName(exam, attempt);
  const tasks: ExportTask[] = [];

  for (let index = 0; index < exam.questions.length; index += 1) {
    const q = exam.questions[index];
    const value = attempt.answers[q.id];
    if (q.type === 'essay' && value && typeof value === 'object') {
      const essay = value as EssayAnswer;
      for (let i = 0; i < (essay.images?.length || 0); i += 1) {
        const dataUrl = essay.images[i];
        const filename = essayImageFilename(base, index, i, dataUrl);
        tasks.push({ filename, run: () => saveDataUrl(filename, dataUrl) });
      }
    } else if (q.type === 'coding' && value && typeof value === 'object') {
      const coding = value as CodingAnswer;
      if (coding.code?.trim()) {
        const filename = codeFilename(base, index, q);
        const code = coding.code;
        tasks.push({ filename, run: () => saveFile(filename, code, { encoding: 'utf8', mime: 'text/plain;charset=utf-8' }) });
      }
    } else if (q.type === 'speaking' && value && typeof value === 'object') {
      const speaking = value as SpeakingAnswer;
      if (speaking.transcript?.trim() && !speaking.transcriptDownloaded) {
        const filename = speakingTranscriptFilename(base, index);
        const content = buildSpeakingTranscriptMarkdown(q, speaking, settings, exam.title, index);
        tasks.push({ filename, run: () => saveFile(filename, content, { encoding: 'utf8', mime: 'text/markdown;charset=utf-8' }) });
      }
      if (speaking.audioDataUrl) {
        const filename = speakingAudioFilename(base, index, speaking);
        const audio = speaking.audioDataUrl;
        tasks.push({ filename, run: () => saveDataUrl(filename, audio) });
      }
    }
  }
  return runExportTasks(tasks);
}

export async function downloadAttemptFiles(
  exam: Exam,
  attempt: Attempt,
  settings: AppSettings,
  formats: ExportFormat[],
  studentName = 'Học viên'
): Promise<{ saved: string[]; errors: string[] }> {
  const base = exportBaseName(exam, attempt);
  const tasks: ExportTask[] = [];
  for (const format of formats) {
    if (format === 'md') {
      const filename = `${base}.md`;
      const content = buildAnswerMarkdown(exam, attempt, settings, studentName);
      tasks.push({ filename, run: () => saveFile(filename, content, { encoding: 'utf8', mime: 'text/markdown;charset=utf-8' }) });
    } else if (format === 'txt') {
      const filename = `${base}.txt`;
      const content = buildAnswerTxt(exam, attempt, settings, studentName);
      tasks.push({ filename, run: () => saveFile(filename, content, { encoding: 'utf8', mime: 'text/plain;charset=utf-8' }) });
    } else if (format === 'json') {
      const filename = `${base}.json`;
      const content = buildAnswerJson(exam, attempt, settings);
      tasks.push({ filename, run: () => saveFile(filename, content, { encoding: 'utf8', mime: 'application/json;charset=utf-8' }) });
    } else if (format === 'docx') {
      const filename = `${base}.docx`;
      tasks.push({
        filename,
        run: async () => {
          const base64 = await buildAnswerDocx(exam, attempt, settings, studentName);
          return saveFile(filename, base64, {
            encoding: 'base64',
            mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          });
        },
      });
    }
  }
  return runExportTasks(tasks);
}
