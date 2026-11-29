import { env } from "../env";

export type Email = { to: string; subject: string; text: string; html?: string };

/** Sends through Resend when RESEND_API_KEY is set; otherwise logs to the console. */
export async function sendEmail(email: Email): Promise<void> {
  const { RESEND_API_KEY, EMAIL_FROM } = env();
  if (!RESEND_API_KEY) {
    console.info(`[email:console] to=${email.to} subject="${email.subject}"\n${email.text}`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: EMAIL_FROM, ...email }),
  });
  if (!res.ok) {
    throw new Error(`Email provider returned ${res.status}: ${await res.text()}`);
  }
}
