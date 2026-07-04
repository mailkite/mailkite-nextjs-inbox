// Docs: docs/templates/nextjs-inbox.md
// The signed-in session — stored entirely in cookies (zero-database, like the mail itself).
//
// The access token IS a MailKite-signed JWT: a visitor can't forge one, so the cookie needs no
// extra signing secret of our own (that's how we stay at one env var). We keep it httpOnly +
// SameSite=Lax + Secure-in-prod so JS can't read it and it isn't sent on cross-site requests.
//
// Serialization + cookie options live here; the actual read/write happens at each call site
// because Route Handlers / Server Components use `next/headers cookies()` while Edge middleware
// uses the NextRequest/NextResponse cookie APIs.

export const SESSION_COOKIE = "mk_session";
export const TX_COOKIE = "mk_oauth_tx"; // short-lived: carries PKCE state across the redirect

/** The stored session. `clientId` is kept so middleware can refresh without re-registering. */
export interface Session {
  accessToken: string;
  refreshToken?: string;
  /** ms since epoch when the access token expires. */
  expiresAt: number;
  clientId: string;
}

/** In-flight OAuth handshake state, set at /api/auth/login, consumed at /api/auth/callback. */
export interface TxState {
  verifier: string;
  state: string;
  clientId: string;
  returnTo: string;
}

const SECURE = process.env.NODE_ENV === "production";

export const sessionCookieOptions = {
  httpOnly: true,
  secure: SECURE,
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 24 * 60 * 60, // 60d — matches the refresh-token TTL; access token is refreshed in middleware
};

export const txCookieOptions = {
  httpOnly: true,
  secure: SECURE,
  sameSite: "lax" as const,
  path: "/",
  maxAge: 10 * 60, // 10m — the authorization code's own lifetime
};

export const serialize = (v: Session | TxState): string => JSON.stringify(v);

export function parseSession(raw: string | undefined): Session | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Session;
    return typeof v?.accessToken === "string" && typeof v?.clientId === "string" ? v : null;
  } catch {
    return null;
  }
}

export function parseTx(raw: string | undefined): TxState | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as TxState;
    return typeof v?.verifier === "string" && typeof v?.state === "string" ? v : null;
  } catch {
    return null;
  }
}

/** Access token counts as expired a minute early, so a refresh happens before the API 401s. */
export const isExpired = (s: Session, now = Date.now()): boolean => s.expiresAt - 60_000 <= now;

/** Only allow same-origin, path-absolute returnTo values (never an open redirect). */
export function safeReturnTo(value: string | null | undefined): string {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/";
}
