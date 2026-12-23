import { Injectable } from '@nestjs/common';
import type { CardStatus, ReviewRating } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface CardSnapshot {
  status: CardStatus;
  nextReviewAt: Date;
  category: string;
}

export interface ReviewSnapshot {
  reviewedAt: Date;
  rating: ReviewRating;
}

@Injectable()
export class StatsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Every review card of a learner, with the category of its grammar item. */
  async findCards(userId: string): Promise<CardSnapshot[]> {
    const cards = await this.prisma.reviewCard.findMany({
      where: { userId },
      select: {
        status: true,
        nextReviewAt: true,
        grammarItem: { select: { category: true } },
      },
    });
    return cards.map((card) => ({
      status: card.status,
      nextReviewAt: card.nextReviewAt,
      category: card.grammarItem.category,
    }));
  }

  findReviewsSince(userId: string, since: Date): Promise<ReviewSnapshot[]> {
    return this.prisma.reviewLog.findMany({
      where: { userId, reviewedAt: { gte: since } },
      select: { reviewedAt: true, rating: true },
      orderBy: { reviewedAt: 'asc' },
    });
  }

  /** How many exercise attempts since a date were right and how many were wrong. */
  async countAttemptsSince(
    userId: string,
    since: Date,
  ): Promise<{ correct: number; total: number }> {
    const grouped = await this.prisma.exerciseAttempt.groupBy({
      by: ['isCorrect'],
      where: { userId, createdAt: { gte: since } },
      _count: { _all: true },
    });
    const correct = grouped.find((row) => row.isCorrect)?._count._all ?? 0;
    const total = grouped.reduce((sum, row) => sum + row._count._all, 0);
    return { correct, total };
  }

  countItems(userId: string): Promise<number> {
    return this.prisma.grammarItem.count({
      where: { userId, deletedAt: null },
    });
  }

  countOpenMistakes(userId: string): Promise<number> {
    return this.prisma.mistakeEntry.count({
      where: { userId, resolvedAt: null },
    });
  }
}
