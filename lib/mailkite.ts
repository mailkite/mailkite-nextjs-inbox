// Docs: docs/templates/nextjs-inbox.md
// MailKite client + the API shapes this starter reads. Server-only — never import
// from a client component (the API key must not reach the browser bundle).
import { MailKite } from "mailkite";

let client: MailKite | undefined;

/**
 * Lazy singleton (vs. `export const mk = new MailKite(...)`) on purpose: constructing
 * at module scope would throw during `next build` before you've set MAILKITE_API_KEY.
 * Create a key at https://app.mailkite.dev (Settings → API keys).
 */
export function mk(): MailKite {
  const apiKey = process.env.MAILKITE_API_KEY;
  if (!apiKey) {
    throw new Error("MAILKITE_API_KEY is not set — add it to .env.local (see README)");
  }
  client ??= new MailKite(apiKey);
  return client;
}

/**
 * One row from `mk.listMessages()` (`GET /api/messages`) — MailKite's stored-message
 * list. Deliberately body-less: the list endpoint never returns text/html, so its
 * payload stays small. Fields are snake_case because these are the API's stored rows
 * (unlike the camelCase webhook event below).
 */
export interface MessageListItem {
  /** Stored message id (msg_…). */
  id: string;
  /** Replies you send are stored too — an inbox filters to "inbound". */
  direction: "inbound" | "outbound";
  from_addr: string;
  to_addr: string;
  subject: string | null;
  /** MailKite's edge spam verdict ("ham" | "spam" | null when not scored). */
  spam: string | null;
  /** Thread-root Message-ID — passed back as `inReplyTo` when replying. */
  thread_id: string | null;
  /** ms since epoch. Doubles as the `before` paging cursor. */
  received_at: number;
}

/** The full stored message inside `mk.getMessage()` — the list row plus bodies. */
export interface StoredMessage extends MessageListItem {
  text_body: string | null;
  html_body: string | null;
}

/** One attachment on a stored message. `url` is a signed, time-limited GET link. */
export interface MessageAttachment {
  id: string;
  filename: string | null;
  contentType: string | null;
  size: number;
  url: string;
}

/** The slice of the `mk.getMessage()` response this starter renders. The real
 *  response also carries deliveries/events/opens — observability data we don't need. */
export interface GetMessageResponse {
  message: StoredMessage;
  attachments: MessageAttachment[];
}

/**
 * The `email.received` event MailKite POSTs to your webhook when mail arrives at an
 * address on one of your verified domains. Full shape: https://mailkite.dev/docs/webhooks
 */
export interface InboundEmailEvent {
  /** Stored message id (msg_…) — the same id `listMessages`/`getMessage` use. */
  id: string;
  type: "email.received";
  from: { address: string };
  to: Array<{ address: string }>;
  subject: string | null;
  text: string | null;
  html: string | null;
  /** Root Message-ID of the conversation — pass as `inReplyTo` to thread a reply. */
  threadId: string | null;
  /** Edge-computed authentication + spam verdicts (null when not scored). */
  auth: { spf: string | null; dkim: string | null; dmarc: string | null; spam: string | null };
  /** `url` is a signed, time-limited GET link — fetch it with no credentials. */
  attachments: Array<{
    id?: string;
    filename: string | null;
    contentType: string | null;
    size: number;
    url?: string;
    content?: string;
  }>;
}
