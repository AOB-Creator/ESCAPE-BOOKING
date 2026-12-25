import type { GuestType, HouseRules } from './guest-types';
/**
 * Domain types. Kept free of storage concerns so the local prototype
 * adapters can be replaced by a real backend (listings, calendar,
 * payments) without touching UI code.
 */

export type DachaType = 'dacha' | 'kottej' | 'villa' | 'shale';

import type { ProblemKind } from './arrival';

export type RegionId = 'chimyon' | 'chorvoq' | 'bostonliq' | 'zomin' | 'parkent';

export interface Region {
  id: RegionId;
  name: string;
  /** Driving distance from Toshkent. */
  fromTashkentKm: number;
  photo: string;
}

export type AmenityId = (typeof AMENITY_IDS)[number];

/** Every amenity a listing can have; the server accepts only these. */
export const AMENITY_IDS = [
  'pool',
  'heatedPool',
  'kidsPool',
  'jacuzzi',
  'sauna',
  'hammam',
  'mangal',
  'kazan',
  'tandir',
  'tapchan',
  'garden',
  'kitchen',
  'wifi',
  'ac',
  'heating',
  'fireplace',
  'tv',
  'washer',
  'parking',
  'generator',
  'billiards',
  'tableTennis',
  'football',
  'volleyball',
  'karaoke',
  'gameConsole',
  'boardGames',
  'playground',
  'trampoline',
  'mountainView',
  'river',
  'lakeView',
] as const;

export interface RatingBreakdown {
  communication: number;
  cleanliness: number;
  location: number;
  value: number;
}

export interface Host {
  name: string;
  /** Year the host joined. */
  since: number;
  /** Phone and passport checked by our team. */
  verified: boolean;
  responseMins: number;
}

/** Host listing lifecycle: new listings wait for our team's check. */
/** review → published (admin approves) or rejected (with a reason); the host can pause a published one. */
export type ListingStatus = 'review' | 'published' | 'paused' | 'rejected';

/** Whole-property rental: one dacha = one bookable unit. */
export interface LatLng {
  lat: number;
  lng: number;
}

export interface Dacha {
  id: string;
  name: string;
  region: RegionId;
  /** Village / area, e.g. "Yusufxona". */
  village: string;
  type: DachaType;
  /** Our team visited and photographed it. */
  verified: boolean;
  rating: number;
  reviewsCount: number;
  ratings: RatingBreakdown;
  description: string;
  photos: string[];
  photosTotal: number;
  maxGuests: number;
  bedrooms: number;
  beds: number;
  baths: number;
  areaM2: number;
  /** Sun–Thu nights. */
  pricePerNight: number;
  /** Fri and Sat nights. */
  weekendPrice: number;
  minNights: number;
  /** Refundable deposit paid to the host on arrival. */
  deposit: number;
  checkInTime: string;
  checkOutTime: string;
  amenities: AmenityId[];
  rules: string[];
  /** Host discounts by night: ISO date → percent off (5–50). */
  deals?: Record<string, number>;
  /** Host's own price for a night (holidays): ISO date → so‘m. Replaces the weekday/weekend price. */
  prices?: Record<string, number>;
  host: Host;
  /** Map point set by the host. Shown approximately to guests (see core/geo.ts). */
  location?: LatLng;
  /** Contact numbers, host first (core/contacts.ts). Private: stripped from public pages. */
  phones?: string[];
  /** Who the dacha takes in (core/guest-types.ts); absent = everyone. */
  guestTypes?: GuestType[];
  houseRules?: HouseRules;
  /** Set for listings created in the host cabinet. */
  ownerId?: string;
  status?: ListingStatus;
  /** Why moderation rejected or hid the listing. */
  rejectReason?: string;
  createdAt?: string;
}

/** A booking as the host sees it. */
export interface HostBooking {
  booking: Booking;
  guestName: string;
  guestPhone: string;
  /** Host confirmed the guest arrived. */
  arrived: boolean;
}

