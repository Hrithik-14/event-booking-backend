import type { CookieOptions, NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { AdminRole } from '../models/AdminUser.js';

export const ADMIN_COOKIE = 'ws_admin_token';
// Audience keeps admin tokens and email-verification tokens (same secret) from standing in for each other.
export const ADMIN_AUDIENCE = 'admin';

export type AdminClaims = { sub: string; email: string; name: string; role: AdminRole };

declare global {
  namespace Express {
    interface Request {
      admin?: AdminClaims;
    }
  }
}

// Admin and attendee sessions: HTTP-only, and SameSite=Lax so other sites can't drive POSTs with them.
export const sessionCookie: CookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV !== 'development', // browsers still accept Secure on http://localhost
  sameSite: 'lax',
  path: '/',
};

/** A session JWT from `Authorization: Bearer` (the Next.js proxies) or the named cookie. */
export const tokenFrom = (req: Request, cookie: string) =>
  req.get('authorization')?.match(/^Bearer (.+)$/)?.[1] ??
  req.get('cookie')?.match(new RegExp(`(?:^|;\\s*)${cookie}=([^;]+)`))?.[1];

/** The organizer/staff session on this request; null for no token, a bad signature, expiry, wrong audience or no JWT_SECRET. */
export function adminFrom(req: Request): AdminClaims | null {
  const token = tokenFrom(req, ADMIN_COOKIE);
  const secret = process.env.JWT_SECRET;
  if (!token || !secret) return null;
  try {
    return jwt.verify(token, secret, { audience: ADMIN_AUDIENCE, algorithms: ['HS256'] }) as AdminClaims;
  } catch {
    return null;
  }
}

// Fails closed: anything adminFrom rejects is a 401.
export function adminAuth(req: Request, res: Response, next: NextFunction) {
  const admin = adminFrom(req);
  if (!admin) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  req.admin = admin;
  next();
}
