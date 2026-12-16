import mongoose from 'mongoose';
import { setTimeout as sleep } from 'node:timers/promises';

// Retries only the first connection; after that the driver reconnects on its own.
export async function connectDB(uri = process.env.MONGODB_URI, attempts = 5) {
  if (!uri) throw new Error('MONGODB_URI is not set');
  for (let i = 1; ; i++) {
    try {
      await mongoose.connect(uri);
      console.log('MongoDB connected');
      return;
    } catch (err) {
      if (i >= attempts) throw err;
      console.warn(`MongoDB connect failed (${i}/${attempts}): ${(err as Error).message}. Retrying in ${i * 2}s`);
      await sleep(i * 2000);
    }
  }
}

export const disconnectDB = () => mongoose.disconnect();
