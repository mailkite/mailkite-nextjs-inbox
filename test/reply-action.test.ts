// Docs: docs/templates/nextjs-inbox.md
// Server-action tests with a mocked SDK. Two seams are stubbed: `@/lib/mailkite`
// (no network) and `next/navigation` (the real redirect() throws a control-flow
// error that only Next's runtime understands — the stub throws a readable sentinel
// we assert on instead).
import { beforeEach, expect, test, vi } from "vitest";
import { MailKiteError } from "mailkite";
import { mkFromSession, type GetMessageResponse } from "@/lib/mailkite";
import { sendReply } from "../app/messages/[id]/actions";

vi.mock("@/lib/mailkite", () => ({ mkFromSession: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));

const DETAIL: GetMessageResponse = {
  message: {
    id: "msg_test_1",
    direction: "inbound",
    from_addr: "ada@example.com",
    to_addr: "inbox@myapp.dev",
    subject: "Hello there",
    spam: "ham",
    thread_id: "<root-message-id@example.com>",
    received_at: 1750000000000,
    text_body: "Does the inbox work?",
    html_body: null,
  },
  attachments: [],
};

const getMessage = vi.fn();
const send = vi.fn();

beforeEach(() => {
  getMessage.mockReset().mockResolvedValue(DETAIL);
  send.mockReset().mockResolvedValue({ id: "msg_out_1", status: "queued" });
  // Only the two methods the action touches — cast is confined to the test.
  vi.mocked(mkFromSession).mockResolvedValue({ getMessage, send } as unknown as Awaited<ReturnType<typeof mkFromSession>>);
});

function form(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

test("sends via the SDK with addresses swapped and inReplyTo threading", async () => {
  await expect(sendReply(form({ id: "msg_test_1", body: "Yes — it works!" }))).rejects.toThrow(
    "REDIRECT:/messages/msg_test_1?sent=1",
  );

  expect(getMessage).toHaveBeenCalledExactlyOnceWith("msg_test_1");
  expect(send).toHaveBeenCalledExactlyOnceWith({
    from: "inbox@myapp.dev",
    to: "ada@example.com",
    subject: "Re: Hello there",
    text: "Yes — it works!",
    inReplyTo: "<root-message-id@example.com>",
  });
});

test("rejects an empty reply without calling the SDK", async () => {
  await expect(sendReply(form({ id: "msg_test_1", body: "   " }))).rejects.toThrow(
    "REDIRECT:/messages/msg_test_1?error=empty%20reply",
  );
  expect(send).not.toHaveBeenCalled();
});

test("surfaces a send failure as ?error= instead of crashing", async () => {
  send.mockRejectedValue(new MailKiteError(403, "domain not verified"));

  await expect(sendReply(form({ id: "msg_test_1", body: "hi" }))).rejects.toThrow(
    `REDIRECT:/messages/msg_test_1?error=${encodeURIComponent("domain not verified")}`,
  );
});

test("surfaces an unknown message id as ?error=", async () => {
  getMessage.mockRejectedValue(new MailKiteError(404, "not found"));

  await expect(sendReply(form({ id: "msg_nope", body: "hi" }))).rejects.toThrow(
    `REDIRECT:/messages/msg_nope?error=${encodeURIComponent("not found")}`,
  );
  expect(send).not.toHaveBeenCalled();
});
