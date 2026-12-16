import { Schema, model, type InferSchemaType } from 'mongoose';
import { DEFAULT_PASSES, PASS_TIERS } from '../config/passes.js';

const passTierSchema = new Schema(
  {
    tierId: { type: String, enum: PASS_TIERS, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    priceInr: { type: Number, required: true, min: 1 },
    seatCap: { type: Number, required: true, min: 0 },
    perks: { type: [String], default: [] },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type PassTierDoc = InferSchemaType<typeof passTierSchema>;
export const PassTier = model('PassTier', passTierSchema);

// Inserts missing tiers only; never overwrites organizer edits.
export const seedPassTiers = () =>
  PassTier.bulkWrite(
    PASS_TIERS.map((tierId) => ({
      updateOne: { filter: { tierId }, update: { $setOnInsert: { tierId, ...DEFAULT_PASSES[tierId], active: true } }, upsert: true },
    })),
  );
