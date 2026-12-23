import { Injectable } from '@nestjs/common';
import { isPrismaError, PrismaErrorCode } from '../../common/utils/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { User } from './user.model.js';

const publicFields = {
  id: true,
  email: true,
  displayName: true,
  timezone: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export interface CreateUserInput {
  email: string;
  passwordHash: string;
  displayName: string;
  timezone: string;
}

export interface UpdateProfileInput {
  displayName?: string;
  timezone?: string;
}

/** As the authentication package passes addresses to handlers: accents typed as two code points match the stored one. */
const normalize = (email: string): string =>
  email.trim().normalize('NFC').toLowerCase();

/** The only code that sees password hashes: every method returns a `User` without one. */
@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The new user, or `null` when the email is taken. */
  async create(
    input: CreateUserInput,
    tx: Prisma.TransactionClient = this.prisma,
  ): Promise<User | null> {
    try {
      return await tx.user.create({
        data: {
          email: normalize(input.email),
          passwordHash: input.passwordHash,
          displayName: input.displayName,
          timezone: input.timezone,
          notificationSetting: { create: { email: normalize(input.email) } },
        },
        select: publicFields,
      });
    } catch (error) {
      if (isPrismaError(error, PrismaErrorCode.UniqueViolation)) {
        return null;
      }
      throw error;
    }
  }

  async findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id }, select: publicFields });
  }

  /** For password sign-in only. */
  async findCredentials(
    email: string,
  ): Promise<{ user: User; passwordHash: string } | null> {
    const row = await this.prisma.user.findUnique({
      where: { email: normalize(email) },
      select: { ...publicFields, passwordHash: true },
    });
    if (!row) {
      return null;
    }
    const { passwordHash, ...user } = row;
    return { user, passwordHash };
  }

  async updatePasswordHash(id: string, passwordHash: string): Promise<void> {
    await this.prisma.user.update({ where: { id }, data: { passwordHash } });
  }

  /** The updated user, or `null` when the id is unknown. */
  async updateProfile(
    id: string,
    input: UpdateProfileInput,
  ): Promise<User | null> {
    const { count } = await this.prisma.user.updateMany({
      where: { id },
      data: input,
    });
    return count === 0 ? null : this.findById(id);
  }
}
