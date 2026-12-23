import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import { minutes, Throttle } from '@nestjs/throttler';
import { AppException } from '../../common/exceptions/app.exception.js';
import type { User } from '../users/user.model.js';
import { UsersRepository } from '../users/users.repository.js';
import { NotificationSettingsRepository } from './notification-settings.repository.js';
import {
  updateNotificationSettingSchema,
  type UpdateNotificationSettingDto,
} from './notification-settings.schemas.js';
import { ReminderService } from './reminder.service.js';

@ApiTags('notifications')
@Controller('notification-settings')
export class NotificationSettingsController {
  constructor(
    private readonly settings: NotificationSettingsRepository,
    private readonly reminders: ReminderService,
    private readonly users: UsersRepository,
  ) {}

  /** When and where the daily reminder is sent. */
  @Get()
  async get(@CurrentUser('id') userId: string) {
    return this.current(await this.learner(userId));
  }

  @Patch()
  async update(
    @CurrentUser('id') userId: string,
    @Body({ schema: updateNotificationSettingSchema })
    body: UpdateNotificationSettingDto,
  ) {
    const user = await this.learner(userId);
    return toView(await this.settings.update(user.id, user.email, body));
  }

  /** Sends a test message to the configured address. */
  @Throttle({ default: { limit: 3, ttl: minutes(10) } })
  @Post('test')
  @HttpCode(HttpStatus.OK)
  async sendTest(@CurrentUser('id') userId: string) {
    const user = await this.learner(userId);
    const setting = await this.current(user);
    await this.reminders.sendTest(setting, user.displayName);
    return { sent: true, to: setting.email };
  }

  private async learner(userId: string): Promise<User> {
    const user = await this.users.findById(userId);
    if (!user) {
      throw AppException.notFound(
        'USER_NOT_FOUND',
        'The account no longer exists',
      );
    }
    return user;
  }

  /** The learner's setting, created with their account's address if it is missing. */
  private async current(user: User) {
    const setting =
      (await this.settings.findByUserId(user.id)) ??
      (await this.settings.update(user.id, user.email, {}));
    return toView(setting);
  }
}

const toView = (setting: {
  enabled: boolean;
  email: string;
  notifyAt: string;
  lastSentAt: Date | null;
}) => ({
  enabled: setting.enabled,
  email: setting.email,
  notifyAt: setting.notifyAt,
  lastSentAt: setting.lastSentAt,
});
