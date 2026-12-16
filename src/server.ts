import express, { type ErrorRequestHandler } from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { connectDB, disconnectDB } from './config/db.js';
import { razorpayWebhook } from './controllers/webhookController.js';
import { seedPassTiers } from './models/PassTier.js';
import bookingRoutes from './routes/bookingRoutes.js';
import adminRoutes from './routes/adminRoutes.js';

const REQUIRED_ENV = ['MONGODB_URI', 'FRONTEND_URL', 'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET', 'ADMIN_API_KEY'];
const missing = REQUIRED_ENV.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing env vars: ${missing.join(', ')} (see .env.example)`);
  process.exit(1);
}

const app = express();
app.disable('x-powered-by');
app.use(cors({ origin: process.env.FRONTEND_URL!.split(',').map((s) => s.trim()) }));

// Must come before express.json(): the HMAC is computed over the exact raw bytes.
app.post('/api/webhooks/razorpay', express.raw({ type: 'application/json' }), razorpayWebhook);

app.use(express.json({ limit: '20kb' }));
app.use('/api', bookingRoutes);
app.use('/api/admin', adminRoutes);
app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Invalid request',
      issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
    return;
  }
  if (err instanceof mongoose.Error.ValidationError || err instanceof mongoose.Error.CastError) {
    res.status(400).json({ error: err.message });
    return;
  }
  if (err?.expose && err.status < 500) {
    res.status(err.status).json({ error: err.message }); // malformed JSON, body too large
    return;
  }
  console.error(err);
  // Razorpay SDK rejects with { statusCode, error: { description } } rather than an Error.
  const gateway = Boolean(err?.error?.description);
  res.status(gateway ? 502 : 500).json({ error: gateway ? 'Payment gateway error, please retry' : 'Something went wrong' });
};
app.use(errorHandler);

await connectDB();
await seedPassTiers(); // no-op once tiers exist
const port = Number(process.env.PORT) || 4000;
const server = app.listen(port, () => console.log(`Wabi-Sabi API listening on :${port}`));

const shutdown = (signal: string) => {
  console.log(`${signal} received, shutting down`);
  server.close(() => {
    disconnectDB().finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
