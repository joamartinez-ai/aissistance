import { env } from "@/server/env";
import { sendTelegram } from "@/server/notify/telegram";
import { redeemTelegramCode, unlinkTelegramChat } from "@/server/notify/telegram-link";

export const dynamic = "force-dynamic";

type Update = { message?: { chat?: { id?: number | string }; text?: string } };

/**
 * Telegram bot webhook. Register it with setWebhook and secret_token=TELEGRAM_WEBHOOK_SECRET;
 * Telegram then sends that secret in a header on every call.
 */
export async function POST(req: Request) {
  const { TELEGRAM_WEBHOOK_SECRET } = env();
  if (
    !TELEGRAM_WEBHOOK_SECRET ||
    req.headers.get("x-telegram-bot-api-secret-token") !== TELEGRAM_WEBHOOK_SECRET
  ) {
    return new Response("unauthorized", { status: 401 });
  }
  const update = (await req.json().catch(() => ({}))) as Update;
  const chatId = update.message?.chat?.id;
  const text = update.message?.text?.trim() ?? "";
  if (chatId === undefined) return Response.json({ ok: true });
  const chat = String(chatId);

  const start = /^\/start(?:@\w+)?\s+([A-Za-z0-9]{4,20})$/.exec(text);
  if (start?.[1]) {
    const ok = await redeemTelegramCode(start[1], chat);
    await sendTelegram(
      chat,
      ok
        ? "Listo, vas a recibir tus avisos de aissistance acá. Enviá /stop para dejar de recibirlos."
        : "Ese código no es válido o venció. Generá uno nuevo en Ajustes.",
    );
  } else if (/^\/stop\b/.test(text)) {
    await unlinkTelegramChat(chat);
    await sendTelegram(chat, "Listo, no te voy a mandar más avisos por acá.");
  } else {
    await sendTelegram(
      chat,
      "Hola. Para recibir avisos, vinculá este chat desde Ajustes en aissistance.",
    );
  }
  return Response.json({ ok: true });
}
