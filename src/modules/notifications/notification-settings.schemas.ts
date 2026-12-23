import { z } from 'zod';

/** A 24-hour time of day, zero-padded so that times compare as text. */
const notifyAtSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a 24-hour time as HH:mm');

export const updateNotificationSettingSchema = z.object({
  enabled: z.boolean().optional(),
  email: z.email().max(255).optional(),
  notifyAt: notifyAtSchema.optional(),
});

export type UpdateNotificationSettingDto = z.infer<
  typeof updateNotificationSettingSchema
>;
