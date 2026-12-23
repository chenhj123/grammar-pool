import { ConsoleLogger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import type { Env } from './config/env.schema.js';
import { createOpenApiDocument } from './openapi.js';
import { setupApp } from './setup-app.js';

async function bootstrap(): Promise<void> {
  // The logger is created before ConfigModule reads `.env`, so it reads the
  // environment the platform sets.
  const production = process.env.NODE_ENV === 'production';

  const app = await NestFactory.create<NestNodeApplication>(
    AppModule,
    new NodeAdapter(),
    {
      logger: new ConsoleLogger({
        // One JSON object per line in production; readable text in development.
        json: production,
        // Masks these properties wherever they appear in a logged object.
        redact: [
          'password',
          'authorization',
          'accessToken',
          'refreshToken',
          'apiKey',
        ],
      }),
    },
  );

  setupApp(app);

  // The document and its UI are open to anyone who can reach the application,
  // so they are served outside production only.
  if (!production) {
    SwaggerModule.setup('docs', app, () => createOpenApiDocument(app));
  }

  const config = app.get<ConfigService<Env, true>>(ConfigService);
  await app.listen(config.get('PORT', { infer: true }));
}

await bootstrap();
