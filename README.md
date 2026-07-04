# Next.js Inbox — the inbound-email starter

Every email template in the gallery sends. This one **receives**. [MailKite](https://mailkite.dev)
turns email sent to your domain into a signed webhook *and stores every message* — so this
starter is a full inbox with **zero database**: no Postgres, no KV, no ORM. A Next.js App Router
app reads mail server-side with the official [`mailkite`](https://www.npmjs.com/package/mailkite)
SDK, renders it, and replies — threaded — from one form.

**It's private.** Because the inbox lives on a public URL, visitors **sign in with their own
MailKite account** (OAuth 2.1 + PKCE) and the app reads mail with *their* token — never a shared
API key that would expose one account to everyone. That means **one env var** (a webhook secret)
and it runs on the Vercel free tier. There's no OAuth client id/secret to configure — the app
registers itself.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fmailkite%2Fmailkite-nextjs-inbox&env=MAILKITE_WEBHOOK_SECRET&envDescription=Webhook%20signing%20secret%20from%20app.mailkite.dev%20(that%27s%20the%20only%20secret%20%E2%80%94%20sign-in%20is%20OAuth)&envLink=https%3A%2F%2Fgithub.com%2Fmailkite%2Fmailkite-nextjs-inbox%23environment&project-name=mailkite-inbox&repository-name=mailkite-nextjs-inbox)

- **`/`** — the inbox (your own mail): from / subject / snippet / relative time, spam-flagged,
  dark-mode aware. Gated by sign-in.
- **`/messages/[id]`** — full message (untrusted email HTML rendered in a sandboxed iframe),
  attachments, and a reply form (server action → `mk.send()`, threaded with `inReplyTo`).
- **`/api/auth/login · /callback · /logout`** — the OAuth handshake (self-registering PKCE client;
  session in an httpOnly cookie). A `proxy.ts` gate redirects any signed-out request here.
- **`POST /api/mailkite/inbound`** — the webhook receiver: verifies `x-mailkite-signature`
  with the SDK and acks. Public by design (MailKite signs it, not a user). Your custom logic hooks
  in here.

## How it works (zero database, no API key)

```
sign in         ── OAuth 2.1 + PKCE ──▶ MailKite ──▶ session cookie (your short-lived access token)
GET /            ── mk.listMessages() ─▶ your inbox, rendered per request AS YOU (never shared-cached)
GET /messages/id ── mk.getMessage()   ─▶ body + attachments
reply form       ── server action     ─▶ mk.send({ ..., inReplyTo }) over your domain
inbound email  ──▶ MailKite (parses + stores) ──▶ POST /api/mailkite/inbound  verify signature → your hook
```

MailKite is the database — nothing about your mail lives in this app. And because each page is
rendered per request as the signed-in user (reading their session cookie), the inbox is always
fresh **and** one account's mail can never be served to another visitor from a shared cache.

## Before you deploy: verify a domain (2 minutes, required)

MailKite **gates inbound webhooks until your domain passes DNS verification** — without this
step no mail will ever reach the app.

1. Sign up at [app.mailkite.dev](https://app.mailkite.dev) and add a domain (or buy one there,
   pre-wired).
2. Add the DNS records it shows you — **MX** for receiving (plus SPF + DKIM for sending replies).
3. Wait for the domain to show **verified**, then grab your **webhook signing secret** (`whsec_…`)
   — dashboard → Webhooks → `MAILKITE_WEBHOOK_SECRET`. That's the only secret you set; there's no
   API key here (sign-in is OAuth).

## After you deploy: point the webhook here, then sign in

In the dashboard (or with the SDK/CLI), set your domain's webhook to:

```
https://<your-deployment>.vercel.app/api/mailkite/inbound
```

Open your deployment — it redirects you to **sign in with MailKite** (Google / GitHub / email),
you approve access on the consent screen, and land in *your* inbox. Send an email to
`anything@yourdomain.com`, refresh — it's there. Click it, type a reply, hit **Send reply**: it
goes out over your verified domain, threaded into the sender's conversation. "Sign out" is in the
header.

## Environment

| Variable | Required | What |
|---|---|---|
| `MAILKITE_WEBHOOK_SECRET` | ✓ | Webhook signing secret (`whsec_…`) — verifies `x-mailkite-signature` on the inbound route. **The only required var.** |
| `MAILKITE_OAUTH_ISSUER` | — | Override the OAuth issuer (defaults to `https://mcp.mailkite.dev`). Only for local testing against a dev API. |

**No API key, no OAuth client id/secret.** Reading mail is authenticated as the signed-in user via
OAuth; the app registers its own OAuth client at runtime (RFC 7591 dynamic registration).

## Local development

```bash
npm install
cp .env.example .env.local   # fill in MAILKITE_WEBHOOK_SECRET
npm run dev                  # http://localhost:3000 → redirects you to sign in
```

Sign-in and reading mail work locally with no tunnel (OAuth + the API run against
`mailkite.dev`). To exercise the *webhook* locally too, expose the port (`ngrok http 3000` /
`cloudflared tunnel`) and set the public URL + `/api/mailkite/inbound` as your domain's webhook.

Tests and typecheck:

```bash
npm test             # webhook signatures, ack shape, reply mapping, PKCE + session — no network
npm run typecheck
```

## Remix it on v0

This template is made to be remixed: open it on [v0.app](https://v0.app/templates) and ask v0
to restyle the inbox, add search, or bolt an AI auto-responder onto the webhook route — the
MailKite calls are all in `lib/` and `app/api/mailkite/inbound/route.ts`, so the surface area
to understand is tiny.

## Project layout

```
proxy.ts                            auth gate: signed-out → /api/auth/login; refreshes the token
app/page.tsx                        inbox list (server component, per-request as the signed-in user)
app/messages/[id]/page.tsx          message detail + reply form (sandboxed HTML iframe)
app/messages/[id]/actions.ts        reply server action → mk.send() with inReplyTo threading
app/api/auth/login|callback|logout  the OAuth 2.1 + PKCE handshake (route handlers)
app/api/mailkite/inbound/route.ts   signature-verified webhook receiver (your hook point)
lib/oauth.ts                        OAuth: discovery, dynamic registration, PKCE, token exchange
lib/session.ts                      session cookie shape + (de)serialization + expiry math
lib/mailkite.ts                     SDK client bound to the user's token + API shapes
lib/messages.ts                     pure helpers: snippet, relative time, reply mapping
```

Prefer a portable non-Next flavor (Cloudflare Workers, Railway, Render, Fly, Docker — with its
own storage)? See [`mailkite/mailkite-inbound-inbox`](https://github.com/mailkite/mailkite-inbound-inbox).

## License

[MIT](LICENSE)
