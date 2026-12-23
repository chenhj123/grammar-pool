import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { GrammarModule } from '../grammar/grammar.module.js';
import { MistakesModule } from '../mistakes/mistakes.module.js';
import { ExercisesController } from './exercises.controller.js';
import { ExercisesRepository } from './exercises.repository.js';
import { ExercisesService } from './exercises.service.js';

@Module({
  imports: [AiModule, GrammarModule, MistakesModule],
  controllers: [ExercisesController],
  providers: [ExercisesRepository, ExercisesService],
  exports: [ExercisesRepository, ExercisesService],
})
export class ExercisesModule {}
