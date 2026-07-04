// Docs: docs/templates/nextjs-inbox.md
// Sign out: best-effort revoke the refresh token at MailKite, clear the session cookie, and bounce
// home (where the middleware will send an unauthenticated user back through login).
import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { SESSION_COOKIE, parseSession } from "@/lib/session";
import { revokeToken } from "@/lib/oauth";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const jar = await cookies();
  const session = parseSession(jar.get(SESSION_COOKIE)?.value);
  if (session?.refreshToken) await revokeToken(session.refreshToken);
  jar.delete(SESSION_COOKIE);
  return NextResponse.redirect(new URL("/", request.nextUrl.origin));
}
