import type { Request, Response, NextFunction } from 'express';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Reject browser state-changing requests from a different origin/site. */
export function sameOriginGuard(req: Request, res: Response, next: NextFunction) {
  if (!MUTATING_METHODS.has(req.method.toUpperCase())) return next();

  const fetchSite = req.get('sec-fetch-site')?.toLowerCase();
  if (fetchSite && fetchSite !== 'same-origin') {
    return res.status(403).json({ error: 'Cross-origin state changes are not allowed' });
  }

  const origin = req.get('origin');
  if (!origin) return next(); // Non-browser clients may omit Origin; SameSite cookies remain enabled.

  let requestOrigin: string;
  let expectedOrigin: string;
  try {
    requestOrigin = new URL(origin).origin;
    const configuredOrigin = process.env.APP_ORIGIN;
    expectedOrigin = configuredOrigin
      ? new URL(configuredOrigin).origin
      : `${req.protocol}://${req.get('host')}`;
  } catch {
    return res.status(403).json({ error: 'Invalid request origin' });
  }
  if (requestOrigin !== expectedOrigin) return res.status(403).json({ error: 'Cross-origin state changes are not allowed' });
  return next();
}
