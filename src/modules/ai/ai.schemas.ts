import { z } from 'zod';
import { ExerciseType } from '../../generated/prisma/enums.js';
import type { GrammarContent } from '../grammar/grammar.schemas.js';

/* ---------- Requests ---------- */

export const grammarSuggestionRequestSchema = z.object({
  /** The grammar point to describe, e.g. "现在完成时" or "present perfect". */
  title: z.string().trim().min(1).max(200),
  /** What the learner already knows or found confusing. */
  notes: z.string().trim().max(5_000).optional(),
});

export type GrammarSuggestionRequest = z.infer<
  typeof grammarSuggestionRequestSchema
>;

export const exerciseSuggestionRequestSchema = z.object({
  grammarItemId: z.uuid(),
  count: z.number().int().min(1).max(10).default(5),
  /** Leave out to get a mix of every type. */
  types: z.array(z.enum(ExerciseType)).min(1).max(4).optional(),
});

export type ExerciseSuggestionRequest = z.infer<
  typeof exerciseSuggestionRequestSchema
>;

export const sentenceCheckRequestSchema = z.object({
  grammarItemId: z.uuid(),
  /** A sentence the learner wrote to use the grammar point. */
  sentence: z.string().trim().min(1).max(2_000),
});

export type SentenceCheckRequest = z.infer<typeof sentenceCheckRequestSchema>;

/* ---------- Answers of the language model ---------- */

/**
 * Everything a grammar item needs except its title, which the learner gives.
 * The answer is shaped so that it can be posted to `POST /grammar-items` as
 * it is, once the learner has edited what they want to keep.
 */
export const grammarSuggestionSchema = z.object({
  category: z
    .string()
    .describe(
      'One short category in Chinese, such as "时态", "从句" or "虚拟语气"',
    ),
  tags: z
    .array(z.string())
    .describe(
      'Two to five short tags in Chinese or English, such as "现在完成时" or "since/for"',
    ),
  summary: z
    .string()
    .describe(
      'One Chinese sentence of at most 60 characters: what the point is and when it is used',
    ),
  explanation: z
    .string()
    .describe(
      'Markdown in Chinese: what the structure means, how it is formed, and how it differs from the forms learners confuse it with',
    ),
  usageNotes: z
    .string()
    .describe(
      'Markdown in Chinese, as a bullet list: register, time expressions, common collocations and what not to do',
    ),
  difficulty: z
    .number()
    .int()
    .min(1)
    .max(5)
    .describe('1 for primary school, 5 for an advanced exam'),
  examples: z
    .array(
      z.object({
        sentence: z
          .string()
          .describe('An English sentence that uses the grammar point'),
        translation: z.string().describe('Its Chinese translation'),
        note: z
          .string()
          .nullish()
          .transform((value) => value ?? undefined)
          .describe(
            'A short Chinese note on why the sentence is worth remembering, or null',
          ),
      }),
    )
    .describe('Three to six example sentences, from everyday to less common'),
  pitfalls: z
    .array(
      z.object({
        wrong: z
          .string()
          .describe('An English sentence with a mistake learners make'),
        correct: z.string().describe('The corrected sentence'),
        explanation: z
          .string()
          .nullish()
          .transform((value) => value ?? undefined)
          .describe('In Chinese, why the first sentence is wrong, or null'),
      }),
    )
    .describe('Two to four mistakes that Chinese learners commonly make'),
});

/** What `POST /ai/grammar-suggestions` returns. */
export type GrammarSuggestion = Omit<GrammarContent, 'title'>;

export const exerciseSuggestionSchema = z.object({
  exercises: z.array(
    z.object({
      type: z.enum(ExerciseType),
      prompt: z.string().describe('The question, as the learner sees it'),
      options: z
        .array(z.string())
        .describe(
          'The choices of a CHOICE question; an empty array for every other type',
        ),
      answer: z
        .string()
        .describe(
          'The expected answer; for CHOICE, exactly one of the options',
        ),
      acceptedAnswers: z
        .array(z.string())
        .describe(
          'Other answers that are just as correct; an empty array for CHOICE',
        ),
      explanation: z.string().describe('In Chinese, why the answer is right'),
    }),
  ),
});

export type ExerciseSuggestion = z.infer<typeof exerciseSuggestionSchema>;

export const answerCheckSchema = z.object({
  isCorrect: z.boolean().describe('Whether the learner’s answer is acceptable'),
  feedback: z
    .string()
    .describe(
      'One to three sentences in Chinese: what is right or wrong, and why',
    ),
  correctedAnswer: z
    .string()
    .nullable()
    .describe(
      'The best answer, or null when the learner’s answer is already correct',
    ),
});

export type AnswerCheck = z.infer<typeof answerCheckSchema>;
