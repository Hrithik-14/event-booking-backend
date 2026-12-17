// npm run seed:admin: creates the organizer from ADMIN_EMAIL / ADMIN_PASSWORD in .env.
// Re-running resets that account's password. For door staff, override on the command line, e.g.
//   ADMIN_EMAIL=door@x.in ADMIN_PASSWORD=... ADMIN_NAME="Door 1" ADMIN_ROLE=staff npm run seed:admin
import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from './config/db.js';
import { ADMIN_ROLES, AdminUser, type AdminRole } from './models/AdminUser.js';

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD ?? '';
const name = process.env.ADMIN_NAME?.trim() || 'Organizer';
const role = (process.env.ADMIN_ROLE ?? 'organizer') as AdminRole;

if (!email || !email.includes('@')) throw new Error('Set ADMIN_EMAIL in .env');
if (password.length < 10) throw new Error('Set ADMIN_PASSWORD in .env (at least 10 characters)');
if (!ADMIN_ROLES.includes(role)) throw new Error(`ADMIN_ROLE must be one of: ${ADMIN_ROLES.join(', ')}`);

await connectDB();
const { upsertedCount } = await AdminUser.updateOne(
  { email },
  { $set: { passwordHash: await bcrypt.hash(password, 12), name, role } },
  { upsert: true },
);
console.log(`${upsertedCount ? 'Created' : 'Updated'} ${role} ${email}`);
await disconnectDB();
