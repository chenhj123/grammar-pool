import { describe, expect, it } from 'vitest';
import {
  computeNextSchedule,
  type CardSchedule,
  type SchedulePolicy,
} from './scheduler.js';

const policy: SchedulePolicy = {
  // 5 min, 30 min, 12 h, 1 d, 2 d, 4 d, 7 d
  intervals: [5, 30, 720, 1440, 2880, 5760, 10_080],
  masterStage: 6,
};

const now = new Date('2026-01-01T08:00:00.000Z');
const minutesLater = (minutes: number) =>
  new Date(now.getTime() + minutes * 60_000);
const card = (
  stage: number,
  status: CardSchedule['status'] = 'LEARNING',
): CardSchedule => ({
  stage,
  status,
});

describe('computeNextSchedule', () => {
  it('moves a remembered card one step up', () => {
    const outcome = computeNextSchedule(card(1), 'GOOD', now, policy);

    expect(outcome).toMatchObject({
      stage: 2,
      status: 'LEARNING',
      intervalMinutes: 720,
    });
    expect(outcome.nextReviewAt).toEqual(minutesLater(720));
    expect(outcome.lapsed).toBe(false);
    expect(outcome.mastered).toBe(false);
  });

  it('moves an easy card two steps up', () => {
    expect(computeNextSchedule(card(0), 'EASY', now, policy).stage).toBe(2);
  });

  it('keeps a hard card on its step, with the same interval', () => {
    const outcome = computeNextSchedule(card(3, 'REVIEW'), 'HARD', now, policy);

    expect(outcome).toMatchObject({
      stage: 3,
      status: 'REVIEW',
      intervalMinutes: 1440,
    });
    expect(outcome.nextReviewAt).toEqual(minutesLater(1440));
    expect(outcome.lapsed).toBe(false);
  });

  it('sends a forgotten card back to the first step', () => {
    const outcome = computeNextSchedule(
      card(5, 'REVIEW'),
      'FORGOT',
      now,
      policy,
    );

    expect(outcome).toMatchObject({
      stage: 0,
      status: 'LEARNING',
      intervalMinutes: 5,
      lapsed: true,
    });
    expect(outcome.nextReviewAt).toEqual(minutesLater(5));
  });

  it('marks a card remembered at the master stage as mastered', () => {
    const outcome = computeNextSchedule(card(6, 'REVIEW'), 'GOOD', now, policy);

    expect(outcome.status).toBe('MASTERED');
    expect(outcome.mastered).toBe(true);
  });

  it('does not master a card that is only hard at the master stage', () => {
    expect(
      computeNextSchedule(card(6, 'REVIEW'), 'HARD', now, policy).mastered,
    ).toBe(false);
  });

  it('does not master a card that reaches the master stage for the first time', () => {
    // Stage 5 → 6 with EASY: the card arrives at the master stage, it has not passed it yet.
    const outcome = computeNextSchedule(card(5, 'REVIEW'), 'EASY', now, policy);

    expect(outcome.stage).toBe(6);
    expect(outcome.mastered).toBe(false);
  });

  it('sends a forgotten mastered card back to the first step', () => {
    const outcome = computeNextSchedule(
      card(6, 'MASTERED'),
      'FORGOT',
      now,
      policy,
    );

    expect(outcome).toMatchObject({
      stage: 0,
      status: 'LEARNING',
      lapsed: true,
      mastered: false,
    });
  });

  it('calls a card on a day-scale step REVIEW and one on a shorter step LEARNING', () => {
    // Stage 1 → 2: the next step is 12 hours away, still the same day.
    expect(computeNextSchedule(card(1), 'GOOD', now, policy).status).toBe(
      'LEARNING',
    );
    // Stage 2 → 3: the next step is a day away.
    expect(computeNextSchedule(card(2), 'GOOD', now, policy).status).toBe(
      'REVIEW',
    );
    expect(
      computeNextSchedule(card(3, 'REVIEW'), 'HARD', now, policy).status,
    ).toBe('REVIEW');
  });

  it('never leaves the ladder, whatever the step or the rating', () => {
    expect(
      computeNextSchedule(card(6, 'REVIEW'), 'EASY', now, policy).stage,
    ).toBe(6);
    expect(computeNextSchedule(card(99), 'GOOD', now, policy).stage).toBe(6);
    expect(computeNextSchedule(card(-3), 'HARD', now, policy).stage).toBe(0);
  });

  it('keeps a ladder of one step working', () => {
    const single: SchedulePolicy = { intervals: [10], masterStage: 5 };

    expect(computeNextSchedule(card(0), 'GOOD', now, single)).toMatchObject({
      stage: 0,
      status: 'MASTERED',
      mastered: true,
    });
    expect(computeNextSchedule(card(0), 'FORGOT', now, single)).toMatchObject({
      status: 'LEARNING',
      mastered: false,
    });
  });
});
