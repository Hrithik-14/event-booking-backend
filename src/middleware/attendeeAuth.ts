import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { sessionCookie, tokenFrom } from './adminAuth.js';

// The buyer's /my-pass session. Set by /verify-payment once a payment checks out; it opens every paid
// pass for that email, which was proven by OTP before the order could be created.
export const ATTENDEE_COOKIE = 'ws_user_token';
const ATTENDEE_AUDIENCE = 'attendee';
const SESSION_DAYS = 30;

export type AttendeeClaims = { email: string; bookingCode: string };

declare global {
  namespace Express {
    interface Request {
      attendee?: AttendeeClaims;
    }
  }
}

export function startAttendeeSession(res: Response, email: string, bookingCode: string) {
  const token = jwt.sign({ email, bookingCode }, process.env.JWT_SECRET!, { audience: ATTENDEE_AUDIENCE, expiresIn: `${SESSION_DAYS}d` });
  res.cookie(ATTENDEE_COOKIE, token, { ...sessionCookie, maxAge: SESSION_DAYS * 86_400_000 });
}

export const endAttendeeSession = (res: Response) => res.clearCookie(ATTENDEE_COOKIE, sessionCookie);

/** The buyer's session on this request, or null. The audience keeps admin and email-verify tokens out. */
export function attendeeFrom(req: Request): AttendeeClaims | null {
  const token = tokenFrom(req, ATTENDEE_COOKIE);
  const secret = process.env.JWT_SECRET;
  if (!token || !secret) return null;
  try {
    const c = jwt.verify(token, secret, { audience: ATTENDEE_AUDIENCE, algorithms: ['HS256'] });
    return typeof c === 'object' && typeof c.email === 'string' ? { email: c.email, bookingCode: String(c.bookingCode) } : null;
  } catch {
    return null;
  }
}

// Fails closed like adminAuth.
export function attendeeAuth(req: Request, res: Response, next: NextFunction) {
  const attendee = attendeeFrom(req);
  if (!attendee) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  req.attendee = attendee;
  next();
}
