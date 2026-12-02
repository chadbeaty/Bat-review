"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Patch } from "@/components/QuestArt";
import { Sheet } from "@/components/Sheet";
import { RatingForm } from "@/components/RatingForm";
import { questHref } from "@/components/QuestCard";
import { baseKey, computeAffinity, weekStreak, type QuestEvent } from "@/lib/history";
import { humanTag } from "@/lib/engine/engine";
import { LIBRARY_BY_KEY } from "@/lib/quests/library";
import { useHydrated, useStore } from "@/lib/store/store";
import type { Quest } from "@/lib/quests/types";

type Tab = "done" | "skipped";

/*
  Quest Jacket: the family's history as a jacket covered in patches. It's the reason to come back: it fills up,
  it shows a weekly streak, and it says plainly what Sidequest has learned about the family.
*/
export default function Jacket() {
  const hydrated = useHydrated();
  const eventsRaw = useStore((s) => s.events);
  const ratingsRaw = useStore((s) => s.ratings);
  const events = useMemo(() => eventsRaw ?? [], [eventsRaw]);
  const ratings = useMemo(() => ratingsRaw ?? [], [ratingsRaw]);
  const quests = useStore((s) => s.quests) ?? {};
  const [tab, setTab] = useState<Tab>("done");
  const [rating, setRating] = useState<string | null>(null);

  const completed = useMemo(() => events.filter((e) => e.type === "completed").reverse(), [events]);
  const skipped = useMemo(() => events.filter((e) => e.type === "skipped" || e.type === "dismissed").reverse(), [events]);
  const aff = useMemo(() => computeAffinity(events, ratings), [events, ratings]);
  const loves = [...aff.tags].filter(([, v]) => v > 0.15).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const avoids = [...aff.tags].filter(([, v]) => v < -0.15).sort((a, b) => a[1] - b[1]).slice(0, 6);
  const streak = weekStreak(events);
  const rated = new Set(ratings.map((r) => r.questKey));

  const asQuest = (e: QuestEvent): Pick<Quest, "key" | "category" | "tags" | "title"> => quests[e.questKey] ?? LIBRARY_BY_KEY.get(baseKey(e.questKey)) ?? { key: e.questKey, category: e.category, tags: e.tags, title: e.title };

  if (!hydrated) return <AppShell><div /></AppShell>;

  return (
    <AppShell>
      <PageHeader title="Quest Jacket" kicker={completed.length ? `${completed.length} patch${completed.length > 1 ? "es" : ""}${streak ? ` · ${streak} week${streak > 1 ? "s" : ""} in a row` : ""}` : "Every finished quest earns a patch."} />

      <section className="mx-4 mt-4 rounded-[30px] border-[1.5px] border-pine bg-pine p-5 stitch" style={{ ["--stitch" as string]: "rgb(255 250 242 / 0.3)", ["--r" as string]: "30px", backgroundImage: "repeating-linear-gradient(135deg, rgb(255 250 242 / 0.04) 0 2px, transparent 2px 6px)" }}>
        {completed.length ? (
          <div className="grid grid-cols-3 place-items-center gap-3">
            {completed.slice(0, 18).map((e, i) => (
              <Link key={e.id} href={questHref(e.questKey)} className="stamp-in" style={{ animationDelay: `${i * 40}ms`, transform: `rotate(${((i * 37) % 13) - 6}deg)` }}>
                <Patch quest={asQuest(e)} size={96} date={e.at} />
              </Link>
            ))}
            {Array.from({ length: (3 - (Math.min(completed.length, 18) % 3)) % 3 + (completed.length < 6 ? 3 : 0) }, (_, i) => (
              <div key={`slot-${i}`} className="h-[88px] w-[88px] rounded-full border-2 border-dashed border-cream/25" aria-hidden="true" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-3 place-items-center gap-3 py-2">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-[88px] w-[88px] rounded-full border-2 border-dashed border-cream/25" />
            ))}
            <p className="col-span-3 mt-2 text-center text-[15px] text-cream/80">Your first patch goes right here.</p>
            <Link href="/" className="col-span-3 rounded-full bg-persimmon px-5 py-3 text-[15px] font-bold text-cream">
              Find a quest
            </Link>
          </div>
        )}
        {completed.length > 18 ? <p className="mt-3 text-center text-[13px] text-cream/70">+ {completed.length - 18} more below</p> : null}
      </section>

      {loves.length || avoids.length ? (
        <section className="mx-4 mt-6 rounded-[24px] border-[1.5px] border-pine bg-cream p-4">
          <h2 className="font-display text-[22px]">What I&rsquo;ve learned about you</h2>
          {loves.length ? (
            <>
              <p className="mt-2 text-[13px] font-bold text-pine-3">More of</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {loves.map(([t]) => (
                  <span key={t} className="rounded-full bg-marigold px-3 py-1 text-[13px] font-bold">
                    {humanTag(t)}
                  </span>
                ))}
              </div>
            </>
          ) : null}
          {avoids.length ? (
            <>
              <p className="mt-3 text-[13px] font-bold text-pine-3">Less of</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {avoids.map(([t]) => (
                  <span key={t} className="rounded-full border-[1.5px] border-pine/25 px-3 py-1 text-[13px] font-semibold text-pine-2">
                    {humanTag(t)}
                  </span>
                ))}
              </div>
            </>
          ) : null}
          <p className="mt-3 text-[12px] text-pine-3">From what you finish, save, rate and skip. Older stuff fades over a month or two as kids change.</p>
        </section>
      ) : null}

      <section className="mx-4 mt-6">
        <div className="flex gap-2" role="tablist">
          {(
            [
              ["done", `Done (${completed.length})`],
              ["skipped", `Passed on (${skipped.length})`],
            ] as const
          ).map(([t, l]) => (
            <button key={t} role="tab" aria-selected={tab === t} data-on={tab === t} onClick={() => setTab(t)} className="chip rounded-full px-4 py-2 text-[14px] font-bold">
              {l}
            </button>
          ))}
        </div>
        <ul className="mt-3 divide-y divide-pine/10 rounded-[22px] border-[1.5px] border-pine bg-cream">
          {(tab === "done" ? completed : skipped).slice(0, 60).map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <Link href={questHref(e.questKey)} className="min-w-0">
                <p className="truncate font-semibold">{e.title}</p>
                <p className="text-[12px] text-pine-3">
                  {new Date(e.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                  {tab === "skipped" ? ` · ${e.type === "dismissed" ? "not for us" : "not right now"}` : ""}
                </p>
              </Link>
              {tab === "done" && !rated.has(e.questKey) ? (
                <button type="button" onClick={() => setRating(e.questKey)} className="shrink-0 rounded-full bg-marigold px-3 py-1.5 text-[13px] font-bold">
                  Rate
                </button>
              ) : null}
            </li>
          ))}
          {!(tab === "done" ? completed : skipped).length ? <li className="px-4 py-6 text-center text-[14px] text-pine-3">Nothing here yet.</li> : null}
        </ul>
      </section>

      <Sheet open={Boolean(rating)} onClose={() => setRating(null)} title="How'd it go?">
        {rating ? (
          <div className="pb-6">
            <RatingForm questKey={rating} light onDone={() => setRating(null)} />
          </div>
        ) : null}
      </Sheet>
    </AppShell>
  );
}
