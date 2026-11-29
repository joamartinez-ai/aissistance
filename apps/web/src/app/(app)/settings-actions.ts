"use server";

import { m } from "@/i18n";
import type { FormState } from "@/lib/forms";
import { requireActor } from "@/server/auth/actor";
import { withUser } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { approveProposal, rejectProposal } from "@/server/repo/proposals";
import { createToken, revokeToken } from "@/server/repo/tokens";
import { AUTONOMY_MODES, SCOPES } from "@aissistance/core";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const tokenForm = z.object({
  name: z.string().trim().min(1).max(80),
  scopes: z.array(z.enum(SCOPES)).min(1),
  autonomy: z.enum(AUTONOMY_MODES),
  writes_per_minute: z.coerce.number().int().min(1).max(1000),
});

export async function createTokenAction(_: FormState, fd: FormData): Promise<FormState> {
  const actor = await requireActor();
  const parsed = tokenForm.safeParse({
    name: fd.get("name"),
    scopes: fd.getAll("scopes"),
    autonomy: fd.get("autonomy"),
    writes_per_minute: fd.get("writes_per_minute") || 60,
  });
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0])] ??= m.validation.required;
    return { errors, message: m.common.errorsTitle };
  }
  const { secret } = await withUser(actor.userId, (tx) =>
    createToken(tx, actor, {
      name: parsed.data.name,
      scopes: parsed.data.scopes,
      autonomy: parsed.data.autonomy,
      writesPerMinute: parsed.data.writes_per_minute,
    }),
  );
  revalidatePath("/settings");
  return { ok: true, data: { secret } };
}

export async function revokeTokenAction(fd: FormData) {
  const actor = await requireActor();
  await withUser(actor.userId, (tx) => revokeToken(tx, actor, String(fd.get("id"))));
  revalidatePath("/settings");
}

export async function decideProposalAction(fd: FormData) {
  const actor = await requireActor();
  const id = String(fd.get("id"));
  const decision = String(fd.get("decision"));
  await withUser(actor.userId, (tx) =>
    decision === "approve" ? approveProposal(tx, actor, id) : rejectProposal(tx, actor, id),
  );
  revalidatePath("/inbox");
  revalidatePath("/");
}

const profileForm = z.object({
  name: z.string().trim().max(80).optional(),
  timezone: z.string().refine((tz) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }),
});

export async function saveProfileAction(_: FormState, fd: FormData): Promise<FormState> {
  const actor = await requireActor();
  const parsed = profileForm.safeParse({
    name: fd.get("name") || undefined,
    timezone: fd.get("timezone"),
  });
  if (!parsed.success)
    return { errors: { timezone: m.validation.generic }, message: m.common.errorsTitle };
  await withUser(actor.userId, (tx) =>
    tx
      .update(users)
      .set({ name: parsed.data.name ?? null, timezone: parsed.data.timezone })
      .where(eq(users.id, actor.userId)),
  );
  revalidatePath("/", "layout");
  return { ok: true };
}
