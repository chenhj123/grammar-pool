import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import {
  addLocalDays,
  startOfLocalDay,
  toLocalDate,
} from '../../common/utils/date.js';
import { UsersRepository } from '../users/users.repository.js';
import {
  StatsRepository,
  type CardSnapshot,
  type ReviewSnapshot,
} from './stats.repository.js';
import type { StatsRangeQuery } from './stats.schemas.js';

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 30;
const STREAK_LOOKBACK_DAYS = 365;

export interface StatsOverview {
  items: number;
  cards: { new: number; learning: number; review: number; mastered: number };
  /** Cards whose next review has come. */
  dueNow: number;
  /** Cards that come due before the learner's day ends, the overdue ones included. */
  dueToday: number;
  reviewedToday: number;
  /** Consecutive days with at least one review, ending today or yesterday. */
  streakDays: number;
  /** Share of the last 30 days' reviews rated GOOD or EASY; null without reviews. */
  retention30d: number | null;
  /** Share of the last 30 days' exercise attempts that were right; null without attempts. */
  exerciseAccuracy30d: number | null;
  openMistakes: number;
}

export interface ForecastPoint {
  date: string;
  count: number;
}

export interface RetentionPoint {
  date: string;
  reviews: number;
  remembered: number;
}

export interface CategoryStat {
  category: string;
  total: number;
  new: number;
  learning: number;
  review: number;
  mastered: number;
  due: number;
}

/** A local date `YYYY-MM-DD` as a day number, so that days can be compared and stepped without a time zone. */
const toDayNumber = (date: string): number =>
  Math.floor(
    Date.UTC(
      Number(date.slice(0, 4)),
      Number(date.slice(5, 7)) - 1,
      Number(date.slice(8, 10)),
    ) / DAY_MS,
  );

const isDue = (card: CardSnapshot): boolean =>
  card.status === 'LEARNING' || card.status === 'REVIEW';

const isRemembered = (review: ReviewSnapshot): boolean =>
  review.rating === 'GOOD' || review.rating === 'EASY';

@Injectable()
export class StatsService {
  constructor(
    private readonly stats: StatsRepository,
    private readonly users: UsersRepository,
  ) {}

  async overview(userId: string): Promise<StatsOverview> {
    const { timezone } = await this.learner(userId);
    const now = new Date();
    const dayStart = startOfLocalDay(now, timezone);
    const dayEnd = addLocalDays(dayStart, 1, timezone);
    const windowStart = new Date(now.getTime() - WINDOW_DAYS * DAY_MS);

    const [cards, reviews, attempts, items, openMistakes] = await Promise.all([
      this.stats.findCards(userId),
      this.reviewsFor(userId, now, STREAK_LOOKBACK_DAYS),
      this.stats.countAttemptsSince(userId, windowStart),
      this.stats.countItems(userId),
      this.stats.countOpenMistakes(userId),
    ]);

    const statusCount = (status: CardSnapshot['status']): number =>
      cards.filter((card) => card.status === status).length;
    const reviewsInWindow = reviews.filter(
      (review) => review.reviewedAt >= windowStart,
    );

    return {
      items,
      cards: {
        new: statusCount('NEW'),
        learning: statusCount('LEARNING'),
        review: statusCount('REVIEW'),
        mastered: statusCount('MASTERED'),
      },
      dueNow: cards.filter((card) => isDue(card) && card.nextReviewAt <= now)
        .length,
      dueToday: cards.filter(
        (card) => isDue(card) && card.nextReviewAt < dayEnd,
      ).length,
      reviewedToday: reviews.filter((review) => review.reviewedAt >= dayStart)
        .length,
      streakDays: streak(reviews, timezone, dayStart),
      retention30d: ratio(
        reviewsInWindow.filter(isRemembered).length,
        reviewsInWindow.length,
      ),
      exerciseAccuracy30d: ratio(attempts.correct, attempts.total),
      openMistakes,
    };
  }

