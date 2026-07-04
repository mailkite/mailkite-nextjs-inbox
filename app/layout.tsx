// Docs: docs/templates/nextjs-inbox.md
// Shell: header + centered column. System fonts, dark-mode aware — no client JS.
import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Inbox — MailKite",
  description:
    "A zero-database email inbox on Next.js: MailKite receives and stores the mail, this app reads it with the SDK and replies threaded.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-zinc-50 font-sans text-[15px] text-zinc-900 antialiased dark:bg-zinc-950 dark:text-zinc-100">
        <main className="mx-auto max-w-2xl px-4 pt-8 pb-16">
          <header className="mb-6 flex items-baseline justify-between gap-3">
            <h1 className="text-lg font-semibold tracking-tight">
              <Link href="/">Inbox</Link>
            </h1>
            <span className="flex items-baseline gap-3 text-xs text-zinc-500">
              <a href="/api/auth/logout" className="underline decoration-zinc-300 underline-offset-2 hover:text-zinc-700 dark:decoration-zinc-700 dark:hover:text-zinc-300">
                Sign out
              </a>
              <span>
                powered by{" "}
                <a href="https://mailkite.dev" className="underline decoration-zinc-300 underline-offset-2 hover:text-zinc-700 dark:decoration-zinc-700 dark:hover:text-zinc-300">
                  MailKite
                </a>
              </span>
            </span>
          </header>
          {children}
        </main>
      </body>
    </html>
  );
}
