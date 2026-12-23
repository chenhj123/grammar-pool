import { z } from 'zod';
import { timeZoneSchema } from '../../common/schemas/time-zone.js';

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  timezone: timeZoneSchema.optional(),
});

export type UpdateProfileDto = z.infer<typeof updateProfileSchema>;
