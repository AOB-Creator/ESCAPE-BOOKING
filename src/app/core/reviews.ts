import { RatingBreakdown } from './models';

export const RATING_KEYS: (keyof RatingBreakdown)[] = ['cleanliness', 'communication', 'location', 'value'];

export const RATING_LABELS: Record<keyof RatingBreakdown, string> = {
  cleanliness: 'Tozalik',
  communication: 'Uy egasi bilan aloqa',
  location: 'Joylashuv',
  value: 'Narx va sifat',
};

/** Guests can review within this many days after check-out. */
export const REVIEW_WINDOW_DAYS = 30;

export const MAX_REVIEW_TEXT = 1000;

export const average = (s: RatingBreakdown) => RATING_KEYS.reduce((a, k) => a + s[k], 0) / RATING_KEYS.length;

const round2 = (v: number) => Math.round(v * 100) / 100;

/** Adds one review to a dacha's running scores. */
export function addToAggregate(
  current: { rating: number; reviewsCount: number; ratings: RatingBreakdown },
  scores: RatingBreakdown,
): { rating: number; reviewsCount: number; ratings: RatingBreakdown } {
  const n = current.reviewsCount;
  const ratings = {} as RatingBreakdown;
  for (const k of RATING_KEYS) ratings[k] = round2(((n ? current.ratings[k] : 0) * n + scores[k]) / (n + 1));
  return { rating: round2(((n ? current.rating : 0) * n + average(scores)) / (n + 1)), reviewsCount: n + 1, ratings };
}
