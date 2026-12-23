import { z } from 'zod';

export const statsRangeQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
});

export type StatsRangeQuery = z.infer<typeof statsRangeQuerySchema>;
