/**
 * Arrival code: the guest sees 4 digits on a paid booking and tells them to
 * the host only once inside and everything matches the listing. The host's
 * share is released when the host enters the right code.
 */
export const ARRIVAL_CODE_TRIES = 5;

/** What the guest can report from a paid stay ("Muammo bor"). */
export const PROBLEM_KINDS = {
  not_as_listed: 'Dacha e’londagidek emas',
  extra_money: 'Uy egasi qo‘shimcha pul so‘rayapti',
  no_access: 'Meni uyga kirgizishmadi yoki uy egasi yo‘q',
  unsafe: 'Xavfli yoki yashab bo‘lmaydigan holat',
  other: 'Boshqa muammo',
} as const;
export type ProblemKind = keyof typeof PROBLEM_KINDS;
export const PROBLEM_TEXT_MIN = 10;
/** The guest can report from check-in day until this many days after check-out. */
export const PROBLEM_DAYS_AFTER = 1;
