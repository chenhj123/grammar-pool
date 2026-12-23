import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Logger,
  Post,
} from '@nestjs/common';
import { Public, TokenService } from '@nestjs/authentication';
import { ApiSecurity, ApiTags } from '@nestjs/swagger';
import { hours, minutes, SkipThrottle, Throttle } from '@nestjs/throttler';
import { AppException } from '../../common/exceptions/app.exception.js';
import type { User } from '../users/user.model.js';
import {
  refreshTokenSchema,
  signInSchema,
  signUpSchema,
  type RefreshTokenDto,
  type SignInDto,
  type SignUpDto,
} from './auth.schemas.js';
import { CredentialsService } from './credentials.service.js';

@ApiTags('auth')
@ApiSecurity({})
@Public()
@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly credentials: CredentialsService,
    private readonly tokens: TokenService,
  ) {}

  /** Sign-up names a new address each time, so it is limited per IP address only. */
  @SkipThrottle({ account: true })
  @Throttle({ default: { limit: 10, ttl: hours(1) } })
  @Post('sign-up')
  async signUp(@Body({ schema: signUpSchema }) body: SignUpDto) {
    const user = await this.credentials.register(body);
    return { user, ...(await this.issue(user)) };
  }

  @Throttle({
    default: { limit: 30, ttl: minutes(15) },
    account: { limit: 5, ttl: minutes(15) },
  })
  @Post('token')
  @HttpCode(HttpStatus.OK)
  async token(@Body({ schema: signInSchema }) body: SignInDto) {
    const user = await this.credentials.verify(body.email, body.password);
    if (!user) {
      this.logger.warn('Sign-in failed', { email: body.email });
      throw AppException.unauthorized(
        'INVALID_CREDENTIALS',
        'Invalid email or password',
      );
    }
    return this.issue(user);
  }

  /** An unknown, expired or reused refresh token gets a 401. */
  @Post('token/refresh')
  @HttpCode(HttpStatus.OK)
  refresh(@Body({ schema: refreshTokenSchema }) body: RefreshTokenDto) {
    return this.tokens.refresh(body.refreshToken);
  }

  /** Signs this device out. Unknown tokens get the same answer, as in RFC 7009. */
  @Post('token/revoke')
  @HttpCode(HttpStatus.NO_CONTENT)
  async revoke(
    @Body({ schema: refreshTokenSchema }) body: RefreshTokenDto,
  ): Promise<void> {
    await this.tokens.revoke(body.refreshToken);
  }

  private issue(user: User) {
    return this.tokens.issue(user.id, {
      method: 'password',
      claims: { amr: ['pwd'] },
    });
  }
}
