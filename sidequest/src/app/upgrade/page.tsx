"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { track } from "@/lib/analytics";
import { allowPremium } from "@/lib/context";
import { useStore } from "@/lib/store/store";
import { ensureUser } from "@/lib/supabase/client";

const PERKS = [
  ["sparkle", "AI quests made for your crew", "100 a month instead of 15. The library is always unlimited."],
  ["calendar", "Weekend Mode", "A full two-day plan matched to the forecast."],
  ["magnifier", "Custom scavenger hunts", "Any theme you can think of: dinosaurs, space, pirates."],
  ["family", "Bigger crews", "Grandparents, cousins, the neighbor kids."],
  ["flag", "Premium mission packs", "Bigger outings like zoo field research."],
] as const;

export default function Upgrade() {
  const plan = useStore((s) => s.plan);
  const [interval, setInterval] = useState<"month" | "year">("year");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [billing, setBilling] = useState<boolean | null>(null);
  const premium = plan === "premium";
  const beta = allowPremium(plan) && !premium;

  useEffect(() => {
    track("upgrade_viewed", { plan: plan ?? "free" });
    void fetch("/api/billing/checkout").then(async (r) => setBilling(r.ok ? ((await r.json()) as { enabled: boolean }).enabled : false)).catch(() => setBilling(false));
  }, [plan]);

  async function go(path: "checkout" | "portal") {
    setBusy(true);
    setMsg("");
    await ensureUser();
    if (path === "checkout") track("checkout_started", { interval });
    const res = await fetch(`/api/billing/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ interval }) });
    setBusy(false);
    if (!res.ok) return setMsg("Billing isn't available right now. Try again soon.");
    const { url } = (await res.json()) as { url: string };
    location.href = url;
  }

  return (
    <main className="mx-auto min-h-dvh max-w-[520px] pb-10">
      <PageHeader title="Sidequest Plus" back="/family" kicker="For families who press the button a lot." />
      <ul className="mt-4 space-y-3 px-5">
        {PERKS.map(([icon, title, body]) => (
          <li key={title} className="flex gap-3.5">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-marigold">
              <Icon name={icon} size={20} />
            </span>
            <span>
              <span className="block font-bold">{title}</span>
              <span className="text-[14px] text-pine-2">{body}</span>
            </span>
          </li>
        ))}
      </ul>

      <div className="mx-4 mt-8 rounded-[28px] border-[1.5px] border-pine bg-cream p-5">
        {premium ? (
          <>
            <p className="font-display text-[26px]">You&rsquo;re on Plus.</p>
            <button type="button" disabled={busy} onClick={() => go("portal")} className="mt-4 h-14 w-full rounded-full bg-pine font-bold text-cream">
              Manage billing
            </button>
          </>
        ) : (
          <>
            <div className="flex gap-2" role="radiogroup" aria-label="Billing">
              <button type="button" role="radio" aria-checked={interval === "year"} onClick={() => setInterval("year")} className="chip flex-1 rounded-[20px] px-3 py-3 text-left">
                <span className="block text-[13px] font-bold">Yearly</span>
                <span className="font-display text-[24px]">$39.99</span>
                <span className="block text-[12px] opacity-80">about $3.33 a month</span>
              </button>
              <button type="button" role="radio" aria-checked={interval === "month"} onClick={() => setInterval("month")} className="chip flex-1 rounded-[20px] px-3 py-3 text-left">
                <span className="block text-[13px] font-bold">Monthly</span>
                <span className="font-display text-[24px]">$4.99</span>
                <span className="block text-[12px] opacity-80">cancel anytime</span>
              </button>
            </div>
            {beta ? (
              <p className="mt-4 rounded-[18px] bg-marigold px-4 py-3 text-[14px] font-semibold">You&rsquo;re a beta family, so all of this is already unlocked for free. Thanks for testing.</p>
            ) : null}
            {billing ? (
              <button type="button" disabled={busy} onClick={() => go("checkout")} className="dome mt-4 h-14 w-full rounded-full text-[16px] font-bold">
                {busy ? "Opening checkout…" : "Get Plus"}
              </button>
            ) : billing === false && !beta ? (
              <p className="mt-4 text-[14px] text-pine-2">Payments open soon.</p>
            ) : null}
            {msg ? <p className="mt-2 text-[14px] text-persimmon-deep">{msg}</p> : null}
            <p className="mt-3 text-[12px] text-pine-3">Secure checkout by Stripe. Cancel in two taps from Family → Account.</p>
          </>
        )}
      </div>
    </main>
  );
}
