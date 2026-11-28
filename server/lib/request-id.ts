import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';

export const REQUEST_ID_HEADER = 'X-Request-ID';
export const REQUEST_ID_MAX_LENGTH = 64;
export const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      requestId?: string;
    }
  }
}

/**
 * Validates a caller-supplied X-Request-ID header value.
 * Rejects duplicate headers (string[]), empty values, oversized values (>64 chars),
 * CRLF/control characters, and any characters outside [A-Za-z0-9._-].
 */
export function resolveRequestId(rawHeader: string | string[] | undefined): string {
  if (typeof rawHeader === 'string' && REQUEST_ID_PATTERN.test(rawHeader)) {
    return rawHeader;
  }
  return crypto.randomUUID();
}

/**
 * Express middleware that assigns a validated or cryptographically generated
 * request correlation ID to `req.requestId` and propagates it via `X-Request-ID`.
 * Must never be used for authentication, authorization, or tenant selection.
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const requestId = resolveRequestId(req.headers['x-request-id']);
  req.requestId = requestId;
  res.setHeader(REQUEST_ID_HEADER, requestId);
  next();
}
