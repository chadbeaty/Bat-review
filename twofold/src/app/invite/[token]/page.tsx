"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BootMessage, setMode } from "@/components/household";
import { FormError, PaperPage } from "@/components/PaperPage";
import { Button, Label } from "@/components/ui";
import { friendlyAuthError } from "@/lib/authErrors";
import { cloudEnabled, supabase } from "@/lib/supabase/client";

/*
  A partner's invitation. Anyone with the link sees only who invited them and to which household. Joining needs an
  account; the token is kept on this device while they sign up, then used once and forgotten.
*/

type Preview = { household_name: string | null; invited_by_name: string | null; status: "open" | "used" | "revoked" | "expired" | "invalid"; email_hint: string | null };
const KEY = "twofold:invite";

export default function InvitePage() {
  const router = useRouter();
  const { token } = useParams<{ token: string }>();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sb = supabase();
    if (!sb) return;
    (async () => {
      const { data, error } = await sb.rpc("invitation_preview", { invite_token: token });
      const row = (Array.isArray(data) ? data[0] : data) as Preview | undefined;
      setPreview(error || !row ? { household_name: null, invited_by_name: null, status: "invalid", email_hint: null } : row);
      const { data: s } = await sb.auth.getSession();
      setSignedIn(Boolean(s.session));
      setName(String(s.session?.user.user_metadata?.display_name ?? ""));
      try {
        if (row?.status === "open") localStorage.setItem(KEY, token);
        else if (localStorage.getItem(KEY) === token) localStorage.removeItem(KEY);
      } catch {
        /* ignore */
      }
    })();
  }, [token]);

  function forget() {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  }

  async function join(e: React.FormEvent) {
    e.preventDefault();
    const sb = supabase();
    if (!sb) return;
    setBusy(true);
    setError(null);
    const { error } = await sb.rpc("accept_invitation", { invite_token: token, my_name: name.trim() });
    setBusy(false);
    if (error) {
      setError(friendlyAuthError(error.message));
      if (/no longer valid|already belong/.test(error.message)) forget();
      return;
    }
    forget();
    setMode("cloud");
    router.replace("/home");
  }

  if (!cloudEnabled) {
    return (
      <PaperPage aside={<p className="display text-[28px]">An invitation</p>}>
        <p className="text-ink-2">This copy of TwoFold isn&apos;t connected to its database yet, so invitations can&apos;t be used here.</p>
      </PaperPage>
    );
  }
  if (!preview || signedIn === null) return <BootMessage text="Opening your invitation…" />;

  const who = preview.invited_by_name ?? "Your partner";
  const aside = (
    <div className="flex h-full flex-col justify-between gap-8">
      <p className="display text-[27px] leading-[1.2] sm:text-[31px]">
        {preview.status === "open" ? (
          <>
            {who} wants to share <span className="italic text-fern">the load</span> with you.
          </>
        ) : (
          <>This link has run its course.</>
        )}
      </p>
      <p className="text-[13.5px] text-ink-3">Tasks, lists, reminders and plans, shared between the two of you and nobody else.</p>
    </div>
  );

  if (preview.status !== "open") {
    const why = preview.status === "used" ? "This invitation has already been used." : preview.status === "expired" ? "This invitation expired. Invitations last 7 days." : preview.status === "revoked" ? "A newer invitation replaced this one." : "This link isn't a valid invitation.";
    return (
      <PaperPage aside={aside}>
        <h1 className="display mb-3 text-[28px]">Can&apos;t use this link</h1>
        <p className="mb-6 text-ink-2">{why} Ask {preview.invited_by_name ?? "the person who sent it"} for a fresh link from TwoFold&apos;s Settings.</p>
        <Link href="/" className="text-fern underline underline-offset-4">
          What is TwoFold?
        </Link>
      </PaperPage>
    );
  }

  return (
    <PaperPage aside={aside}>
      <p className="eyebrow mb-1">You&apos;re invited to</p>
      <h1 className="display mb-5 text-[30px]">{preview.household_name}</h1>
      {preview.email_hint ? <p className="mb-5 text-[14px] text-ink-3">This invitation is for {preview.email_hint}.</p> : null}
      {signedIn ? (
        <form onSubmit={join} className="space-y-4">
          <div>
            <Label htmlFor="name">Your first name</Label>
            <input id="name" className="field" required maxLength={40} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <FormError>{error}</FormError>
          <Button type="submit" size="lg" className="w-full" busy={busy} disabled={!name.trim()}>
            Join {preview.household_name}
          </Button>
          <p className="text-[13px] text-ink-3">
            Not you?{" "}
            <button
              type="button"
              className="underline underline-offset-4 hover:text-ink"
              onClick={async () => {
                await supabase()?.auth.signOut();
                setSignedIn(false);
              }}
            >
              Use a different account
            </button>
          </p>
        </form>
      ) : (
        <div className="space-y-3">
          <p className="text-ink-2">Create your own account to join. It takes a minute, and your password stays yours.</p>
          <Link href={`/signin?mode=signup&next=${encodeURIComponent(`/invite/${token}`)}`} className="flex h-12 w-full items-center justify-center rounded-full bg-ink font-medium text-paper hover:bg-ink-2">
            Create my account
          </Link>
          <Link href={`/signin?next=${encodeURIComponent(`/invite/${token}`)}`} className="flex h-12 w-full items-center justify-center rounded-full border border-crease-2 font-medium text-ink hover:bg-paper-2">
            I already have one
          </Link>
        </div>
      )}
    </PaperPage>
  );
}
