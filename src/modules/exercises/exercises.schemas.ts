import { z } from 'zod';
import { ExerciseType } from '../../generated/prisma/enums.js';

/** A practice question as it is stored, and as the model is asked to draft one. */
export const exerciseDraftSchema = z
  .object({
    type: z.enum(ExerciseType),
    /** The question. CLOZE and CORRECTION put the sentence here; TRANSLATION puts the Chinese sentence. */
    prompt: z.string().trim().min(1).max(2_000),
    /** The choices of a CHOICE question; empty for every other type. */
    options: z.array(z.string().trim().min(1).max(500)).max(6).default([]),
    answer: z.string().trim().min(1).max(2_000),
    /** Other answers that are just as good, for exact-match grading. */
    acceptedAnswers: z
      .array(z.string().trim().min(1).max(2_000))
      .max(10)
      .default([]),
    explanation: z.string().trim().min(1).max(2_000),
  })
  .superRefine((exercise, ctx) => {
    if (exercise.type !== 'CHOICE') {
      if (exercise.options.length > 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['options'],
          message: 'Only multiple-choice questions have options',
        });
      }
      return;
    }
    if (exercise.options.length < 2) {
      ctx.addIssue({
        code: 'custom',
        path: ['options'],
        message: 'A multiple-choice question needs at least two options',
      });
    } else if (!exercise.options.includes(exercise.answer)) {
      ctx.addIssue({
        code: 'custom',
        path: ['answer'],
        message: 'The answer must be one of the options',
      });
    }
  });

export type ExerciseDraft = z.infer<typeof exerciseDraftSchema>;

export const createExercisesSchema = z.object({
  grammarItemId: z.uuid(),
  exercises: z.array(exerciseDraftSchema).min(1).max(20),
});

export type CreateExercisesDto = z.infer<typeof createExercisesSchema>;

export const listExercisesQuerySchema = z.object({
  grammarItemId: z.uuid(),
});

export type ListExercisesQuery = z.infer<typeof listExercisesQuerySchema>;

export const submitAttemptSchema = z.object({
  answer: z.string().trim().min(1).max(2_000),
});

export type SubmitAttemptDto = z.infer<typeof submitAttemptSchema>;

export const exerciseIdParamSchema = z.uuid();
