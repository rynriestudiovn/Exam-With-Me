import type {
  AnswerMap,
  AnswerValue,
  Attempt,
  CodingAnswer,
  EssayAnswer,
  Exam,
  GradingSettings,
  Question,
  SpeakingAnswer,
} from '../types';
import { clamp, normalizeText, truncate } from './utils';

export interface QuestionGrade {
  score: number;
  max: number;
  auto: boolean;
  needsManual: boolean;
  correct?: boolean;
}

export function isObjectiveQuestion(q: Question): boolean {
  return q.type === 'mcq' || q.type === 'listening' || q.type === 'truefalse' || q.type === 'short' || q.type === 'fillblank';
}

export function getBlankValue(value: AnswerValue | undefined, blankId: string): string {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return '';
  const raw = (value as Record<string, unknown>)[blankId];
  return typeof raw === 'string' ? raw : '';
}

export function fillBlankTokens(prompt: string, blanks: Array<{ id: string }>): Array<{ text?: string; blankId?: string; index?: number }> {
  const tokens: Array<{ text?: string; blankId?: string; index?: number }> = [];
  const re = /\[\[(\d+)\]\]/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(prompt))) {
    if (match.index > last) tokens.push({ text: prompt.slice(last, match.index) });
    const num = Math.max(1, Number(match[1]) || 1);
    const blank = blanks[num - 1];
    if (blank) tokens.push({ blankId: blank.id, index: num - 1 });
    else tokens.push({ text: match[0] });
    last = match.index + match[0].length;
  }
  if (last < prompt.length) tokens.push({ text: prompt.slice(last) });
  return tokens;
}

export function isAnswered(q: Question, value: AnswerValue | undefined): boolean {
  if (value === null || value === undefined) return false;
  switch (q.type) {
    case 'mcq':
    case 'listening':
      return typeof value === 'number' && value >= 0;
    case 'truefalse':
      if (typeof value !== 'object' || value === null) return false;
      return Object.values(value as Record<string, boolean | null>).some((v) => v !== null && v !== undefined);
    case 'short':
      return typeof value === 'string' && value.trim().length > 0;
    case 'fillblank': {
      return q.blanks.some((blank) => getBlankValue(value, blank.id).trim().length > 0);
    }
    case 'essay': {
      if (typeof value !== 'object' || value === null) return false;
      const essay = value as EssayAnswer;
      return Boolean(essay.text?.trim() || essay.images?.length);
    }
    case 'speaking': {
      if (typeof value !== 'object' || value === null) return false;
      const speaking = value as SpeakingAnswer;
      return Boolean(speaking.transcript?.trim() || speaking.audioDataUrl || (speaking.durationSec || 0) > 0);
    }
    case 'coding': {
      if (typeof value !== 'object' || value === null) return false;
      const coding = value as CodingAnswer;
      return Boolean(coding.code?.trim());
    }
    default:
      return false;
  }
}

export function gradeQuestion(q: Question, value: AnswerValue | undefined, settings: GradingSettings): QuestionGrade {
  const max = q.points;
  const penalty = clamp(settings.negativeMarking || 0, 0, 1);

  if (q.type === 'mcq' || q.type === 'listening') {
    if (typeof value !== 'number' || value < 0) return { score: 0, max, auto: true, needsManual: false };
    if (value === q.correctIndex) return { score: max, max, auto: true, needsManual: false, correct: true };
    return { score: -max * penalty, max, auto: true, needsManual: false, correct: false };
  }

  if (q.type === 'truefalse') {
    const answers = (value && typeof value === 'object' ? value : {}) as Record<string, boolean | null>;
    const count = Math.max(1, q.statements.length);
    const per = max / count;
    let score = 0;
    let answered = 0;
    q.statements.forEach((statement) => {
      const picked = answers[statement.id];
      if (picked === null || picked === undefined) return;
      answered += 1;
      if (picked === statement.correct) score += per;
      else score -= per * penalty;
    });
    return {
      score: answered ? score : 0,
      max,
      auto: true,
      needsManual: false,
      correct: answered === count && score >= max - 1e-9,
    };
  }

  if (q.type === 'short') {
    if (typeof value !== 'string' || !value.trim()) return { score: 0, max, auto: true, needsManual: false };
    const normalized = normalizeText(value);
    const accepted = q.acceptedAnswers.map((item) => normalizeText(item)).filter(Boolean);
    const ok = accepted.includes(normalized);
    if (ok) return { score: max, max, auto: true, needsManual: false, correct: true };
    return { score: -max * penalty, max, auto: true, needsManual: false, correct: false };
  }

  if (q.type === 'fillblank') {
    const count = Math.max(1, q.blanks.length);
    const per = max / count;
    let score = 0;
    let answered = 0;
    q.blanks.forEach((blank) => {
      const picked = getBlankValue(value, blank.id);
      if (!picked.trim()) return;
      answered += 1;
      const normalized = normalizeText(picked);
      const accepted = blank.accepted.map((item) => normalizeText(item)).filter(Boolean);
      if (accepted.includes(normalized)) score += per;
      else score -= per * penalty;
    });
    return {
      score: answered ? score : 0,
      max,
      auto: true,
      needsManual: false,
      correct: answered === count && score >= max - 1e-9,
    };
  }

  return { score: 0, max, auto: false, needsManual: true };
}

