import Razorpay from 'razorpay';
import { createHmac, timingSafeEqual } from 'node:crypto';

let client: Razorpay | undefined;
export const razorpay = () =>
  (client ??= new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID!, key_secret: process.env.RAZORPAY_KEY_SECRET! }));

// HMAC-SHA256 hex check used for both checkout signatures and webhooks.
export function verifySignature(payload: string | Buffer, signature: string | undefined, secret: string) {
  if (!signature) return false;
  const expected = createHmac('sha256', secret).update(payload).digest();
  const given = Buffer.from(signature, 'hex');
  return given.length === expected.length && timingSafeEqual(given, expected);
}
