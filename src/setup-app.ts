import { type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from './config/env.schema.js';

/** The settings every instance of the application runs with, in tests as in production. */
export function setupApp(app: INestApplication): void {
  app.setGlobalPrefix('api/v1');
  app.useSecurityHeaders();
  app.enableShutdownHooks();

  const config = app.get<ConfigService<Env, true>>(ConfigService);
  app.enableCors({ origin: config.get('CORS_ORIGINS', { infer: true }) });
}
