import { describe, expect, it } from "vitest";
import { normalizeEmail } from "./email";

describe("normalizeEmail", () => {
  it("lowercases and trims", () => {
    expect(normalizeEmail("  Joaco@Example.COM ")).toBe("joaco@example.com");
  });
  it("rejects invalid addresses", () => {
    expect(() => normalizeEmail("not-an-email")).toThrow();
  });
});
