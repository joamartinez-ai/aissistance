import { type NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "./server/auth/session";

/** Redirects signed-out visitors to /login. API routes authenticate themselves. */
export async function middleware(req: NextRequest) {
  const secret = process.env.SESSION_SECRET ?? "";
  const userId = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value, secret);
  if (!userId) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!login|api|_next/static|_next/image|favicon.ico|icon.svg|icon-192.png|icon-512.png|manifest.webmanifest|sw.js).*)",
  ],
};