export function gradeAttempt(
  exam: Exam,
  answers: AnswerMap,
  settings: GradingSettings
): { autoScore: number; maxScore: number; perQuestion: Record<string, QuestionGrade> } {
  const perQuestion: Record<string, QuestionGrade> = {};
  let autoScore = 0;
  let maxScore = 0;
  exam.questions.forEach((q) => {
    const grade = gradeQuestion(q, answers[q.id], settings);
    perQuestion[q.id] = grade;
    maxScore += q.points;
    if (grade.auto) autoScore += grade.score;
  });
  return { autoScore: Math.max(0, Math.round(autoScore * 100) / 100), maxScore, perQuestion };
}

export function getAttemptTotal(attempt: Attempt): number {
  const manual = Object.values(attempt.manualScores || {}).reduce((sum, value) => sum + (Number(value) || 0), 0);
  return Math.max(0, Math.round((attempt.autoScore + manual) * 100) / 100);
}

export function getAttemptPercent(attempt: Attempt): number {
  if (!attempt.maxScore) return 0;
  return clamp((getAttemptTotal(attempt) / attempt.maxScore) * 100, 0, 100);
}

export function getScaledScore(attempt: Attempt, scale: 10 | 100): number {
  if (!attempt.maxScore) return 0;
  return Math.round((getAttemptTotal(attempt) / attempt.maxScore) * scale * 100) / 100;
}

export function isAttemptPassed(attempt: Attempt, settings: GradingSettings): boolean {
  return getAttemptPercent(attempt) >= settings.passPercent;
}

export function getQuestionFinalScore(attempt: Attempt, q: Question): number {
  if (isObjectiveQuestion(q)) {
    if (attempt.autoScores && q.id in attempt.autoScores) return Number(attempt.autoScores[q.id] || 0);
    return 0;
  }
  return Number(attempt.manualScores?.[q.id] ?? 0);
}

export function answerSnippet(q: Question, value: AnswerValue | undefined): string {
  if (!isAnswered(q, value)) return 'Chưa trả lời';
  switch (q.type) {
    case 'mcq':
    case 'listening': {
      const idx = value as number;
      const letter = 'ABCDEF'[idx] || '?';
      const text = q.options[idx] || '';
      return `${letter}. ${truncate(text, 80)}`;
    }
    case 'truefalse': {
      const answers = value as Record<string, boolean | null>;
      return q.statements
        .map((st, i) => {
          const picked = answers[st.id];
          return `${i + 1}: ${picked === true ? 'Đúng' : picked === false ? 'Sai' : '—'}`;
        })
        .join(' · ');
    }
    case 'short':
      return truncate(String(value), 100);
    case 'fillblank':
      return q.blanks
        .map((blank, i) => `${i + 1}: ${getBlankValue(value, blank.id) || '—'}`)
        .join(' · ');
    case 'essay': {
      const essay = value as EssayAnswer;
      const words = essay.text?.trim() ? essay.text.trim().split(/\s+/).length : 0;
      return `${words} từ${essay.images?.length ? ` · ${essay.images.length} ảnh` : ''}`;
    }
    case 'speaking': {
      const speaking = value as SpeakingAnswer;
      return speaking.transcript?.trim()
        ? truncate(speaking.transcript, 100)
        : `Đã ghi ${Math.round(speaking.durationSec || 0)} giây`;
    }
    case 'coding': {
      const coding = value as CodingAnswer;
      return `${q.language} · ${coding.code.split('\n').length} dòng`;
    }
    default:
      return '';
  }
}

export function countAnswered(exam: Exam, answers: AnswerMap): number {
  return exam.questions.filter((q) => isAnswered(q, answers[q.id])).length;
}

export function scoreLabel(score: number): string {
  return Number.isInteger(score) ? String(score) : score.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}
