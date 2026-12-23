import { z } from 'zod';
import { paginationQuerySchema } from '../../common/dto/pagination.js';

export const listMistakesQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['open', 'resolved', 'all']).default('open'),
});

export type ListMistakesQuery = z.infer<typeof listMistakesQuerySchema>;

export const updateMistakeSchema = z.object({
  /** The learner's own note; `null` clears it. */
  note: z.string().trim().max(2_000).nullable(),
});

export type UpdateMistakeDto = z.infer<typeof updateMistakeSchema>;

export const mistakeIdParamSchema = z.uuid();
