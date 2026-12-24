import { AdminAnalytics, AnalyticsBooking, AnalyticsTotals, BookingStatus, PaymentMethod } from './models';
import { feeOf } from './pricing';
import { addDays, nightsBetween, parseIso, toIso } from './util/format';

export const ANALYTICS_PERIODS = [7, 30, 90, 365] as const;
export type AnalyticsPeriod = (typeof ANALYTICS_PERIODS)[number];

const PAID: BookingStatus[] = ['pending', 'completed'];
const MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];

const dayOf = (b: AnalyticsBooking) => b.createdAt.slice(0, 10);
const label = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;

function totals(list: AnalyticsBooking[], newUsers: number): AnalyticsTotals {
  const paid = list.filter((b) => PAID.includes(b.status));
  const turnover = paid.reduce((s, b) => s + b.subtotal, 0);
  const nights = paid.reduce((s, b) => s + b.nights, 0);
  const cancelled = list.filter((b) => b.status === 'cancelled').length;
  const lead = paid.reduce((s, b) => s + Math.max(0, nightsBetween(dayOf(b), b.checkIn)), 0);
  const placed = list.length;
  return {
    turnover,
    commission: paid.reduce((s, b) => s + feeOf(b), 0),
    bookings: paid.length,
    nights,
    avgCheck: paid.length ? Math.round(turnover / paid.length) : 0,
    avgNights: paid.length ? Math.round((nights / paid.length) * 10) / 10 : 0,
    leadDays: paid.length ? Math.round(lead / paid.length) : 0,
    cancelRate: paid.length + cancelled ? Math.round((cancelled / (paid.length + cancelled)) * 100) : 0,
    paidRate: placed ? Math.round(((paid.length + cancelled) / placed) * 100) : 0,
    guests: new Set(paid.map((b) => b.userId)).size,
    newUsers,
  };
}

/** Buckets: days for a week or a month, weeks for a quarter, months for a year. */
function buckets(from: string, to: string, days: number): { start: string; end: string; label: string }[] {
  const out: { start: string; end: string; label: string }[] = [];
  if (days <= 31) {
    for (let d = from; d <= to; d = addDays(d, 1)) out.push({ start: d, end: d, label: label(d) });
  } else if (days <= 120) {
    for (let d = from; d <= to; d = addDays(d, 7)) {
      const end = addDays(d, 6) > to ? to : addDays(d, 6);
      out.push({ start: d, end, label: label(d) });
    }
  } else {
    const t = parseIso(to);
    for (let i = 11; i >= 0; i--) {
      const first = new Date(t.getFullYear(), t.getMonth() - i, 1);
      const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
      const start = toIso(first) < from ? from : toIso(first);
      const end = toIso(last) > to ? to : toIso(last);
      out.push({ start, end, label: `${MONTHS[first.getMonth()]} ${String(first.getFullYear()).slice(2)}` });
    }
  }
  return out;
}

/**
 * Sales over a period, by the day a booking was placed, with the period before it for comparison.
 * `bookings` and `userCreated` should cover at least the last 2 × `days` days.
 */
export function buildAnalytics(input: { bookings: AnalyticsBooking[]; userCreated: string[]; days: number; today: string }): AdminAnalytics {
  const { bookings, userCreated, days, today } = input;
  // A year starts on the 1st, so every monthly bar is a whole month (bar the current one).
  const t = parseIso(today);
  const from = days > 120 ? toIso(new Date(t.getFullYear(), t.getMonth() - 11, 1)) : addDays(today, -(days - 1));
  const prevFrom = days > 120 ? toIso(new Date(t.getFullYear(), t.getMonth() - 23, 1)) : addDays(from, -days);
  const inRange = (d: string, a: string, b: string) => d >= a && d <= b;
  const cur = bookings.filter((b) => inRange(dayOf(b), from, today));
  const prev = bookings.filter((b) => inRange(dayOf(b), prevFrom, addDays(from, -1)));
  const users = (a: string, b: string) => userCreated.filter((c) => inRange(c.slice(0, 10), a, b)).length;
  const paid = cur.filter((b) => PAID.includes(b.status));

  const series = buckets(from, today, days).map((k) => {
    const inside = paid.filter((b) => inRange(dayOf(b), k.start, k.end));
    const turnover = inside.reduce((s, b) => s + b.subtotal, 0);
    return { ...k, turnover, commission: inside.reduce((s, b) => s + feeOf(b), 0), bookings: inside.length };
  });

  const regionMap = new Map<string, { turnover: number; bookings: number; nights: number }>();
  const dachaMap = new Map<string, { id: string; name: string; region: string; turnover: number; bookings: number; nights: number }>();
  for (const b of paid) {
    const r = regionMap.get(b.region) ?? { turnover: 0, bookings: 0, nights: 0 };
    r.turnover += b.subtotal; r.bookings++; r.nights += b.nights;
    regionMap.set(b.region, r);
    const d = dachaMap.get(b.dachaId) ?? { id: b.dachaId, name: b.dachaName, region: b.region, turnover: 0, bookings: 0, nights: 0 };
    d.turnover += b.subtotal; d.bookings++; d.nights += b.nights;
    dachaMap.set(b.dachaId, d);
  }
  const statuses = { awaiting_payment: 0, pending: 0, completed: 0, expired: 0, cancelled: 0 } as Record<BookingStatus, number>;
  for (const b of cur) statuses[b.status]++;
  const methods = { payme: 0, click: 0, uzum: 0, card: 0 } as Record<PaymentMethod, number>;
  for (const b of paid) methods[b.paymentMethod]++;
  const weekdays = [0, 0, 0, 0, 0, 0, 0];
  for (const b of paid) weekdays[(parseIso(b.checkIn).getDay() + 6) % 7]++;

  return {
    days,
    from,
    to: today,
    totals: totals(cur, users(from, today)),
    previous: totals(prev, users(prevFrom, addDays(from, -1))),
    series,
    regions: [...regionMap].map(([region, v]) => ({ region, ...v })).sort((a, b) => b.turnover - a.turnover),
    top: [...dachaMap.values()].sort((a, b) => b.turnover - a.turnover).slice(0, 6),
    statuses,
    methods,
    weekdays,
  };
}
