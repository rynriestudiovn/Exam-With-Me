import { useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, Info, RotateCcw, XCircle } from 'lucide-react';
import type { AnswerValue, Question } from '../types';
import { Badge, Button, Input, RichText } from './ui';
import { QUESTION_TYPE_LABEL, normalizeText } from '../lib/utils';
import { AiNote } from './Vocab';

function valueForText(value: unknown): string {
  if (value && typeof value === 'object' && 'value' in (value as Record<string, unknown>)) {
    return String((value as { value?: unknown }).value ?? '');
  }
  return typeof value === 'string' ? value : '';
}

function isCorrectAnswer(q: Question, value: AnswerValue): boolean {
  if (value === null || value === undefined) return false;
  if (q.type === 'mcq' || q.type === 'listening') return typeof value === 'number' && value === q.correctIndex;
  if (q.type === 'truefalse') {
    const picked = (typeof value === 'object' && value ? value : {}) as Record<string, boolean | null>;
    return q.statements.every((statement) => picked[statement.id] === statement.correct);
  }
  if (q.type === 'short') {
    const text = normalizeText(String(value || ''));
    return Boolean(text) && q.acceptedAnswers.some((answer) => normalizeText(answer) === text);
  }
  if (q.type === 'fillblank') {
    const filled = value as unknown as Record<string, string>;
    return q.blanks.every((blank) => {
      const picked = typeof filled?.[blank.id] === 'string' ? filled[blank.id] : '';
      const norm = normalizeText(picked);
      return Boolean(norm) && blank.accepted.some((answer) => normalizeText(answer) === norm);
    });
  }
  return false;
}

