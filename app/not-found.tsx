// Docs: docs/templates/nextjs-inbox.md
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white px-6 py-12 text-center dark:border-zinc-800 dark:bg-zinc-900">
      <p className="font-medium">Message not found.</p>
      <p className="mt-2 text-sm text-zinc-500">
        <Link href="/" className="text-blue-600 hover:underline dark:text-blue-400">
          Back to inbox
        </Link>
      </p>
    </div>
  );
}