export interface DateRange {
  from: string; // ISO, inclusive
  to: string; // ISO, exclusive (check-out day)
}

export interface SearchCriteria {
  query: string;
  checkIn: string; // ISO yyyy-mm-dd
  checkOut: string;
  adults: number;
  children: number;
  minPrice: number;
  maxPrice: number;
  type: DachaType | 'all';
  amenities: AmenityId[];
  /** At least this many bedrooms; 0 = any. */
  minBedrooms: number;
  /** Only dachas with discounted nights ahead. */
  dealsOnly?: boolean;
  /** Who is coming; filters out dachas that do not take this group. */
  guestType?: GuestType;
}

export type SortId = 'recommended' | 'cheap' | 'expensive' | 'rating';

export interface User {
  id: string;
  phone: string; // +998XXXXXXXXX
  name: string;
  createdAt: string;
  role?: 'guest' | 'admin';
  /** The host agency offer has been accepted (current version). */
  hostTermsAccepted?: boolean;
}

export type PaymentMethod = 'payme' | 'click' | 'uzum' | 'card';

/**
 * awaiting_payment: dates held while the guest pays · pending: paid, stay ahead ·
 * completed: guest arrived · expired: not paid in time · cancelled.
 */
export type BookingStatus = 'awaiting_payment' | 'pending' | 'completed' | 'expired' | 'cancelled';

export interface BookingProblem {
  kind: ProblemKind;
  text: string;
  at: string;
  /** Set once Escape decided: paid to the host, or refunded to the guest. */
  resolution?: 'released' | 'refunded';
}

export interface Booking {
  id: string;
  userId: string;
  dachaId: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  guests: number;
  /** Sum of nightly prices (weekend nights cost more). */
  subtotal: number;
  /** Our fee rate on this booking (0.1, or 0.07 for a founder host); absent on old bookings = 0.1. */
  commission?: number;
  /** Wallet money used, so'm. */
  pointsUsed: number;
  /** subtotal − pointsUsed */
  paid: number;
  pointsEarned: number;
  paymentMethod: PaymentMethod;
  status: BookingStatus;
  createdAt: string;
  /** Payment page to send the guest to while `awaiting_payment`. */
  checkoutUrl?: string;
  /** Until when the dates are held for payment. */
  expiresAt?: string;
  /** Set on cancelled bookings. */
  cancelledBy?: 'guest' | 'host' | 'admin';
  cancelReason?: string;
  /** Amount returned to the guest. */
  refund?: number;
  /** Completed bookings: whether the guest has left a review. */
  reviewed?: boolean;
  /** Exact map point of the dacha: only on paid bookings (pending, completed). */
  location?: LatLng;
  /** Name, cover and place of the dacha, so the booking still reads well
   *  after the host pauses or removes the listing. */
  stay?: { name: string; photo?: string; village: string; region: RegionId };
  /** Paid, not yet arrived: the code the guest tells the host on arrival. Only the guest gets it. */
  arrivalCode?: string;
  /** The guest reported a problem: the payout is frozen until Escape decides. */
  problem?: BookingProblem;
  /** Paid and not yet spun: the guest may spin the prize wheel. */
  canSpin?: boolean;
  /** What the wheel gave. */
  prize?: BookingPrize;
  /** Dacha contact numbers, for a paid stay that has not ended. */
  hostPhones?: string[];
  /** Who is coming (core/guest-types.ts). */
  guestType?: GuestType;
}

/** 'won' until the stay; items become 'delivered' at check-in; 'cancelled' with the booking. */
export type PrizeStatus = 'won' | 'delivered' | 'cancelled';

export interface BookingPrize {
  id: string;
  kind: 'item' | 'points' | 'none';
  title: string;
  emoji: string;
  /** Items: what the host is paid back. */
  cost: number;
  status: PrizeStatus;
}

export type PointsEntryKind = 'earned' | 'spent' | 'pending' | 'bonus';

export interface PointsEntry {
  id: string;
  kind: PointsEntryKind;
  points: number; // so'm, always positive; sign comes from kind
  title: string;
  bookingId?: string;
  date: string;
}

