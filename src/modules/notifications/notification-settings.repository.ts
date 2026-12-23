import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { UpdateNotificationSettingDto } from './notification-settings.schemas.js';

const withLearner = {
  user: { select: { timezone: true, displayName: true } },
} satisfies Prisma.NotificationSettingInclude;

/** A reminder setting with what the reminder needs to know about its learner. */
export type NotificationSettingWithLearner =
  Prisma.NotificationSettingGetPayload<{
    include: typeof withLearner;
  }>;

@Injectable()
export class NotificationSettingsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByUserId(
    userId: string,
  ): Promise<Prisma.NotificationSettingModel | null> {
    return this.prisma.notificationSetting.findUnique({ where: { userId } });
  }

  /** Every learner who switched reminders on. */
  findEnabled(): Promise<NotificationSettingWithLearner[]> {
    return this.prisma.notificationSetting.findMany({
      where: { enabled: true },
      include: withLearner,
    });
  }

  /** Applies the changes, creating the setting for a learner who has none yet. */
  update(
    userId: string,
    email: string,
    input: UpdateNotificationSettingDto,
  ): Promise<Prisma.NotificationSettingModel> {
    return this.prisma.notificationSetting.upsert({
      where: { userId },
      create: { userId, email, ...input },
      update: input,
    });
  }

  /** Records that the learner has been looked at today, so one day brings one mail. */
  async markChecked(
    id: string,
    localDate: string,
    sentAt: Date | null,
  ): Promise<void> {
    await this.prisma.notificationSetting.update({
      where: { id },
      data: {
        lastCheckedDate: localDate,
        ...(sentAt && { lastSentAt: sentAt }),
      },
    });
  }
}
