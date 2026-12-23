import { Module } from '@nestjs/common';
import { AiModule as ModelModule } from '@nestjs/ai';
import { ConfigService } from '@nestjs/config';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import type { Env } from '../../config/env.schema.js';
import { GrammarModule } from '../grammar/grammar.module.js';
import { AiGenerationsRepository } from './ai-generations.repository.js';
import { AiController } from './ai.controller.js';
import { AiService } from './ai.service.js';

/** The key `providerOptions` of every model call are nested under. */
const PROVIDER_NAME = 'minimax';

@Module({
  imports: [
    ModelModule.forRootAsync({
      isGlobal: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const provider = createOpenAICompatible({
          name: PROVIDER_NAME,
          baseURL: config.get('AI_BASE_URL', { infer: true }),
          // The service refuses a call when no key is configured, before the provider is asked.
          apiKey: config.get('AI_API_KEY', { infer: true }) || 'not-configured',
          // MiniMax documents no JSON-schema response format, so the model is asked for JSON in the prompt.
          supportsStructuredOutputs: config.get('AI_STRUCTURED_OUTPUTS', {
            infer: true,
          }),
          includeUsage: true,
        });
        return {
          models: {
            default: {
              model: provider(config.get('AI_MODEL', { infer: true })),
              maxOutputTokens: config.get('AI_MAX_OUTPUT_TOKENS', {
                infer: true,
              }),
              providerOptions: {
                [PROVIDER_NAME]: {
                  reasoningEffort: config.get('AI_REASONING_EFFORT', {
                    infer: true,
                  }),
                  // Keeps the model's thinking out of the answer, in `reasoning_content`.
                  reasoning_split: true,
                },
              },
              timeout: config.get('AI_TIMEOUT_MS', { infer: true }),
              retry: {
                attempts: config.get('AI_RETRY_ATTEMPTS', { infer: true }),
              },
            },
          },
        };
      },
    }),
    GrammarModule,
  ],
  controllers: [AiController],
  providers: [AiGenerationsRepository, AiService],
  exports: [AiService],
})
export class AiModule {}
