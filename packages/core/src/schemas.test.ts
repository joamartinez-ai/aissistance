import { describe, expect, it } from "vitest";
import { accountSchema, entryCreateSchema, topicCreateSchema, topicUpdateSchema } from "./schemas";

describe("topic schemas", () => {
  it("parses form-like input", () => {
    const v = topicCreateSchema.parse({
      area: "health",
      title: " Dentista ",
      tags: "salud, Anual ,",
      next_due_at: "2026-12-10",
      notes: "",
    });
    expect(v.title).toBe("Dentista");
    expect(v.tags).toEqual(["salud", "anual"]);
    expect(v.next_due_at).toBeInstanceOf(Date);
    expect(v.notes).toBeUndefined();
  });
  it("rejects unknown areas", () => {
    expect(topicCreateSchema.safeParse({ area: "space", title: "x" }).success).toBe(false);
  });
  it("lets updates clear a due date", () => {
    expect(topicUpdateSchema.parse({ next_due_at: "" }).next_due_at).toBeNull();
    expect(topicUpdateSchema.parse({}).next_due_at).toBeUndefined();
  });
});

describe("entry schema", () => {
  it("rejects javascript links", () => {
    const r = entryCreateSchema.safeParse({
      summary: "x",
      links: [{ label: "x", url: "javascript:alert(1)" }],
    });
    expect(r.success).toBe(false);
  });
});

describe("account schema", () => {
  it("never accepts a password field", () => {
    expect(accountSchema.safeParse({ provider: "AFIP", password: "x" }).success).toBe(false);
  });
  it("flags notes that look like credentials", () => {
    expect(accountSchema.safeParse({ provider: "AFIP", notes: "clave: hunter22" }).success).toBe(
      false,
    );
    expect(
      accountSchema.safeParse({ provider: "AFIP", notes: "clave fiscal nivel 3" }).success,
    ).toBe(true);
  });
});

describe("plain dates", () => {
  it("land on the same calendar day in Buenos Aires", () => {
    const d = topicCreateSchema.parse({ area: "home", title: "x", next_due_at: "2026-12-10" })
      .next_due_at as Date;
    expect(d.toISOString()).toBe("2026-12-10T12:00:00.000Z");
    expect(d.toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" })).toBe(
      "10/12/2026",
    );
  });
});
