// Docs: docs/templates/nextjs-inbox.md
// Start of the OAuth handshake. Registers this app as an OAuth client for its own origin (once,
// cached), mints a PKCE verifier + CSRF state, stashes them in a short-lived cookie, and 302s the
// user to MailKite's authorize/consent screen. No client id/secret env var — the app self-registers.
import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { TX_COOKIE, txCookieOptions, serialize, safeReturnTo } from "@/lib/session";
import { registerClient, pkce, randomState, authorizeUrl } from "@/lib/oauth";

export async function GET(request: NextRequest): Promise<NextResponse | Response> {
  const origin = request.nextUrl.origin;
  const returnTo = safeReturnTo(request.nextUrl.searchParams.get("returnTo"));

  try {
    const clientId = await registerClient(origin);
    const { verifier, challenge } = await pkce();
    const state = randomState();

    (await cookies()).set(TX_COOKIE, serialize({ verifier, state, clientId, returnTo }), txCookieOptions);
    return NextResponse.redirect(await authorizeUrl(origin, clientId, challenge, state));
  } catch (e) {
    const msg = e instanceof Error ? e.message : "could not start sign-in";
    return new Response(`Sign-in with MailKite is unavailable: ${msg}`, { status: 502 });
  }
}
