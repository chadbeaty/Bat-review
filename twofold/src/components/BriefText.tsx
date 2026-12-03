"use client";
import { useEffect, useMemo, useState } from "react";
import { dailyFacts, factsHash, weeklyFacts, writeLocally, type BriefFacts } from "@/lib/briefFacts";
import { Icon } from "./Icon";
import { useHousehold } from "./household";

/*
  The briefing text. The on-device version appears instantly; in a signed-in household the AI-written one replaces it
  when it arrives (and only changes when the underlying facts change). Off in Settings means no AI call at all.
*/

function useBriefing(kind: "daily" | "weekly", facts: BriefFacts) {
  const { mode, store, snap } = useHousehold();
  const local = useMemo(() => writeLocally(facts), [facts]);
  const hash = useMemo(() => factsHash(facts), [facts]);
  const [ai, setAi] = useState<{ hash: string; body: string } | null>(null);
  const pref = snap.prefs?.briefing ?? "daily";
  const wanted = pref === "daily_weekly" || pref === kind;
  const from = facts.kind === "weekly" ? facts.from : facts.date;

  useEffect(() => {
    if (mode !== "cloud" || !wanted) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch("/api/brief", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ householdId: store.householdId, kind, from }), signal: ctrl.signal });
        if (!res.ok) return;
        const out = (await res.json()) as { body: string; provider: string };
        if (out.provider !== "local") setAi({ hash, body: out.body });
      } catch {
        /* offline or aborted: the on-device briefing stays */
      }
    }, 1200);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [mode, wanted, store.householdId, kind, from, hash]);

  // An AI text written for older facts is still shown until the new one arrives, unless the day changed.
  return ai && wanted ? { text: ai.body, byAi: true } : { text: local, byAi: false };
}

export function DailyBrief({ compact = false }: { compact?: boolean }) {
  const { snap, today, me } = useHousehold();
  const share = snap.prefs?.ai_uses_household_context !== false;
  const facts = useMemo(() => dailyFacts(snap, today, me.user_id, share), [snap, today, me.user_id, share]);
  const { text, byAi } = useBriefing("daily", facts);
  const [more, setMore] = useState(false);
  if (compact) {
    // One sentence at a glance; the rest is a tap away.
    const first = text.match(/^.+?[.!?](\s|$)/)?.[0]?.trim() ?? text;
    const rest = text.slice(first.length).trim();
    return (
      <div className="mt-2">
        <p className="text-[16.5px] leading-relaxed text-ink-2" data-testid="briefing">
          {more || !rest ? text : first}
          {rest ? (
            <>
              {" "}
              <button onClick={() => setMore(!more)} className="font-semibold text-fern" aria-expanded={more}>
                {more ? "Less" : "More"}
              </button>
            </>
          ) : null}
        </p>
        {byAi && more ? <AiNote /> : null}
      </div>
    );
  }
  return (
    <>
      <p className="mt-3 max-w-2xl text-[17px] leading-relaxed text-ink-2 sm:text-[18px]" style={{ fontFamily: "var(--font-serif)" }} data-testid="briefing">
        {text}
      </p>
      {byAi ? <AiNote /> : null}
    </>
  );
}

export function WeeklyBrief({ from }: { from: string }) {
  const { snap, me } = useHousehold();
  const share = snap.prefs?.ai_uses_household_context !== false;
  const facts = useMemo(() => weeklyFacts(snap, from, me.user_id, share), [snap, from, me.user_id, share]);
  const { text, byAi } = useBriefing("weekly", facts);
  return (
    <section className="mb-8 border-l-2 border-slate pl-4">
      <p className="text-[17px] leading-relaxed text-ink-2" style={{ fontFamily: "var(--font-serif)" }} data-testid="weekly-brief">
        {text}
      </p>
      {byAi ? <AiNote /> : null}
    </section>
  );
}

function AiNote() {
  return (
    <p className="mt-1.5 inline-flex items-center gap-1 text-[12px] text-ink-4">
      <Icon name="spark" size={12} /> Written by AI from your calendar and lists
    </p>
  );
}
