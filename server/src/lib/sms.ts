import type { Config } from '../config';

export interface SmsSender {
  send(phone: string, text: string): Promise<void>;
}

/** Dev: prints the message instead of sending it. */
export class ConsoleSms implements SmsSender {
  async send(phone: string, text: string) {
    console.log(`[sms] ${phone}: ${text}`);
  }
}

/**
 * Eskiz.uz SMS gateway. Written from Eskiz's public docs and NOT tested
 * against a live account — check the endpoints and the approved message
 * template with Eskiz before going live.
 */
export class EskizSms implements SmsSender {
  private token = '';
  constructor(private cfg: Config['sms']) {}

  private async login() {
    const body = new FormData();
    body.set('email', this.cfg.eskizEmail);
    body.set('password', this.cfg.eskizPassword);
    const res = await fetch('https://notify.eskiz.uz/api/auth/login', { method: 'POST', body });
    if (!res.ok) throw new Error(`Eskiz login failed: ${res.status}`);
    this.token = (await res.json()).data.token;
  }

  async send(phone: string, text: string) {
    if (!this.token) await this.login();
    const post = () => {
      const body = new FormData();
      body.set('mobile_phone', phone.replace('+', ''));
      body.set('message', text);
      body.set('from', this.cfg.eskizFrom);
      return fetch('https://notify.eskiz.uz/api/message/sms/send', {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.token}` },
        body,
      });
    };
    let res = await post();
    if (res.status === 401) {
      await this.login();
      res = await post();
    }
    if (!res.ok) throw new Error(`Eskiz send failed: ${res.status}`);
  }
}

export function createSms(cfg: Config): SmsSender {
  return cfg.sms.provider === 'eskiz' ? new EskizSms(cfg.sms) : new ConsoleSms();
}
