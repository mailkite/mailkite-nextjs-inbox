// Docs: docs/templates/nextjs-inbox.md
// MailKite OAuth 2.1 + PKCE — the whole handshake this starter needs, in one file.
//
// Why OAuth and not an API key: the inbox renders on a PUBLIC URL, so it must show each
// visitor ONLY their own mail. The app therefore signs the visitor into their own MailKite
// account and reads mail with *their* short-lived access token — never a baked-in key that
// would expose one account to everyone.
//
// Zero client credentials on purpose: MailKite's authorization server is a PUBLIC client
// (no client secret) and supports RFC 7591 dynamic registration, so this app registers itself
// at runtime from its own deploy origin. That's how the whole thing runs on ONE env var
// (MAILKITE_WEBHOOK_SECRET) — there is no MAILKITE_OAUTH_CLIENT_ID/SECRET to set.
//
// Runtime-agnostic (Web Crypto + fetch only) so it works from both the Node route handlers
// and the Edge middleware.

// The authorization server. Prod default is mcp.mailkite.dev; override for local dev only.
const ISSUER = (process.env.MAILKITE_OAUTH_ISSUER ?? "https://mcp.mailkite.dev").replace(/\/$/, "");

// What we ask for — full account scope, same grant an API key carries. See api/src/oauth/server.ts.
const SCOPE = "mcp";
const CLIENT_NAME = "MailKite Next.js Inbox";

export interface OAuthEndpoints {
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint: string;
  revocation_endpoint?: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  token_type: string;
  expires_in: number;
  scope?: string;
}

/** Where the client's callback lands — always this app's own origin. */
export const redirectUri = (origin: string): string => `${origin}/api/auth/callback`;

// ---- discovery (RFC 8414), cached per process --------------------------------
let endpointsPromise: Promise<OAuthEndpoints> | undefined;
export function discover(): Promise<OAuthEndpoints> {
  endpointsPromise ??= fetch(`${ISSUER}/.well-known/oauth-authorization-server`)
    .then(async (r) => {
      if (!r.ok) throw new Error(`OAuth discovery failed (${r.status})`);
      return (await r.json()) as OAuthEndpoints;
    })
    .catch((e) => {
      endpointsPromise = undefined; // don't cache a failure
      throw e;
    });
  return endpointsPromise;
}

// ---- dynamic client registration (RFC 7591), cached per origin ---------------
const clientIdByOrigin = new Map<string, Promise<string>>();
export function registerClient(origin: string): Promise<string> {
  let p = clientIdByOrigin.get(origin);
  if (!p) {
    p = (async () => {
      const { registration_endpoint } = await discover();
      const res = await fetch(registration_endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          client_name: CLIENT_NAME,
          redirect_uris: [redirectUri(origin)],
          token_endpoint_auth_method: "none",
          grant_types: ["authorization_code", "refresh_token"],
          response_types: ["code"],
        }),
      });
      if (!res.ok) throw new Error(`OAuth client registration failed (${res.status})`);
      const body = (await res.json()) as { client_id: string };
      return body.client_id;
    })().catch((e) => {
      clientIdByOrigin.delete(origin); // let a later request retry
      throw e;
    });
    clientIdByOrigin.set(origin, p);
  }
  return p;
}

// ---- PKCE + state (Web Crypto) -----------------------------------------------
const b64url = (bytes: Uint8Array): string => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const randomB64url = (n: number): string => b64url(crypto.getRandomValues(new Uint8Array(n)));

export const randomState = (): string => randomB64url(24);

/** A PKCE verifier + its S256 challenge (the only method the server accepts). */
export async function pkce(): Promise<{ verifier: string; challenge: string }> {
  const verifier = randomB64url(48);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return { verifier, challenge: b64url(new Uint8Array(digest)) };
}

// ---- authorize URL -----------------------------------------------------------
export async function authorizeUrl(origin: string, clientId: string, challenge: string, state: string): Promise<string> {
  const { authorization_endpoint } = await discover();
  const u = new URL(authorization_endpoint);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", clientId);
  u.searchParams.set("redirect_uri", redirectUri(origin));
  u.searchParams.set("code_challenge", challenge);
  u.searchParams.set("code_challenge_method", "S256");
  u.searchParams.set("state", state);
  u.searchParams.set("scope", SCOPE);
  return u.toString();
}

// ---- token endpoint ----------------------------------------------------------
async function postToken(params: Record<string, string>): Promise<TokenResponse> {
  const { token_endpoint } = await discover();
  const res = await fetch(token_endpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params).toString(),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`token endpoint ${res.status}: ${detail.slice(0, 200)}`);
  }
  return (await res.json()) as TokenResponse;
}

/** Exchange an authorization code (+ PKCE verifier) for tokens. */
export function exchangeCode(args: { code: string; verifier: string; origin: string; clientId: string }): Promise<TokenResponse> {
  return postToken({
    grant_type: "authorization_code",
    code: args.code,
    redirect_uri: redirectUri(args.origin),
    client_id: args.clientId,
    code_verifier: args.verifier,
  });
}

/** Trade a refresh token for a fresh access token (the server rotates the refresh token). */
export function refreshTokens(args: { refreshToken: string; clientId: string }): Promise<TokenResponse> {
  return postToken({ grant_type: "refresh_token", refresh_token: args.refreshToken, client_id: args.clientId });
}

/** Best-effort refresh-token revocation on logout (RFC 7009 — the endpoint always 200s). */
export async function revokeToken(refreshToken: string): Promise<void> {
  const { revocation_endpoint } = await discover();
  if (!revocation_endpoint) return;
  await fetch(revocation_endpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token: refreshToken }).toString(),
  }).catch(() => {});
}
