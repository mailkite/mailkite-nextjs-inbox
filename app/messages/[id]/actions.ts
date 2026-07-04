"use server";
// Docs: docs/templates/nextjs-inbox.md
// The reply server action. Re-fetches the message by id (never trusts hidden form
// fields for addresses), then sends with the SDK:
//   from = the address the mail arrived at (on your verified domain)
//   to   = the original sender
//   inReplyTo = the thread-root Message-ID, so the reply threads in their client.
import { redirect } from "next/navigation";
import { MailKiteError } from "mailkite";
import { mkFromSession, type GetMessageResponse } from "@/lib/mailkite";
import { buildReply } from "@/lib/messages";

export async function sendReply(formData: FormData): Promise<void> {
  const idField = formData.get("id");
  const id = typeof idField === "string" ? idField : "";
  const bodyField = formData.get("body");
  const body = (typeof bodyField === "string" ? bodyField : "").trim();
  const back = `/messages/${encodeURIComponent(id)}`;
  if (!body) redirect(`${back}?error=${encodeURIComponent("empty reply")}`);

  // Errors are surfaced as ?error=… on the message page (redirect lives OUTSIDE the
  // try — it works by throwing, and a catch-all would swallow it).
  let error: string | undefined;
  try {
    const mk = await mkFromSession();
    const { message } = (await mk.getMessage(id)) as GetMessageResponse;
    await mk.send(buildReply(message, body));
  } catch (e) {
    error = e instanceof MailKiteError ? e.message : "send failed";
  }
  redirect(error ? `${back}?error=${encodeURIComponent(error)}` : `${back}?sent=1`);
}
