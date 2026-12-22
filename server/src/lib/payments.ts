import { randomUUID } from 'node:crypto';
import type { PaymentMethod } from '../../../src/app/core/models';

export interface ChargeResult {
  ok: boolean;
  ref?: string;
  error?: string;
}

/**
 * Charges the guest. Real Payme / Click / Uzum integrations work through
 * merchant callbacks (the provider calls our server to confirm), which
 * needs a merchant contract — until then this fake provider approves
 * every payment.
 */
export interface PaymentProvider {
  charge(method: PaymentMethod, amount: number, reference: string): Promise<ChargeResult>;
}

export class FakePayments implements PaymentProvider {
  async charge(_method: PaymentMethod, amount: number): Promise<ChargeResult> {
    return amount >= 0 ? { ok: true, ref: 'fake_' + randomUUID() } : { ok: false, error: 'Noto‘g‘ri summa' };
  }
}
