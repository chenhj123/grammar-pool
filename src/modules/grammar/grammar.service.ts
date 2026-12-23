import { Injectable } from '@nestjs/common';
import { toPage, type Page } from '../../common/dto/pagination.js';
import { AppException } from '../../common/exceptions/app.exception.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  GrammarItemsRepository,
  type GrammarItemWithDetails,
} from './grammar-items.repository.js';
import type {
  CreateGrammarItemDto,
  ListGrammarItemsQuery,
  UpdateGrammarItemDto,
} from './grammar.schemas.js';
import type { GrammarFacets, GrammarItemView } from './grammar.types.js';

@Injectable()
export class GrammarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly items: GrammarItemsRepository,
  ) {}

  async create(
    userId: string,
    dto: CreateGrammarItemDto,
  ): Promise<GrammarItemView> {
    return toView(await this.items.create(userId, dto));
  }

  async findAll(
    userId: string,
    query: ListGrammarItemsQuery,
  ): Promise<Page<GrammarItemView>> {
    const { items, total } = await this.items.findMany(userId, query);
    return toPage(items.map(toView), total, query);
  }

  async findOne(userId: string, id: string): Promise<GrammarItemView> {
    const item = await this.items.findById(userId, id);
    if (!item) {
      throw notFound();
    }
    return toView(item);
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateGrammarItemDto,
  ): Promise<GrammarItemView> {
    const item = await this.items.update(userId, id, dto);
    if (!item) {
      throw notFound();
    }
    return toView(item);
  }

  async remove(userId: string, id: string): Promise<void> {
    const removed = await this.prisma.$transaction((tx) =>
      this.items.softDelete(userId, id, tx),
    );
    if (!removed) {
      throw notFound();
    }
  }

  async facets(userId: string): Promise<GrammarFacets> {
    const [categories, tags] = await Promise.all([
      this.items.countByCategory(userId),
      this.items.countByTag(userId),
    ]);
    return { categories, tags };
  }
}

const notFound = (): AppException =>
  AppException.notFound('GRAMMAR_ITEM_NOT_FOUND', 'Grammar item not found');

function toView(item: GrammarItemWithDetails): GrammarItemView {
  return {
    id: item.id,
    title: item.title,
    category: item.category,
    tags: item.tags,
    summary: item.summary,
    explanation: item.explanation,
    usageNotes: item.usageNotes,
    difficulty: item.difficulty,
    source: item.source,
    examples: item.examples,
    pitfalls: item.pitfalls,
    reviewCard: item.reviewCard,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}
