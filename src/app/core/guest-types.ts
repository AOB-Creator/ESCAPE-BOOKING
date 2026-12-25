/**
 * Who a dacha takes in ("Mehmonlar turi") and its yes/no house rules. In
 * Uzbekistan these decide a stay as much as the price: many hosts take only
 * families, some ask a married couple for their marriage certificate.
 * Shared by the app and the server (so icons are plain names, see shared/icon).
 */
export type GuestType = 'family' | 'men' | 'women' | 'mixed' | 'corporate';

export const GUEST_TYPES: { id: GuestType; label: string; hint: string; icon: string }[] = [
  { id: 'family', label: 'Oilaviy', hint: 'Er-xotin, bolalar, qarindoshlar', icon: 'home' },
  { id: 'men', label: 'Erkaklar', hint: 'Faqat erkaklar guruhi', icon: 'user' },
  { id: 'women', label: 'Ayollar', hint: 'Faqat ayollar guruhi', icon: 'smile' },
  { id: 'mixed', label: 'Aralash guruh', hint: 'Do‘stlar, yigit va qizlar birga', icon: 'users' },
  { id: 'corporate', label: 'Korporativ', hint: 'Ish jamoasi, tadbir', icon: 'building' },
];
export const GUEST_TYPE_IDS = GUEST_TYPES.map((t) => t.id) as [GuestType, ...GuestType[]];

export function guestTypeLabel(id: GuestType | undefined): string {
  return GUEST_TYPES.find((t) => t.id === id)?.label ?? '';
}

export interface HouseRules {
  alcohol: boolean;
  pets: boolean;
  /** Family guests show a marriage certificate on arrival. */
  marriageCert: boolean;
}

export const HOUSE_RULES: { id: keyof HouseRules; label: string; yes: string; no: string; icon: string }[] = [
  { id: 'alcohol', label: 'Alkogol', yes: 'Mumkin', no: 'Mumkin emas', icon: 'droplets' },
  { id: 'pets', label: 'Uy hayvonlari', yes: 'Mumkin', no: 'Mumkin emas', icon: 'heart' },
  { id: 'marriageCert', label: 'Nikoh guvohnomasi', yes: 'Oilaviy mehmonlardan so‘raladi', no: 'So‘ralmaydi', icon: 'key' },
];

export const DEFAULT_HOUSE_RULES: HouseRules = { alcohol: false, pets: false, marriageCert: false };

/** Listings made before guest types existed take everyone. */
export function acceptsGuestType(d: { guestTypes?: GuestType[] }, t: GuestType | undefined): boolean {
  return !t || !d.guestTypes?.length || d.guestTypes.includes(t);
}
