import { Injectable } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { AppException } from '../../common/exceptions/app.exception.js';
import { DEFAULT_TIME_ZONE, type User } from '../users/user.model.js';
import { UsersRepository } from '../users/users.repository.js';
import type { SignUpDto } from './auth.schemas.js';

/** Turns an email and a password into a user, and the other way around. */
@Injectable()
export class CredentialsService {
  constructor(
    private readonly users: UsersRepository,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async register(input: SignUpDto): Promise<User> {
    const user = await this.users.create({
      email: input.email,
      passwordHash: await this.passwordHasher.hash(input.password),
      displayName: input.displayName,
      timezone: input.timezone ?? DEFAULT_TIME_ZONE,
    });
    if (!user) {
      throw AppException.conflict('EMAIL_TAKEN', 'Email already registered');
    }
    return user;
  }

  /** The user, or `null` when the email or the password is wrong. */
  async verify(email: string, password: string): Promise<User | null> {
    const found = await this.users.findCredentials(email);
    // With no account, verify() checks a dummy hash, so the response time does not reveal which emails are registered.
    const valid = await this.passwordHasher.verify(
      password,
      found?.passwordHash,
    );
    if (!valid || !found) {
      return null;
    }
    // The cost settings changed since this hash was stored: upgrade it now, while we have the plaintext.
    if (this.passwordHasher.needsRehash(found.passwordHash)) {
      await this.users.updatePasswordHash(
        found.user.id,
        await this.passwordHasher.hash(password),
      );
    }
    return found.user;
  }
}
