// Docs: docs/templates/nextjs-inbox.md
// Webhook route tests. The route handler is a plain (Request) => Response function,
// so we call it directly — no Next server needed. Only `next/cache` is mocked
// (revalidatePath requires a live Next request store); signature verification runs
// the REAL SDK check against real HMAC signatures, same scheme as the MailKite API:
// header "t=<ms>,v1=<hex>", hex = HMAC-SHA256(secret, "<t>.<rawBody>").
import crypto from "node:crypto";
import { beforeEach, expect, test, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { POST } from "../app/api/mailkite/inbound/route";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const SECRET = "whsec_mailkite_test";

function sign(body: string, secret = SECRET, t = Date.now()): string {
  const v1 = crypto.createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return `t=${t},v1=${v1}`;
}

const EVENT = {
  id: "msg_test_1",
  type: "email.received",
  from: { address: "ada@example.com" },
  to: [{ address: "inbox@myapp.dev" }],
  subject: "Hello there",
  text: "Does the inbox work?",
  html: "<p>Does the inbox work?</p>",
  threadId: "<root-message-id@example.com>",
  auth: { spf: "pass", dkim: "pass", dmarc: "pass", spam: "ham" },
  attachments: [],
};

function post(body: string, signature: string): Promise<Response> {
  return POST(
    new Request("http://localhost/api/mailkite/inbound", {
      method: "POST",
      headers: { "content-type": "application/json", "x-mailkite-signature": signature },
      body,
    }),
  );
}

beforeEach(() => {
  process.env.MAILKITE_WEBHOOK_SECRET = SECRET;
  vi.mocked(revalidatePath).mockClear();
});

test("500s when MAILKITE_WEBHOOK_SECRET is not configured", async () => {
  delete process.env.MAILKITE_WEBHOOK_SECRET;
  const body = JSON.stringify(EVENT);
  expect((await post(body, sign(body))).status).toBe(500);
});

test("rejects a missing, forged, or tampered signature", async () => {
  const body = JSON.stringify(EVENT);

  expect((await post(body, "")).status).toBe(401);
  expect((await post(body, sign(body, "whsec_wrong"))).status).toBe(401);
  // Valid signature over different bytes (tampered body).
  expect((await post(body + " ", sign(body))).status).toBe(401);

  expect(revalidatePath).not.toHaveBeenCalled();
});

test("acks a signed email.received event and revalidates the inbox", async () => {
  const body = JSON.stringify(EVENT);
  const res = await post(body, sign(body));

  expect(res.status).toBe(200);
  expect(await res.text()).toBe('{"status":"ok"}'); // MailKite.replyOk()
  expect(res.headers.get("content-type")).toBe("application/json");
  expect(revalidatePath).toHaveBeenCalledExactlyOnceWith("/");
});

test("acks other event types without revalidating", async () => {
  const body = JSON.stringify({ ...EVENT, type: "email.test" });
  const res = await post(body, sign(body));

  expect(res.status).toBe(200);
  expect(await res.text()).toBe('{"status":"ok"}');
  expect(revalidatePath).not.toHaveBeenCalled();
});
