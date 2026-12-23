import { Injectable } from '@nestjs/common';
import { isPrismaError, PrismaErrorCode } from '../../common/utils/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { GrammarSource } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type {
  GrammarContent,
  ListGrammarItemsQuery,
  UpdateGrammarItemDto,
} from './grammar.schemas.js';
import type { FacetCount } from './grammar.types.js';

const detailsInclude = {
  examples: { orderBy: { sortOrder: 'asc' } },
  pitfalls: { orderBy: { sortOrder: 'asc' } },
  reviewCard: {
    select: { id: true, status: true, stage: true, nextReviewAt: true },
  },
} satisfies Prisma.GrammarItemInclude;

/** A grammar item with its examples, pitfalls and place in the review plan. */
export type GrammarItemWithDetails = Prisma.GrammarItemGetPayload<{
  include: typeof detailsInclude;
}>;

export interface CreateGrammarItemData extends GrammarContent {
  source: GrammarSource;
  addToReview: boolean;
}

const ordered = <T extends object>(items: T[]): (T & { sortOrder: number })[] =>
  items.map((item, index) => ({ ...item, sortOrder: index }));

@Injectable()
export class GrammarItemsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Creates the item with its examples and pitfalls, and its review card when asked, in one statement. */
  create(
    userId: string,
    input: CreateGrammarItemData,
    tx: Prisma.TransactionClient = this.prisma,
  ): Promise<GrammarItemWithDetails> {
    const { examples, pitfalls, addToReview, ...fields } = input;
    return tx.grammarItem.create({
      data: {
        ...fields,
        userId,
        examples: { create: ordered(examples) },
        pitfalls: { create: ordered(pitfalls) },
        ...(addToReview && {
          reviewCard: { create: { userId, nextReviewAt: new Date() } },
        }),
      },
      include: detailsInclude,
    });
  }

  findById(
    userId: string,
    id: string,
    tx: Prisma.TransactionClient = this.prisma,
  ): Promise<GrammarItemWithDetails | null> {
    return tx.grammarItem.findFirst({
      where: { id, userId, deletedAt: null },
      include: detailsInclude,
    });
  }

  async findMany(
    userId: string,
    query: ListGrammarItemsQuery,
  ): Promise<{ items: GrammarItemWithDetails[]; total: number }> {
    const where = this.where(userId, query);
    const orderBy: Prisma.GrammarItemOrderByWithRelationInput =
      query.sort === 'oldest'
        ? { createdAt: 'asc' }
        : query.sort === 'title'
          ? { title: 'asc' }
          : { createdAt: 'desc' };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.grammarItem.findMany({
        where,
        include: detailsInclude,
        orderBy,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.grammarItem.count({ where }),
    ]);
    return { items, total };
  }

  /** Every item of a learner, for export. */
  findAll(userId: string): Promise<GrammarItemWithDetails[]> {
    return this.prisma.grammarItem.findMany({
      where: { userId, deletedAt: null },
      include: detailsInclude,
      orderBy: { createdAt: 'asc' },
    });
  }

  /** The updated item, or `null` when the learner has no such item. */
  async update(
    userId: string,
    id: string,
    input: UpdateGrammarItemDto,
    tx: Prisma.TransactionClient = this.prisma,
  ): Promise<GrammarItemWithDetails | null> {
    const { examples, pitfalls, ...fields } = input;
    try {
      return await tx.grammarItem.update({
        // The owner is part of the lookup: another learner's item is as missing as one that doesn't exist.
        where: { id, userId, deletedAt: null },
        data: {
          ...fields,
          ...(examples && {
            examples: { deleteMany: {}, create: ordered(examples) },
          }),
          ...(pitfalls && {
            pitfalls: { deleteMany: {}, create: ordered(pitfalls) },
          }),
        },
        include: detailsInclude,
      });
    } catch (error) {
      if (isPrismaError(error, PrismaErrorCode.RecordNotFound)) {
        return null;
      }
      throw error;
    }
  }

  /** Soft-deletes the item and takes it out of the review plan. `false` when the learner has no such item. */
  async softDelete(
    userId: string,
    id: string,
    tx: Prisma.TransactionClient = this.prisma,
  ): Promise<boolean> {
    const { count } = await tx.grammarItem.updateMany({
      where: { id, userId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (count === 0) {
      return false;
    }
    await tx.reviewCard.deleteMany({ where: { grammarItemId: id, userId } });
    return true;
  }

  /** The categories in use, most used first. */
  async countByCategory(userId: string): Promise<FacetCount[]> {
    const grouped = await this.prisma.grammarItem.groupBy({
      by: ['category'],
      where: { userId, deletedAt: null },
      _count: { _all: true },
    });
    return grouped
      .map((row) => ({ name: row.category, count: row._count._all }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }

  /** The tags in use, most used first. */
  async countByTag(userId: string): Promise<FacetCount[]> {
    const rows = await this.prisma.grammarItem.findMany({
      where: { userId, deletedAt: null },
      select: { tags: true },
    });
    const counts = new Map<string, number>();
    for (const row of rows) {
      for (const tag of row.tags) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return [...counts]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }

  private where(
    userId: string,
    query: ListGrammarItemsQuery,
  ): Prisma.GrammarItemWhereInput {
    const keyword = query.keyword;
    return {
      userId,
      deletedAt: null,
      ...(query.category && { category: query.category }),
      ...(query.tag && { tags: { has: query.tag } }),
      ...(query.difficulty !== undefined && { difficulty: query.difficulty }),
      ...(query.source && { source: query.source }),
      ...(keyword && {
        OR: [
          { title: { contains: keyword, mode: 'insensitive' } },
          { summary: { contains: keyword, mode: 'insensitive' } },
          { explanation: { contains: keyword, mode: 'insensitive' } },
          { usageNotes: { contains: keyword, mode: 'insensitive' } },
        ],
      }),
    };
  }
}
