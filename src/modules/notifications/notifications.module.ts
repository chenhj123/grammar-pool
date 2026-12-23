import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  FileMailTransport,
  LogMailTransport,
  MailModule,
  SmtpTransport,
  type MailTransport,
} from '@nestjs/mail';
import type { Env } from '../../config/env.schema.js';
import { ReviewModule } from '../review/review.module.js';
import { UsersModule } from '../users/users.module.js';
import { NotificationSettingsController } from './notification-settings.controller.js';
import { NotificationSettingsRepository } from './notification-settings.repository.js';
import { ReminderService } from './reminder.service.js';
import { ReviewReminderMail } from './review-reminder.mail.js';

/**
 * With `SMTP_URL`, mail goes out over SMTP. Without it nothing is sent:
 * development writes each mail to `var/mail`, production logs it.
 */
function mailTransport(config: ConfigService<Env, true>): MailTransport {
  const smtpUrl = config.get('SMTP_URL', { infer: true });
  if (smtpUrl) {
    return new SmtpTransport({ url: smtpUrl });
  }
  return config.get('NODE_ENV', { infer: true }) === 'production'
    ? new LogMailTransport()
    : new FileMailTransport({ directory: 'var/mail' });
}

@Module({
  imports: [
    MailModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        transport: mailTransport(config),
        from: config.get('MAIL_FROM', { infer: true }),
      }),
    }),
    ReviewModule,
    UsersModule,
  ],
  controllers: [NotificationSettingsController],
  providers: [
    NotificationSettingsRepository,
    ReminderService,
    ReviewReminderMail,
  ],
  exports: [NotificationSettingsRepository, ReminderService],
})
export class NotificationsModule {}
