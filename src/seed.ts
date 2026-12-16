import { connectDB, disconnectDB } from './config/db.js';
import { seedPassTiers } from './models/PassTier.js';

await connectDB();
const { upsertedCount } = await seedPassTiers();
console.log(`Inserted ${upsertedCount} pass tier(s); existing tiers left untouched.`);
await disconnectDB();
