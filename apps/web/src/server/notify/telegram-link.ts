import { and, eq, gt, sql } from "drizzle-orm";
import { systemDb } from "../db/client";
import { telegramLinkCodes, users } from "../db/schema";
import { hashToken } from "../repo/tokens";

/** Links a Telegram chat to the user who owns a still-valid code. Returns false otherwise. */
export async function redeemTelegramCode(code: string, chatId: string): Promise<boolean> {
  const db = systemDb();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .delete(telegramLinkCodes)
      .where(
        and(
          eq(telegramLinkCodes.codeHash, hashToken(code.trim().toUpperCase())),
          gt(telegramLinkCodes.expiresAt, new Date()),
        ),
      )
      .returning();
    if (!row) return false;
    await tx.update(users).set({ telegramChatId: null }).where(eq(users.telegramChatId, chatId)); // one chat, one account
    await tx
      .update(users)
      .set({
        telegramChatId: chatId,
        notifyChannels: sql`array(select distinct unnest(${users.notifyChannels} || '{telegram}'::text[]))`,
      })
      .where(eq(users.id, row.userId));
    return true;
  });
}

/** "/stop" from the chat: forget it and stop sending there. */
export async function unlinkTelegramChat(chatId: string): Promise<void> {
  await systemDb()
    .update(users)
    .set({
      telegramChatId: null,
      notifyChannels: sql`array_remove(${users.notifyChannels}, 'telegram')`,
    })
    .where(eq(users.telegramChatId, chatId));
}
