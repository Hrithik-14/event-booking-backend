import { Schema, model } from 'mongoose';

export const OTP_TTL_MS = 10 * 60_000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_MS = 60_000;

// One live code per email: sending again replaces it. MongoDB's TTL monitor deletes it at expiresAt.
const emailOtpSchema = new Schema({
  email: { type: String, required: true, unique: true },
  otpHash: { type: String, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
  sentAt: { type: Date, required: true },
  attempts: { type: Number, default: 0 },
});

export const EmailOtp = model('EmailOtp', emailOtpSchema);
