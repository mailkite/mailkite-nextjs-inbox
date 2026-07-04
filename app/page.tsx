// Docs: docs/templates/nextjs-inbox.md
// The inbox list — a server component with NO database behind it. MailKite already
// stores every message, so this page just reads `mk.listMessages()`.
//
// Per-user + always fresh: because this is a PUBLIC URL, the page is rendered per request
// as the signed-in user (it reads their session cookie via `mkFromSession()`), never from a
// shared static cache that could leak one account's mail to another. So there's no ISR here —
// each load reflects the current mail. The webhook (app/api/mailkite/inbound/route.ts) is the
// hook point for realtime/side effects, not a cache-buster.
import Link from "next/link";
import { mkFromSession, type GetMessageResponse, type MessageListItem } from "@/lib/mailkite";
import { formatWhen, snippet } from "@/lib/messages";

export const dynamic = "force-dynamic";

// One page of the newest mail. MailKite keeps the full history — paging/search live
// in the dashboard (app.mailkite.dev); pass `before`/`limit` to listMessages if you
// want them here.
const PAGE_SIZE = 30;

async function loadInbox(): Promise<{ rows: Array<MessageListItem & { snippet: string }> }> {
  const mk = await mkFromSession();
  const page = (await mk.listMessages(undefined, PAGE_SIZE)) as MessageListItem[];
  // listMessages returns both directions (replies you send are stored too) — an
  // inbox shows inbound only.
  const inbound = page.filter((m) => m.direction === "inbound");
  // The list endpoint omits bodies by design (its payload stays small), so snippets
  // come from one `getMessage` per row, fetched in parallel. ~30 small requests per
  // load; if your inbox is busy, persist your own snippet in the webhook route instead
  // (that's the hook point for it).
  const rows = await Promise.all(
    inbound.map(async (m) => {
      const detail = (await mk.getMessage(m.id).catch(() => null)) as GetMessageResponse | null;
      return { ...m, snippet: detail ? snippet(detail.message) : "" };
    }),
  );
  return { rows };
}

export default async function InboxPage() {
  let rows: Array<MessageListItem & { snippet: string }> = [];
  let loadError: string | undefined;
  try {
    ({ rows } = await loadInbox());
  } catch (e) {
    // If the token was rejected (e.g. the grant was revoked), surface it instead of
    // crashing — the "Sign out" link in the header lets the user re-authorize.
    loadError = e instanceof Error ? e.message : "failed to load messages";
  }

  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      {loadError ? (
        <div className="px-6 py-12 text-center">
          <p className="font-medium">Couldn&rsquo;t load the inbox.</p>
          <p className="mt-2 text-sm text-zinc-500">
            <code className="font-mono text-[13px]">{loadError}</code>
          </p>
          <p className="mt-2 text-sm text-zinc-500">
            Your session may have expired —{" "}
            <a href="/api/auth/logout" className="text-blue-600 hover:underline dark:text-blue-400">
              sign in again
            </a>
            .
          </p>
        </div>
      ) : rows.length === 0 ? (
        <div className="px-6 py-12 text-center text-zinc-500">
          <p className="font-medium text-zinc-700 dark:text-zinc-300">No mail yet.</p>
          <p className="mt-2 text-sm">
            Send an email to any address on your verified domain — MailKite webhooks this app
            (<code className="font-mono text-[13px]">POST /api/mailkite/inbound</code>) and it shows up here.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {rows.map((m) => (
            <li key={m.id}>
              <Link
                href={`/messages/${encodeURIComponent(m.id)}`}
                className="block px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span className="truncate font-medium">
                    {m.from_addr}
                    {m.spam === "spam" ? (
                      <span className="ml-2 rounded-full bg-red-100 px-2 py-px align-[1px] text-[11px] font-medium text-red-700 dark:bg-red-950 dark:text-red-400">
                        spam
                      </span>
                    ) : null}
                  </span>
                  <span className="text-xs whitespace-nowrap text-zinc-500 tabular-nums">
                    {formatWhen(m.received_at)}
                  </span>
                </div>
                <div className="mt-0.5 truncate text-sm">{m.subject || "(no subject)"}</div>
                {m.snippet ? (
                  <div className="truncate text-sm text-zinc-500">{m.snippet}</div>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
