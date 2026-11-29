import { makeUser } from "@/test/helpers";
import { eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, withUser } from "./client";
import { areas, users } from "./schema";

afterAll(closeDb);

describe("row-level security", () => {
  it("a user only sees their own areas", async () => {
    const a = await makeUser();
    const b = await makeUser();
    const seenByA = await withUser(a, (tx) => tx.select().from(areas));
    expect(seenByA).toHaveLength(6);
    expect(seenByA.every((r) => r.userId === a)).toBe(true);
    const bAreasSeenByA = await withUser(a, (tx) =>
      tx.select().from(areas).where(eq(areas.userId, b)),
    );
    expect(bAreasSeenByA).toHaveLength(0);
  });

  it("a user cannot read another user's profile", async () => {
    const a = await makeUser();
    const b = await makeUser();
    const rows = await withUser(a, (tx) => tx.select().from(users).where(eq(users.id, b)));
    expect(rows).toHaveLength(0);
  });

  it("a user cannot insert rows owned by someone else", async () => {
    const a = await makeUser();
    const b = await makeUser();
    await expect(
      withUser(a, (tx) =>
        tx.insert(areas).values({ userId: b, slug: "x", icon: "x", sortOrder: 9 }),
      ),
    ).rejects.toThrow();
  });

  it("without a user id nothing is visible", async () => {
    await makeUser();
    const rows = await withUser("00000000-0000-0000-0000-000000000000", (tx) =>
      tx.execute(sql`select count(*)::int as n from areas`),
    );
    expect(rows[0]?.n).toBe(0);
  });
});
