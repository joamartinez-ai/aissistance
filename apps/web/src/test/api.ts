import { withUser } from "@/server/db/client";
import { createToken } from "@/server/repo/tokens";
import type { Scope } from "@aissistance/core";

export const ALL: Scope[] = [
  "read",
  "topics:write",
  "tasks:write",
  "entries:write",
  "reference:write",
];

export async function tokenFor(
  userId: string,
  opts: { scopes?: Scope[]; autonomy?: "direct" | "propose"; writesPerMinute?: number } = {},
) {
  const { secret } = await withUser(userId, (tx) =>
    createToken(
      tx,
      { type: "user", userId, label: "me" },
      {
        name: "Test agent",
        scopes: opts.scopes ?? ALL,
        autonomy: opts.autonomy ?? "direct",
        writesPerMinute: opts.writesPerMinute,
      },
    ),
  );
  return secret;
}

export function req(path: string, secret?: string, init: RequestInit & { json?: unknown } = {}) {
  const headers = new Headers(init.headers);
  if (secret) headers.set("authorization", `Bearer ${secret}`);
  if (init.json !== undefined) headers.set("content-type", "application/json");
  return new Request(`http://localhost/api/v1${path}`, {
    ...init,
    headers,
    body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
  });
}
export const noParams = { params: Promise.resolve({}) };
export const withId = (id: string) => ({ params: Promise.resolve({ id }) });
