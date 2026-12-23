import { Module } from '@nestjs/common';
import { MistakesController } from './mistakes.controller.js';
import { MistakesRepository } from './mistakes.repository.js';
import { MistakesService } from './mistakes.service.js';

@Module({
  controllers: [MistakesController],
  providers: [MistakesRepository, MistakesService],
  exports: [MistakesRepository, MistakesService],
})
export class MistakesModule {}
