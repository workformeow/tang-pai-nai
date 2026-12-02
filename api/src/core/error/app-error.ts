import { ERRORS, HttpStatus } from '@/shared/constants'

type Metadata = Record<string, unknown>

/**
 * An error the client may see: its `message` and `status` go into the response, `metadata` only
 * into the log (and the development response). Anything thrown that isn't an `AppError` answers
 * a generic 500 (`errorHandler`), so a driver's message never reaches a client.
 */
export class AppError extends Error {
  /** Machine-readable reason the client switches on (e.g. `OTP_EXPIRED`), sent beside `message`. */
  code?: string

  constructor(
    message: string,
    public status: HttpStatus = HttpStatus.INTERNAL_SERVER_ERROR,
    public metadata?: Metadata,
    options?: ErrorOptions
  ) {
    super(message, options)
    this.name = new.target.name
  }

  /** e.g. `new BadRequestError(AUTH_MESSAGE.CODE_EXPIRED).withCode(AuthErrorCode.OTP_EXPIRED)` */
  withCode(code: string): this {
    this.code = code
    return this
  }
}

// Domain errors: the business layer throws these and never picks an HTTP status itself.

export class BadRequestError extends AppError {
  constructor(message: string, metadata?: Metadata) {
    super(message, HttpStatus.BAD_REQUEST, metadata)
  }
}

export class UnauthorizedError extends AppError {
  constructor(message: string, metadata?: Metadata) {
    super(message, HttpStatus.UNAUTHORIZED, metadata)
  }
}

export class ForbiddenError extends AppError {
  constructor(message: string, metadata?: Metadata) {
    super(message, HttpStatus.FORBIDDEN, metadata)
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, metadata?: Metadata) {
    super(ERRORS.notFound(resource), HttpStatus.NOT_FOUND, metadata)
  }
}

export class ConflictError extends AppError {
  constructor(message: string, metadata?: Metadata) {
    super(message, HttpStatus.CONFLICT, metadata)
  }
}

/** It existed once but is gone for good (e.g. a sync cursor past retention). */
export class GoneError extends AppError {
  constructor(message: string, metadata?: Metadata) {
    super(message, HttpStatus.GONE, metadata)
  }
}

/** Well-formed input that breaks a domain rule. */
export class BusinessRuleError extends AppError {
  constructor(message: string, metadata?: Metadata) {
    super(message, HttpStatus.UNPROCESSABLE_ENTITY, metadata)
  }
}

/** A rate limit was hit; `errorHandler` sends `retryAfterSeconds` as `Retry-After`. */
export class TooManyRequestsError extends AppError {
  constructor(
    message: string,
    public retryAfterSeconds: number,
    metadata?: Metadata
  ) {
    super(message, HttpStatus.TOO_MANY_REQUESTS, metadata)
  }
}
