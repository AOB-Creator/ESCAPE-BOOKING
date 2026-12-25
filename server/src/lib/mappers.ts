import type { GuestType } from '../../../src/app/core/guest-types';
import type { ProblemKind } from '../../../src/app/core/arrival';
import { HOST_OFFER_VERSION } from '../../../src/app/core/legal';
import type { Booking, Dacha, ListingStatus, User } from '../../../src/app/core/models';
import { cleanDeals, cleanPrices } from '../../../src/app/core/pricing';
import { bookings, dachas, users } from '../db/schema';

type DachaRow = typeof dachas.$inferSelect;
type BookingRow = typeof bookings.$inferSelect;
type UserRow = typeof users.$inferSelect;

export function toDacha(r: DachaRow): Dacha {
  const deals = cleanDeals(r.content.deals);
  const prices = cleanPrices(r.content.prices);
  return {
    ...r.content,
    deals: Object.keys(deals).length ? deals : undefined,
    prices: Object.keys(prices).length ? prices : undefined,
    id: r.id,
    region: r.region as Dacha['region'],
    type: r.type as Dacha['type'],
    maxGuests: r.maxGuests,
    pricePerNight: r.pricePerNight,
    weekendPrice: r.weekendPrice,
    minNights: r.minNights,
    ownerId: r.ownerId ?? undefined,
    status: r.status as ListingStatus,
    createdAt: r.createdAt.toISOString(),
  };
}

export function toRow(d: Dacha): typeof dachas.$inferInsert {
  return {
    id: d.id,
    ownerId: d.ownerId ?? null,
    status: d.status ?? 'review',
    region: d.region,
    type: d.type,
    maxGuests: d.maxGuests,
    pricePerNight: d.pricePerNight,
    weekendPrice: d.weekendPrice,
    minNights: d.minNights,
    content: {
      name: d.name,
      village: d.village,
      description: d.description,
      photos: d.photos,
      photosTotal: d.photosTotal,
      bedrooms: d.bedrooms,
      beds: d.beds,
      baths: d.baths,
      areaM2: d.areaM2,
      deposit: d.deposit,
      checkInTime: d.checkInTime,
      checkOutTime: d.checkOutTime,
      amenities: d.amenities,
      rules: d.rules,
      host: d.host,
      verified: d.verified,
      rating: d.rating,
      reviewsCount: d.reviewsCount,
      ratings: d.ratings,
      ...(d.rejectReason ? { rejectReason: d.rejectReason } : {}),
      ...(d.location ? { location: d.location } : {}),
      ...(d.phones?.length ? { phones: d.phones } : {}),
      ...(d.guestTypes?.length ? { guestTypes: d.guestTypes } : {}),
      ...(d.houseRules ? { houseRules: d.houseRules } : {}),
      ...(d.deals && Object.keys(d.deals).length ? { deals: cleanDeals(d.deals) } : {}),
      ...(d.prices && Object.keys(d.prices).length ? { prices: cleanPrices(d.prices) } : {}),
    },
  };
}

export function toBooking(r: BookingRow): Booking {
  return {
    id: r.id,
    userId: r.userId,
    dachaId: r.dachaId,
    checkIn: r.checkIn,
    checkOut: r.checkOut,
    nights: r.nights,
    guests: r.guests,
    subtotal: r.subtotal,
    commission: r.commissionBp / 10_000,
    ...(r.guestType ? { guestType: r.guestType as GuestType } : {}),
    pointsUsed: r.pointsUsed,
    paid: r.paid,
    pointsEarned: r.pointsEarned,
    paymentMethod: r.paymentMethod as Booking['paymentMethod'],
    status: r.status as Booking['status'],
    createdAt: r.createdAt.toISOString(),
    ...(r.status === 'awaiting_payment' && r.expiresAt ? { expiresAt: r.expiresAt.toISOString() } : {}),
    ...(r.problemAt
      ? {
          problem: {
            kind: r.problemKind as ProblemKind,
            text: r.problemText ?? '',
            at: r.problemAt.toISOString(),
            ...(r.problemResolution ? { resolution: r.problemResolution as 'released' | 'refunded' } : {}),
          },
        }
      : {}),
    ...(r.status === 'cancelled'
      ? {
          cancelledBy: (r.cancelledBy ?? 'guest') as Booking['cancelledBy'],
          ...(r.cancelReason ? { cancelReason: r.cancelReason } : {}),
          refund: r.refund ?? 0,
        }
      : {}),
  };
}

export function toUser(r: UserRow): User {
  return {
    id: r.id,
    phone: r.phone,
    name: r.name,
    role: r.role === 'admin' ? 'admin' : 'guest',
    createdAt: r.createdAt.toISOString(),
    hostTermsAccepted: r.hostTermsVersion === HOST_OFFER_VERSION,
  };
}
