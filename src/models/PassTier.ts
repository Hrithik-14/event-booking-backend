import { Schema, model, type InferSchemaType } from 'mongoose';
import { DEFAULT_PASSES, PASS_TIERS, upgradePerks, type PassTierId } from '../config/passes.js';

const perkSchema = new Schema(
  {
    icon: { type: String, default: '' }, // a key of the apps' lib/perkIcons.ts; '' = text only, no icon
    text: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const passTierSchema = new Schema(
  {
    tierId: { type: String, enum: PASS_TIERS, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    tagline: { type: String, trim: true, default: '' },
    priceInr: { type: Number, required: true, min: 1 },
    seatCap: { type: Number, required: true, min: 0 },
    perks: { type: [perkSchema], default: [] },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type PassTierDoc = InferSchemaType<typeof passTierSchema>;
export const PassTier = model('PassTier', passTierSchema);

// Inserts missing tiers only; never overwrites organizer edits.
export async function seedPassTiers() {
  const result = await PassTier.bulkWrite(
    PASS_TIERS.map((tierId) => ({
      updateOne: { filter: { tierId }, update: { $setOnInsert: { tierId, ...DEFAULT_PASSES[tierId], active: true } }, upsert: true },
    })),
  );
  // Tiers saved before perks had icons: raw driver calls, since the schema can't load string perks.
  const old = await PassTier.collection
    .find({ tierId: { $in: [...PASS_TIERS] }, $or: [{ perks: { $type: 'string' } }, { tagline: { $exists: false } }] })
    .toArray();
  for (const t of old) {
    const tierId = t.tierId as PassTierId;
    await PassTier.collection.updateOne(
      { _id: t._id },
      { $set: { perks: upgradePerks(tierId, t.perks ?? []), tagline: t.tagline ?? DEFAULT_PASSES[tierId].tagline } },
    );
  }
  return result;
}