/** Bộ câu hỏi luyện tập (ABCD, Đúng/Sai, trả lời ngắn, điền chỗ trống) có chấm và giải thích. */
export function PracticeQuestions({
  questions,
  onWordClick,
}: {
  questions: Question[];
  onWordClick?: (word: string) => void;
}) {
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({});
  const [checked, setChecked] = useState(false);
  const [index, setIndex] = useState(0);
  const score = checked ? questions.filter((item) => isCorrectAnswer(item, answers[item.id] ?? null)).length : 0;
  if (!questions.length) return null;
  const safeIndex = Math.min(Math.max(0, index), questions.length - 1);
  const q = questions[safeIndex];
  const value = answers[q.id] ?? null;
  const correct = checked ? isCorrectAnswer(q, value) : null;

  const setAnswer = (next: AnswerValue) => setAnswers((prev) => ({ ...prev, [q.id]: next }));

  const reset = () => {
    setAnswers({});
    setChecked(false);
    setIndex(0);
  };

  return (
    <div className="stack">
      <div className="between wrap">
        <div className="row wrap" style={{ gap: 6 }}>
          <Badge tone="violet">Câu {safeIndex + 1} / {questions.length}</Badge>
          <Badge tone="cyan">{QUESTION_TYPE_LABEL[q.type]}</Badge>
          {checked && (
            <Badge tone={correct ? 'success' : 'rose'} icon={correct ? <CheckCircle2 /> : <XCircle />}>
              {correct ? 'Đúng' : 'Sai'}
            </Badge>
          )}
        </div>
        {checked && <span className="small strong">Đúng {score}/{questions.length} câu</span>}
      </div>

      <RichText text={q.prompt} className="question-prompt" />

      {(q.type === 'mcq' || q.type === 'listening') && (
        <div className="answer-options">
          {q.options.map((option, optionIndex) => {
            const picked = value === optionIndex;
            const showCorrect = checked && optionIndex === q.correctIndex;
            const showWrong = checked && picked && optionIndex !== q.correctIndex;
            return (
              <button
                key={optionIndex}
                type="button"
                className={`answer-option ${picked ? 'selected' : ''}`}
                style={showCorrect ? { borderColor: 'var(--success)' } : showWrong ? { borderColor: 'var(--danger)' } : undefined}
                onClick={() => setAnswer(picked ? null : optionIndex)}
              >
                <span className="letter">{'ABCDEF'[optionIndex]}</span>
                <span className="grow" style={{ paddingTop: 2 }}><RichText text={option} /></span>
              </button>
            );
          })}
        </div>
      )}

      {q.type === 'truefalse' && (
        <div className="stack-sm">
          {q.statements.map((statement, statementIndex) => {
            const picked = (value && typeof value === 'object' ? value : {}) as Record<string, boolean | null>;
            const current = picked[statement.id] ?? null;
            const right = checked && current === statement.correct;
            const wrong = checked && current !== statement.correct;
            return (
              <div key={statement.id} className="tf-row">
                <div className="tf-text">
                  <div className="tiny muted">Ý {statementIndex + 1}</div>
                  <RichText text={statement.text} />
                </div>
                <div className="tf-toggle">
                  <button type="button" className={current === true ? 'active-true' : ''} onClick={() => setAnswer({ ...picked, [statement.id]: current === true ? null : true })}>True</button>
                  <button type="button" className={current === false ? 'active-false' : ''} onClick={() => setAnswer({ ...picked, [statement.id]: current === false ? null : false })}>False</button>
                </div>
                {checked && (right ? <CheckCircle2 size={17} color="var(--success)" /> : wrong ? <XCircle size={17} color="var(--danger)" /> : null)}
              </div>
            );
          })}
        </div>
      )}

      {q.type === 'short' && (
        <Input
          value={typeof value === 'string' ? value : ''}
          onChange={(event) => setAnswer(event.target.value)}
          placeholder="Nhập câu trả lời ngắn..."
        />
      )}

      {q.type === 'fillblank' && (
        <div className="stack-sm">
          {q.blanks.map((blank, blankIndex) => {
            const current = (value && typeof value === 'object' ? value : {}) as unknown as Record<string, string>;
            return (
              <Input
                key={blank.id}
                value={current[blank.id] || ''}
                onChange={(event) => setAnswer({ ...current, [blank.id]: event.target.value } as unknown as AnswerValue)}
                placeholder={`Chỗ trống ${blankIndex + 1}`}
              />
            );
          })}
        </div>
      )}

      {checked && q.explanation && (
        <div className="pill-note">
          <Info />
          <span><strong>Giải thích:</strong> <RichText text={q.explanation} /></span>
        </div>
      )}
      {checked && (q.type === 'mcq' || q.type === 'listening') && !q.explanation && (
        <div className="pill-note">
          <Info />
          <span><strong>Đáp án đúng:</strong> {'ABCDEF'[q.correctIndex]}. {q.options[q.correctIndex]}</span>
        </div>
      )}
      {checked && q.type === 'short' && !q.explanation && (
        <div className="pill-note">
          <Info />
          <span><strong>Đáp án:</strong> {q.acceptedAnswers.filter(Boolean).join(' / ')}</span>
        </div>
      )}

      <div className="row wrap between">
        <div className="row" style={{ gap: 8 }}>
          {!checked ? (
            <Button variant="primary" icon={<CheckCircle2 />} onClick={() => setChecked(true)}>
              Kiểm tra câu trả lời
            </Button>
          ) : (
            <Button variant="secondary" icon={<RotateCcw />} onClick={reset}>
              Làm lại từ đầu
            </Button>
          )}
        </div>
        <div className="row" style={{ gap: 6 }}>
          <Button variant="ghost" size="sm" icon={<ChevronLeft />} onClick={() => setIndex(Math.max(0, safeIndex - 1))} disabled={safeIndex === 0}>
            Câu trước
          </Button>
          <Button variant="ghost" size="sm" icon={<ChevronRight />} onClick={() => setIndex(Math.min(questions.length - 1, safeIndex + 1))} disabled={safeIndex >= questions.length - 1}>
            Câu tiếp
          </Button>
        </div>
      </div>
      <AiNote compact />
    </div>
  );
}
