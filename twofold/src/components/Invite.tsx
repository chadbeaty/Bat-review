"use client";
import { useState } from "react";
import { Icon } from "./Icon";
import { Button, Label, useToast } from "./ui";

/** Invite your partner: a private link to share, and an email if TwoFold can send one. */
export function InvitePartner({ householdId, demo = false, onDone }: { householdId: string; demo?: boolean; onDone?: () => void }) {
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ link: string; emailed: boolean; emailConfigured: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    if (demo) {
      toast({ text: "In the demo, Theo is already part of the household.", tone: "ok" });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/invite", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ householdId, email }) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Couldn't create the invitation.");
      setResult(body);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't create the invitation.");
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    if (!result) return;
    const text = "Join our household on TwoFold";
    if (navigator.share) {
      try {
        await navigator.share({ title: "TwoFold", text, url: result.link });
        return;
      } catch {
        /* cancelled: fall back to copy */
      }
    }
    await navigator.clipboard?.writeText(result.link).catch(() => {});
    toast({ text: "Invitation link copied.", tone: "ok" });
  }

  if (result) {
    return (
      <div className="space-y-3" data-testid="invite-result">
        {result.emailed ? <p className="text-[14px] text-fern">Sent to {email}. They can also use this link:</p> : <p className="text-[14px] text-ink-2">{email && !result.emailConfigured ? "Email isn't set up yet, so share this link with them:" : "Share this link with your partner:"}</p>}
        <div className="flex items-center gap-2 rounded-md border border-crease-2 bg-paper-2 px-3 py-2.5">
          <Icon name="link" size={16} className="shrink-0 text-ink-3" />
          <code className="min-w-0 flex-1 truncate text-[13px] text-ink-2" data-testid="invite-link">
            {result.link}
          </code>
        </div>
        <div className="flex gap-2">
          <Button tone="fern" icon="share" onClick={share}>
            Share link
          </Button>
          {onDone ? (
            <Button tone="quiet" onClick={onDone}>
              Done
            </Button>
          ) : null}
        </div>
        <p className="text-[12px] text-ink-3">It works once, only for your household, and expires in 7 days. Making a new one cancels this one.</p>
      </div>
    );
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        void create();
      }}
    >
      <div>
        <Label htmlFor="inv-email" hint="optional">
          Their email
        </Label>
        <input id="inv-email" type="email" autoComplete="off" className="field" placeholder="partner@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <p className="mt-1 text-[12px] text-ink-3">With an email, only that address can accept. Leave it blank to get a link you can text.</p>
      </div>
      {error ? <p className="text-[13px] text-alert" role="alert">{error}</p> : null}
      <Button tone="fern" type="submit" busy={busy} icon="mail">
        Create invitation
      </Button>
    </form>
  );
}
