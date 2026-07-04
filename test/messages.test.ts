// Docs: docs/templates/nextjs-inbox.md
// Unit tests for the pure helpers. The reply MAPPING is deliberately a pure function
// (lib/messages.ts) so the interesting logic is tested here without Next plumbing;
// the server action around it is covered in reply-action.test.ts.
import { expect, test } from "vitest";
import { buildReply, formatWhen, snippet } from "../lib/messages";

const MSG = {
  from_addr: "ada@example.com",
  to_addr: "inbox@myapp.dev",
  subject: "Hello there",
  thread_id: "<root-message-id@example.com>",
};

test("buildReply swaps addresses, prefixes Re:, and threads with inReplyTo", () => {
  expect(buildReply(MSG, "Yes — it works!")).toEqual({
    from: "inbox@myapp.dev", // the address the mail arrived at — on your verified domain
    to: "ada@example.com",
    subject: "Re: Hello there",
    text: "Yes — it works!",
    inReplyTo: "<root-message-id@example.com>",
  });
});

test("buildReply does not stack Re: prefixes", () => {
  expect(buildReply({ ...MSG, subject: "RE: Hello there" }, "hi").subject).toBe("RE: Hello there");
});

test("buildReply handles a missing subject and a missing thread", () => {
  const reply = buildReply({ ...MSG, subject: null, thread_id: null }, "hi");
  expect(reply.subject).toBe("Re:");
  expect(reply.inReplyTo).toBeUndefined();
});

test("snippet prefers text, strips tags from HTML, collapses whitespace, caps at 140", () => {
  expect(snippet({ text_body: "  line one\n\nline two  ", html_body: "<p>nope</p>" })).toBe(
    "line one line two",
  );
  expect(snippet({ text_body: null, html_body: "<p>Hello <b>world</b></p>" })).toBe("Hello world");
  expect(snippet({ text_body: "x".repeat(300), html_body: null })).toHaveLength(140);
  expect(snippet({ text_body: null, html_body: null })).toBe("");
});

test("formatWhen buckets relative times and falls back to a date", () => {
  const now = Date.UTC(2026, 6, 1, 12, 0, 0);
  expect(formatWhen(now - 5 * 1000, now)).toBe("just now");
  expect(formatWhen(now - 5 * 60 * 1000, now)).toBe("5m ago");
  expect(formatWhen(now - 3 * 3600 * 1000, now)).toBe("3h ago");
  expect(formatWhen(now - 3 * 86400 * 1000, now)).toBe("2026-06-28");
});
