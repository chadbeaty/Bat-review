"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Wordmark } from "@/components/Logo";
import { Icon } from "@/components/Icon";
import { QuestCard, questHref } from "@/components/QuestCard";
import { Sheet } from "@/components/Sheet";
import { TuneSheet, type Tune } from "@/components/TuneSheet";
import { BoredButton, Dealing } from "@/components/BoredButton";
import { useToast } from "@/components/Toast";
import { deal } from "@/lib/deal";
import { track } from "@/lib/analytics";
import { useBackgroundContext } from "@/lib/context";
import { defaultMinutes } from "@/lib/engine/engine";
import { weekStreak } from "@/lib/history";
import type { Quest, RankedQuest } from "@/lib/quests/types";
import { cacheQuests, getState, logEvent, startMission, useHydrated, useStore } from "@/lib/store/store";
import { describeWeather } from "@/lib/weather/types";
import { generateWithAI } from "@/lib/ai-client";

const TIMES = [15, 30, 60, 90, 120];

function greeting(d: Date) {
  const h = d.getHours();
  if (h < 5) return "Up late";
  if (h < 12) return "Morning";
  if (h < 17) return "Afternoon";
  return "Evening";
}

function restoreHand(): Quest[] {
  const s = getState();
  if (!s.lastDeal || Date.now() - new Date(s.lastDeal.at).getTime() > 3 * 3600_000) return [];
  return s.lastDeal.keys.map((k) => s.quests[k]).filter(Boolean) as Quest[];
}

export default function Home() {
  const router = useRouter();
  const hydrated = useHydrated();
  const onboarded = useStore((s) => Boolean(s.household?.onboardedAt));
  useEffect(() => {
    if (hydrated && !onboarded) router.replace("/welcome");
  }, [hydrated, onboarded, router]);
  if (!hydrated || !onboarded) return <div className="min-h-dvh" />;
  return <HomeScreen />;
}

