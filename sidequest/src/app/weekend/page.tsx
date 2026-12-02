"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { QuestArt } from "@/components/QuestArt";
import { questHref } from "@/components/QuestCard";
import { planWeekend, type WeekendDay } from "@/lib/engine/weekend";
import { boredRequest } from "@/lib/engine/engine";
import { allowPremium, placesForEngine, refreshWeather, useBackgroundContext } from "@/lib/context";
import { LIBRARY } from "@/lib/quests/library";
import { cacheQuests, getState, startMission, useHydrated, useStore } from "@/lib/store/store";
import { durationLabel, costLabel } from "@/lib/quests/format";
import { describeWeather } from "@/lib/weather/types";
import { track } from "@/lib/analytics";

/* Weekend Mode: a two-day plan, a morning outing, an afternoon quest and a wind-down, matched to each day's forecast. */
export default function Weekend() {
  const hydrated = useHydrated();
  const plan = useStore((s) => s.plan);
  const household = useStore((s) => s.household);
  const router = useRouter();
  const [days, setDays] = useState<WeekendDay[] | null>(null);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9));
  useBackgroundContext();
  const premium = allowPremium(plan);

  useEffect(() => {
    if (!hydrated || !household || !premium) return;
    void refreshWeather().then(() => {
      const s = getState();
      const now = new Date();
      const base = boredRequest(s.household!, { now, seed, weather: s.weather, places: placesForEngine(), allowPremium: true, hiddenKeys: s.hiddenKeys });
      const pool = [...LIBRARY, ...Object.values(s.quests).filter((q) => q.source === "ai")];
      const out = planWeekend({ household: s.household!, events: s.events, ratings: s.ratings }, base, { now, seed, weather: s.weather, pool });
      cacheQuests(out.flatMap((d) => d.slots.map((x) => x.quest).filter(Boolean)) as never);
      setDays(out);
      track("weekend_built", { slots: out.reduce((n, d) => n + d.slots.filter((x) => x.quest).length, 0) });
    });
  }, [hydrated, household, premium, seed]);

  if (!hydrated) return <AppShell><div /></AppShell>;

  if (!premium) {
    return (
      <AppShell>
        <PageHeader title="Weekend Mode" back="/" />
        <div className="mx-4 mt-6 rounded-[28px] border-[1.5px] border-pine bg-marigold p-6">
          <Icon name="lock" size={28} />
          <p className="font-display mt-3 text-[28px] leading-tight">A whole weekend, planned around the forecast.</p>
          <p className="mt-2 text-[15px]">Part of Sidequest Plus.</p>
          <Link href="/upgrade" className="mt-5 inline-block rounded-full bg-pine px-5 py-3 font-bold text-cream">
            See Plus
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <PageHeader
        title="Your weekend"
        back="/"
        kicker="Matched to the forecast. Swap anything."
        right={
          <button type="button" onClick={() => setSeed(seed + 1)} className="chip inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[14px] font-bold">
            <Icon name="shuffle" size={16} /> Reshuffle
          </button>
        }
      />
      <div className="mt-4 space-y-8 px-4">
        {(days ?? []).map((d) => (
          <section key={d.date}>
            <div className="mb-3 flex items-baseline justify-between px-1">
              <h2 className="font-display text-[26px]">{d.label.split(",")[0]}</h2>
              <p className="text-[13px] font-semibold text-pine-3">{d.weather ? describeWeather(d.weather).replace(/^Clear and/, "Clear,") : "No forecast yet"}</p>
            </div>
            <ol className="relative space-y-3 border-l-2 border-dashed border-pine/25 pl-5">
              {d.slots.map(({ slot, quest }) => (
                <li key={slot.id} className="relative">
                  <span className="absolute -left-[29px] top-5 h-4 w-4 rounded-full border-2 border-pine bg-marigold" aria-hidden="true" />
                  <p className="mb-1.5 text-[12px] font-bold text-pine-3">{slot.label}</p>
                  {quest ? (
                    <div className="flex overflow-hidden rounded-[22px] border-[1.5px] border-pine bg-cream">
                      <Link href={questHref(quest.key)} className="w-24 shrink-0">
                        <QuestArt quest={quest} className="h-full w-full" />
                      </Link>
                      <div className="min-w-0 flex-1 p-3.5">
                        <Link href={questHref(quest.key)} className="font-display block text-[19px] leading-tight">
                          {quest.title}
                        </Link>
                        <p className="mt-1 text-[12.5px] text-pine-2">
                          {durationLabel(quest)} · {costLabel(quest)}
                          {quest.place ? ` · ${quest.place.name}` : ""}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            startMission(quest);
                            router.push(`/mission/${encodeURIComponent(quest.key)}`);
                          }}
                          className="mt-2 text-[13px] font-bold text-persimmon-deep"
                        >
                          Start →
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="rounded-[18px] border-[1.5px] border-dashed border-pine/30 px-4 py-3 text-[14px] text-pine-3">Free time. Nap, snack, or press the button.</p>
                  )}
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </AppShell>
  );
}
