import type { Exam, Question } from '../types';

/** Giới hạn cứng số câu hỏi tối đa của một đề và mỗi lượt làm bài. */
export const MAX_EXAM_QUESTIONS = 100;

/** Trộn mảng ngẫu nhiên (Fisher–Yates), không đổi mảng gốc. */
export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Tạo mã đề tự động dạng số 3 chữ số (101–999). */
export function generateExamCode(): string {
  return String(101 + Math.floor(Math.random() * 899));
}

/** Xáo trộn phương án / ý / ngân hàng từ và giữ đúng đáp án đúng. */
export function shuffleQuestionAnswers(question: Question): Question {
  if (question.type === 'mcq' || question.type === 'listening') {
    const order = shuffleArray(question.options.map((option, index) => ({ option, index })));
    const correctIndex = order.findIndex((item) => item.index === question.correctIndex);
    return {
      ...question,
      options: order.map((item) => item.option),
      correctIndex: correctIndex >= 0 ? correctIndex : question.correctIndex,
    };
  }
  if (question.type === 'truefalse') {
    return { ...question, statements: shuffleArray(question.statements) };
  }
  if (question.type === 'fillblank' && question.wordBank?.length) {
    return { ...question, wordBank: shuffleArray(question.wordBank) };
  }
  return question;
}

/**
 * Số câu thực tế của một lượt làm bài.
 * Trả về null nếu đề không đặt giới hạn hoặc giới hạn lớn hơn/đ bằng số câu hiện có.
 */
export function attemptQuestionLimit(exam: Exam): number | null {
  const raw = Number(exam.questionLimit);
  if (!Number.isFinite(raw) || raw <= 0) return null;
  const limit = Math.min(MAX_EXAM_QUESTIONS, Math.floor(raw));
  if (limit >= exam.questions.length) return null;
  return Math.max(1, limit);
}

/**
 * Phân bổ số câu cho từng nhóm (phần thi) theo tỉ lệ, giữ nguyên cấu trúc phần.
 * Dùng phương pháp phần dư lớn nhất; mỗi phần có câu được ít nhất 1 câu nếu đủ chỗ.
 */
