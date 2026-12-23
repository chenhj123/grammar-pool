import { z } from 'zod';

/** Splits a comma-separated variable into trimmed, non-empty values. */
const csv = (value: string): string[] =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

const flag = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

/**
 * The environment the application runs with. `ConfigModule` validates it at
 * startup, so a missing or malformed variable stops the application there
 * rather than at the first request that needs it.
 */
export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  /** Browser origins allowed to call the API, comma-separated. None by default. */
  CORS_ORIGINS: z.string().default('').transform(csv).pipe(z.array(z.url())),

  DATABASE_URL: z.url(),

  /** Signs the access tokens: at least 32 bytes. Generate with `openssl rand -base64 32`. */
  JWT_SECRET: z.string().min(32),
  JWT_ACCESS_TTL: z.string().min(1).default('15m'),
  JWT_REFRESH_TTL: z.string().min(1).default('30d'),
  JWT_REFRESH_ABSOLUTE_TTL: z.string().min(1).default('90d'),

  /** OpenAI-compatible endpoint of the language model. */
  AI_BASE_URL: z.url().default('https://api.minimax.cn/v1'),
  /** Empty keeps the application running; the AI endpoints then answer 503. */
  AI_API_KEY: z.string().default(''),
  AI_MODEL: z.string().min(1).default('MiniMax-M4'),
  AI_REASONING_EFFORT: z
    .enum(['low', 'medium', 'high', 'xhigh', 'max'])
    .default('medium'),
  /** Thinking tokens count toward this limit, so it is set well above the size of an answer. */
  AI_MAX_OUTPUT_TOKENS: z.coerce
    .number()
    .int()
    .min(256)
    .max(128_000)
    .default(16_000),
  AI_TIMEOUT_MS: z.coerce.number().int().min(1_000).default(120_000),
  AI_RETRY_ATTEMPTS: z.coerce.number().int().min(1).max(5).default(2),
  /** Set to `true` only for an endpoint that accepts a JSON schema in `response_format`. */
  AI_STRUCTURED_OUTPUTS: flag,

  /** The Ebbinghaus ladder: minutes until the next review at each step. */
  REVIEW_INTERVALS_MINUTES: z
    .string()
    .default('5,30,720,1440,2880,5760,10080,21600,43200,86400,172800')
    .transform((value) => csv(value).map(Number))
    .pipe(z.array(z.number().int().positive()).min(1)),
  /** A card that is remembered at or past this step is mastered and leaves the queue. */
  REVIEW_MASTER_STAGE: z.coerce.number().int().min(1).default(8),
  /** How many never-reviewed cards the queue releases per day. */
  REVIEW_DAILY_NEW_LIMIT: z.coerce.number().int().min(1).default(20),

  /** Where the reminder email's "review now" link points. */
  APP_URL: z.url().default('http://localhost:3000'),
  /** SMTP connection URL, e.g. `smtp://user:pass@smtp.example.com:587`. Empty writes mails to `var/mail`. */
  SMTP_URL: z.string().default(''),
  MAIL_FROM: z.string().min(1).default('Grammar Pool <noreply@example.com>'),
});

export type Env = z.infer<typeof envSchema>;
