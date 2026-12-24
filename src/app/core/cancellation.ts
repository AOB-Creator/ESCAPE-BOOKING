/**
 * Cancellation policy, shared by the app and the server. No Angular imports.
 *
 * Guest cancels:   7+ days before check-in → 100% back,
 *                  3–6 days               →  50% back,
 *                  under 3 days           →  nothing back.
 * Host cancels:    always 100% back to the guest.
 * What is kept is divided like a stay: 90% host, 10% Escape.
 */
import { COMMISSION, hostPayout, rateOf } from './pricing';
import { addDays, nightsBetween, todayIso } from './util/format';

export const POLICY_VERSION = '2026-12-23';

export interface CancelTier {
  /** At least this many days before check-in. */
  daysBefore: number;
  /** Share of the payment returned. */
  refundShare: number;
}

/** Ordered from the most generous; the first tier the guest qualifies for applies. */
export const CANCEL_TIERS: CancelTier[] = [
  { daysBefore: 7, refundShare: 1 },
  { daysBefore: 3, refundShare: 0.5 },
  { daysBefore: 0, refundShare: 0 },
];

export interface CancelQuote {
  refundShare: number;
  refund: number;
  /** Paid amount that is not returned. */
  retained: number;
  hostShare: number;
  platformShare: number;
}

/**
 * `subtotal` (full stay price): the host's share is 90% of the kept part of the
 * full price even when the wallet paid some of it — the wallet is our cost.
 */
export function splitRetained(paid: number, refundShare: number, subtotal = paid, rate = COMMISSION): CancelQuote {
  const refund = Math.round(paid * refundShare);
  const retained = paid - refund;
  const hostShare = Math.min(retained, Math.round(hostPayout(subtotal, rate) * (1 - refundShare)));
  return { refundShare, refund, retained, hostShare, platformShare: retained - hostShare };
}

/** Days left before check-in (0 on the day itself). */
export function daysBefore(checkIn: string, today = todayIso()): number {
  return nightsBetween(today, checkIn);
}

/** What a guest gets back by cancelling today; null when it is too late to cancel (check-in day has come). */
export function guestCancelQuote(b: { paid: number; subtotal?: number; checkIn: string; commission?: number }, today = todayIso()): CancelQuote | null {
  const days = daysBefore(b.checkIn, today);
  if (days < 1) return null;
  const tier = CANCEL_TIERS.find((t) => days >= t.daysBefore) ?? CANCEL_TIERS[CANCEL_TIERS.length - 1];
  return splitRetained(b.paid, tier.refundShare, b.subtotal ?? b.paid, rateOf(b));
}

export function hostCancelQuote(b: { paid: number }): CancelQuote {
  return splitRetained(b.paid, 1);
}

export interface PolicyStep {
  /** Last day (inclusive) this share applies, or null for "from then on". */
  until: string | null;
  refundShare: number;
}

/** The policy for one stay, in dates: "until 18 Dec — 100%", "until 22 Dec — 50%", then 0%. */
export function policyTimeline(checkIn: string): PolicyStep[] {
  return CANCEL_TIERS.map((t, i) => ({
    until: i < CANCEL_TIERS.length - 1 ? addDays(checkIn, -t.daysBefore) : null,
    refundShare: t.refundShare,
  }));
}
