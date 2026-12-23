import { z } from 'zod';
import { paginationQuerySchema } from '../../common/dto/pagination.js';
import { GrammarSource } from '../../generated/prisma/enums.js';

export const grammarExampleSchema = z.object({
  sentence: z.string().trim().min(1).max(2_000),
  translation: z.string().trim().min(1).max(2_000),
  note: z.string().trim().max(1_000).optional(),
});

export const grammarPitfallSchema = z.object({
  wrong: z.string().trim().min(1).max(2_000),
  correct: z.string().trim().min(1).max(2_000),
  explanation: z.string().trim().max(2_000).optional(),
});

/** What describes a grammar item. Creation, import and the AI suggestion all produce this shape. */
export const grammarContentSchema = z.object({
  title: z.string().trim().min(1).max(200),
  category: z.string().trim().min(1).max(80),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  summary: z.string().trim().min(1).max(500),
  /** Markdown: what the grammar point means and how it is formed. */
  explanation: z.string().trim().min(1).max(50_000),
  /** Markdown: usage, collocations, register and other caveats. */
  usageNotes: z.string().trim().max(50_000).default(''),
  /** 1 (basic) to 5 (advanced). */
  difficulty: z.number().int().min(1).max(5).default(3),
  examples: z.array(grammarExampleSchema).max(30).default([]),
  pitfalls: z.array(grammarPitfallSchema).max(30).default([]),
});

export type GrammarContent = z.infer<typeof grammarContentSchema>;

export const createGrammarItemSchema = grammarContentSchema.extend({
  source: z.enum(GrammarSource).default('MANUAL'),
  /** Whether the item enters the review plan right away. */
  addToReview: z.boolean().default(true),
});

export type CreateGrammarItemDto = z.infer<typeof createGrammarItemSchema>;

/**
 * Every field optional, none nullable: a null title is a 400. Examples and
 * pitfalls replace the existing ones when sent.
 *
 * Each field is made optional on its own rather than with `partial()`, which
 * would still fill a field the client left out with its default (an empty
 * list) and so clear it. A field that is not sent stays as it is.
 */
export const updateGrammarItemSchema = z.object({
  title: grammarContentSchema.shape.title.optional(),
  category: grammarContentSchema.shape.category.optional(),
  tags: grammarContentSchema.shape.tags.removeDefault().optional(),
  summary: grammarContentSchema.shape.summary.optional(),
  explanation: grammarContentSchema.shape.explanation.optional(),
  usageNotes: grammarContentSchema.shape.usageNotes.removeDefault().optional(),
  difficulty: grammarContentSchema.shape.difficulty.removeDefault().optional(),
  examples: grammarContentSchema.shape.examples.removeDefault().optional(),
  pitfalls: grammarContentSchema.shape.pitfalls.removeDefault().optional(),
});

export type UpdateGrammarItemDto = z.infer<typeof updateGrammarItemSchema>;

export const listGrammarItemsQuerySchema = paginationQuerySchema.extend({
  category: z.string().trim().min(1).max(80).optional(),
  tag: z.string().trim().min(1).max(40).optional(),
  keyword: z.string().trim().min(1).max(100).optional(),
  difficulty: z.coerce.number().int().min(1).max(5).optional(),
  source: z.enum(GrammarSource).optional(),
  sort: z.enum(['newest', 'oldest', 'title']).default('newest'),
});

export type ListGrammarItemsQuery = z.infer<typeof listGrammarItemsQuerySchema>;

export const grammarItemIdParamSchema = z.uuid();

export const exportGrammarItemsQuerySchema = z.object({
  format: z.enum(['json', 'csv']).default('json'),
});

export type ExportGrammarItemsQuery = z.infer<
  typeof exportGrammarItemsQuerySchema
>;

/** Multipart fields of an import: every value arrives as a string. */
export const importGrammarItemsBodySchema = z.object({
  format: z.enum(['json', 'csv']).default('json'),
  addToReview: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
});

export type ImportGrammarItemsBody = z.infer<
  typeof importGrammarItemsBodySchema
>;
