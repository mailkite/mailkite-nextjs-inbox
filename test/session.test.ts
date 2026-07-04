// Docs: docs/templates/nextjs-inbox.md
// Pure session helpers — cookie (de)serialization, expiry math, and the open-redirect guard.
// No Next.js, no cookies, no network.
import { expect, test } from "vitest";
import { parseSession, parseTx, isExpired, safeReturnTo, serialize, type Session } from "../lib/session";

const SESSION: Session = { accessToken: "jwt.abc", refreshToken: "mkr_x", expiresAt: 2_000_000, clientId: "mkcli_1" };

test("parseSession round-trips a valid session and rejects junk", () => {
  expect(parseSession(serialize(SESSION))).toEqual(SESSION);
  expect(parseSession(undefined)).toBeNull();
  expect(parseSession("not json")).toBeNull();
  // Missing the required fields → treated as no session.
  expect(parseSession(JSON.stringify({ refreshToken: "x" }))).toBeNull();
});

test("parseTx requires verifier + state", () => {
  const tx = { verifier: "v", state: "s", clientId: "c", returnTo: "/x" };
  expect(parseTx(JSON.stringify(tx))).toEqual(tx);
  expect(parseTx(JSON.stringify({ state: "s" }))).toBeNull();
  expect(parseTx(undefined)).toBeNull();
});

test("isExpired treats the last minute of the token as expired (refresh early)", () => {
  const now = 1_000_000;
  expect(isExpired({ ...SESSION, expiresAt: now + 5 * 60_000 }, now)).toBe(false);
  expect(isExpired({ ...SESSION, expiresAt: now + 30_000 }, now)).toBe(true); // inside the 60s skew
  expect(isExpired({ ...SESSION, expiresAt: now - 1 }, now)).toBe(true);
});

test("safeReturnTo only allows same-origin absolute paths (no open redirect)", () => {
  expect(safeReturnTo("/messages/msg_1")).toBe("/messages/msg_1");
  expect(safeReturnTo("//evil.com")).toBe("/"); // protocol-relative → rejected
  expect(safeReturnTo("https://evil.com")).toBe("/");
  expect(safeReturnTo(null)).toBe("/");
  expect(safeReturnTo(undefined)).toBe("/");
});
