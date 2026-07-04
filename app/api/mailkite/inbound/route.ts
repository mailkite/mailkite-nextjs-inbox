// Docs: docs/templates/nextjs-inbox.md
// MailKite inbound-email webhook — turns email sent to your domain into a signed
// POST to this route. Point your MailKite webhook at
// https://<your-app>/api/mailkite/inbound (dashboard → your domain → Webhook).
//
// This route is PUBLIC by design (excluded from the auth middleware) — MailKite
// authenticates itself with the `x-mailkite-signature` HMAC, not a user session. It's the
// hook point for your own server-side logic: notify Slack, kick off a job, auto-reply,
// persist a search index… The inbox pages read mail back per request (as the signed-in
// user), so there's nothing to cache-bust here.
//
// Auto-reply note: an auto-reply here CANNOT use `mkFromSession()` (there's no user session
// on a webhook). If you want the webhook to send, give it its own credential — e.g. a
// MailKite API key in an env var used only on this route — and construct the SDK with it:
//   import { MailKite } from "mailkite";
//   await new MailKite(process.env.MAILKITE_API_KEY!).send({
//     from: event.to[0]?.address ?? "",   // the address the email arrived at
//     to: event.from.address,
//     subject: `Re: ${event.subject ?? ""}`,
//     text: "Got it — thanks!",
//     inReplyTo: event.threadId ?? undefined,
//   });
import { MailKite } from "mailkite";
import type { InboundEmailEvent } from "@/lib/mailkite";

export async function POST(request: Request): Promise<Response> {
  const secret = process.env.MAILKITE_WEBHOOK_SECRET;
  if (!secret) {
    return new Response("MAILKITE_WEBHOOK_SECRET is not set", { status: 500 });
  }

  // Verify the signature against the RAW body — re-serialized JSON breaks the HMAC.
  const payload = await request.text();
  const signature = request.headers.get("x-mailkite-signature") ?? "";
  if (!MailKite.verifyWebhook(signature, payload, secret)) {
    return new Response("invalid signature", { status: 401 });
  }

  const event = JSON.parse(payload) as InboundEmailEvent;
  if (event.type === "email.received") {
    // Your custom logic goes here (see the auto-reply note above).
  }

  // Acknowledge so MailKite records the delivery as succeeded ({"status":"ok"}).
  return new Response(MailKite.replyOk(), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}
