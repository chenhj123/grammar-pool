import { type INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/**
 * The OpenAPI document of the application. Every operation asks for the
 * bearer token, which is how the API behaves: the authentication guard is
 * global, and only the routes marked `@Public()` skip it.
 */
export function createOpenApiDocument(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('Grammar Pool API')
    .setDescription(
      'Learn English grammar on the Ebbinghaus forgetting curve: spaced reviews, ' +
        'language-model-assisted entry, practice exercises and mistake tracking.',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .addSecurityRequirements('bearer')
    .build();
  return SwaggerModule.createDocument(app, config);
}
