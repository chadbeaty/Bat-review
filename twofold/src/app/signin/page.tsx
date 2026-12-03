"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { setMode } from "@/components/household";
import { FormError, PaperPage } from "@/components/PaperPage";
import { Button, Label } from "@/components/ui";
import { friendlyAuthError } from "@/lib/authErrors";
import { safeNext } from "@/lib/safeNext";
import { cloudEnabled, supabase } from "@/lib/supabase/client";

type View = "signin" | "signup" | "reset" | "sent" | "reset-sent";

function SignIn() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const inviting = next.startsWith("/invite/");
  const [view, setView] = useState<View>(params.get("mode") === "signup" ? "signup" : "signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(params.get("error") ? "That link didn't work or has expired. Try again." : null);

  useEffect(() => {
    const sb = supabase();
    sb?.auth.getSession().then(({ data }) => {
      if (data.session) {
        setMode("cloud");
        router.replace(next);
      }
    });
  }, [router, next]);

  if (!cloudEnabled) {
    return (
      <PaperPage aside={<Aside view="signin" inviting={false} />}>
        <h1 className="display mb-3 text-[28px]">Accounts aren&apos;t switched on yet</h1>
        <p className="mb-6 text-ink-2">This copy of TwoFold isn&apos;t connected to its database, so there&apos;s nothing to sign in to. You can still try everything in the demo household, saved on this device.</p>
        <Link href="/demo" className="inline-flex h-11 items-center rounded-full bg-ink px-5 font-medium text-paper hover:bg-ink-2">
          Open the demo
        </Link>
      </PaperPage>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const sb = supabase();
    if (!sb) return;
    setBusy(true);
    setError(null);
    const callback = `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
    try {
      if (view === "reset") {
        const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/auth/callback?next=/reset` });
        if (error) throw error;
        setView("reset-sent");
        return;
      }
      if (view === "signup") {
        const { data, error } = await sb.auth.signUp({ email: email.trim(), password, options: { data: { display_name: name.trim() }, emailRedirectTo: callback } });
        if (error) throw error;
        if (!data.session) {
          setView("sent");
          return;
        }
      } else {
        const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      }
      setMode("cloud");
      if (view === "signup" && !inviting) {
        try {
          localStorage.setItem("twofold:my-name", name.trim());
        } catch {
          /* ignore */
        }
      }
      router.replace(next);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      // An existing email on "Create account": move them to Sign in with the email kept, rather than a dead end.
      if (view === "signup" && /already (been )?registered|already exists/i.test(raw)) {
        setView("signin");
        setPassword("");
        setError("You already have an account. Sign in with your password, or reset it below.");
        return;
      }
      setError(friendlyAuthError(raw));
    } finally {
      setBusy(false);
    }
  }

  if (view === "sent" || view === "reset-sent") {
    return (
      <PaperPage aside={<Aside view={view} inviting={inviting} />}>
        <h1 className="display mb-3 text-[28px]">Check your inbox</h1>
        <p className="mb-6 text-ink-2">
          We sent a link to <b>{email}</b>. {view === "sent" ? "Open it on this device to confirm your email and carry on." : "Open it to choose a new password."}
        </p>
        <Button tone="quiet" onClick={() => setView("signin")}>
          Back to sign in
        </Button>
      </PaperPage>
    );
  }

  const title = view === "signup" ? (inviting ? "Make your account to join" : "Start your household") : view === "reset" ? "Reset your password" : "Welcome back";

  return (
    <PaperPage aside={<Aside view={view} inviting={inviting} />}>
      <h1 className="display mb-6 text-[30px]">{title}</h1>
      <form onSubmit={submit} className="space-y-4" noValidate={false}>
        {view === "signup" ? (
          <div>
            <Label htmlFor="name">Your first name</Label>
            <input id="name" className="field" autoComplete="given-name" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
        ) : null}
        <div>
          <Label htmlFor="email">Email</Label>
          <input id="email" className="field" type="email" autoComplete="email" inputMode="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        {view !== "reset" ? (
          <div>
            <Label htmlFor="password" hint={view === "signup" ? "8 or more characters" : undefined}>
              Password
            </Label>
            <input
              id="password"
              className="field"
              type="password"
              autoComplete={view === "signup" ? "new-password" : "current-password"}
              required
              minLength={view === "signup" ? 8 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        ) : null}
        <FormError>{error}</FormError>
        {view === "signin" && error && /reset|match/i.test(error) ? (
          <Button type="button" tone="line" className="w-full" onClick={() => (setView("reset"), setError(null))}>
            Reset my password
          </Button>
        ) : null}
        <Button type="submit" size="lg" className="w-full" busy={busy} disabled={!email || (view !== "reset" && !password) || (view === "signup" && !name.trim())}>
          {view === "signup" ? "Create account" : view === "reset" ? "Send reset link" : "Sign in"}
        </Button>
      </form>
      <div className="mt-6 space-y-2 text-[14px] text-ink-2">
        {view === "signin" ? (
          <>
            <p>
              New here?{" "}
              <button className="text-fern underline underline-offset-4" onClick={() => (setView("signup"), setError(null))}>
                Create an account
              </button>
            </p>
            <p>
              <button className="text-ink-3 underline underline-offset-4 hover:text-ink" onClick={() => (setView("reset"), setError(null))}>
                Forgot your password?
              </button>
            </p>
          </>
        ) : (
          <p>
            Already have an account?{" "}
            <button className="text-fern underline underline-offset-4" onClick={() => (setView("signin"), setError(null))}>
              Sign in
            </button>
          </p>
        )}
        {!inviting ? (
          <p className="pt-2 text-ink-3">
            Just looking?{" "}
            <Link href="/demo" className="underline underline-offset-4 hover:text-ink">
              Try the demo household
            </Link>
          </p>
        ) : null}
      </div>
    </PaperPage>
  );
}

function Aside({ view, inviting }: { view: View; inviting: boolean }) {
  return (
    <div className="flex h-full flex-col justify-between gap-8">
      <p className="display text-[26px] leading-[1.2] text-ink sm:text-[30px]">
        {inviting ? (
          <>
            Someone saved you <span className="italic text-fern">a seat</span> at the kitchen table.
          </>
        ) : view === "signup" ? (
          <>
            One place for the <span className="italic text-fern">everything</span> you two keep in your heads.
          </>
        ) : (
          <>
            Pick up <span className="italic text-fern">where you left off.</span>
          </>
        )}
      </p>
      <p className="text-[13.5px] text-ink-3">Your household is visible only to the two of you. Private notes stay private, even from each other.</p>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense>
      <SignIn />
    </Suspense>
  );
}