function HomeScreen() {
  const router = useRouter();
  const household = useStore((s) => s.household)!;
  const weather = useStore((s) => s.weather);
  const events = useStore((s) => s.events);
  const missions = useStore((s) => s.missions);
  const quests = useStore((s) => s.quests);
  const toast = useToast();
  useBackgroundContext();

  const [minutes, setMinutes] = useState<number | null>(null);
  const [hand, setHand] = useState<RankedQuest[] | Quest[]>(restoreHand);
  const [dealing, setDealing] = useState(false);
  const [tuneOpen, setTuneOpen] = useState(false);
  const [tune, setTune] = useState<Tune>({});
  const [dismissing, setDismissing] = useState<Quest | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [mode, setMode] = useState<"bored" | "custom" | "surprise">("bored");

  const now = useMemo(() => new Date(), []);
  const effectiveMinutes = minutes ?? defaultMinutes(now);
  const streak = events ? weekStreak(events) : 0;
  const completedCount = events?.filter((e) => e.type === "completed").length ?? 0;
  const inProgress = missions ? Object.keys(missions).map((k) => quests?.[k]).filter(Boolean) as Quest[] : [];

  function run(m: "bored" | "custom" | "surprise", exclude: string[] = []) {
    setMode(m);
    setDealing(true);
    if (m === "bored") track("bored_pressed", { minutes: effectiveMinutes, hadHand: hand.length > 0 });
    if (m === "surprise") track("surprise_pressed", {});
    const started = performance.now();
    const cards = deal({
      mode: m,
      minutes: effectiveMinutes,
      overrides: m === "custom" ? tune : undefined,
      exclude,
      count: m === "surprise" ? 1 : 3,
    });
    const compute = performance.now() - started;
    // A short, deliberate shuffle: long enough to feel like a deal, nowhere near the 5-second promise.
    setTimeout(() => {
      setHand(cards);
      setDealing(false);
      track("deal_shown", { mode: m, count: cards.length, computeMs: Math.round(compute) });
      requestAnimationFrame(() => document.getElementById("hand")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }, 650);
  }

  function onStart(q: Quest) {
    startMission(q);
    router.push(`/mission/${encodeURIComponent(q.key)}`);
  }

  function replaceCard(q: Quest, type: "skipped" | "dismissed") {
    logEvent(q, type);
    const keep = hand.filter((x) => x.key !== q.key);
    const [next] = deal({ mode: "bored", minutes: effectiveMinutes, exclude: hand.map((x) => x.key), count: 1 });
    setHand(next ? [...keep, next] : keep);
    setDismissing(null);
    toast(type === "dismissed" ? "Got it. We won't suggest that again." : "Swapped it out");
  }

  async function dreamUp() {
    if (aiBusy) return;
    setAiBusy(true);
    const res = await generateWithAI({ minutes: effectiveMinutes, tune, exclude: hand.map((q) => q.title) });
    setAiBusy(false);
    if (res.kind === "ok") {
      cacheQuests(res.quests);
      setHand(res.quests);
      setMode("custom");
      toast(res.fallback ? "AI was busy, so here are library picks" : "Fresh ideas, made for you");
    } else toast(res.message);
  }

  const name = household.displayName;
  const kids = household.members.filter((m) => m.kind === "child");

  return (
    <AppShell>
      <header className="px-5 pt-[max(env(safe-area-inset-top),18px)]">
        <div className="flex items-center justify-between">
          <Wordmark />
          {streak > 0 ? (
            <Link href="/jacket" className="chip inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-bold">
              <Icon name="flag" size={15} /> {streak} week{streak > 1 ? "s" : ""} running
            </Link>
          ) : null}
        </div>
        <h1 className="font-display mt-6 text-[40px] leading-[1.02]">
          {greeting(now)}
          {name ? `, ${name}` : ""}.
          <br />
          <span className="text-pine-3">What&rsquo;ve you got?</span>
        </h1>
        <p className="mt-3 flex flex-wrap items-center gap-x-2 text-[14px] font-medium text-pine-2">
          {weather ? (
            <span className="inline-flex items-center gap-1">
              <Icon name={weather.condition === "rain" || weather.condition === "storm" ? "rain" : weather.condition === "snow" ? "snow" : !weather.isDay ? "moon" : weather.condition === "clouds" || weather.condition === "fog" ? "cloud" : "sun"} size={16} />
              {describeWeather(weather)}
            </span>
          ) : null}
          {household.location ? <span>· {household.location.label}</span> : <Link href="/family#where" className="underline decoration-dotted underline-offset-4">Add your area for real places</Link>}
          {kids.length ? <span>· {kids.map((k) => k.age).join(" & ")} yr old{kids.length > 1 ? "s" : ""}</span> : null}
        </p>
      </header>

      <section aria-label="How much time" className="mt-6">
        <div className="no-scrollbar flex gap-2 overflow-x-auto px-5 pb-1">
          {TIMES.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={effectiveMinutes === t}
              onClick={() => setMinutes(t)}
              className="chip shrink-0 rounded-full px-4 py-2.5 text-[15px] font-bold"
            >
              {t < 60 ? `${t} min` : `${t / 60} hr`}
            </button>
          ))}
          <button type="button" aria-pressed={!TIMES.includes(effectiveMinutes)} onClick={() => setCustomOpen(true)} className="chip shrink-0 rounded-full px-4 py-2.5 text-[15px] font-bold">
            {TIMES.includes(effectiveMinutes) ? "Custom" : `${effectiveMinutes} min`}
          </button>
        </div>
      </section>

      <section className="mt-7 px-5">
        <BoredButton onPress={() => run("bored", hand.map((q) => q.key))} busy={dealing} />
        <div className="mt-5 flex items-center justify-center gap-2">
          <button type="button" onClick={() => setTuneOpen(true)} className="chip inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-[14px] font-bold">
            <Icon name="sliders" size={17} /> Tune it
          </button>
          <button type="button" onClick={() => run("surprise", hand.map((q) => q.key))} className="chip inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-[14px] font-bold">
            <Icon name="dice" size={17} /> Surprise me
          </button>
        </div>
      </section>

      <section id="hand" aria-live="polite" className="mt-8 scroll-mt-4 px-4">
        {dealing ? <Dealing /> : null}
        {!dealing && hand.length ? (
          <>
            <div className="mb-3 flex items-end justify-between px-1">
              <h2 className="font-display text-[26px] leading-none">{mode === "surprise" ? "Didn't see that coming." : hand.length === 1 ? "Your quest" : "Pick one."}</h2>
              <button type="button" onClick={() => run(mode === "custom" ? "custom" : "bored", hand.map((q) => q.key))} className="inline-flex items-center gap-1.5 text-[14px] font-bold text-persimmon-deep">
                <Icon name="shuffle" size={17} /> Deal again
              </button>
            </div>
            <div className="flex flex-col gap-5">
              {hand.map((q, i) => (
                <QuestCard key={q.key} quest={q} index={i} featured={i === 0} onStart={onStart} onDismiss={setDismissing} />
              ))}
            </div>
            <div className="mt-5 rounded-[24px] border-[1.5px] border-dashed border-pine/30 p-4 text-center">
              <p className="text-[14px] text-pine-2">None of these? Have AI dream up three new ones for your crew.</p>
              <button type="button" onClick={dreamUp} disabled={aiBusy} className="mt-3 inline-flex items-center gap-2 rounded-full bg-plum px-5 py-3 text-[14px] font-bold text-cream disabled:opacity-60">
                <Icon name="sparkle" size={17} /> {aiBusy ? "Dreaming…" : "Dream up new ones"}
              </button>
            </div>
          </>
        ) : null}
        {!dealing && !hand.length ? (
          <p className="px-2 text-center text-[14px] leading-relaxed text-pine-3">
            Ideas that fit your kids, your time and the weather.
            <br />
            Every quest you finish sharpens the next deal.
          </p>
        ) : null}
      </section>

      {inProgress.length ? (
        <section className="mt-8 px-4">
          <h2 className="mb-2 px-1 text-[13px] font-bold text-pine-3">Pick up where you left off</h2>
          {inProgress.slice(0, 2).map((q) => (
            <Link key={q.key} href={`/mission/${encodeURIComponent(q.key)}`} className="mb-2 flex items-center justify-between rounded-[22px] border-[1.5px] border-pine bg-cream px-4 py-3.5">
              <span className="font-display text-[19px]">{q.title}</span>
              <Icon name="play" size={18} />
            </Link>
          ))}
        </section>
      ) : null}

      <section className="mt-8 grid grid-cols-2 gap-3 px-4">
        <Link href="/weekend" className="stitch rounded-[24px] border-[1.5px] border-pine bg-marigold p-4" style={{ ["--r" as string]: "24px" }}>
          <Icon name="calendar" size={24} />
          <p className="font-display mt-3 text-[21px] leading-tight">Plan the weekend</p>
          <p className="mt-1 text-[13px] text-pine-2">Two days, matched to the forecast.</p>
        </Link>
        <Link href="/hunt" className="stitch rounded-[24px] border-[1.5px] border-pine bg-blush p-4" style={{ ["--r" as string]: "24px" }}>
          <Icon name="magnifier" size={24} />
          <p className="font-display mt-3 text-[21px] leading-tight">Build a hunt</p>
          <p className="mt-1 text-[13px] text-pine-2">Clues sized to your kids. Instant.</p>
        </Link>
      </section>

      {completedCount > 0 ? (
        <p className="mt-6 px-5 text-center text-[13px] text-pine-3">
          {completedCount} quest{completedCount > 1 ? "s" : ""} done. <Link href="/jacket" className="font-bold text-pine underline decoration-dotted underline-offset-4">See your jacket</Link>
        </p>
      ) : null}

      <TuneSheet
        open={tuneOpen}
        onClose={() => setTuneOpen(false)}
        household={household}
        value={tune}
        onChange={setTune}
        onDeal={() => {
          setTuneOpen(false);
          run("custom", hand.map((q) => q.key));
        }}
      />

      <Sheet open={Boolean(dismissing)} onClose={() => setDismissing(null)} title="Swap this one?">
        {dismissing ? (
          <div className="flex flex-col gap-3 pb-4">
            <button type="button" onClick={() => replaceCard(dismissing, "skipped")} className="rounded-[20px] border-[1.5px] border-pine bg-cream px-4 py-4 text-left">
              <span className="block font-bold">Not right now</span>
              <span className="text-[14px] text-pine-2">Maybe another day. We&rsquo;ll bring it back later.</span>
            </button>
            <button type="button" onClick={() => replaceCard(dismissing, "dismissed")} className="rounded-[20px] border-[1.5px] border-pine bg-cream px-4 py-4 text-left">
              <span className="block font-bold">Not for us</span>
              <span className="text-[14px] text-pine-2">We&rsquo;ll stop suggesting it and steer away from things like it.</span>
            </button>
            <Link href={questHref(dismissing.key)} className="py-2 text-center text-[14px] font-bold underline decoration-dotted underline-offset-4" onClick={() => setDismissing(null)}>
              Report a problem with this quest
            </Link>
          </div>
        ) : null}
      </Sheet>

      <Sheet open={customOpen} onClose={() => setCustomOpen(false)} title="How long have you got?">
        <CustomMinutes
          initial={effectiveMinutes}
          onSet={(m) => {
            setMinutes(m);
            setCustomOpen(false);
          }}
        />
      </Sheet>
    </AppShell>
  );
}

function CustomMinutes({ initial, onSet }: { initial: number; onSet: (m: number) => void }) {
  const [m, setM] = useState(initial);
  return (
    <div className="pb-6">
      <div className="flex items-center justify-center gap-5">
        <button type="button" aria-label="Less time" className="chip grid h-14 w-14 place-items-center rounded-full" onClick={() => setM((x) => Math.max(10, x - 10))}>
          <Icon name="minus" />
        </button>
        <p className="font-display w-36 text-center text-[44px] leading-none" aria-live="polite">
          {m >= 60 ? `${Math.floor(m / 60)}h ${m % 60 ? `${m % 60}m` : ""}` : `${m}m`}
        </p>
        <button type="button" aria-label="More time" className="chip grid h-14 w-14 place-items-center rounded-full" onClick={() => setM((x) => Math.min(480, x + 10))}>
          <Icon name="plus" />
        </button>
      </div>
      <button type="button" onClick={() => onSet(m)} className="mt-6 h-14 w-full rounded-full bg-pine text-[16px] font-bold text-cream">
        Use {m} minutes
      </button>
    </div>
  );
}