export interface LoyaltyAccount {
  /** Wallet balance, so'm. */
  balance: number;
  /** Cashback awarded but not yet credited (stay not over). */
  pending: number;
  /** All cashback and bonuses ever credited. */
  lifetime: number;
  /** Completed stays — drive the cashback level. */
  stays: number;
  history: PointsEntry[];
}

export type TierId = 'start' | 'bronze' | 'silver';

export interface Tier {
  id: TierId;
  name: string;
  min: number;
  /** Cashback rate, 0.01 = 1%. */
  rate: number;
}

/** A listing as moderation sees it. */
export interface AdminListing {
  dacha: Dacha;
  ownerName: string;
  ownerPhone: string;
}

/** The host's fee rate; `founderUntil` while the "Asoschi uy egasi" rate applies. */
export interface HostTerms {
  commission: number;
  founderUntil?: string;
}

export interface AdminBooking {
  booking: Booking;
  dachaName: string;
  guestName: string;
  guestPhone: string;
  /** The dacha's contact numbers. */
  hostPhones?: string[];
  /** The host's share: held until the guest arrives, then released. */
  payout?: { amount: number; status: 'held' | 'released'; error?: string };
}

export interface AdminStats {
  users: number;
  listings: Record<ListingStatus, number>;
  bookings: number;
  upcoming: number;
  /** Sum of stay prices (before points). */
  turnover: number;
  /** Our share of `turnover`. */
  commission: number;
  /** Hosts' money waiting for check-in (deferred split). */
  payoutHeld?: number;
  /** Hosts' money already sent. */
  payoutReleased?: number;
  /** Prize wheel, this month. */
  prizes?: PrizeStats;
}

export interface PrizeStats {
  spins: number;
  /** Spins that gave something. */
  won: number;
  /** What the prizes cost us. */
  cost: number;
  /** What paid bookings added to the pool. */
  pool: number;
  byPrize: Record<string, number>;
}

/** One booking as the sales report reads it. */
export interface AnalyticsBooking {
  userId: string;
  dachaId: string;
  dachaName: string;
  region: string;
  checkIn: string;
  nights: number;
  subtotal: number;
  status: BookingStatus;
  paymentMethod: PaymentMethod;
  createdAt: string;
}

export interface AnalyticsTotals {
  /** Stay prices of paid bookings placed in the period. */
  turnover: number;
  commission: number;
  bookings: number;
  nights: number;
  avgCheck: number;
  avgNights: number;
  /** Days between booking and check-in, on average. */
  leadDays: number;
  /** Cancelled share of paid bookings, %. */
  cancelRate: number;
  /** Bookings that reached payment, % of all placed. */
  paidRate: number;
  guests: number;
  newUsers: number;
}

export interface AdminAnalytics {
  days: number;
  from: string;
  to: string;
  totals: AnalyticsTotals;
  /** The same length of time just before `from`. */
  previous: AnalyticsTotals;
  series: { start: string; end: string; label: string; turnover: number; commission: number; bookings: number }[];
  regions: { region: string; turnover: number; bookings: number; nights: number }[];
  top: { id: string; name: string; region: string; turnover: number; bookings: number; nights: number }[];
  /** Every booking placed in the period, by its status now. */
  statuses: Record<BookingStatus, number>;
  methods: Record<PaymentMethod, number>;
  /** Paid bookings by check-in weekday, Monday first. */
  weekdays: number[];
  /** Demo only: the history is made up so the charts have something to show. */
  sample?: boolean;
}

/** A guest's review after a completed stay: four scores 1–5 and optional text. */
export interface Review {
  id: string;
  /** First name only. */
  author: string;
  scores: RatingBreakdown;
  /** Average of the four scores. */
  rating: number;
  text: string;
  /** Check-in day of the stay, YYYY-MM-DD. */
  stayedAt: string;
  createdAt: string;
}

export interface ReviewInput {
  scores: RatingBreakdown;
  text: string;
}
