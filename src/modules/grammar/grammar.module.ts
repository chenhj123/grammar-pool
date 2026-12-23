import { Module } from '@nestjs/common';
import { GrammarItemsRepository } from './grammar-items.repository.js';
import { GrammarTransferService } from './grammar-transfer.service.js';
import { GrammarController } from './grammar.controller.js';
import { GrammarService } from './grammar.service.js';

@Module({
  controllers: [GrammarController],
  providers: [GrammarItemsRepository, GrammarService, GrammarTransferService],
  exports: [GrammarItemsRepository, GrammarService],
})
export class GrammarModule {}
