import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import type { Rating, ScheduleOutcome } from './domain/scheduler.js';
import { PrismaService } from '../../prisma/prisma.service.js';

const queueInclude = {
  grammarItem: {
    include: {
      examples: { orderBy: { sortOrder: 'asc' } },
      pitfalls: { orderBy: { sortOrder: 'asc' } },
      exercises: {
        orderBy: { createdAt: 'asc' },
        select: { id: true, type: true, prompt: true, options: true },
      },
    },
  },
} satisfies Prisma.ReviewCardInclude;

/** A due card with everything a review shows. */
export type QueueCard = Prisma.ReviewCardGetPayload<{
  include: typeof queueInclude;
}>;

export interface ApplyReviewInput {
  rating: Rating;
  outcome: ScheduleOutcome;
  reviewedAt: Date;
  durationMs?: number;
}

@Injectable()
export class ReviewCardsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Puts a grammar item into the review plan. Due at once: its first review is the first step. */
  createForItem(
    userId: string,
    grammarItemId: string,
    tx: Prisma.TransactionClient = this.prisma,
  ): Promise<Prisma.ReviewCardModel> {
    return tx.reviewCard.create({
      data: { userId, grammarItemId, nextReviewAt: new Date() },
    });
  }

  findById(
    userId: string,
    id: string,
    tx: Prisma.TransactionClient = this.prisma,
  ): Promise<Prisma.ReviewCardModel | null> {
    return tx.reviewCard.findFirst({ where: { id, userId } });
  }

  /** Cards whose next review has come: the short steps of the day and the day-scale ones. */
  findDue(userId: string, now: Date, limit: number): Promise<QueueCard[]> {
    return this.prisma.reviewCard.findMany({
      where: {
        userId,
        status: { in: ['LEARNING', 'REVIEW'] },
        nextReviewAt: { lte: now },
      },
      include: queueInclude,
      orderBy: { nextReviewAt: 'asc' },
      take: limit,
    });
  }

  countDue(userId: string, now: Date): Promise<number> {
    return this.prisma.reviewCard.count({
      where: {
        userId,
        status: { in: ['LEARNING', 'REVIEW'] },
        nextReviewAt: { lte: now },
      },
    });
  }

  /** Never-reviewed cards, oldest first. */
  findNew(userId: string, limit: number): Promise<QueueCard[]> {
    return this.prisma.reviewCard.findMany({
      where: { userId, status: 'NEW' },
      include: queueInclude,
      orderBy: { createdAt: 'asc' },
      take: limit,
    });
  }

  countNew(userId: string): Promise<number> {
    return this.prisma.reviewCard.count({ where: { userId, status: 'NEW' } });
  }

  /** Cards whose first review fell on or after `since`, however often they were reviewed since. */
  countStartedSince(userId: string, since: Date): Promise<number> {
    return this.prisma.reviewCard.count({
      where: { userId, startedAt: { gte: since } },
    });
  }

  /**
   * Records one review: moves the card and writes its log. The update only
   * applies while the card is still on the stage the review was made against,
   * so two submissions of the same review cannot both advance it.
   *
   * Returns `null` when the card had already moved on.
   */
  async applyReview(
    card: Prisma.ReviewCardModel,
    { rating, outcome, reviewedAt, durationMs }: ApplyReviewInput,
    tx: Prisma.TransactionClient = this.prisma,
  ): Promise<Prisma.ReviewCardModel | null> {
    const { count } = await tx.reviewCard.updateMany({
      where: { id: card.id, userId: card.userId, stage: card.stage },
      data: {
        stage: outcome.stage,
        status: outcome.status,
        intervalMinutes: outcome.intervalMinutes,
        nextReviewAt: outcome.nextReviewAt,
        lastReviewedAt: reviewedAt,
        startedAt: card.startedAt ?? reviewedAt,
        reviewCount: { increment: 1 },
        lapseCount: { increment: outcome.lapsed ? 1 : 0 },
      },
    });
    if (count === 0) {
      return null;
    }

    await tx.reviewLog.create({
      data: {
        userId: card.userId,
        cardId: card.id,
        grammarItemId: card.grammarItemId,
        rating,
        stageBefore: card.stage,
        stageAfter: outcome.stage,
        intervalMinutes: outcome.intervalMinutes,
        reviewedAt,
        durationMs,
      },
    });

    return tx.reviewCard.findUnique({ where: { id: card.id } });
  }

  /** Takes a card out of the review plan. Its review history stays. */
  async remove(userId: string, id: string): Promise<boolean> {
    const { count } = await this.prisma.reviewCard.deleteMany({
      where: { id, userId },
    });
    return count > 0;
  }

  /** Puts a card back on the first step as if it had never been reviewed. */
  async reset(userId: string, id: string): Promise<boolean> {
    const { count } = await this.prisma.reviewCard.updateMany({
      where: { id, userId },
      data: {
        stage: 0,
        status: 'NEW',
        intervalMinutes: 0,
        nextReviewAt: new Date(),
        lastReviewedAt: null,
        startedAt: null,
      },
    });
    return count > 0;
  }
}
