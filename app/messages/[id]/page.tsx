// Docs: docs/templates/nextjs-inbox.md
// Message detail + reply. Reads the full message with `mk.getMessage()` (zero-DB —
// MailKite is the store) and replies via a server action (actions.ts).
import Link from "next/link";
import { notFound } from "next/navigation";
import { MailKiteError } from "mailkite";
import { mkFromSession, type GetMessageResponse } from "@/lib/mailkite";
import { formatWhen } from "@/lib/messages";
import { sendReply } from "./actions";

export const dynamic = "force-dynamic";

export default async function MessagePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sent?: string; error?: string }>;
}) {
  const { id } = await params;
  const { sent, error } = await searchParams;

  let res: GetMessageResponse;
  try {
    const mk = await mkFromSession();
    res = (await mk.getMessage(id)) as GetMessageResponse;
  } catch (e) {
    if (e instanceof MailKiteError && e.status === 404) notFound();
    throw e;
  }
  const { message: msg, attachments } = res;

  return (
    <>
      <Link href="/" className="mb-3 inline-block text-sm text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300">
        &larr; Back to inbox
      </Link>

      {sent ? (
        <p className="mb-4 rounded-lg bg-green-100 px-4 py-2.5 text-sm text-green-800 dark:bg-green-950 dark:text-green-300">
          Reply sent.
        </p>
      ) : null}
      {error ? (
        <p className="mb-4 rounded-lg bg-red-100 px-4 py-2.5 text-sm text-red-800 dark:bg-red-950 dark:text-red-300">
          Reply failed: {error}
        </p>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <div className="border-b border-zinc-200 px-4 py-4 dark:border-zinc-800">
          <h2 className="font-semibold tracking-tight">
            {msg.subject || "(no subject)"}
            {msg.spam === "spam" ? (
              <span className="ml-2 rounded-full bg-red-100 px-2 py-px align-[2px] text-[11px] font-medium text-red-700 dark:bg-red-950 dark:text-red-400">
                spam
              </span>
            ) : null}
          </h2>
          <p className="mt-1 font-mono text-xs text-zinc-500">
            {msg.from_addr} → {msg.to_addr} · {formatWhen(msg.received_at)}
          </p>
        </div>

        <div className="px-4 py-4">
          {msg.text_body ? (
            <pre className="font-sans whitespace-pre-wrap break-words">{msg.text_body}</pre>
          ) : msg.html_body ? (
            // Untrusted email HTML: render it in a fully sandboxed iframe (no scripts,
            // no same-origin access) instead of injecting it into our page.
            <iframe
              sandbox=""
              srcDoc={msg.html_body}
              title="Email body"
              className="min-h-80 w-full rounded-md border-0 bg-white"
            />
          ) : (
            <p className="text-zinc-500">(empty body)</p>
          )}
        </div>

        {attachments.length > 0 ? (
          <div className="border-t border-zinc-200 px-4 py-3 dark:border-zinc-800">
            <ul className="space-y-1">
              {attachments.map((a) => (
                <li key={a.id} className="text-sm">
                  {/* Signed, time-limited URL from the API — no credentials needed. */}
                  <a href={a.url} className="font-mono text-[13px] text-blue-600 hover:underline dark:text-blue-400">
                    {a.filename || "attachment"}
                  </a>
                  <span className="ml-2 text-xs text-zinc-500">{Math.ceil(a.size / 1024)} KB</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {/* Plain form + server action — replying works with zero client-side JS. */}
        <form action={sendReply} className="grid gap-2.5 border-t border-zinc-200 px-4 py-4 dark:border-zinc-800">
          <input type="hidden" name="id" value={msg.id} />
          <textarea
            name="body"
            required
            placeholder={`Reply to ${msg.from_addr} — sent from ${msg.to_addr}`}
            className="min-h-28 w-full resize-y rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-[15px] placeholder:text-zinc-400 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:placeholder:text-zinc-600"
          />
          <button
            type="submit"
            className="justify-self-start rounded-lg bg-blue-600 px-4.5 py-2 text-sm font-semibold text-white hover:bg-blue-500"
          >
            Send reply
          </button>
        </form>
      </div>
    </>
  );
}
