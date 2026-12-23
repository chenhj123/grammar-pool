import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

/** Provides the Prisma client to every module that needs database access. */
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
