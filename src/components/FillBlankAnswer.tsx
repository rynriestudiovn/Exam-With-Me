import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { AnswerValue, FillBlankQuestion } from '../types';
import { cn, uid } from '../lib/utils';
import { getBlankValue, fillBlankTokens } from '../lib/grading';
import { RichText } from './ui';

/** Câu điền chỗ trống: tự gõ hoặc kéo thả từ từ ngân hàng từ. */
export function FillBlankAnswer({
  question,
  value,
  onChange,
}: {
  question: FillBlankQuestion;
  value: AnswerValue | undefined;
  onChange: (value: AnswerValue) => void;
}) {
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [dragOverBlank, setDragOverBlank] = useState<string | null>(null);
  const tokens = useMemo(() => fillBlankTokens(question.prompt, question.blanks), [question.prompt, question.blanks]);
  const bank = useMemo(() => {
    const words = (question.wordBank || []).map((word) => word.trim()).filter(Boolean);
    if (!words.length) return [];
    // Trộn từ theo thứ tự ổn định theo câu hỏi để mỗi đề có thứ tự ngẫu nhiên nhưng không đổi khi re-render.
    const seeded = words.map((word, index) => ({ word, sort: ((word.length * 31 + index * 17 + question.id.length * 7) % 97) / 97 }));
    return seeded.sort((a, b) => a.sort - b.sort).map((item) => item.word);
  }, [question.wordBank, question.id]);

  const setBlank = (blankId: string, next: string) => {
    const current: Record<string, string> = {};
    question.blanks.forEach((blank) => {
      current[blank.id] = getBlankValue(value, blank.id);
    });
    current[blankId] = next;
    onChange(current as unknown as AnswerValue);
  };

  const place = (blankId: string, word: string) => {
    setBlank(blankId, word);
    setSelectedWord(null);
  };

  return (
    <div className="stack" style={{ marginTop: 16 }}>
      {bank.length > 0 && (
        <div className="word-bank">
          <div className="between wrap" style={{ marginBottom: 8 }}>
            <span className="label">Ngân hàng từ — kéo thả hoặc bấm chọn từ rồi bấm vào ô trống</span>
            {selectedWord && <span className="tiny muted">Đang chọn: <strong>{selectedWord}</strong></span>}
          </div>
          <div className="word-bank-list">
            {bank.map((word, index) => (
              <button
                key={`${word}-${index}`}
                type="button"
                draggable
                className={cn('word-chip', selectedWord === word && 'selected')}
                onDragStart={(event) => {
                  event.dataTransfer.setData('text/plain', word);
                  event.dataTransfer.effectAllowed = 'copy';
                  setSelectedWord(word);
                }}
                onClick={() => setSelectedWord((current) => (current === word ? null : word))}
                title="Kéo thả hoặc bấm để chọn"
              >
                {word}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="fillblank-text">
        {tokens.map((token, index) => {
          if (token.blankId) {
            const blankId = token.blankId;
            const filled = getBlankValue(value, blankId);
            const blankNumber = (token.index ?? 0) + 1;
            if (bank.length > 0) {
              return (
                <button
                  key={`blank-${blankId}-${index}`}
                  type="button"
                  className={cn('blank-drop', filled && 'filled', dragOverBlank === blankId && 'over', selectedWord && 'ready')}
                  onClick={() => {
                    if (selectedWord) place(blankId, selectedWord);
                    else if (filled) setBlank(blankId, '');
                  }}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragOverBlank(blankId);
                  }}
                  onDragLeave={() => setDragOverBlank((current) => (current === blankId ? null : current))}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragOverBlank(null);
                    const word = event.dataTransfer.getData('text/plain');
                    if (word) place(blankId, word);
                  }}
                  title={filled ? 'Bấm để bỏ từ (hoặc chọn từ khác)' : 'Thả từ vào đây'}
                >
                  <span className="blank-num">{blankNumber}</span>
                  {filled ? (
                    <span className="row" style={{ gap: 4 }}>
                      {filled}
                      <X
                        size={12}
                        onClick={(event) => {
                          event.stopPropagation();
                          setBlank(blankId, '');
                        }}
                      />
                    </span>
                  ) : (
                    <span className="blank-placeholder">Thả từ</span>
                  )}
                </button>
              );
            }
            return (
              <span key={`blank-${blankId}-${index}`} className="blank-input-wrap">
                <span className="blank-num">{blankNumber}</span>
                <input
                  className="blank-input"
                  value={filled}
                  placeholder="..."
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => setBlank(blankId, event.target.value)}
                />
              </span>
            );
          }
          return <RichText key={index} text={token.text || ''} inline />;
        })}
      </div>

      {bank.length > 0 && (
        <div className="hint">
          Bấm vào ô đã điền để xóa từ. Có thể dùng cùng một từ cho nhiều chỗ trống nếu cần.
        </div>
      )}
    </div>
  );
}

export function newBlankId(): string {
  return uid('bl');
}
