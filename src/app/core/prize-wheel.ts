/**
 * Prize wheel: one free spin for every paid booking, funded from our fee.
 * Shared by the server (which decides every result) and the in-browser demo.
 *
 * Money rules:
 * - each paid booking adds WHEEL_SHARE of our commission to the month's pool;
 * - a prize may cost at most SPIN_CAP_X times what its booking added, never
 *   more than is left in the pool, and never more than our own share;
 * - items (cola, meat…) are handed over by the host at check-in and paid back
 *   to the host with their payout; bonus money goes to the guest's wallet
 *   like cashback (after the stay).
 */
import { COMMISSION } from './pricing';

export const WHEEL_SHARE = 0.15;
export const SPIN_CAP_X = 3;
/** Items only for bookings of at least this much (smaller ones still get bonuses). */
export const ITEM_MIN_SUBTOTAL = 1_000_000;

export type PrizeKind = 'item' | 'points' | 'none';

export interface Prize {
  id: string;
  kind: PrizeKind;
  /** Full name: "1 blok kola (12 × 1 l)". */
  title: string;
  /** On the wheel. */
  short: string;
  emoji: string;
  /** What it costs us, so'm (items: what the host is paid back; points: the bonus). */
  cost: number;
  /** Relative chance. */
  weight: number;
  /** Items: how many may be won per month. */
  monthlyLimit?: number;
}

export const PRIZES: Prize[] = [
  { id: 'cola', kind: 'item', title: '1 blok kola (12 × 1 l)', short: 'Blok kola', emoji: '🥤', cost: 100_000, weight: 10, monthlyLimit: 60 },
  { id: 'meat', kind: 'item', title: '1 kg mol go‘shti', short: '1 kg go‘sht', emoji: '🥩', cost: 110_000, weight: 8, monthlyLimit: 50 },
  { id: 'mangal', kind: 'item', title: 'Mangal to‘plami (ko‘mir, ziravor, shampur)', short: 'Mangal to‘plami', emoji: '🔥', cost: 60_000, weight: 10, monthlyLimit: 80 },
  { id: 'p20', kind: 'points', title: '20 000 so‘m bonus', short: '20 000 bonus', emoji: '💰', cost: 20_000, weight: 10 },
  { id: 'p50', kind: 'points', title: '50 000 so‘m bonus', short: '50 000 bonus', emoji: '💰', cost: 50_000, weight: 20 },
  { id: 'p100', kind: 'points', title: '100 000 so‘m bonus', short: '100 000 bonus', emoji: '💎', cost: 100_000, weight: 5 },
  { id: 'none', kind: 'none', title: 'Bu safar omad kelmadi', short: 'Keyingi safar', emoji: '🙂', cost: 0, weight: 37 },
];

export const NO_PRIZE = PRIZES.find((p) => p.kind === 'none')!;

/** Order of the wheel's segments (the "no prize" one twice, so the wheel looks even). */
export const WHEEL: string[] = ['cola', 'p50', 'mangal', 'none', 'meat', 'p20', 'p100', 'none'];

export function prizeById(id: string): Prize {
  return PRIZES.find((p) => p.id === id) ?? NO_PRIZE;
}

/** What a booking adds to the month's pool. */
export function spinBudget(subtotal: number, rate = COMMISSION): number {
  return Math.round(subtotal * rate * WHEEL_SHARE);
}

export interface SpinLimits {
  /** Booking's full price. */
  subtotal: number;
  /** Our fee rate on the booking (founder hosts pay less, so the cap is lower). */
  commission?: number;
  /** Our share of this payment (after the host's part). */
  platformShare: number;
  /** Money left in this month's pool, this booking's share included. */
  poolLeft: number;
  /** Items won this month, by prize id. */
  wonThisMonth: Record<string, number>;
}

/** The most a prize may cost for this booking. */
export function spinCap(l: SpinLimits): number {
  return Math.max(0, Math.min(spinBudget(l.subtotal, l.commission) * SPIN_CAP_X, l.poolLeft, l.platformShare));
}

export function affordable(p: Prize, l: SpinLimits): boolean {
  if (p.kind === 'none') return true;
  if (p.cost > spinCap(l)) return false;
  if (p.kind === 'item') {
    if (l.subtotal < ITEM_MIN_SUBTOTAL) return false;
    if (p.monthlyLimit !== undefined && (l.wonThisMonth[p.id] ?? 0) >= p.monthlyLimit) return false;
  }
  return true;
}

/**
 * Draws a prize. `rand` is uniform in [0, 1). The odds are the published
 * ones; when the drawn prize does not fit the limits the result is "no
 * prize", so a limit never makes another prize more likely.
 */
export function drawPrize(rand: number, l: SpinLimits): Prize {
  const total = PRIZES.reduce((s, p) => s + p.weight, 0);
  let x = rand * total;
  for (const p of PRIZES) {
    x -= p.weight;
    if (x < 0) return affordable(p, l) ? p : NO_PRIZE;
  }
  return NO_PRIZE;
}

/** Chance of each prize in percent, for the rules page. */
export function prizeOdds(): { prize: Prize; pct: number }[] {
  const total = PRIZES.reduce((s, p) => s + p.weight, 0);
  return PRIZES.map((prize) => ({ prize, pct: Math.round((prize.weight / total) * 1000) / 10 }));
}

/** Average cost of one spin at the published odds (for the admin and the rules). */
export function expectedSpinCost(): number {
  const total = PRIZES.reduce((s, p) => s + p.weight, 0);
  return Math.round(PRIZES.reduce((s, p) => s + p.cost * p.weight, 0) / total);
}

/** A segment of the wheel showing this prize (random among equals, so the wheel does not always stop in one place). */
export function segmentFor(prizeId: string, rand = Math.random()): number {
  const idx = WHEEL.flatMap((id, i) => (id === prizeId ? [i] : []));
  return idx.length ? idx[Math.floor(rand * idx.length)] : WHEEL.indexOf('none');
}
