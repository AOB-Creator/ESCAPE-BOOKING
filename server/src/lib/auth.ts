import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { badRequest } from './errors';

/** Accepts "90 123 45 67", "+998901234567", "998901234567" → "+998901234567". */
export function normalizePhone(input: string): string {
  const digits = input.replace(/\D/g, '').replace(/^998/, '');
  if (!/^\d{9}$/.test(digits)) throw badRequest('Telefon raqami noto‘g‘ri', 'bad_phone');
  return '+998' + digits;
}

export function newCode(demo: boolean): string {
  return demo ? '1234' : String(randomInt(0, 10_000)).padStart(4, '0');
}

export function hashCode(phone: string, code: string, secret: string): string {
  return createHash('sha256').update(`${phone}:${code}:${secret}`).digest('hex');
}

export function sameHash(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export interface TokenClaims {
  sub: string;
  role: string;
}

export async function signToken(claims: TokenClaims, secret: string): Promise<string> {
  return new SignJWT({ role: claims.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(new TextEncoder().encode(secret));
}

export async function verifyToken(token: string, secret: string): Promise<TokenClaims | null> {
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), { algorithms: ['HS256'] });
    return payload.sub ? { sub: payload.sub, role: String(payload.role ?? 'guest') } : null;
  } catch {
    return null;
  }
}
