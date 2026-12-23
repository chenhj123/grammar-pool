/**
 * The Ebbinghaus schedule: a ladder of intervals, and the rule that moves a
 * card along it after each review. Pure functions with no framework or
 * database types, so the rule is testable on its own.
 */

export type Rating = 'FORGOT' | 'HARD' | 'GOOD' | 'EASY';

export type CardState = 'NEW' | 'LEARNING' | 'REVIEW' | 'MASTERED';

export interface SchedulePolicy {
  /** The ladder: minutes until the next review at each step. The index is the card's stage. */
  readonly intervals: readonly number[];
  /** A card remembered at or past this step is mastered and leaves the queue. */
  readonly masterStage: number;
}

export interface CardSchedule {
  stage: number;
  status: CardState;
}

export interface ScheduleOutcome {
  stage: number;
  status: CardState;
  intervalMinutes: number;
  nextReviewAt: Date;
  /** The card fell back to the first step. */
  lapsed: boolean;
  /** The card left the ladder: there is nothing more to review. */
  mastered: boolean;
}

const MINUTES_PER_DAY = 1440;
const MS_PER_MINUTE = 60_000;

/**
 * Where a card goes after one review.
 *
 * - `FORGOT`: back to the first step, to relearn in a few minutes.
 * - `HARD`: the same step again, with the same interval.
 * - `GOOD`: one step up. `EASY`: two steps up.
 *
 * A card that is remembered at or past the policy's `masterStage` is
 * mastered. The remaining ladder still applies, so a card that is forgotten
 * after mastering starts over at the first step.
 */
export function computeNextSchedule(
  card: CardSchedule,
  rating: Rating,
  now: Date,
  policy: SchedulePolicy,
): ScheduleOutcome {
  const lastStage = policy.intervals.length - 1;
  const current = Math.min(Math.max(card.stage, 0), lastStage);
  const masterStage = Math.min(policy.masterStage, lastStage);

  const remembered = rating === 'GOOD' || rating === 'EASY';
  const mastered = remembered && current >= masterStage;

  let stage: number;
  switch (rating) {
    case 'FORGOT':
      stage = 0;
      break;
    case 'HARD':
      stage = current;
      break;
    case 'GOOD':
      stage = Math.min(current + 1, lastStage);
      break;
    case 'EASY':
      stage = Math.min(current + 2, lastStage);
      break;
  }

  const intervalMinutes = policy.intervals[stage];
  const status: CardState = mastered
    ? 'MASTERED'
    : intervalMinutes >= MINUTES_PER_DAY
      ? 'REVIEW'
      : 'LEARNING';

  return {
    stage,
    status,
    intervalMinutes,
    nextReviewAt: new Date(now.getTime() + intervalMinutes * MS_PER_MINUTE),
    lapsed: rating === 'FORGOT',
    mastered,
  };
}
