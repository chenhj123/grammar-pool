import { z } from 'zod';
import type { ExerciseType } from '../../generated/prisma/enums.js';
import type { GrammarItemWithDetails } from '../grammar/grammar-items.repository.js';
import type {
  ExerciseSuggestionRequest,
  GrammarSuggestionRequest,
} from './ai.schemas.js';

/**
 * Bump when a prompt changes: every model call is logged with the version
 * that produced it, so a change in quality can be traced to its prompt.
 */
export const PROMPT_VERSION = '2026-12-21.1';

const COMMON_RULES = `You are an English grammar teacher writing study material for a Chinese-speaking learner.
- Write for a learner whose first language is Chinese. Be accurate and concrete; never pad.
- Answer with the requested object only. Do not wrap it in Markdown code fences.`;

const JSON_ANSWER_RULE = `- Answer with one JSON object that matches the JSON schema below exactly: the same key names, no key left out and no key added.
JSON schema:`;

/**
 * The shape of the answer, rendered from the schema it has to fit.
 *
 * The provider has no structured output mode: MiniMax ignores
 * `response_format`, so the prompt is the only place the model can learn
 * which keys to use. Without this the model invents its own — it calls the
 * wrong sentence of a pitfall `mistake` rather than `wrong` — and the answer
 * fails validation.
 */
function answerShape(schema: z.ZodType): string {
  const shape = z.toJSONSchema(schema, {
    // The input side of the schema is what the model has to answer.
    io: 'input',
    // A field the schema transforms cannot be shown as JSON; any type is
    // enough, since the schema itself checks the answer.
    unrepresentable: 'any',
  });
  return JSON.stringify(shape, (key, value) =>
    key === '$schema' ? undefined : value,
  );
}

/**
 * Adds the shape of the answer to the instructions of a task.
 */
export function withAnswerShape(
  instructions: string,
  schema: z.ZodType,
): string {
  return `${instructions}\n${JSON_ANSWER_RULE}\n${answerShape(schema)}`;
}

export const GRAMMAR_SUGGESTION_INSTRUCTIONS = `${COMMON_RULES}
- Every Chinese field (category, tags, summary, explanation, usageNotes, notes, explanations) is in Simplified Chinese. English sentences stay in English.
- summary: one sentence, at most 60 Chinese characters.
- explanation: Markdown. What the structure means, how it is formed (give the pattern in a code span), and how it differs from the forms learners confuse it with.
- usageNotes: Markdown, as a bullet list. Register, time expressions, common collocations, and what not to do.
- examples: 3 to 6 sentences, from everyday to less common.
- pitfalls: 2 to 4 mistakes Chinese learners commonly make.
- category: use one of 时态, 从句, 非谓语动词, 虚拟语气, 情态动词, 冠词, 介词, 代词, 比较结构, 强调与倒装, 主谓一致 when it fits; otherwise a short Chinese name.
- difficulty: 1 (primary school) to 5 (advanced exam).
- If the title does not name an English grammar point, describe the closest grammar point it could mean and say so in the summary.`;

export function grammarSuggestionPrompt({
  title,
  notes,
}: GrammarSuggestionRequest): string {
  const lines = [`语法点：${title}`];
  if (notes) {
    lines.push(`学习者的笔记：${notes}`);
  }
  return lines.join('\n');
}

const EXERCISE_TYPES: Record<ExerciseType, string> = {
  CLOZE:
    'CLOZE: prompt is an English sentence with one blank written as ____. answer fills the blank. acceptedAnswers lists other correct fillings. options is empty.',
  CHOICE:
    'CHOICE: prompt is a question or a sentence with a blank. options holds exactly 4 choices. answer is exactly one of them. acceptedAnswers is empty.',
  CORRECTION:
    'CORRECTION: prompt is an English sentence that contains one mistake related to the grammar point. answer is the corrected sentence. acceptedAnswers lists other correct rewrites. options is empty.',
  TRANSLATION:
    'TRANSLATION: prompt is a Chinese sentence. answer is the English translation that uses the grammar point. acceptedAnswers lists other correct translations. options is empty.',
};

export const EXERCISE_INSTRUCTIONS = `${COMMON_RULES}
- Write practice questions for the one grammar point you are given.
- Use only the question types listed in the request.
- explanation is in Simplified Chinese and says why the answer is right.
- Make the wrong choices of a CHOICE question plausible: each should be a mistake learners really make.
- Vary the sentences; do not reuse the examples of the grammar point as they are.`;

export function exercisePrompt(
  item: GrammarItemWithDetails,
  { count, types }: ExerciseSuggestionRequest,
): string {
  const requested = types ?? (Object.keys(EXERCISE_TYPES) as ExerciseType[]);
  return [
    `语法点：${item.title}`,
    `概要：${item.summary}`,
    `讲解：${item.explanation}`,
    `用法：${item.usageNotes}`,
    `例句：${item.examples.map((example) => example.sentence).join(' / ')}`,
    '',
    `请出 ${count} 道题，题型限定为：`,
    ...requested.map((type) => `- ${EXERCISE_TYPES[type]}`),
  ].join('\n');
}

export const ANSWER_CHECK_INSTRUCTIONS = `${COMMON_RULES}
- Grade the learner's answer to one practice question on a grammar point.
- An answer is correct when it is grammatical and does what the question asks. Ignore differences in punctuation, capitalisation and spacing.
- For a TRANSLATION, accept any natural English translation that uses the grammar point.
- feedback: one to three sentences in Simplified Chinese, saying what is right or wrong and why.
- correctedAnswer: the best answer, or null when the learner's answer is already correct.`;

export interface AnswerCheckInput {
  grammarTitle: string;
  type: ExerciseType | 'SENTENCE';
  /** The question the learner answered. */
  prompt: string;
  /** The answer the question was written for; absent when the learner wrote a sentence of their own. */
  expectedAnswer?: string;
  answer: string;
}

export function answerCheckPrompt(input: AnswerCheckInput): string {
  const lines = [
    `语法点：${input.grammarTitle}`,
    input.type === 'SENTENCE'
      ? '题目：学习者自己造了一个句子，请判断它是否正确使用了该语法点。'
      : `题型：${input.type}`,
    `题目：${input.prompt}`,
  ];
  if (input.expectedAnswer) {
    lines.push(`参考答案：${input.expectedAnswer}`);
  }
  lines.push(`学习者的答案：${input.answer}`);
  return lines.join('\n');
}
