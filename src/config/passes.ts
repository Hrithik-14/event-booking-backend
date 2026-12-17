export const EVENT = {
  name: 'Wabi-Sabi One-Day Experiential Learning Workshop',
  date: 'Dec 24',
  venue: 'Sirus Art Cafe',
  facilitator: 'M Noushad',
} as const;

export const PASS_TIERS = ['normal', 'standard', 'premium'] as const;
export type PassTierId = (typeof PASS_TIERS)[number];

/** `icon` is a Lucide icon key the admin picker and the public site both know (see their lib/perkIcons.ts). */
export type Perk = { icon: string; text: string };

// Copied into the PassTier collection on first run. After that, everything here lives in MongoDB and is
// edited on the admin Pass Tiers page (PATCH /api/admin/passes/:tierId). Seat caps are placeholders.
export const DEFAULT_PASSES: Record<PassTierId, { name: string; tagline: string; priceInr: number; seatCap: number; perks: Perk[] }> = {
  normal: {
    name: 'Normal Pass',
    tagline: 'Full-Day Workshop Access',
    priceInr: 999,
    seatCap: 40,
    perks: [
      { icon: 'clock', text: 'Full-day workshop access' },
      { icon: 'armchair', text: 'Standard seating' },
      { icon: 'users', text: 'All theater activities' },
      { icon: 'award', text: 'Digital certificate' },
      { icon: 'coffee', text: 'General tea break' },
    ],
  },
  standard: {
    name: 'Standard Pass',
    tagline: 'Enhanced Experiential Pass',
    priceInr: 1499,
    seatCap: 30,
    perks: [
      { icon: 'sofa', text: 'Front-row seating' },
      { icon: 'coffee', text: 'Artisan tea & traditional lunch' },
      { icon: 'book-open', text: 'Workshop workbook & journal' },
      { icon: 'briefcase', text: 'Experiential learning kit' },
      { icon: 'award', text: 'Full-day access & certificate' },
    ],
  },
  premium: {
    name: 'Premium Pass',
    tagline: 'VIP Experience',
    priceInr: 2499,
    seatCap: 15,
    perks: [
      { icon: 'users', text: 'VIP seating & intimate circle' },
      { icon: 'messages-square', text: '1-on-1 reflection circle with M Noushad' },
      { icon: 'gift', text: 'Signed Kintsugi keepsake gift' },
      { icon: 'utensils', text: 'Premium full meals & refreshments' },
      { icon: 'door-open', text: 'Priority entry & resource pack' },
    ],
  },
};

// ponytail: one-time upgrade from the old string[] perks; delete with its call in seedPassTiers once every
// database has started on this version.
const OLD_PLACEHOLDER_PERKS: Record<PassTierId, string[]> = {
  normal: ['Full-day workshop access', 'Workshop materials', 'Tea & snacks'],
  standard: ['Everything in Normal', 'Lunch at Sirus Art Cafe', 'Participation certificate'],
  premium: ['Everything in Standard', 'Front-row seating', 'Post-workshop Q&A with M Noushad'],
};

/**
 * Old string perks become { icon: 'check', text }. Perks still equal to the old seed placeholders were never
 * edited, so they become the perks the public site showed (hardcoded there until now).
 */
export function upgradePerks(tierId: PassTierId, perks: unknown[]): Perk[] {
  if (JSON.stringify(perks) === JSON.stringify(OLD_PLACEHOLDER_PERKS[tierId])) return DEFAULT_PASSES[tierId].perks;
  return perks.map((p) => (typeof p === 'string' ? { icon: 'check', text: p } : (p as Perk)));
}
