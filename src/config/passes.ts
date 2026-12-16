export const EVENT = {
  name: 'Wabi-Sabi One-Day Experiential Learning Workshop',
  date: 'Dec 24',
  venue: 'Sirus Art Cafe',
  facilitator: 'M Noushad',
} as const;

export const PASS_TIERS = ['normal', 'standard', 'premium'] as const;
export type PassTierId = (typeof PASS_TIERS)[number];

// Server-side source of truth, copied into the PassTier collection on first run.
// After that, prices/caps live in MongoDB and are edited via PATCH /api/admin/passes/:tierId.
// Perks and seat caps below are placeholders: set the real ones before seeding.
export const DEFAULT_PASSES: Record<PassTierId, { name: string; priceInr: number; seatCap: number; perks: string[] }> = {
  normal: {
    name: 'Normal Pass',
    priceInr: 999,
    seatCap: 40,
    perks: ['Full-day workshop access', 'Workshop materials', 'Tea & snacks'],
  },
  standard: {
    name: 'Standard Pass',
    priceInr: 1499,
    seatCap: 30,
    perks: ['Everything in Normal', 'Lunch at Sirus Art Cafe', 'Participation certificate'],
  },
  premium: {
    name: 'Premium Pass',
    priceInr: 2499,
    seatCap: 15,
    perks: ['Everything in Standard', 'Front-row seating', 'Post-workshop Q&A with M Noushad'],
  },
};
