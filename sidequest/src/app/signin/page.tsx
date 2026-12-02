"use client";

import { useState } from "react";
import { PageHeader } from "@/components/AppShell";
import { cloudEnabled, supabase } from "@/lib/supabase/client";

export default function SignIn() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");
  return (
    <main className="mx-auto min-h-dvh max-w-[520px]">
      <PageHeader title="Welcome back" back="/welcome" kicker="We'll email you a link. No password to remember." />
      <div className="px-5 pt-4">
        {!cloudEnabled ? (
          <p className="text-pine-2">Accounts aren&rsquo;t switched on yet. Your family is saved on this phone.</p>
        ) : sent ? (
          <p className="rounded-[22px] border-[1.5px] border-pine bg-cream p-4 text-[16px]">Check {email} for a sign-in link. Open it on this phone.</p>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setErr("");
              const { error } = await supabase()!.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${location.origin}/auth/callback`, shouldCreateUser: false } });
              if (error) setErr("We couldn't find that account, or email is busy. Try again in a minute.");
              else setSent(true);
            }}
          >
            <label htmlFor="em" className="text-[14px] font-bold text-pine-3">
              Email
            </label>
            <input id="em" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-2 h-14 w-full rounded-[18px] border-[1.5px] border-pine/25 bg-cream px-4 text-[17px] outline-none focus:border-pine" />
            {err ? <p className="mt-2 text-[14px] text-persimmon-deep">{err}</p> : null}
            <button type="submit" className="mt-4 h-14 w-full rounded-full bg-pine text-[16px] font-bold text-cream">
              Email me a link
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
