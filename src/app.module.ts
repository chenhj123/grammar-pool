import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import {
  ThrottlerGuard,
  ThrottlerModule,
  minutes,
  normalizeIp,
} from '@nestjs/throttler';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { envSchema, type Env } from './config/env.schema.js';
import { AiModule } from './modules/ai/ai.module.js';
import { accountEmail } from './modules/auth/account-email.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { ExercisesModule } from './modules/exercises/exercises.module.js';
import { GrammarModule } from './modules/grammar/grammar.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { MistakesModule } from './modules/mistakes/mistakes.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { ReviewModule } from './modules/review/review.module.js';
import { StatsModule } from './modules/stats/stats.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([
      // Per IP address, on every route.
      { name: 'default', ttl: minutes(1), limit: 100 },
      // Per email and IP address, wherever the request body names an account.
      {
        name: 'account',
        ttl: minutes(15),
        limit: 5,
        skipIf: (context) => !accountEmail(context.switchToHttp().getRequest()),
        getTracker: (req) => `${accountEmail(req)}|${normalizeIp(req.ip)}`,
      },
    ]),
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        accessToken: {
          key: config.get('JWT_SECRET', { infer: true }),
          issuer: 'grammar-pool',
          audience: 'grammar-pool',
          ttl: config.get('JWT_ACCESS_TTL', { infer: true }),
        },
        refreshToken: {
          ttl: config.get('JWT_REFRESH_TTL', { infer: true }),
          absoluteTtl: config.get('JWT_REFRESH_ABSOLUTE_TTL', { infer: true }),
        },
      }),
    }),
    PrismaModule,
    UsersModule,
    AuthModule,
    GrammarModule,
    ReviewModule,
    AiModule,
    MistakesModule,
    ExercisesModule,
    StatsModule,
    NotificationsModule,
    HealthModule,
  ],
  providers: [
    { provide: APP_PIPE, useClass: StandardSchemaValidationPipe },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
