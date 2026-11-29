"use server";

import { requestLoginCode, verifyLoginCode } from "@/server/auth/otp";
import { SESSION_COOKIE, SESSION_MAX_AGE, createSessionToken } from "@/server/auth/session";
import { env } from "@/server/env";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export async function sendCodeAction(formData: FormData) {
  const email = String(formData.get("email") ?? "");
  const result = await requestLoginCode(email);
  if (!result.ok) redirect(`/login?error=${result.reason}&email=${encodeURIComponent(email)}`);
  redirect(`/login/verify?email=${encodeURIComponent(email.trim().toLowerCase())}`);
}

export async function verifyCodeAction(formData: FormData) {
  const email = String(formData.get("email") ?? "");
  const code = String(formData.get("code") ?? "");
  const result = await verifyLoginCode(email, code);
  if (!result.ok) {
    redirect(`/login/verify?email=${encodeURIComponent(email)}&error=${result.reason}`);
  }
  const token = await createSessionToken(result.userId, env().SESSION_SECRET);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  redirect("/");
}

export async function logoutAction() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
