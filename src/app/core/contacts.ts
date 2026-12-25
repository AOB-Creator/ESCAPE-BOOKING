/**
 * Dacha contact numbers: the host and at least one backup (a caretaker or a
 * family member at the dacha), so Escape and the guest can always reach
 * someone. Never shown on public pages: only to Escape and to a guest who paid.
 */
export const MIN_CONTACT_PHONES = 2;
export const MAX_CONTACT_PHONES = 4;

/** "90 123 45 67", "+998901234567", "998901234567" → "+998901234567"; null if not a Uzbek number. */
export function normalizeUzPhone(input: string): string | null {
  const digits = (input ?? '').replace(/\D/g, '').replace(/^998(?=\d{9}$)/, '');
  return /^\d{9}$/.test(digits) ? '+998' + digits : null;
}

/** Valid, distinct numbers from what was typed. */
export function cleanPhones(list: string[]): string[] {
  const out: string[] = [];
  for (const p of list) {
    const n = normalizeUzPhone(p);
    if (n && !out.includes(n)) out.push(n);
  }
  return out;
}
