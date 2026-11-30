import { m } from "@/i18n";
import type { z } from "zod";
import type { FormState } from "./forms";

/** Zod issues translated to Spanish for forms (the API keeps the English messages). */
export function invalid(error: z.ZodError): FormState {
  const v = m.validation;
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    if (errors[key]) continue;
    let msg: string = v.generic;
    if (issue.code === "too_small") msg = v.required;
    else if (issue.code === "too_big" && issue.type === "string")
      msg = v.tooLong(Number(issue.maximum));
    else if (issue.code === "invalid_string" && issue.validation === "url") msg = v.url;
    else if (issue.code === "invalid_string" && issue.validation === "email") msg = v.email;
    else if (issue.code === "invalid_date") msg = v.date;
    else if (issue.code === "invalid_enum_value") msg = v.choice;
    else if (issue.code === "unrecognized_keys") msg = v.unknownField;
    else if (issue.code === "invalid_type" && issue.received === "undefined") msg = v.required;
    else if (issue.code === "custom" && /password/i.test(issue.message)) msg = v.password;
    else if (issue.code === "custom" && /card/i.test(issue.message)) msg = v.card;
    else if (issue.code === "custom" && /http/i.test(issue.message)) msg = v.url;
    if (key === "recurrence_rule") msg = v.rule;
    if (key === "attributes.payment_method") msg = v.choice;
    if (key === "lead_days" && issue.code === "custom") msg = v.reminderWhen;
    errors[key] = msg;
  }
  return { errors, message: m.common.errorsTitle };
}
