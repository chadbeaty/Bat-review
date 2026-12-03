"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { setMode } from "@/components/household";
import { PaperPage } from "@/components/PaperPage";
import { Button, INK } from "@/components/ui";
import { DEMO_MAYA, DEMO_THEO } from "@/lib/data/demo";
import { hasDemo, resetDemo, setDemoUser } from "@/lib/data/local";
import { cloudEnabled } from "@/lib/supabase/client";
import { useClientValue } from "@/lib/useClient";

/*
  The demo household: a made-up couple, saved only on this device. Open a second tab as the other partner and every
  change shows up in both, the same way two phones sync in the real thing.
*/

export default function DemoPage() {
  const router = useRouter();
  const existing = useClientValue(hasDemo, false);

  function enter(id: string, fresh = false) {
    if (fresh) resetDemo();
    setDemoUser(id);
    setMode("demo");
    router.push("/home");
  }

  // A shareable link straight into the demo: /demo?as=maya (or theo), optionally &next=/our-home?tab=bills.
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const as = q.get("as")?.toLowerCase();
    const id = as === "maya" ? DEMO_MAYA : as === "theo" ? DEMO_THEO : null;
    if (!id) return;
    const next = q.get("next");
    setDemoUser(id);
    setMode("demo");
    router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/home");
  }, [router]);

  return (
    <PaperPage
      aside={
        <div className="flex h-full flex-col justify-between gap-8">
          <p className="display text-[27px] leading-[1.2] sm:text-[31px]">
            Meet Maya and Theo. Two kids, one dog-eared calendar, <span className="italic text-fern">a lot going on.</span>
          </p>
          <p className="text-[13.5px] text-ink-3">The demo household is invented and lives only in this browser. Nothing you type leaves your device.</p>
        </div>
      }
    >
      <h1 className="display mb-3 text-[30px]">Try TwoFold as…</h1>
      <p className="mb-6 text-ink-2">Pick a partner. Then open this page in a second tab as the other one, and watch changes land in both.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {[
          { id: DEMO_MAYA, name: "Maya", ink: INK.fern },
          { id: DEMO_THEO, name: "Theo", ink: INK.walnut },
        ].map((p) => (
          <button
            key={p.id}
            onClick={() => enter(p.id)}
            className="group flex items-center gap-3 rounded-[var(--radius-md)] border border-crease bg-paper px-4 py-4 text-left transition-colors hover:border-crease-2 hover:bg-paper-2"
          >
            <span className="grid h-10 w-10 place-items-center rounded-full font-serif text-[18px] italic" style={{ background: p.ink.wash, color: p.ink.fg }}>
              {p.name[0]}
            </span>
            <span>
              <span className="block font-medium">{p.name}</span>
              <span className="block text-[13px] text-ink-3">Open the household as {p.name}</span>
            </span>
          </button>
        ))}
      </div>
      {existing ? (
        <div className="mt-6 flex flex-wrap items-center gap-2 text-[14px] text-ink-3">
          <span>You&apos;ve been here before. Your changes are still saved.</span>
          <Button size="sm" tone="quiet" onClick={() => enter(DEMO_MAYA, true)}>
            Start the demo fresh
          </Button>
        </div>
      ) : null}
      {cloudEnabled ? (
        <p className="mt-8 border-t border-crease pt-4 text-[14px] text-ink-2">
          Ready for your own?{" "}
          <Link href="/signin?mode=signup" className="text-fern underline underline-offset-4">
            Start your household
          </Link>
        </p>
      ) : null}
    </PaperPage>
  );
}
