import type { Request, Response } from 'express';
import { z } from 'zod';
import { PASS_TIERS } from '../config/passes.js';
import { Booking, PAYMENT_STATUSES } from '../models/Booking.js';
import { PassTier } from '../models/PassTier.js';

type Totals = { bookings: number; seats: number; amountInr: number };
const add = (into: Record<string, Totals>, key: string, r: Totals) => {
  const t = (into[key] ??= { bookings: 0, seats: 0, amountInr: 0 });
  t.bookings += r.bookings;
  t.seats += r.seats;
  t.amountInr += r.amountInr;
};

export async function getSummary(_req: Request, res: Response) {
  const [rows, tiers, checkedIn] = await Promise.all([
    Booking.aggregate<Totals & { _id: { tier: string; status: string } }>([
      {
        $group: {
          _id: { tier: '$passTier', status: '$paymentStatus' },
          bookings: { $sum: 1 },
          seats: { $sum: '$seats' },
          amountInr: { $sum: '$totalAmountInr' },
        },
      },
    ]),
    PassTier.find().sort({ priceInr: 1 }).lean(),
    Booking.countDocuments({ checkedIn: true }),
  ]);

  const byStatus: Record<string, Totals> = {};
  const byTier: Record<string, { name: string; priceInr: number; seatCap: number; byStatus: Record<string, Totals> }> =
    Object.fromEntries(tiers.map((t) => [t.tierId, { name: t.name, priceInr: t.priceInr, seatCap: t.seatCap, byStatus: {} }]));

  for (const r of rows) {
    add(byStatus, r._id.status, r);
    if (byTier[r._id.tier]) add(byTier[r._id.tier].byStatus, r._id.status, r);
  }

  res.json({
    totalBookings: rows.reduce((n, r) => n + r.bookings, 0),
    paidBookings: byStatus.paid?.bookings ?? 0,
    paidSeats: byStatus.paid?.seats ?? 0,
    pendingBookings: byStatus.pending?.bookings ?? 0,
    failedBookings: byStatus.failed?.bookings ?? 0,
    totalCollectedInr: byStatus.paid?.amountInr ?? 0,
    checkedIn,
    byStatus,
    byTier,
  });
}

const listQuery = z.object({
  tier: z.enum(PASS_TIERS).optional(),
  status: z.enum(PAYMENT_STATUSES).optional(),
  search: z.string().trim().max(50).optional(),
});

export async function listBookings(req: Request, res: Response) {
  const { tier, status, search } = listQuery.parse(req.query);
  const filter: Record<string, unknown> = {};
  if (tier) filter.passTier = tier;
  if (status) filter.paymentStatus = status;
  if (search) {
    const re = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ bookingCode: re }, { fullName: re }, { phone: re }, { razorpayPaymentId: re }];
  }
  // ponytail: no pagination; one workshop is a few hundred rows. Add skip/limit past a few thousand.
  const bookings = await Booking.find(filter).select('-razorpaySignature -__v').sort({ createdAt: -1 }).lean();
  res.json({ count: bookings.length, bookings });
}

export async function checkIn(req: Request, res: Response) {
  const { checkedIn } = z.object({ checkedIn: z.boolean().default(true) }).parse(req.body ?? {});
  const booking = await Booking.findOneAndUpdate(
    { bookingCode: String(req.params.bookingCode).toUpperCase() },
    { $set: { checkedIn } },
    { returnDocument: 'after' },
  )
    .select('-razorpaySignature -__v')
    .lean();
  if (!booking) return res.status(404).json({ error: 'Booking not found' });
  res.json({ booking });
}

const passUpdate = z
  .object({
    name: z.string().trim().min(1).max(60),
    priceInr: z.number().int().min(1),
    seatCap: z.number().int().min(0),
    perks: z.array(z.string().trim().min(1)).max(20),
    active: z.boolean(),
  })
  .partial()
  .strict();

export async function updatePass(req: Request, res: Response) {
  const tierId = z.enum(PASS_TIERS).parse(req.params.tierId);
  const update = passUpdate.parse(req.body);
  // Existing bookings keep their price snapshot; only new orders see the change.
  const tier = await PassTier.findOneAndUpdate({ tierId }, { $set: update }, { returnDocument: 'after', runValidators: true }).lean();
  if (!tier) return res.status(404).json({ error: 'Pass tier not found (run npm run seed)' });
  res.json({ pass: tier });
}
