import { randomUUID } from "node:crypto";
import { closeDb, systemDb } from "@/server/db/client";
import { loginCodes } from "@/server/db/schema";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";
import { MAX_ATTEMPTS, requestLoginCode, verifyLoginCode } from "./otp";

afterAll(closeDb);

function captureCode(): { get: () => string } {
  let code = "";
  vi.spyOn(console, "info").mockImplementation((msg: string) => {
    const match = /es (\d{6})/.exec(msg);
    if (match?.[1]) code = match[1];
  });
  return { get: () => code };
}

describe("email one-time code", () => {
  it("logs in with the code that was sent", async () => {
    const email = `otp-${randomUUID()}@example.com`;
    const sent = captureCode();
    expect(await requestLoginCode(email)).toEqual({ ok: true });
    const result = await verifyLoginCode(email.toUpperCase(), sent.get());
    expect(result.ok).toBe(true);
    // A code works only once.
    expect(await verifyLoginCode(email, sent.get())).toEqual({ ok: false, reason: "expired" });
  });

  it("rejects a wrong code and locks after too many attempts", async () => {
    const email = `otp-${randomUUID()}@example.com`;
    const sent = captureCode();
    await requestLoginCode(email);
    const wrong = sent.get() === "000000" ? "111111" : "000000";
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      expect(await verifyLoginCode(email, wrong)).toEqual({ ok: false, reason: "invalid_code" });
    }
    expect(await verifyLoginCode(email, sent.get())).toEqual({
      ok: false,
      reason: "too_many_attempts",
    });
  });

  it("rate limits code requests", async () => {
    const email = `otp-${randomUUID()}@example.com`;
    captureCode();
    for (let i = 0; i < 3; i++) await requestLoginCode(email);
    expect(await requestLoginCode(email)).toEqual({ ok: false, reason: "rate_limited" });
    const rows = await systemDb().select().from(loginCodes).where(eq(loginCodes.email, email));
    expect(rows).toHaveLength(3);
  });
});
