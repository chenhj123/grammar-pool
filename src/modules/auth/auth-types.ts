import type { User } from '../users/user.model.js';

/** Tells `@nestjs/authentication` what a signed-in user is, so `@CurrentUser('id')` is typed. */
declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: User;
  }
}
