// Docs: docs/templates/nextjs-inbox.md
// Where MailKite sends the user back with ?code=&state=. We check the state against the cookie
// (CSRF), exchange the code + PKCE verifier for tokens, drop the session cookie, and land the user
// back where they were headed. On any failure we show a readable message instead of a blank screen.
import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { SESSION_COOKIE, TX_COOKIE, sessionCookieOptions, serialize, parseTx, safeReturnTo } from "@/lib/session";
import { exchangeCode } from "@/lib/oauth";

const fail = (message: string, status = 400): Response =>
  new Response(`Sign-in failed: ${message}`, { status, headers: { "content-type": "text/plain" } });

export async function GET(request: NextRequest): Promise<NextResponse | Response> {
  const params = request.nextUrl.searchParams;
  const jar = await cookies();

  // The user (or the server) can send back ?error=access_denied when they cancel consent.
  const oauthError = params.get("error");
  if (oauthError) {
    jar.delete(TX_COOKIE);
    return fail(oauthError === "access_denied" ? "you didn't authorize access" : oauthError);
  }

  const tx = parseTx(jar.get(TX_COOKIE)?.value);
  jar.delete(TX_COOKIE); // single-use, whatever happens next
  if (!tx) return fail("your sign-in session expired — please try again");

  const code = params.get("code");
  const state = params.get("state");
  if (!code || !state) return fail("missing code or state");
  if (state !== tx.state) return fail("state mismatch — possible CSRF, aborted");

  try {
    const t = await exchangeCode({ code, verifier: tx.verifier, origin: request.nextUrl.origin, clientId: tx.clientId });
    jar.set(
      SESSION_COOKIE,
      serialize({
        accessToken: t.access_token,
        refreshToken: t.refresh_token,
        expiresAt: Date.now() + t.expires_in * 1000,
        clientId: tx.clientId,
      }),
      sessionCookieOptions,
    );
    return NextResponse.redirect(new URL(safeReturnTo(tx.returnTo), request.nextUrl.origin));
  } catch (e) {
    return fail(e instanceof Error ? e.message : "token exchange failed", 502);
  }
}
