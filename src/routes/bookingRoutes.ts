import { Router } from 'express';
import { createOrder, getBooking, listPasses, verifyPayment } from '../controllers/bookingController.js';

// Mounted at /api
const router = Router();
router.get('/passes', listPasses);
router.post('/bookings/create-order', createOrder);
router.post('/bookings/verify-payment', verifyPayment);
router.get('/bookings/:bookingCode', getBooking);

export default router;
