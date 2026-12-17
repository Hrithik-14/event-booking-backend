import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { ADMIN_AUDIENCE, ADMIN_COOKIE, adminAuth, sessionCookie as cookieOptions, type AdminClaims } from '../middleware/adminAuth.js';
import { AdminUser } from '../models/AdminUser.js';
import { rateLimit } from '../middleware/rateLimit.js';

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().max(254),
  password: z.string().min(1).max(200),
});

// Compared against when the email is unknown, so a miss costs the same time as a wrong password.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

// Mounted at /api/admin/auth
const router = Router();

// Keyed by the account, not the IP: logins arrive through the admin app's server-side proxy, so every
// staff member shares one IP here. ponytail: someone who knows an admin email can keep that account
// throttled; add IP forwarding from the proxy if that ever happens.
const loginLimit = rateLimit(10, 15 * 60_000, (req) => String(req.body?.email ?? '').trim().toLowerCase());

router.post('/login', loginLimit, async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const user = await AdminUser.findOne({ email });
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) return res.status(401).json({ error: 'Email or password is incorrect' });

  const claims: AdminClaims = { sub: user.id, email: user.email, name: user.name, role: user.role };
  const token = jwt.sign(claims, process.env.JWT_SECRET!, { audience: ADMIN_AUDIENCE, expiresIn: '24h' });
  res.cookie(ADMIN_COOKIE, token, { ...cookieOptions, maxAge: 24 * 3600_000 });
  res.json({ user: { email: user.email, name: user.name, role: user.role } });
});

router.post('/logout', (_req, res) => {
  res.clearCookie(ADMIN_COOKIE, cookieOptions);
  res.json({ ok: true });
});

router.get('/me', adminAuth, (req, res) => {
  const { email, name, role } = req.admin!;
  res.json({ user: { email, name, role } });
});

export default router;
