import { Injectable } from '@nestjs/common';
import {
  AuthenticationStorage,
  type RefreshTokenRecord,
  type RefreshTokenStore,
} from '@nestjs/authentication';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

type RefreshTokenRow = Prisma.RefreshTokenModel;

function toRecord(row: RefreshTokenRow): RefreshTokenRecord {
  return {
    id: row.id,
    familyId: row.familyId,
    userId: row.userId,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    familyExpiresAt: row.familyExpiresAt,
    usedAt: row.usedAt ?? undefined,
    claims: (row.claims as Record<string, unknown> | null) ?? undefined,
  };
}

/**
 * Keeps the refresh tokens of `@nestjs/authentication` in PostgreSQL, so
 * they survive a restart and are shared by every instance.
 */
@Injectable()
export class PrismaRefreshTokenStore implements RefreshTokenStore {
  constructor(
    private readonly prisma: PrismaService,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ refreshTokens: this });
  }

  async getRefreshToken(id: string): Promise<RefreshTokenRecord | undefined> {
    const row = await this.prisma.refreshToken.findUnique({ where: { id } });
    return row ? toRecord(row) : undefined;
  }

  async saveRefreshToken(record: RefreshTokenRecord): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.create({
        data: {
          ...record,
          claims: record.claims as Prisma.InputJsonValue | undefined,
        },
      });

      // Families past their absolute lifetime can go. Locked in id order, like
      // the revocations: otherwise revoking an expired family, which this
      // deletes, can deadlock with it.
      const expired = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
        SELECT id FROM refresh_tokens
        WHERE family_expires_at <= ${record.createdAt}
        ORDER BY id
        FOR UPDATE
      `);
      if (expired.length > 0) {
        await tx.refreshToken.deleteMany({
          where: { id: { in: expired.map((row) => row.id) } },
        });
      }
    });
  }

  /** One conditional UPDATE: of several concurrent refreshes with one token, exactly one wins. */
  async markRefreshTokenUsed(id: string, at: Date): Promise<boolean> {
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { id, usedAt: null },
      data: { usedAt: at },
    });
    return count === 1;
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    await this.revoke({ familyId });
  }

  async isRefreshTokenFamilyRevoked(familyId: string): Promise<boolean> {
    const row = await this.prisma.refreshToken.findFirst({
      where: { familyId, revoked: true },
      select: { id: true },
    });
    return row !== null;
  }

  async revokeUserRefreshTokens(userId: string): Promise<void> {
    await this.revoke({ userId });
  }

  /**
   * Locks the rows in id order before updating them. Parallel refreshes of a
   * reused token each revoke the family, and two multi-row UPDATEs that lock
   * the same rows in different orders deadlock: the loser would answer with a
   * 500 instead of a 401.
   */
  private async revoke(where: Prisma.RefreshTokenWhereInput): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const rows = await tx.refreshToken.findMany({
        where,
        select: { id: true },
        orderBy: { id: 'asc' },
      });
      if (rows.length === 0) {
        return;
      }
      const ids = rows.map((row) => row.id);
      await tx.$queryRaw(Prisma.sql`
        SELECT id FROM refresh_tokens
        WHERE id IN (${Prisma.join(ids)})
        ORDER BY id
        FOR UPDATE
      `);
      await tx.refreshToken.updateMany({
        where: { id: { in: ids } },
        data: { revoked: true },
      });
    });
  }
}
