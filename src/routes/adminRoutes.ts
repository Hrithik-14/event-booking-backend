import { Router } from 'express';
import {
  confirmCheckIn,
  getSummary,
  listAllPasses,
  listBookings,
  markPaid,
  undoCheckIn,
  updatePass,
  verifyCheckIn,
} from '../controllers/adminController.js';
import { adminAuth } from '../middleware/adminAuth.js';

// Mounted at /api/admin
const router = Router();
router.use(adminAuth);
router.get('/summary', getSummary);
router.get('/bookings', listBookings);
router.patch('/bookings/:bookingCode/mark-paid', markPaid);
router.get('/passes', listAllPasses);
router.patch('/passes/:tierId', updatePass);
router.get('/checkin/verify', verifyCheckIn);
router.post('/checkin/confirm', confirmCheckIn);
router.post('/checkin/undo', undoCheckIn);

export default router;
