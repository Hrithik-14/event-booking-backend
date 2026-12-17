import { Schema, model } from 'mongoose';

export const ADMIN_ROLES = ['organizer', 'staff'] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

const adminUserSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    role: { type: String, enum: ADMIN_ROLES, default: 'staff' },
  },
  { timestamps: true },
);

export const AdminUser = model('AdminUser', adminUserSchema);
