import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Fast redirect to the login page when there is no session cookie at all.
 * This is only a convenience: every protected page and action still checks the
 * session, account status and role on the server (src/lib/auth/viewer.ts).
 */
export function proxy(request: NextRequest) {
  const cookie = getSessionCookie(request, { cookiePrefix: "sma" });
  if (!cookie) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/account/:path*", "/dashboard", "/student/:path*", "/teacher/:path*", "/admin/:path*", "/parent/:path*"],
};
