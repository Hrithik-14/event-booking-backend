import { Router } from 'express';
import { checkIn, getSummary, listBookings, updatePass } from '../controllers/adminController.js';
import { adminAuth } from '../middleware/adminAuth.js';

// Mounted at /api/admin
const router = Router();
router.use(adminAuth);
router.get('/summary', getSummary);
router.get('/bookings', listBookings);
router.patch('/bookings/:bookingCode/checkin', checkIn);
router.patch('/passes/:tierId', updatePass);

export default router;
