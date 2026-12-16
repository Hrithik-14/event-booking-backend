import { Schema, model, type InferSchemaType } from 'mongoose';
import { randomBytes } from 'node:crypto';
import { PASS_TIERS } from '../config/passes.js';

export const FOCUS_AREAS = ['Relationships', 'Career & Life', 'Inner Peace', 'General'] as const;
export const PAYMENT_MODES = ['razorpay', 'pay_at_venue'] as const;
export const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'refunded'] as const;

// Random, not sequential, so the public lookup endpoint can't be enumerated. No 0/O/1/I.
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newBookingCode = () => 'WS-DEC24-' + [...randomBytes(6)].map((b) => CODE_CHARS[b % 32]).join('');

const bookingSchema = new Schema(
  {
    bookingCode: { type: String, required: true, unique: true, default: newBookingCode },
    fullName: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, required: true, match: /^\+91[6-9]\d{9}$/ },
    focusArea: { type: String, enum: FOCUS_AREAS, default: 'General' },
    passTier: { type: String, enum: PASS_TIERS, required: true },
    passName: { type: String, required: true },
    unitPriceInr: { type: Number, required: true, min: 0 },
    seats: { type: Number, default: 1, min: 1, max: 5 },
    totalAmountInr: { type: Number, required: true, min: 0 },
    paymentMode: { type: String, enum: PAYMENT_MODES, default: 'razorpay' },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: 'pending', index: true },
    razorpayOrderId: { type: String, unique: true, sparse: true },
    razorpayPaymentId: { type: String, index: true, sparse: true },
    razorpaySignature: String,
    paymentMethod: String,
    paidAt: Date,
    checkedIn: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export type BookingDoc = InferSchemaType<typeof bookingSchema>;
export const Booking = model('Booking', bookingSchema);

// Shared by /verify-payment and the webhook. The amount sits in the filter, so a mismatched
// payment can never flip a booking to paid; the status filter keeps the first paidAt.
export const markBookingPaid = (
  razorpayOrderId: string,
  amountPaise: number,
  fields: { razorpayPaymentId: string; paymentMethod?: string; razorpaySignature?: string },
) =>
  Booking.findOneAndUpdate(
    { razorpayOrderId, totalAmountInr: amountPaise / 100, paymentStatus: { $in: ['pending', 'failed'] } },
    { $set: { ...fields, paymentStatus: 'paid', paidAt: new Date() } },
    { returnDocument: 'after' },
  );

const CHECKOUT_HOLD_MINUTES = 15;

// Seats count as taken when paid, reserved to pay at the venue, or mid-checkout (recent pending).
export async function seatsTakenByTier(): Promise<Record<string, number>> {
  const rows = await Booking.aggregate<{ _id: string; seats: number }>([
    {
      $match: {
        $or: [
          { paymentStatus: 'paid' },
          { paymentStatus: 'pending', paymentMode: 'pay_at_venue' },
          { paymentStatus: 'pending', createdAt: { $gt: new Date(Date.now() - CHECKOUT_HOLD_MINUTES * 60_000) } },
        ],
      },
    },
    { $group: { _id: '$passTier', seats: { $sum: '$seats' } } },
  ]);
  return Object.fromEntries(rows.map((r) => [r._id, r.seats]));
}
