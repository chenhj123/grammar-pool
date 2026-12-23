import { HttpException, HttpStatus } from '@nestjs/common';

export interface AppExceptionBody {
  /** Stable, machine-readable identifier of the error. */
  code: string;
  message: string;
  details?: unknown;
}

/**
 * An HTTP error carrying a `code` that clients can branch on, next to the
 * message meant for people. `AllExceptionsFilter` renders it.
 */
export class AppException extends HttpException {
  constructor(
    status: HttpStatus,
    code: string,
    message: string,
    details?: unknown,
  ) {
    super({ code, message, details } satisfies AppExceptionBody, status);
  }

  static badRequest(
    code: string,
    message: string,
    details?: unknown,
  ): AppException {
    return new AppException(HttpStatus.BAD_REQUEST, code, message, details);
  }

  static unauthorized(
    code: string,
    message: string,
    details?: unknown,
  ): AppException {
    return new AppException(HttpStatus.UNAUTHORIZED, code, message, details);
  }

  static notFound(
    code: string,
    message: string,
    details?: unknown,
  ): AppException {
    return new AppException(HttpStatus.NOT_FOUND, code, message, details);
  }

  static conflict(
    code: string,
    message: string,
    details?: unknown,
  ): AppException {
    return new AppException(HttpStatus.CONFLICT, code, message, details);
  }

  static forbidden(
    code: string,
    message: string,
    details?: unknown,
  ): AppException {
    return new AppException(HttpStatus.FORBIDDEN, code, message, details);
  }

  static badGateway(
    code: string,
    message: string,
    details?: unknown,
  ): AppException {
    return new AppException(HttpStatus.BAD_GATEWAY, code, message, details);
  }

  static serviceUnavailable(
    code: string,
    message: string,
    details?: unknown,
  ): AppException {
    return new AppException(
      HttpStatus.SERVICE_UNAVAILABLE,
      code,
      message,
      details,
    );
  }
}
