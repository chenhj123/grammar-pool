import { z } from 'zod';
import { isValidTimeZone } from '../utils/date.js';

/** An IANA time zone name, such as `Asia/Shanghai`. */
export const timeZoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine(isValidTimeZone, { message: 'Unknown time zone' });
