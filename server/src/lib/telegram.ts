import type { Config } from '../config';

/** Reply keyboard markup, as the Bot API takes it. */
export type ReplyMarkup =
  | { keyboard: { text: string; request_contact?: boolean }[][]; resize_keyboard?: boolean; one_time_keyboard?: boolean }
  | { remove_keyboard: true };

export interface TelegramBot {
  /** The bot's @username (without @), for t.me links. */
  readonly username: string;
  send(chatId: number, text: string, markup?: ReplyMarkup): Promise<void>;
}

/**
 * Telegram Bot API. Login: the site gives a t.me/<bot>?start=<token> link, the
 * guest shares their contact with the bot, and Telegram's own check of that
 * number stands in for the SMS code. Free to run.
 */
export class BotApi implements TelegramBot {
  constructor(private cfg: Config['telegram']) {}

  get username() {
    return this.cfg.botName;
  }

  async send(chatId: number, text: string, markup?: ReplyMarkup) {
    const res = await fetch(`https://api.telegram.org/bot${this.cfg.botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, ...(markup ? { reply_markup: markup } : {}) }),
    });
    if (!res.ok) throw new Error(`Telegram sendMessage failed: ${res.status}`);
  }
}

/** Off unless the bot token, name and webhook secret are all set. */
export function createTelegram(cfg: Config): TelegramBot | undefined {
  const t = cfg.telegram;
  return t.botToken && t.botName && t.webhookSecret ? new BotApi(t) : undefined;
}
