export class HttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export class BadRequestError extends HttpError {
  constructor(message = "Bad request") {
    super(400, "BAD_REQUEST", message);
  }
}

export class UnauthorizedError extends HttpError {
  constructor(message = "Authentication required") {
    super(401, "UNAUTHORIZED", message);
  }
}

export class ForbiddenError extends HttpError {
  constructor(message = "Forbidden") {
    super(403, "FORBIDDEN", message);
  }
}

export class NotFoundError extends HttpError {
  constructor(message = "Not found") {
    super(404, "NOT_FOUND", message);
  }
}

export class ConflictError extends HttpError {
  constructor(message = "Conflict") {
    super(409, "CONFLICT", message);
  }
}

export class PayloadTooLargeError extends HttpError {
  constructor(message = "File exceeds the 4 MB maximum upload limit") {
    super(413, "PAYLOAD_TOO_LARGE", message);
  }
}

export class UnsupportedMediaTypeError extends HttpError {
  constructor(message = "Unsupported or disallowed file type") {
    super(415, "UNSUPPORTED_MEDIA_TYPE", message);
  }
}

export class UnprocessableEntityError extends HttpError {
  constructor(message = "Unprocessable entity") {
    super(422, "UNPROCESSABLE_ENTITY", message);
  }
}

export class TooManyRequestsError extends HttpError {
  constructor(message = "Too many attempts, try later") {
    super(429, "TOO_MANY_REQUESTS", message);
  }
}

