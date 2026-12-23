import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { Prisma } from '../../generated/prisma/client.js';
import type { AppExceptionBody } from '../exceptions/app.exception.js';
import { PrismaErrorCode } from '../utils/prisma.js';

interface ErrorShape {
  status: number;
  code: string;
  message: string;
  details?: unknown;
}

const STATUS_CODES: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'BAD_REQUEST',
  [HttpStatus.UNAUTHORIZED]: 'UNAUTHORIZED',
  [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.CONFLICT]: 'CONFLICT',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'PAYLOAD_TOO_LARGE',
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE]: 'UNSUPPORTED_MEDIA_TYPE',
  [HttpStatus.UNPROCESSABLE_ENTITY]: 'UNPROCESSABLE_ENTITY',
  [HttpStatus.TOO_MANY_REQUESTS]: 'TOO_MANY_REQUESTS',
  [HttpStatus.INTERNAL_SERVER_ERROR]: 'INTERNAL_ERROR',
  [HttpStatus.BAD_GATEWAY]: 'BAD_GATEWAY',
  [HttpStatus.SERVICE_UNAVAILABLE]: 'SERVICE_UNAVAILABLE',
  [HttpStatus.GATEWAY_TIMEOUT]: 'GATEWAY_TIMEOUT',
};

const codeFor = (status: number): string =>
  STATUS_CODES[status] ?? `HTTP_${status}`;

/**
 * Renders every error as `{ statusCode, code, message, details?, path,
 * timestamp }`. Database and unexpected errors are translated here, so no
 * handler has to catch them and nothing internal reaches the client.
 *
 * Headers a guard or interceptor already set on the response, such as
 * `WWW-Authenticate` on a 401, are left in place.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const { httpAdapter } = this.adapterHost;
    const context = host.switchToHttp();
    const error = describe(exception);

    if (error.status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        `${error.code}: ${error.message}`,
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    httpAdapter.reply(
      context.getResponse(),
      {
        statusCode: error.status,
        code: error.code,
        message: error.message,
        details: error.details,
        path: httpAdapter.getRequestUrl(context.getRequest()),
        timestamp: new Date().toISOString(),
      },
      error.status,
    );
  }
}

function describe(exception: unknown): ErrorShape {
  if (exception instanceof HttpException) {
    return describeHttpException(exception);
  }
  if (exception instanceof Prisma.PrismaClientKnownRequestError) {
    return describePrismaError(exception);
  }
  return {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    code: 'INTERNAL_ERROR',
    message: 'Internal server error',
  };
}

function describeHttpException(exception: HttpException): ErrorShape {
  const status = exception.getStatus();
  const body = exception.getResponse();

  if (typeof body === 'string') {
    return { status, code: codeFor(status), message: body };
  }

  const record = body as Partial<AppExceptionBody> & {
    errorCode?: unknown;
    message?: unknown;
  };
  const code =
    typeof record.code === 'string'
      ? record.code
      : typeof record.errorCode === 'string'
        ? record.errorCode
        : (exception.errorCode ?? codeFor(status));

  // The validation pipe lists one message per invalid field.
  if (Array.isArray(record.message)) {
    return {
      status,
      code,
      message: 'Request validation failed',
      details: record.message,
    };
  }

  return {
    status,
    code,
    message:
      typeof record.message === 'string' ? record.message : exception.message,
    details: record.details,
  };
}

function describePrismaError(
  error: Prisma.PrismaClientKnownRequestError,
): ErrorShape {
  switch (error.code) {
    case PrismaErrorCode.UniqueViolation:
      return {
        status: HttpStatus.CONFLICT,
        code: 'UNIQUE_VIOLATION',
        message: 'A record with these values already exists',
      };
    case PrismaErrorCode.ForeignKeyViolation:
      return {
        status: HttpStatus.BAD_REQUEST,
        code: 'FOREIGN_KEY_VIOLATION',
        message: 'A referenced record does not exist',
      };
    case PrismaErrorCode.RecordNotFound:
      return {
        status: HttpStatus.NOT_FOUND,
        code: 'NOT_FOUND',
        message: 'The record does not exist',
      };
    default:
      return {
        status: HttpStatus.INTERNAL_SERVER_ERROR,
        code: 'DATABASE_ERROR',
        message: 'Internal server error',
      };
  }
}
