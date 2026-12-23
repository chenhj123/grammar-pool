import { z } from 'zod';
import { timeZoneSchema } from '../../common/schemas/time-zone.js';

export const signUpSchema = z.object({
  email: z.email().max(255),
  password: z.string().min(8).max(128),
  displayName: z.string().trim().min(1).max(80),
  timezone: timeZoneSchema.optional(),
});

export type SignUpDto = z.infer<typeof signUpSchema>;

// No minimum length here: a password set under an older rule still signs in.
export const signInSchema = z.object({
  email: z.email().max(255),
  password: z.string().min(1).max(128),
});

export type SignInDto = z.infer<typeof signInSchema>;

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1),
});

export type RefreshTokenDto = z.infer<typeof refreshTokenSchema>;
