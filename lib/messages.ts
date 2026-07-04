// Docs: docs/templates/nextjs-inbox.md
// Pure message helpers — no SDK, no Next.js imports, so they're trivially unit-tested
// (test/messages.test.ts) without any framework plumbing.
import type { StoredMessage } from "./mailkite";

/** First ~140 chars of the body for the inbox list — text preferred, tags stripped from HTML. */
export function snippet(msg: Pick<StoredMessage, "text_body" | "html_body">): string {
  const raw = msg.text_body ?? (msg.html_body ? msg.html_body.replace(/<[^>]*>/g, " ") : "");
  return raw.replace(/\s+/g, " ").trim().slice(0, 140);
}

/** Relative time for the list ("just now", "5m ago", …), date once it's over a day old. */
export function formatWhen(ms: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Map a stored inbound message + a typed reply into the `mk.send()` payload:
 * - `from` = the address the mail arrived at — it's on your verified domain.
 * - `inReplyTo` = the thread-root Message-ID MailKite extracted, so the reply lands
 *   in the same conversation in the recipient's mail client.
 */
export function buildReply(
  msg: Pick<StoredMessage, "from_addr" | "to_addr" | "subject" | "thread_id">,
  body: string,
): { from: string; to: string; subject: string; text: string; inReplyTo?: string } {
  const subject = msg.subject ?? "";
  return {
    from: msg.to_addr,
    to: msg.from_addr,
    subject: /^re:/i.test(subject) ? subject : `Re: ${subject}`.trim(),
    text: body,
    inReplyTo: msg.thread_id ?? undefined,
  };
}
