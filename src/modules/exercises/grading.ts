/**
 * Exact-match grading, for the question types that have one right answer.
 * The open-ended types (CORRECTION, TRANSLATION) are judged by the language
 * model instead.
 */

/**
 * Puts an answer in one form so that differences that do not matter do not
 * count: full-width characters, letter case, runs of whitespace, a
 * surrounding pair of quotes, and punctuation at the end.
 */
export function normalizeAnswer(answer: string): string {
  return answer
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
    .replace(/[.!?]+$/, '')
    .trim();
}

export function isExactMatch(
  exercise: { answer: string; acceptedAnswers: string[] },
  answer: string,
): boolean {
  const given = normalizeAnswer(answer);
  return [exercise.answer, ...exercise.acceptedAnswers].some(
    (expected) => normalizeAnswer(expected) === given,
  );
}
