import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/safeNext";
import { serverSupabase } from "@/lib/supabase/server";

/* Email links (confirm sign-up, reset password) land here. The one-time code becomes a session cookie. */
export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const next = safeNext(url.searchParams.get("next"));
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const sb = await serverSupabase();
  if (code && sb) {
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
  }
  // Links built from {{ .TokenHash }} work in any browser (the mail app's, a different phone), unlike `code`,
  // which only works in the browser that asked for the email.
  if (tokenHash && sb && (type === "recovery" || type === "signup" || type === "email" || type === "invite" || type === "magiclink")) {
    const { error } = await sb.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error) return NextResponse.redirect(new URL(type === "recovery" ? "/reset" : next, url.origin));
  }
  return NextResponse.redirect(new URL(`/signin?error=link&next=${encodeURIComponent(next)}`, url.origin));
}
