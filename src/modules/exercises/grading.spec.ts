import { describe, expect, it } from 'vitest';
import { isExactMatch, normalizeAnswer } from './grading.js';

describe('normalizeAnswer', () => {
  it('ignores case, extra spaces and a full stop at the end', () => {
    expect(normalizeAnswer('  Has   gone. ')).toBe('has gone');
  });

  it('turns full-width characters into their half-width forms', () => {
    expect(normalizeAnswer('ｈａｓ　ｇｏｎｅ')).toBe('has gone');
  });

  it('drops a pair of quotes around the answer', () => {
    expect(normalizeAnswer('"has gone"')).toBe('has gone');
    expect(normalizeAnswer('“has gone”')).toBe('has gone');
  });

  it('keeps punctuation inside the answer', () => {
    expect(normalizeAnswer("don't!")).toBe("don't");
  });
});

describe('isExactMatch', () => {
  const exercise = {
    answer: 'has gone',
    acceptedAnswers: ['has been', 'went'],
  };

  it('accepts the answer and every accepted alternative', () => {
    expect(isExactMatch(exercise, 'has gone')).toBe(true);
    expect(isExactMatch(exercise, 'Has  gone.')).toBe(true);
    expect(isExactMatch(exercise, 'went')).toBe(true);
  });

  it('rejects an answer that is not one of them', () => {
    expect(isExactMatch(exercise, 'has went')).toBe(false);
    expect(isExactMatch(exercise, 'go')).toBe(false);
    expect(isExactMatch(exercise, '')).toBe(false);
  });
});
