import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppException } from '../../common/exceptions/app.exception.js';
import { startOfLocalDay } from '../../common/utils/date.js';
import type { Env } from '../../config/env.schema.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { UsersRepository } from '../users/users.repository.js';
import {
  computeNextSchedule,
  type SchedulePolicy,
} from './domain/scheduler.js';
import {
  ReviewCardsRepository,
  type QueueCard,
} from './review-cards.repository.js';
import type { ReviewQueueQuery, SubmitReviewDto } from './review.schemas.js';
import type {
  ReviewCardView,
  ReviewOutcomeView,
  ReviewQueue,
  ReviewQueueItem,
} from './review.types.js';

interface ReviewPlan extends SchedulePolicy {
  dailyNewLimit: number;
}

@Injectable()
export class ReviewService {
  private readonly plan: ReviewPlan;

  constructor(
    config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
    private readonly cards: ReviewCardsRepository,
    private readonly users: UsersRepository,
  ) {
    const intervals = config.get('REVIEW_INTERVALS_MINUTES', { infer: true });
    this.plan = {
      intervals,
      masterStage: Math.min(
        config.get('REVIEW_MASTER_STAGE', { infer: true }),
        intervals.length - 1,
      ),
      dailyNewLimit: config.get('REVIEW_DAILY_NEW_LIMIT', { infer: true }),
    };
  }

  /** Puts a grammar item into the review plan. Enrolling an item that is already in it does nothing. */
  async enroll(userId: string, grammarItemId: string): Promise<ReviewCardView> {
    const card = await this.prisma.$transaction(async (tx) => {
      const item = await tx.grammarItem.findFirst({
        where: { id: grammarItemId, userId, deletedAt: null },
        select: { id: true },
      });
      if (!item) {
        throw AppException.notFound(
          'GRAMMAR_ITEM_NOT_FOUND',
          'Grammar item not found',
        );
      }
      const existing = await tx.reviewCard.findUnique({
        where: { grammarItemId },
      });
      return existing ?? this.cards.createForItem(userId, grammarItemId, tx);
    });
    return toCardView(card);
  }

  /**
   * The cards to review now: due reviews first, then new cards up to the
   * day's limit, which keeps a large import from swamping the learner.
   */
  async getQueue(
    userId: string,
    { limit }: ReviewQueueQuery,
  ): Promise<ReviewQueue> {
    const user = await this.users.findById(userId);
    if (!user) {
      throw AppException.notFound(
        'USER_NOT_FOUND',
        'The account no longer exists',
      );
    }

    const now = new Date();
    const dayStart = startOfLocalDay(now, user.timezone);
    const newStartedToday = await this.cards.countStartedSince(
      userId,
      dayStart,
    );
    const newAllowance = Math.max(0, this.plan.dailyNewLimit - newStartedToday);

    const [due, dueCount] = await Promise.all([
      this.cards.findDue(userId, now, limit),
      this.cards.countDue(userId, now),
    ]);
    const [fresh, newCount] = await Promise.all([
      this.cards.findNew(userId, Math.min(limit - due.length, newAllowance)),
      this.cards.countNew(userId),
    ]);

    return {
      items: [...due, ...fresh].map(toQueueItem),
      meta: {
        dueCount,
        newCount,
        newCardsDeferred: newCount - fresh.length,
        newStartedToday,
        dailyNewLimit: this.plan.dailyNewLimit,
      },
    };
  }

  /** Records a review and schedules the card's next one. */
  async submitReview(
    userId: string,
    cardId: string,
    dto: SubmitReviewDto,
  ): Promise<{ card: ReviewCardView; outcome: ReviewOutcomeView }> {
    const reviewedAt = new Date();

    return this.prisma.$transaction(async (tx) => {
      const card = await this.cards.findById(userId, cardId, tx);
      if (!card) {
        throw AppException.notFound('CARD_NOT_FOUND', 'Review card not found');
      }
      if (card.stage !== dto.stage) {
        throw staleCard(card.stage);
      }

      const outcome = computeNextSchedule(
        card,
        dto.rating,
        reviewedAt,
        this.plan,
      );
      const updated = await this.cards.applyReview(
        card,
        { rating: dto.rating, outcome, reviewedAt, durationMs: dto.durationMs },
        tx,
      );
      // Lost the race against another submission of the same review.
      if (!updated) {
        throw staleCard(dto.stage);
      }

      return {
        card: toCardView(updated),
        outcome: {
          rating: dto.rating,
          stageBefore: card.stage,
          stageAfter: outcome.stage,
          intervalMinutes: outcome.intervalMinutes,
          nextReviewAt: outcome.nextReviewAt,
          lapsed: outcome.lapsed,
          mastered: outcome.mastered,
        },
      };
    });
  }

  /** Starts a card over, a mastered one included. */
  async resetCard(userId: string, cardId: string): Promise<ReviewCardView> {
    if (!(await this.cards.reset(userId, cardId))) {
      throw AppException.notFound('CARD_NOT_FOUND', 'Review card not found');
    }
    const card = await this.cards.findById(userId, cardId);
    if (!card) {
      throw AppException.notFound('CARD_NOT_FOUND', 'Review card not found');
    }
    return toCardView(card);
  }

  async removeCard(userId: string, cardId: string): Promise<void> {
    if (!(await this.cards.remove(userId, cardId))) {
      throw AppException.notFound('CARD_NOT_FOUND', 'Review card not found');
    }
  }
}

const staleCard = (currentStage: number): AppException =>
  AppException.conflict(
    'CARD_STAGE_CHANGED',
    'This review was already recorded. Reload the queue to see the card where it is now.',
    { currentStage },
  );

function toCardView(card: Prisma.ReviewCardModel): ReviewCardView {
  return {
    id: card.id,
    grammarItemId: card.grammarItemId,
    stage: card.stage,
    status: card.status,
    intervalMinutes: card.intervalMinutes,
    nextReviewAt: card.nextReviewAt,
    lastReviewedAt: card.lastReviewedAt,
    reviewCount: card.reviewCount,
    lapseCount: card.lapseCount,
  };
}

function toQueueItem(card: QueueCard): ReviewQueueItem {
  const { grammarItem } = card;
  return {
    card: toCardView(card),
    isNew: card.status === 'NEW',
    grammarItem: {
      id: grammarItem.id,
      title: grammarItem.title,
      category: grammarItem.category,
      tags: grammarItem.tags,
      summary: grammarItem.summary,
      explanation: grammarItem.explanation,
      usageNotes: grammarItem.usageNotes,
      difficulty: grammarItem.difficulty,
      examples: grammarItem.examples,
      pitfalls: grammarItem.pitfalls,
    },
    exercises: grammarItem.exercises,
  };
}
