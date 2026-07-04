// Docs: docs/templates/nextjs-inbox.md
// The gate that makes this inbox private. This is Next.js's `proxy` (formerly "middleware") —
// it runs on every matched request BEFORE the page:
//   • no session          → redirect to /api/auth/login (kicks off MailKite OAuth)
//   • session, expired    → refresh the access token here, forward it to the page, re-cookie it
//   • refresh failed      → clear the session and send them back through login
// The webhook (/api/mailkite/inbound) and the auth routes are excluded (see `config.matcher`) —
// MailKite POSTs the webhook with a signature, not a session.
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, parseSession, isExpired, serialize, sessionCookieOptions, safeReturnTo } from "@/lib/session";
import { refreshTokens } from "@/lib/oauth";

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const session = parseSession(request.cookies.get(SESSION_COOKIE)?.value);

  // Signed out → straight into the OAuth flow, returning here afterwards.
  if (!session) return toLogin(request);

  // Token still fresh → let the request through untouched.
  if (!isExpired(session)) return NextResponse.next();

  // Expired but refreshable → refresh now, so the page downstream reads a valid token.
  if (session.refreshToken) {
    try {
      const t = await refreshTokens({ refreshToken: session.refreshToken, clientId: session.clientId });
      const next = serialize({
        accessToken: t.access_token,
        refreshToken: t.refresh_token ?? session.refreshToken,
        expiresAt: Date.now() + t.expires_in * 1000,
        clientId: session.clientId,
      });
      // Set on the forwarded request (so this render sees the new token) AND on the response
      // (so the browser stores it for next time).
      request.cookies.set(SESSION_COOKIE, next);
      const res = NextResponse.next({ request });
      res.cookies.set(SESSION_COOKIE, next, sessionCookieOptions);
      return res;
    } catch {
      // fall through to a clean re-login
    }
  }

  const res = toLogin(request);
  res.cookies.delete(SESSION_COOKIE);
  return res;
}

function toLogin(request: NextRequest): NextResponse {
  const url = new URL("/api/auth/login", request.nextUrl.origin);
  url.searchParams.set("returnTo", safeReturnTo(request.nextUrl.pathname + request.nextUrl.search));
  return NextResponse.redirect(url);
}

// Gate everything except the webhook, the auth routes, and static assets.
export const config = {
  matcher: ["/((?!api/auth|api/mailkite|_next/static|_next/image|favicon.ico).*)"],
};
