import { Injectable } from '@nestjs/common';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';
import { z } from 'zod';
import { AppException } from '../../common/exceptions/app.exception.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  GrammarItemsRepository,
  type GrammarItemWithDetails,
} from './grammar-items.repository.js';
import {
  grammarContentSchema,
  type GrammarContent,
  type ImportGrammarItemsBody,
} from './grammar.schemas.js';
import type { ImportFailure, ImportResult } from './grammar.types.js';

/** An import larger than this is refused rather than held in memory. */
export const MAX_IMPORT_ROWS = 500;

const CSV_COLUMNS = [
  'title',
  'category',
  'tags',
  'summary',
  'explanation',
  'usageNotes',
  'difficulty',
  'examples',
  'pitfalls',
] as const;

type CsvRow = Record<(typeof CSV_COLUMNS)[number], string>;

/** Moves grammar items in and out of the application as JSON or CSV. */
@Injectable()
export class GrammarTransferService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly items: GrammarItemsRepository,
  ) {}

  /**
   * Imports the valid rows of a file and reports the rest. The whole import
   * is one transaction: rows that fail validation do not hold the others
   * back, and a database error rolls all of them back.
   */
  async import(
    userId: string,
    file: Buffer,
    { format, addToReview }: ImportGrammarItemsBody,
  ): Promise<ImportResult> {
    const rows =
      format === 'csv'
        ? readCsv(file.toString('utf8'))
        : readJson(file.toString('utf8'));
    if (rows.length > MAX_IMPORT_ROWS) {
      throw AppException.badRequest(
        'IMPORT_TOO_LARGE',
        `An import holds at most ${MAX_IMPORT_ROWS} items`,
        { rows: rows.length },
      );
    }

    const valid: GrammarContent[] = [];
    const failed: ImportFailure[] = [];
    rows.forEach((row, index) => {
      const parsed = grammarContentSchema.safeParse(row);
      if (parsed.success) {
        valid.push(parsed.data);
      } else {
        failed.push({ row: index + 1, message: z.prettifyError(parsed.error) });
      }
    });

    await this.prisma.$transaction(async (tx) => {
      for (const content of valid) {
        await this.items.create(
          userId,
          { ...content, source: 'MANUAL', addToReview },
          tx,
        );
      }
    });

    return { imported: valid.length, failed };
  }

  /** Every item of the learner, as a file download. */
  async export(userId: string, format: 'json' | 'csv'): Promise<Response> {
    const items = await this.items.findAll(userId);
    const date = new Date().toISOString().slice(0, 10);

    if (format === 'csv') {
      return new Response(
        stringify(items.map(toCsvRow), { header: true, columns: CSV_COLUMNS }),
        {
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': `attachment; filename="grammar-pool-${date}.csv"`,
          },
        },
      );
    }

    const body = {
      version: 1,
      exportedAt: new Date().toISOString(),
      items: items.map(toTransfer),
    };
    return new Response(JSON.stringify(body, null, 2), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="grammar-pool-${date}.json"`,
      },
    });
  }
}

function readJson(text: string): unknown[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw AppException.badRequest(
      'IMPORT_INVALID_JSON',
      'The file is not valid JSON',
    );
  }
  const rows = Array.isArray(parsed)
    ? parsed
    : typeof parsed === 'object' &&
        parsed !== null &&
        Array.isArray((parsed as { items?: unknown }).items)
      ? (parsed as { items: unknown[] }).items
      : null;
  if (!rows) {
    throw AppException.badRequest(
      'IMPORT_INVALID_JSON',
      'Expected an array of items, or an object with an "items" array',
    );
  }
  return rows;
}

function readCsv(text: string): unknown[] {
  let records: Record<string, string>[];
  try {
    // A row with the wrong number of columns is left for validation to report, not fatal for the file.
    records = parse(text, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      bom: true,
      relax_column_count: true,
    });
  } catch {
    throw AppException.badRequest(
      'IMPORT_INVALID_CSV',
      'The file is not valid CSV',
    );
  }
  return records.map(fromCsvRow);
}

function fromCsvRow(record: Record<string, string>): Record<string, unknown> {
  return {
    title: record.title,
    category: record.category,
    tags: splitList(record.tags),
    summary: record.summary,
    explanation: record.explanation,
    usageNotes: record.usageNotes,
    difficulty: record.difficulty ? Number(record.difficulty) : undefined,
    examples: parseJsonArray(record.examples),
    pitfalls: parseJsonArray(record.pitfalls),
  };
}

const splitList = (value: string | undefined): string[] =>
  (value ?? '')
    .split(';')
    .map((item) => item.trim())
    .filter(Boolean);

/** An empty cell is an empty list; anything else must be a JSON array. */
function parseJsonArray(value: string | undefined): unknown {
  if (!value) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : value;
  } catch {
    // Not JSON: the row fails validation with a message about the field.
    return value;
  }
}

function toTransfer(item: GrammarItemWithDetails) {
  return {
    title: item.title,
    category: item.category,
    tags: item.tags,
    summary: item.summary,
    explanation: item.explanation,
    usageNotes: item.usageNotes,
    difficulty: item.difficulty,
    examples: item.examples.map(({ sentence, translation, note }) => ({
      sentence,
      translation,
      note: note ?? undefined,
    })),
    pitfalls: item.pitfalls.map(({ wrong, correct, explanation }) => ({
      wrong,
      correct,
      explanation: explanation ?? undefined,
    })),
  };
}

function toCsvRow(item: GrammarItemWithDetails): CsvRow {
  const transfer = toTransfer(item);
  return {
    title: transfer.title,
    category: transfer.category,
    tags: transfer.tags.join(';'),
    summary: transfer.summary,
    explanation: transfer.explanation,
    usageNotes: transfer.usageNotes,
    difficulty: String(transfer.difficulty),
    examples: JSON.stringify(transfer.examples),
    pitfalls: JSON.stringify(transfer.pitfalls),
  };
}
