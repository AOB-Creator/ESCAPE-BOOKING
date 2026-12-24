import { Tier } from './models';

/**
 * Keshbek: money on the guest's wallet, in so'm. The rate grows with each
 * completed stay (1% on the first, 2% on the second, 3% from the third) and is paid out
 * of our 10% fee. It lands on the wallet once the stay is over and can pay
 * part of the next booking.
 */
export const WELCOME_BONUS = 50_000;
/**
 * The wallet pays at most this share of a booking: the host always gets 90%
 * of the full price, so what the wallet covers comes out of our 10%.
 */
export const MAX_REDEEM_SHARE = 0.05;
export const REDEMPTION_ENABLED = true;

/**
 * Levels by completed stays. `min` is the number of stays needed.
 * Capped at 3%: with a 10% fee, payment costs, the wheel and bonuses, higher
 * rates would leave too little (see docs/strategy/biznes-model.md).
 */
export const TIERS: Tier[] = [
  { id: 'start', name: 'Start', min: 0, rate: 0.01 },
  { id: 'bronze', name: 'Bronza', min: 1, rate: 0.02 },
  { id: 'silver', name: 'Kumush', min: 2, rate: 0.03 },
];

export const pct = (rate: number) => `${Math.round(rate * 100)}%`;

/** Cashback for a payment, rounded to 100 so'm. */
export function cashbackFor(paid: number, stays: number): number {
  return Math.max(0, Math.round((paid * tierFor(stays).rate) / 100) * 100);
}

/** Wallet money usable on a booking of `total`. */
export function maxRedeemable(total: number, balance: number): number {
  const cap = Math.floor((total * MAX_REDEEM_SHARE) / 100) * 100;
  return Math.max(0, Math.min(balance, cap));
}

export function tierFor(stays: number): Tier {
  return [...TIERS].reverse().find((t) => stays >= t.min) ?? TIERS[0];
}

export interface TierProgress {
  tier: Tier;
  next: Tier | null;
  /** 0..1 */
  ratio: number;
  /** Stays left to the next level. */
  remaining: number;
}

export function tierProgress(stays: number): TierProgress {
  const tier = tierFor(stays);
  const next = TIERS[TIERS.indexOf(tier) + 1] ?? null;
  if (!next) return { tier, next, ratio: 1, remaining: 0 };
  const ratio = (stays - tier.min) / (next.min - tier.min);
  return { tier, next, ratio: Math.min(1, Math.max(0, ratio)), remaining: next.min - stays };
}

export interface PriceBreakdown {
  subtotal: number;
  /** Wallet money used (so'm). */
  pointsUsed: number;
  discount: number;
  paid: number;
  /** Cashback to earn (so'm). */
  pointsEarned: number;
}

export function priceBreakdown(subtotal: number, balance: number, useWallet: boolean, stays: number): PriceBreakdown {
  const pointsUsed = useWallet && REDEMPTION_ENABLED ? maxRedeemable(subtotal, balance) : 0;
  const paid = subtotal - pointsUsed;
  return { subtotal, pointsUsed, discount: pointsUsed, paid, pointsEarned: cashbackFor(paid, stays) };
}
