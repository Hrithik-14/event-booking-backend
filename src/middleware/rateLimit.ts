import type { NextFunction, Request, Response } from 'express';

/** Fixed-window limiter: at most `max` requests per `windowMs` for each key (the client IP by default). */
// ponytail: in-memory and per-process; move the counters to Mongo or Redis once the API runs on more than one instance.
export function rateLimit(max: number, windowMs: number, keyOf: (req: Request) => string = (req) => req.ip ?? '') {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (hits.size > 10_000) for (const [k, h] of hits) if (h.resetAt <= now) hits.delete(k);
    const key = keyOf(req);
    let h = hits.get(key);
    if (!h || h.resetAt <= now) hits.set(key, (h = { count: 0, resetAt: now + windowMs }));
    if (++h.count <= max) return next();
    const retryAfter = Math.ceil((h.resetAt - now) / 1000);
    res.set('Retry-After', String(retryAfter));
    res.status(429).json({ error: `Too many attempts. Try again in ${Math.ceil(retryAfter / 60)} min.`, retryAfter });
  };
}
