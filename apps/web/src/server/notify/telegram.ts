import { env } from "../env";

/** Sends an HTML message through the bot, or logs it when no bot token is configured. */
export async function sendTelegram(chatId: string, html: string): Promise<void> {
  const { TELEGRAM_BOT_TOKEN } = env();
  if (!TELEGRAM_BOT_TOKEN) {
    console.info(`[telegram:console] chat=${chatId}\n${html}`);
    return;
  }
  const res = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: html,
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
    }),
  });
  if (!res.ok) throw new Error(`Telegram returned ${res.status}: ${await res.text()}`);
}

export const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
