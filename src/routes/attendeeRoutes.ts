import { Router } from 'express';
import { toReceipt } from '../controllers/bookingController.js';
import { attendeeAuth, endAttendeeSession } from '../middleware/attendeeAuth.js';
import { Booking } from '../models/Booking.js';

// Mounted at /api/attendee
const router = Router();

router.get('/me', attendeeAuth, async (req, res) => {
  const { email } = req.attendee!;
  const passes = await Booking.find({ email, paymentStatus: 'paid' }).sort({ paidAt: -1 });
  res.json({ email, passes: passes.map(toReceipt) });
});

router.post('/logout', (_req, res) => {
  endAttendeeSession(res);
  res.json({ ok: true });
});

export default router;
