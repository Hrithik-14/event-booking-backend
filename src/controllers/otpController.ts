import type { Request, Response } from 'express';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { sendOtpEmail } from '../config/email.js';
import { EmailOtp, OTP_MAX_ATTEMPTS, OTP_RESEND_MS, OTP_TTL_MS } from '../models/EmailOtp.js';

const EMAIL_VERIFY_AUDIENCE = 'email-verify';

export const emailField = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address'));
const otpField = z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code');

// Keyed with the server secret, so a leaked database row can't be brute-forced offline.
const hashOtp = (email: string, otp: string) =>
  createHmac('sha256', process.env.JWT_SECRET!).update(`${email}:${otp}`).digest();

/** The email a POST /verify-otp token vouches for, or null if it is missing, forged or expired. */
export function verifiedEmail(token: unknown): string | null {
  if (typeof token !== 'string' || !token) return null;
  try {
    const claims = jwt.verify(token, process.env.JWT_SECRET!, { audience: EMAIL_VERIFY_AUDIENCE, algorithms: ['HS256'] });
    return typeof claims === 'object' && typeof claims.email === 'string' ? claims.email : null;
  } catch {
    return null;
  }
}

export async function sendOtp(req: Request, res: Response) {
  const { email } = z.object({ email: emailField }).parse(req.body);

  const existing = await EmailOtp.findOne({ email }).lean();
  const waitMs = existing ? existing.sentAt.getTime() + OTP_RESEND_MS - Date.now() : 0;
  if (waitMs > 0) {
    const retryAfter = Math.ceil(waitMs / 1000);
    return res.status(429).json({ error: `Please wait ${retryAfter}s before requesting another code`, retryAfter });
  }

  const otp = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const now = Date.now();
  await EmailOtp.updateOne(
    { email },
    { $set: { otpHash: hashOtp(email, otp).toString('hex'), expiresAt: new Date(now + OTP_TTL_MS), sentAt: new Date(now), attempts: 0 } },
    { upsert: true },
  );
  if (process.env.NODE_ENV === 'development') console.log(`[dev] OTP for ${email}: ${otp}`);

  try {
    await sendOtpEmail(email, otp);
  } catch (err) {
    console.error(err);
    await EmailOtp.deleteOne({ email }); // no cooldown for a code that never arrived
    return res.status(502).json({ error: "Couldn't send the code. Check the email address and try again." });
  }
  res.json({ ok: true, resendAfter: OTP_RESEND_MS / 1000 });
}

export async function verifyOtp(req: Request, res: Response) {
  const { email, otp } = z.object({ email: emailField, otp: otpField }).parse(req.body);

  // The attempt is counted in the same atomic step as the lookup, so parallel guesses can't exceed the limit.
  const doc = await EmailOtp.findOneAndUpdate(
    { email, expiresAt: { $gt: new Date() }, attempts: { $lt: OTP_MAX_ATTEMPTS } },
    { $inc: { attempts: 1 } },
    { returnDocument: 'after' },
  );
  if (!doc) {
    // Expired: gone now, not at the TTL monitor's next pass. A code used up by 5 wrong tries is just as dead,
    // but its row stays until it expires so the 60s resend cooldown keeps throttling guess-resend loops.
    await EmailOtp.deleteOne({ email, expiresAt: { $lte: new Date() } });
    return res.status(400).json({ error: 'This code has expired or been tried too many times. Request a new one.', expired: true });
  }

  if (!timingSafeEqual(hashOtp(email, otp), Buffer.from(doc.otpHash, 'hex'))) {
    const attemptsLeft = OTP_MAX_ATTEMPTS - doc.attempts;
    return res.status(400).json({
      error: attemptsLeft ? `Incorrect code. ${attemptsLeft} ${attemptsLeft === 1 ? 'try' : 'tries'} left.` : 'Incorrect code. Request a new one.',
      attemptsLeft,
      expired: attemptsLeft === 0,
    });
  }

  await EmailOtp.deleteOne({ _id: doc._id }); // used: the same code can't be replayed
  const emailVerificationToken = jwt.sign({ email }, process.env.JWT_SECRET!, { audience: EMAIL_VERIFY_AUDIENCE, expiresIn: '30m' });
  res.json({ emailVerified: true, emailVerificationToken });
}
