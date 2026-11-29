import { z } from "zod";

export const emailSchema = z.string().trim().toLowerCase().email().max(254);

export function normalizeEmail(input: string): string {
  return emailSchema.parse(input);
}
