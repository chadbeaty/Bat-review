import type { NextRequest } from "next/server";
import { z } from "zod";
import { env, features } from "@/lib/env";
import { clientKey, rateLimit, tooMany } from "@/lib/server/ratelimit";
import { serverSupabase } from "@/lib/supabase/server";

/*
  Creates a partner invitation. The database checks membership and household size, generates a random token and
  stores only its hash. The link goes back to the inviter (to share however they like) and, if Resend is set up and
  an email was given, is emailed too.
*/

const Body = z.object({ householdId: z.string().uuid(), email: z.string().trim().email().max(254).optional().or(z.literal("")) });

function origin(req: NextRequest) {
  return env.NEXT_PUBLIC_SITE_URL ?? req.nextUrl.origin;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export async function POST(req: NextRequest) {
  if (!rateLimit(clientKey(req, "invite"), 10, 60 * 60_000)) return tooMany();
  const sb = await serverSupabase();
  if (!sb) return Response.json({ error: "Cloud sync isn't set up." }, { status: 503 });
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return Response.json({ error: "Please sign in again." }, { status: 401 });
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch {
    return Response.json({ error: "That email address doesn't look right." }, { status: 400 });
  }
  const email = body.email || null;
  const { data, error } = await sb.rpc("create_invitation", { hid: body.householdId, invite_email: email });
  if (error) {
    const msg = /full/.test(error.message) ? "Your household already has two partners." : /not a member/.test(error.message) ? "That household isn't yours." : "Couldn't create the invitation.";
    return Response.json({ error: msg }, { status: 400 });
  }
  const row = Array.isArray(data) ? data[0] : data;
  const link = `${origin(req)}/invite/${row.token}`;

  let emailed = false;
  if (email && features.email) {
    const [{ data: me }, { data: h }] = await Promise.all([
      sb.from("household_members").select("display_name").eq("household_id", body.householdId).eq("user_id", auth.user.id).single(),
      sb.from("households").select("name").eq("id", body.householdId).single(),
    ]);
    const who = escapeHtml(me?.display_name ?? "Your partner");
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: email,
        subject: `${me?.display_name ?? "Your partner"} invited you to TwoFold`,
        html: `<div style="font-family:Georgia,serif;max-width:480px;margin:auto;color:#23241f;background:#fbf8f3;padding:32px">
<p style="font-size:20px">${who} set up <b>${escapeHtml(h?.name ?? "your household")}</b> on TwoFold and wants you in it.</p>
<p style="font-family:Arial,sans-serif;font-size:15px;color:#4b4c45">TwoFold is a shared brain for the two of you: tasks, lists, reminders and plans you both see, as they change.</p>
<p><a href="${link}" style="display:inline-block;background:#2f5240;color:#fbf8f3;padding:12px 20px;border-radius:10px;text-decoration:none;font-family:Arial,sans-serif">Join ${who}</a></p>
<p style="font-family:Arial,sans-serif;font-size:12px;color:#7d7c73">This link works once and expires in 7 days. If you weren't expecting it, ignore this email.</p></div>`,
      }),
    }).catch(() => null);
    emailed = Boolean(res?.ok);
  }
  return Response.json({ link, expiresAt: row.expires_at, emailed, emailConfigured: features.email });
}
