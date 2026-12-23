import { Body, Controller, Get, Patch } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import { AppException } from '../../common/exceptions/app.exception.js';
import { updateProfileSchema, type UpdateProfileDto } from './users.schemas.js';
import type { User } from './user.model.js';
import { UsersRepository } from './users.repository.js';

@ApiTags('users')
@Controller('me')
export class MeController {
  constructor(private readonly users: UsersRepository) {}

  @Get()
  me(@CurrentUser() user: User): User {
    return user;
  }

  @Patch()
  async update(
    @CurrentUser('id') userId: string,
    @Body({ schema: updateProfileSchema }) body: UpdateProfileDto,
  ): Promise<User> {
    const user = await this.users.updateProfile(userId, body);
    if (!user) {
      throw AppException.notFound(
        'USER_NOT_FOUND',
        'The account no longer exists',
      );
    }
    return user;
  }
}
