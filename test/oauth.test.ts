// Docs: docs/templates/nextjs-inbox.md
// PKCE + state generation. These are the security-critical local primitives (no network),
// so we check the S256 challenge really is base64url(SHA-256(verifier)) and that state is random.
import crypto from "node:crypto";
import { expect, test } from "vitest";
import { pkce, randomState, redirectUri } from "../lib/oauth";

const b64url = (b: Buffer): string => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

test("pkce challenge is base64url(SHA-256(verifier)), url-safe", async () => {
  const { verifier, challenge } = await pkce();
  expect(verifier).toMatch(/^[A-Za-z0-9\-_]+$/);
  expect(challenge).toMatch(/^[A-Za-z0-9\-_]+$/);
  const expected = b64url(crypto.createHash("sha256").update(verifier).digest());
  expect(challenge).toBe(expected);
});

test("each pkce() and randomState() is unique", async () => {
  const a = await pkce();
  const b = await pkce();
  expect(a.verifier).not.toBe(b.verifier);
  expect(randomState()).not.toBe(randomState());
});

test("redirectUri is always this app's own callback", () => {
  expect(redirectUri("https://my-inbox.vercel.app")).toBe("https://my-inbox.vercel.app/api/auth/callback");
});