  /** How many cards come due on each of the next `days` days; the overdue ones count for today. */
  async forecast(
    userId: string,
    { days }: StatsRangeQuery,
  ): Promise<ForecastPoint[]> {
    const { timezone } = await this.learner(userId);
    const dayStart = startOfLocalDay(new Date(), timezone);
    const today = toDayNumber(toLocalDate(dayStart, timezone));

    const counts = Array.from({ length: days }, () => 0);
    for (const card of await this.stats.findCards(userId)) {
      if (!isDue(card)) {
        continue;
      }
      const offset = Math.max(
        0,
        toDayNumber(toLocalDate(card.nextReviewAt, timezone)) - today,
      );
      if (offset < days) {
        counts[offset] += 1;
      }
    }

    return counts.map((count, offset) => ({
      date: toLocalDate(addLocalDays(dayStart, offset, timezone), timezone),
      count,
    }));
  }

  /** Reviews and remembered cards per day, for the last `days` days ending today. */
  async retention(
    userId: string,
    { days }: StatsRangeQuery,
  ): Promise<RetentionPoint[]> {
    const { timezone } = await this.learner(userId);
    const dayStart = startOfLocalDay(new Date(), timezone);

    const byDay = new Map<string, { reviews: number; remembered: number }>();
    for (const review of await this.reviewsFor(userId, new Date(), days)) {
      const date = toLocalDate(review.reviewedAt, timezone);
      const point = byDay.get(date) ?? { reviews: 0, remembered: 0 };
      point.reviews += 1;
      if (isRemembered(review)) {
        point.remembered += 1;
      }
      byDay.set(date, point);
    }

    return Array.from({ length: days }, (_, offset) => {
      const date = toLocalDate(
        addLocalDays(dayStart, offset - (days - 1), timezone),
        timezone,
      );
      return { date, ...(byDay.get(date) ?? { reviews: 0, remembered: 0 }) };
    });
  }

  /** How the review plan splits across categories. */
  async categories(userId: string): Promise<CategoryStat[]> {
    const now = new Date();
    const byCategory = new Map<string, CategoryStat>();

    for (const card of await this.stats.findCards(userId)) {
      const stat = byCategory.get(card.category) ?? {
        category: card.category,
        total: 0,
        new: 0,
        learning: 0,
        review: 0,
        mastered: 0,
        due: 0,
      };
      stat.total += 1;
      if (card.status === 'NEW') stat.new += 1;
      if (card.status === 'LEARNING') stat.learning += 1;
      if (card.status === 'REVIEW') stat.review += 1;
      if (card.status === 'MASTERED') stat.mastered += 1;
      if (isDue(card) && card.nextReviewAt <= now) stat.due += 1;
      byCategory.set(card.category, stat);
    }

    return [...byCategory.values()].sort(
      (a, b) => b.total - a.total || a.category.localeCompare(b.category),
    );
  }

  /** Reviews of the last `days` days, up to now. */
  private reviewsFor(
    userId: string,
    now: Date,
    days: number,
  ): Promise<ReviewSnapshot[]> {
    return this.stats.findReviewsSince(
      userId,
      new Date(now.getTime() - days * DAY_MS),
    );
  }

  private async learner(userId: string): Promise<{ timezone: string }> {
    const user = await this.users.findById(userId);
    if (!user) {
      throw AppException.notFound(
        'USER_NOT_FOUND',
        'The account no longer exists',
      );
    }
    return user;
  }
}

const ratio = (part: number, total: number): number | null =>
  total === 0 ? null : Number((part / total).toFixed(4));

/** Consecutive days with a review, counted back from today, or from yesterday when today has none yet. */
function streak(
  reviews: ReviewSnapshot[],
  timezone: string,
  dayStart: Date,
): number {
  const active = new Set(
    reviews.map((review) =>
      toDayNumber(toLocalDate(review.reviewedAt, timezone)),
    ),
  );
  const today = toDayNumber(toLocalDate(dayStart, timezone));
  let day = active.has(today) ? today : today - 1;
  let days = 0;
  while (active.has(day)) {
    days += 1;
    day -= 1;
  }
  return days;
}
