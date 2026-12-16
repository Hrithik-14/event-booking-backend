import type { Request, Response } from 'express';
import { z } from 'zod';
import { EVENT, PASS_TIERS } from '../config/passes.js';
import { razorpay, verifySignature } from '../config/razorpay.js';
import { PassTier } from '../models/PassTier.js';
import {
  Booking,
  FOCUS_AREAS,
  PAYMENT_MODES,
  markBookingPaid,
  seatsTakenByTier,
  type BookingDoc,
} from '../models/Booking.js';

// "+91 98765 43210", "098765 43210", "919876543210" -> "+919876543210"
export const indianMobile = z
  .string()
  .transform((s) => '+91' + s.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, ''))
  .pipe(z.string().regex(/^\+91[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'));

export const createOrderSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone: indianMobile,
  passTier: z.enum(PASS_TIERS),
  seats: z.coerce.number().int().min(1).max(5).default(1),
  focusArea: z.enum(FOCUS_AREAS).default('General'),
  paymentMode: z.enum(PAYMENT_MODES).default('razorpay'),
});

const verifyPaymentSchema = z.object({
  bookingCode: z.string().trim().toUpperCase().min(1),
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().min(1),
});

export function toReceipt(b: BookingDoc) {
  return {
    bookingCode: b.bookingCode,
    fullName: b.fullName,
    passTier: b.passTier,
    passName: b.passName,
    seats: b.seats,
    unitPriceInr: b.unitPriceInr,
    totalAmountInr: b.totalAmountInr,
    focusArea: b.focusArea,
    paymentMode: b.paymentMode,
    paymentStatus: b.paymentStatus,
    paymentMethod: b.paymentMethod ?? null,
    razorpayPaymentId: b.razorpayPaymentId ?? null,
    paidAt: b.paidAt ?? null,
    event: EVENT,
  };
}

// Types for the Next.js frontend.
export type CreateOrderInput = z.input<typeof createOrderSchema>;
export type BookingReceipt = ReturnType<typeof toReceipt>;

export async function listPasses(_req: Request, res: Response) {
  const [tiers, taken] = await Promise.all([
    PassTier.find({ active: true }).sort({ priceInr: 1 }).lean(),
    seatsTakenByTier(),
  ]);
  res.json({
    passes: tiers.map((t) => ({
      tierId: t.tierId,
      name: t.name,
      priceInr: t.priceInr,
      perks: t.perks,
      seatCap: t.seatCap,
      seatsRemaining: Math.max(0, t.seatCap - (taken[t.tierId] ?? 0)),
    })),
  });
}

export async function createOrder(req: Request, res: Response) {
  const input = createOrderSchema.parse(req.body);

  // Price comes only from the database, never from the request.
  const tier = await PassTier.findOne({ tierId: input.passTier, active: true });
  if (!tier) return res.status(404).json({ error: 'This pass is not available' });

  // ponytail: check-then-insert can oversell the last seat under simultaneous checkouts; fine at workshop scale, use a transaction if it sells out in seconds.
  const remaining = tier.seatCap - ((await seatsTakenByTier())[tier.tierId] ?? 0);
  if (input.seats > remaining) {
    return res.status(409).json({ error: `Only ${Math.max(0, remaining)} seat(s) left for ${tier.name}` });
  }

  const booking = new Booking({
    ...input,
    passName: tier.name,
    unitPriceInr: tier.priceInr,
    totalAmountInr: tier.priceInr * input.seats,
  });

  if (input.paymentMode === 'pay_at_venue') {
    await booking.save();
    const text = [
      `Hi! I've reserved a seat for the ${EVENT.name} (${EVENT.date}, ${EVENT.venue}).`,
      `Booking: ${booking.bookingCode}`,
      `Name: ${booking.fullName}`,
      `Pass: ${booking.passName} x ${booking.seats}`,
      `Amount: ₹${booking.totalAmountInr}`,
    ].join('\n');
    const number = (process.env.ORGANIZER_WHATSAPP ?? '').replace(/\D/g, '');
    return res.status(201).json({
      bookingCode: booking.bookingCode,
      booking: toReceipt(booking),
      whatsappConfirmUrl: `https://wa.me/${number}?text=${encodeURIComponent(text)}`,
    });
  }

  await booking.validate(); // fail before creating a Razorpay order for a bad booking
  const amount = booking.totalAmountInr * 100;
  const order = await razorpay().orders.create({
    amount,
    currency: 'INR',
    receipt: booking.bookingCode,
    notes: { bookingCode: booking.bookingCode, passTier: booking.passTier, phone: booking.phone, fullName: booking.fullName },
  });
  booking.razorpayOrderId = order.id;
  await booking.save();

  res.status(201).json({
    bookingCode: booking.bookingCode,
    orderId: order.id,
    amount,
    currency: 'INR',
    keyId: process.env.RAZORPAY_KEY_ID,
    booking: toReceipt(booking),
  });
}

export async function verifyPayment(req: Request, res: Response) {
  const { bookingCode, razorpayOrderId, razorpayPaymentId, razorpaySignature } = verifyPaymentSchema.parse(req.body);

  const booking = await Booking.findOne({ bookingCode, razorpayOrderId });
  if (!booking) return res.status(404).json({ error: 'Booking not found for this order' });

  if (!verifySignature(`${razorpayOrderId}|${razorpayPaymentId}`, razorpaySignature, process.env.RAZORPAY_KEY_SECRET!)) {
    return res.status(400).json({ error: 'Invalid payment signature' });
  }
  if (booking.paymentStatus === 'paid') return res.json({ receipt: toReceipt(booking) }); // webhook got there first

  const payment = await razorpay().payments.fetch(razorpayPaymentId);
  const amountPaise = Number(payment.amount);
  if (
    payment.order_id !== razorpayOrderId ||
    payment.currency !== 'INR' ||
    amountPaise !== booking.totalAmountInr * 100 ||
    !['captured', 'authorized'].includes(payment.status)
  ) {
    return res.status(400).json({ error: 'Payment does not match this booking', paymentStatus: payment.status });
  }

  const paid =
    (await markBookingPaid(razorpayOrderId, amountPaise, {
      razorpayPaymentId,
      razorpaySignature,
      paymentMethod: payment.method,
    })) ?? (await Booking.findById(booking._id)); // already marked paid by a concurrent webhook

  res.json({ receipt: toReceipt(paid!) });
}

export async function getBooking(req: Request, res: Response) {
  const booking = await Booking.findOne({ bookingCode: String(req.params.bookingCode).toUpperCase() });
  if (!booking) return res.status(404).json({ error: 'Booking not found' });
  res.json({ receipt: toReceipt(booking) });
}
