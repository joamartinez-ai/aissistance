import { describe, expect, it } from "vitest";
import { actionSchema, blockPutSchema, isStale } from "./blocks";

describe("actions", () => {
  it("normalises phone, whatsapp and email targets", () => {
    expect(
      actionSchema.parse({ kind: "phone", label: "Llamar", target: "+54 11 4444-5555" }).target,
    ).toBe("tel:+541144445555");
    expect(
      actionSchema.parse({ kind: "whatsapp", label: "WA", target: "+54 9 11 5555 6666" }).target,
    ).toBe("https://wa.me/5491155556666");
    expect(
      actionSchema.parse({ kind: "email", label: "Mail", target: "turnos@clinica.com" }).target,
    ).toBe("mailto:turnos@clinica.com");
  });
  it("rejects unsafe links", () => {
    expect(
      actionSchema.safeParse({ kind: "web", label: "x", target: "javascript:alert(1)" }).success,
    ).toBe(false);
    expect(
      actionSchema.safeParse({ kind: "map", label: "x", target: "data:text/html,hi" }).success,
    ).toBe(false);
  });
  it("agent actions never carry a link", () => {
    const a = actionSchema.parse({ kind: "agent", label: "Sacar turno", target: "https://x.com" });
    expect(a.target).toBeUndefined();
    expect(a.who).toBe("agent");
  });
});

describe("blocks", () => {
  it("validates data against the block type", () => {
    const ok = blockPutSchema.safeParse({
      type: "provider_card",
      data: {
        name: "Consultorio Ejemplo",
        rating: { value: 4.7, count: 312, source: "google_maps" },
        coverage: { plan: "OSDE 210", status: "accepted" },
        actions: [{ kind: "web", label: "Sacar turno", target: "https://example.com/turnos" }],
        extra_field: "kept",
      },
    });
    expect(ok.success).toBe(true);
    if (ok.success) expect(ok.data.data.extra_field).toBe("kept");
    const bad = blockPutSchema.safeParse({ type: "provider_card", data: { rating: { value: 9 } } });
    expect(bad.success).toBe(false);
    if (!bad.success) expect(bad.error.issues[0]?.path[0]).toBe("data");
  });
  it("rejects unknown block types", () => {
    expect(blockPutSchema.safeParse({ type: "iframe", data: {} }).success).toBe(false);
  });
  it("flags stale blocks", () => {
    const now = new Date("2026-11-29T00:00:00Z");
    expect(isStale(new Date("2026-01-01T00:00:00Z"), 90, now)).toBe(true);
    expect(isStale(new Date("2026-11-01T00:00:00Z"), 90, now)).toBe(false);
  });
});
