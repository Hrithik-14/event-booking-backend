import type { NextFunction, Request, Response } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (s: string) => createHash('sha256').update(s).digest();

// Fails closed: if ADMIN_API_KEY is unset, nobody gets in.
export function adminAuth(req: Request, res: Response, next: NextFunction) {
  const given = req.get('x-admin-key');
  const expected = process.env.ADMIN_API_KEY;
  if (!given || !expected || !timingSafeEqual(digest(given), digest(expected))) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  next();
}
