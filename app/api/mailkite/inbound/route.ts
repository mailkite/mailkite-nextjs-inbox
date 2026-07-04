// Docs: docs/templates/nextjs-inbox.md
// MailKite inbound-email webhook — turns email sent to your domain into a signed
// POST to this route. Point your MailKite webhook at
// https://<your-app>/api/mailkite/inbound (dashboard → your domain → Webhook).
//
// Zero-database design: MailKite already stored the message before this fires, and
// the inbox pages read it back with the SDK — so all this route has to do is verify
// the signature, revalidate the cached inbox, and ack. It's also the hook point for
// your own logic: notify Slack, kick off a job, auto-reply, persist a search index…
import { revalidatePath } from "next/cache";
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
    // New mail: bust the statically-cached inbox so it re-renders with this message.
    revalidatePath("/");
    // Your custom logic goes here — e.g. an instant auto-reply, threaded:
    //   import { mk } from "@/lib/mailkite";
    //   await mk().send({
    //     from: event.to[0]?.address ?? "",   // the address the email arrived at
    //     to: event.from.address,
    //     subject: `Re: ${event.subject ?? ""}`,
    //     text: "Got it — thanks!",
    //     inReplyTo: event.threadId ?? undefined,
    //   });
  }

  // Acknowledge so MailKite records the delivery as succeeded ({"status":"ok"}).
  return new Response(MailKite.replyOk(), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}