export function allocateCounts(sizes: number[], limit: number): number[] {
  const total = sizes.reduce((sum, size) => sum + size, 0);
  if (limit >= total) return [...sizes];
  if (!sizes.length || limit <= 0) return sizes.map(() => 0);
  const quotas = sizes.map((size) => (size * limit) / total);
  const counts = quotas.map((quota) => Math.floor(quota));
  const minEach = limit >= sizes.length;
  if (minEach) {
    for (let i = 0; i < sizes.length; i += 1) {
      if (sizes[i] > 0 && counts[i] < 1) counts[i] = 1;
    }
  }
  let sum = counts.reduce((acc, count) => acc + count, 0);
  while (sum < limit) {
    let best = -1;
    let bestScore = -Infinity;
    for (let i = 0; i < sizes.length; i += 1) {
      if (counts[i] >= sizes[i]) continue;
      const score = quotas[i] - counts[i];
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    if (best < 0) break;
    counts[best] += 1;
    sum += 1;
  }
  while (sum > limit) {
    let best = -1;
    let bestScore = -Infinity;
    for (let i = 0; i < sizes.length; i += 1) {
      const min = minEach ? 1 : 0;
      if (counts[i] <= min) continue;
      const score = counts[i] - quotas[i];
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    if (best < 0) break;
    counts[best] -= 1;
    sum -= 1;
  }
  return counts;
}

export interface AttemptSelection {
  selectedIds: Set<string>;
  orderedIds: string[];
  sectionQuestionIds: Map<string, string[]>;
}

/**
 * Chọn ngẫu nhiên `limit` câu từ đề, giữ nguyên phân bổ giữa các phần thi.
 * Mỗi lần gọi là một tập câu khác nhau (ngẫu nhiên trong từng phần).
 */
export function planAttemptSelection(
  exam: Exam,
  limit: number | null,
  shuffleOrder: boolean
): AttemptSelection | null {
  if (!limit || limit <= 0 || limit >= exam.questions.length) return null;
  const byId = new Map(exam.questions.map((question) => [question.id, question]));
  const used = new Set<string>();
  const groups: Array<{ sectionId?: string; allIds: string[] }> = [];
  (exam.sections || []).forEach((section) => {
    const allIds = section.questionIds.filter((id) => byId.has(id) && !used.has(id));
    allIds.forEach((id) => used.add(id));
    if (allIds.length) groups.push({ sectionId: section.id, allIds });
  });
  const restIds = exam.questions.filter((question) => !used.has(question.id)).map((question) => question.id);
  if (restIds.length) groups.push({ allIds: restIds });
  if (!groups.length) return null;

  const counts = allocateCounts(
    groups.map((group) => group.allIds.length),
    limit
  );
  const selectedIds = new Set<string>();
  const sectionQuestionIds = new Map<string, string[]>();
  const groupedOrder: string[] = [];

  groups.forEach((group, index) => {
    const count = counts[index] || 0;
    const picked = shuffleArray(group.allIds).slice(0, count);
    // Nếu tắt xáo trộn thứ tự câu thì vẫn chọn ngẫu nhiên nhưng giữ thứ tự gốc.
    const ordered = shuffleOrder ? picked : group.allIds.filter((id) => picked.includes(id));
    ordered.forEach((id) => selectedIds.add(id));
    groupedOrder.push(...ordered);
    if (group.sectionId) sectionQuestionIds.set(group.sectionId, ordered);
  });

  const orderedIds = shuffleOrder
    ? groupedOrder
    : exam.questions.map((question) => question.id).filter((id) => selectedIds.has(id));

  return { selectedIds, orderedIds, sectionQuestionIds };
}

/**
 * Tạo bản đề đã xáo trộn / chọn câu cho một lượt làm bài.
 * - Tôn trọng bật/tắt xáo trộn của đề.
 * - forceShuffle = true (làm đề ngẫu nhiên) thì luôn xáo trộn cả câu hỏi và phương án.
 * - Nếu đề có `questionLimit`, mỗi lượt chọn ngẫu nhiên đúng số câu đó, câu khác nhau
 *   mỗi lần nhưng phân bổ giữa các phần thi không đổi.
 * - Câu trong từng phần thi được xáo trộn trong phạm vi phần để giữ bài đọc / audio đi kèm.
 */
export function prepareExamForAttempt(exam: Exam, options: { forceShuffle?: boolean } = {}): Exam {
  const force = Boolean(options.forceShuffle);
  const shuffleQuestions = force || exam.shuffleQuestions !== false;
  const shuffleOptions = force || exam.shuffleOptions !== false;
  const limit = attemptQuestionLimit(exam);
  const selection = planAttemptSelection(exam, limit, shuffleQuestions);

  let questions = exam.questions;

  if (selection) {
    const byId = new Map(exam.questions.map((question) => [question.id, question]));
    questions = selection.orderedIds
      .map((id) => byId.get(id))
      .filter((question): question is Question => Boolean(question));
  } else if (shuffleQuestions && questions.length > 1) {
    const sections = exam.sections || [];
    if (sections.length) {
      const byId = new Map(questions.map((question) => [question.id, question]));
      const used = new Set<string>();
      const ordered: Question[] = [];
      sections.forEach((section) => {
        const ids = shuffleArray(section.questionIds.filter((id) => byId.has(id) && !used.has(id)));
        ids.forEach((id) => {
          const question = byId.get(id);
          if (question) {
            used.add(id);
            ordered.push(question);
          }
        });
      });
      const rest = shuffleArray(questions.filter((question) => !used.has(question.id)));
      questions = [...ordered, ...rest];
    } else {
      questions = shuffleArray(questions);
    }
  }

  if (shuffleOptions) {
    questions = questions.map((question) => shuffleQuestionAnswers(question));
  }

  if (!selection && !shuffleQuestions && !shuffleOptions) return exam;

  const sections = selection
    ? (exam.sections || [])
        .map((section) => ({
          ...section,
          questionIds: selection.sectionQuestionIds.get(section.id) || [],
        }))
        .filter((section) => section.questionIds.length > 0)
    : exam.sections;

  return { ...exam, questions, sections };
}
