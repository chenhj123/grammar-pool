import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Mailer } from '@nestjs/mail';
import { Cron } from '@nestjs/schedule';
import { toLocalDate, toLocalTime } from '../../common/utils/date.js';
import type { Env } from '../../config/env.schema.js';
import { ReviewCardsRepository } from '../review/review-cards.repository.js';
import {
  NotificationSettingsRepository,
  type NotificationSettingWithLearner,
} from './notification-settings.repository.js';
import {
  ReviewReminderMail,
  type ReviewReminderData,
} from './review-reminder.mail.js';

@Injectable()
export class ReminderService {
  private readonly logger = new Logger(ReminderService.name);

  constructor(
    private readonly settings: NotificationSettingsRepository,
    private readonly cards: ReviewCardsRepository,
    private readonly mailer: Mailer,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /**
   * Every five minutes, each learner whose chosen time has come and who has
   * not been looked at today gets one mail, if anything is due. A learner
   * who is skipped is marked as checked, so a later card falling due the
   * same day does not bring a second mail.
   */
  @Cron('0 */5 * * * *', { name: 'review-reminders', waitForCompletion: true })
  async sendDueReminders(now: Date = new Date()): Promise<void> {
    for (const setting of await this.settings.findEnabled()) {
      try {
        await this.remind(setting, now);
      } catch (error) {
        this.logger.error(
          `Reminder for learner ${setting.userId} failed`,
          error instanceof Error ? error.stack : undefined,
        );
      }
    }
  }

  /** Sends one learner their reminder. Returns whether a mail went out. */
  async remind(
    setting: NotificationSettingWithLearner,
    now: Date,
  ): Promise<boolean> {
    const { timezone, displayName } = setting.user;
    const date = toLocalDate(now, timezone);
    if (
      setting.lastCheckedDate === date ||
      toLocalTime(now, timezone) < setting.notifyAt
    ) {
      return false;
    }

    const [dueCount, newCount] = await Promise.all([
      this.cards.countDue(setting.userId, now),
      this.cards.countNew(setting.userId),
    ]);

    let sentAt: Date | null = null;
    if (dueCount + newCount > 0) {
      sentAt = new Date();
      await this.send(setting, { displayName, dueCount, newCount });
      this.logger.log(
        `Reminder sent to learner ${setting.userId} (${dueCount} due, ${newCount} new)`,
      );
    }
    await this.settings.markChecked(setting.id, date, sentAt);
    return sentAt !== null;
  }

  /** Sends a message that only checks the delivery setup. */
  async sendTest(
    setting: { email: string },
    displayName: string,
  ): Promise<void> {
    await this.send(setting, {
      displayName,
      dueCount: 0,
      newCount: 0,
      test: true,
    });
  }

  private send(
    setting: { email: string },
    data: Omit<ReviewReminderData, 'reviewUrl'>,
  ): Promise<unknown> {
    return this.mailer.send(ReviewReminderMail, {
      to: { name: data.displayName, address: setting.email },
      data: {
        ...data,
        reviewUrl: `${this.config.get('APP_URL', { infer: true })}/review`,
      },
    });
  }
}
