"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { cloudEnabled, supabase } from "@/lib/supabase/client";
import { resetAll, useStore } from "@/lib/store/store";
import { allowPremium } from "@/lib/context";
import { track } from "@/lib/analytics";

/*
  Accounts without friction: every phone is silently signed in (Supabase anonymous auth) so data is saved from the
  first tap. Adding an email turns that same account into one you can open on another phone.
*/
export function AccountPanel() {
  const plan = useStore((s) => s.plan);
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const sb = supabase();
    if (!sb) return;
    void sb.auth.getUser().then(({ data }) => setUser(data.user));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setUser(s?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  const premium = plan === "premium";
  const beta = allowPremium(plan) && !premium;

  return (
    <div className="rounded-[24px] border-[1.5px] border-pine bg-cream p-4">
      <h2 className="font-display text-[22px]">Account &amp; plan</h2>
      <p className="mt-1 text-[14px] text-pine-2">
        {premium ? "Sidequest Plus. Thank you for backing us." : beta ? "Beta family: everything is unlocked while we test." : "Free plan."}{" "}
        <Link href="/upgrade" className="font-bold underline decoration-dotted underline-offset-4">
          {premium ? "Manage" : "See Plus"}
        </Link>
      </p>

      {!cloudEnabled ? (
        <p className="mt-3 text-[14px] text-pine-2">Your family is saved on this phone. Syncing across phones switches on when the cloud database is connected.</p>
      ) : user && !user.is_anonymous ? (
        <div className="mt-3 text-[14px]">
          <p>
            Signed in as <span className="font-bold">{user.email}</span>. Your family syncs across phones.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="chip rounded-full px-4 py-2 font-bold"
              onClick={async () => {
                await supabase()!.auth.signOut();
                resetAll();
                router.replace("/welcome");
              }}
            >
              Sign out
            </button>
            <button
              type="button"
              className="rounded-full px-4 py-2 font-bold text-persimmon-deep"
              onClick={async () => {
                if (!confirm("Delete your account and every bit of your family's data? This can't be undone.")) return;
                await supabase()!.rpc("delete_my_account");
                await supabase()!.auth.signOut();
                resetAll();
                router.replace("/welcome");
              }}
            >
              Delete account
            </button>
          </div>
        </div>
      ) : (
        <form
          className="mt-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!/.+@.+\..+/.test(email)) return setMsg("That email doesn't look right.");
            setBusy(true);
            const { error } = await supabase()!.auth.updateUser({ email: email.trim() }, { emailRedirectTo: `${location.origin}/auth/callback` });
            setBusy(false);
            track("account_email_added", { ok: !error });
            setMsg(error ? "Couldn't send the email. Try again in a minute." : "Check your inbox and tap the link to finish.");
          }}
        >
          <p className="text-[14px] text-pine-2">Add your email to keep your family if you switch phones.</p>
          <div className="mt-2 flex gap-2">
            <label htmlFor="acct-email" className="sr-only">
              Email
            </label>
            <input id="acct-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="h-12 min-w-0 flex-1 rounded-[14px] border-[1.5px] border-pine/25 bg-oat px-3 outline-none focus:border-pine" />
            <button type="submit" disabled={busy} className="rounded-full bg-pine px-4 text-[14px] font-bold text-cream disabled:opacity-60">
              Save
            </button>
          </div>
          {msg ? <p className="mt-2 text-[13px] text-pine-2">{msg}</p> : null}
          <p className="mt-2 text-[13px]">
            <Link href="/signin" className="font-bold underline decoration-dotted underline-offset-4">
              Already have an account? Sign in
            </Link>
          </p>
        </form>
      )}
    </div>
  );
}
