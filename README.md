# Next.js Inbox — the inbound-email starter

Every email template in the gallery sends. This one **receives**. [MailKite](https://mailkite.dev)
turns email sent to your domain into a signed webhook *and stores every message* — so this
starter is a full inbox with **zero database**: no Postgres, no KV, no ORM. A Next.js App Router
app reads mail server-side with the official [`mailkite`](https://www.npmjs.com/package/mailkite)
SDK, renders it, and replies — threaded — from one form. Two env vars and it runs on the Vercel
free tier.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fmailkite%2Fmailkite-nextjs-inbox&env=MAILKITE_API_KEY,MAILKITE_WEBHOOK_SECRET&envDescription=API%20key%20%2B%20webhook%20signing%20secret%20from%20app.mailkite.dev&envLink=https%3A%2F%2Fgithub.com%2Fmailkite%2Fmailkite-nextjs-inbox%23environment&project-name=mailkite-inbox&repository-name=mailkite-nextjs-inbox)

- **`/`** — the inbox: from / subject / snippet / relative time, spam-flagged, dark-mode aware.
- **`/messages/[id]`** — full message (untrusted email HTML rendered in a sandboxed iframe),
  attachments, and a reply form (server action → `mk.send()`, threaded with `inReplyTo`).
- **`POST /api/mailkite/inbound`** — the webhook receiver: verifies `x-mailkite-signature`
  with the SDK, revalidates the inbox, acks. Your custom logic hooks in here.

## How zero-database works

```
inbound email ─▶ MailKite (parses + stores it) ─▶ POST /api/mailkite/inbound
                                                      verify signature → revalidatePath("/")
GET /            ── mk.listMessages() ──▶ statically cached until the webhook busts it
GET /messages/id ── mk.getMessage()   ──▶ body + attachments
reply form       ── server action     ──▶ mk.send({ ..., inReplyTo }) over your domain
```

MailKite is the database. The inbox page is statically rendered and re-generated the moment
mail arrives (webhook → `revalidatePath`), so it stays fresh without polling — and nothing
about your mail lives in this app.

## Before you deploy: verify a domain (2 minutes, required)

MailKite **gates inbound webhooks until your domain passes DNS verification** — without this
step no mail will ever reach the app.

1. Sign up at [app.mailkite.dev](https://app.mailkite.dev) and add a domain (or buy one there,
   pre-wired).
2. Add the DNS records it shows you — **MX** for receiving (plus SPF + DKIM for sending replies).
3. Wait for the domain to show **verified**, then grab:
   - an **API key** (`mk_live_…`) — dashboard → API keys → `MAILKITE_API_KEY`
   - your **webhook signing secret** (`whsec_…`) — dashboard → Webhooks → `MAILKITE_WEBHOOK_SECRET`

## After you deploy: point the webhook here

In the dashboard (or with the SDK/CLI), set your domain's webhook to:

```
https://<your-deployment>.vercel.app/api/mailkite/inbound
```

Send an email to `anything@yourdomain.com`, open `/` — it's in the inbox. Click it, type a
reply, hit **Send reply**: it goes out over your verified domain, threaded into the sender's
conversation.

## Environment

| Variable | Required | What |
|---|---|---|
| `MAILKITE_API_KEY` | ✓ | MailKite API key (`mk_live_…`) — reads messages, sends replies. Server-side only. |
| `MAILKITE_WEBHOOK_SECRET` | ✓ | Webhook signing secret (`whsec_…`) — verifies `x-mailkite-signature` on the inbound route. |

## Local development

```bash
npm install
cp .env.example .env.local   # fill in your key + webhook secret
npm run dev                  # http://localhost:3000
```

The inbox reads your real MailKite account, so it works locally with no tunnel. To exercise
the *webhook* locally too, expose the port (`ngrok http 3000` / `cloudflared tunnel`) and set
the public URL + `/api/mailkite/inbound` as your domain's webhook — or just rely on the
5-minute revalidation window.

Tests and typecheck:

```bash
npm test             # webhook signatures, ack shape, reply mapping — no network
npm run typecheck
```

## Remix it on v0

This template is made to be remixed: open it on [v0.app](https://v0.app/templates) and ask v0
to restyle the inbox, add search, or bolt an AI auto-responder onto the webhook route — the
MailKite calls are all in `lib/` and `app/api/mailkite/inbound/route.ts`, so the surface area
to understand is tiny.

## Project layout

```
app/page.tsx                        inbox list (server component, ISR + webhook revalidate)
app/messages/[id]/page.tsx          message detail + reply form (sandboxed HTML iframe)
app/messages/[id]/actions.ts        reply server action → mk.send() with inReplyTo threading
app/api/mailkite/inbound/route.ts   signature-verified webhook receiver (your hook point)
lib/mailkite.ts                     lazy SDK singleton + API shapes
lib/messages.ts                     pure helpers: snippet, relative time, reply mapping
```

Prefer a portable non-Next flavor (Cloudflare Workers, Railway, Render, Fly, Docker — with its
own storage)? See [`mailkite/mailkite-inbound-inbox`](https://github.com/mailkite/mailkite-inbound-inbox).

## License

[MIT](LICENSE)
