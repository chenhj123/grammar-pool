import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import type { User } from '../users/user.model.js';
import { UsersRepository } from '../users/users.repository.js';

/**
 * Reads `Authorization: Bearer <jwt>`, verifies what the module's
 * `accessToken` option signs, and loads the user the token names.
 */
@Injectable()
export class JwtAuth extends JwtBearerProvider<User> {
  constructor(
    private readonly users: UsersRepository,
    registry: AuthenticationRegistry,
  ) {
    super({ realm: 'grammar-pool' });
    registry.registerProvider(this);
  }

  /** Returning null (the user was deleted) rejects the token. */
  validate({ sub }: JwtClaims): Promise<User | null> {
    return sub ? this.users.findById(sub) : Promise.resolve(null);
  }
}
