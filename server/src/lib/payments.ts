import { createHmac, timingSafeEqual } from 'node:crypto';
import type { PaymentMethod } from '../../../src/app/core/models';

export interface CheckoutRequest {
  paymentId: string;
  /** so‘m */
  amount: number;
  method: PaymentMethod;
  description: string;
  /** Where the provider sends the guest back after paying. */
  returnUrl: string;
}

export interface Checkout {
  checkoutUrl: string;
  /** The provider's transaction id, if known before payment. */
  providerRef?: string;
}

/** A verified notification from the provider. */
export interface PaymentEvent {
  paymentId: string;
  providerRef: string;
  status: 'paid' | 'failed';
  amount: number;
}

export interface PaymentRef {
  id: string;
  providerRef: string | null;
  amount: number;
}

export interface SplitPart {
  recipient: 'host' | 'platform';
  /** Our user id of the host; the provider adapter maps it to their payout account. */
  hostId?: string | null;
  amount: number;
}

/**
 * A payment provider with deferred split (WLCM / Paylov by Octagram, or
 * another). The money stays on our merchant account until `releaseSplit`.
 */
export interface PaymentProvider {
  readonly name: string;
  createCheckout(req: CheckoutRequest): Promise<Checkout>;
  /** Authenticates a webhook. Returns null when the signature does not match. */
  parseWebhook(headers: Record<string, string | string[] | undefined>, rawBody: string): PaymentEvent | null;
  /** Sends the host's part of a paid payment. */
  releaseSplit(payment: PaymentRef, parts: SplitPart[]): Promise<void>;
  refund(payment: PaymentRef, amount: number): Promise<void>;
}

export const SIGNATURE_HEADER = 'x-escape-signature';

export function sign(body: string, secret: string): string {
  return createHmac('sha256', secret).update(body).digest('hex');
}

function sameSignature(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Test provider: a payment page on our own server (/api/payments/fake/:id)
 * whose buttons post signed webhooks exactly like a real provider would.
 * Never moves real money.
 */
export class FakePayments implements PaymentProvider {
  readonly name = 'fake';
  /** Recorded for tests and the admin panel. */
  readonly released: { paymentId: string; parts: SplitPart[] }[] = [];
  readonly refunds: { paymentId: string; amount: number }[] = [];

  constructor(
    private publicUrl: string,
    private secret: string,
  ) {}

  async createCheckout(req: CheckoutRequest): Promise<Checkout> {
    return {
      checkoutUrl: `${this.publicUrl}/api/payments/fake/${req.paymentId}`,
      providerRef: 'fake_' + req.paymentId,
    };
  }

  parseWebhook(headers: Record<string, string | string[] | undefined>, rawBody: string): PaymentEvent | null {
    const got = headers[SIGNATURE_HEADER];
    if (typeof got !== 'string' || !sameSignature(got, sign(rawBody, this.secret))) return null;
    const e = JSON.parse(rawBody) as PaymentEvent;
    return e.status === 'paid' || e.status === 'failed' ? e : null;
  }

  /** Builds the webhook the fake payment page sends. */
  signedEvent(e: PaymentEvent) {
    const body = JSON.stringify(e);
    return { body, signature: sign(body, this.secret) };
  }

  async releaseSplit(payment: PaymentRef, parts: SplitPart[]) {
    this.released.push({ paymentId: payment.id, parts });
  }

  async refund(payment: PaymentRef, amount: number) {
    this.refunds.push({ paymentId: payment.id, amount });
  }
}
