import { z } from 'zod';
import { ReviewRating } from '../../generated/prisma/enums.js';

export const reviewQueueQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type ReviewQueueQuery = z.infer<typeof reviewQueueQuerySchema>;

export const createReviewCardSchema = z.object({
  grammarItemId: z.uuid(),
});

export type CreateReviewCardDto = z.infer<typeof createReviewCardSchema>;

export const submitReviewSchema = z.object({
  rating: z.enum(ReviewRating),
  /** The stage the client saw, so a review that was already recorded is not applied twice. */
  stage: z.number().int().min(0),
  durationMs: z.number().int().min(0).max(3_600_000).optional(),
});

export type SubmitReviewDto = z.infer<typeof submitReviewSchema>;

export const cardIdParamSchema = z.uuid();
