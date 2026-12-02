"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { Patch } from "@/components/QuestArt";
import { RatingForm } from "@/components/RatingForm";
import { abandonMission, completeMission, getState, startMission, updateMission, useStore } from "@/lib/store/store";
import type { Quest } from "@/lib/quests/types";
import { useQuest } from "@/lib/useQuest";
import { track } from "@/lib/analytics";

/*
  Mission Mode: the quest as a full-screen, one-step-at-a-time experience on dark pine. Big type, big buttons, a
  stitched progress rail and a running clock. Progress is saved on every tap, so a nap or a snack break doesn't
  lose your place. Finishing stamps a patch onto the family's Quest Jacket and asks four quick rating questions.
*/
export default function Mission({ params }: { params: Promise<{ key: string }> }) {
  const { key: raw } = use(params);
  const key = decodeURIComponent(raw);
  const { quest: q, ready } = useQuest(key);
  if (!ready) return <div className="min-h-dvh bg-pine" />;
  if (!q) {
    return (
      <main className="min-h-dvh bg-pine px-6 pt-24 text-center text-cream">
        <h1 className="font-display text-[34px]">Mission not found.</h1>
        <Link href="/" className="mt-6 inline-block rounded-full bg-persimmon px-6 py-3.5 font-bold">
          Back home
        </Link>
      </main>
    );
  }

  return <MissionRun q={q} keyStr={key} />;
}

function MissionRun({ q, keyStr: key }: { q: Quest; keyStr: string }) {
  const m = useStore((s) => s.missions[key]);
  const router = useRouter();
  // Resume where they left off.
  const [phase, setPhase] = useState<"gear" | "steps" | "done" | "rate">(() => (getState().missions[key]?.done.length ? "steps" : "gear"));
  const [i, setI] = useState(() => Math.min(getState().missions[key]?.done.length ?? 0, q.steps.length - 1));
  const [now, setNow] = useState(() => Date.now());
  const [minutes, setMinutes] = useState(0);

  useEffect(() => {
    if (!m && phase !== "done" && phase !== "rate") startMission(q);
  }, [q, m, phase]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  const total = q.steps.length;
  const elapsed = m ? Math.max(0, Math.round((now - new Date(m.startedAt).getTime()) / 60_000)) : minutes;
  const step = q.steps[i];

  function next() {
    const done = [...new Set([...(m?.done ?? []), i])];
    updateMission(key, { done });
    track("quest_step_done", { step: i + 1, of: total });
    if (i + 1 >= total) {
      setMinutes(elapsed);
      completeMission(q, elapsed);
      setPhase("done");
    } else setI(i + 1);
  }

  return (
    <main className="min-h-dvh bg-pine text-cream" style={{ backgroundImage: "repeating-linear-gradient(135deg, rgb(255 250 242 / 0.025) 0 2px, transparent 2px 7px)" }}>
      <div className="mx-auto flex min-h-dvh max-w-[520px] flex-col px-5 pb-8 pt-[max(env(safe-area-inset-top),18px)]">
        {phase === "gear" || phase === "steps" ? (
          <header className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Leave mission (progress is saved)"
              onClick={() => router.push(`/quest/${encodeURIComponent(key)}`)}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full border-[1.5px] border-cream/30"
            >
              <Icon name="x" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-bold text-cream/70">{q.title}</p>
              <div className="mt-1.5 flex gap-1" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={phase === "gear" ? 0 : i}>
                {q.steps.map((_, n) => (
                  <span key={n} className={`h-2 flex-1 rounded-full ${phase === "steps" && n < i ? "bg-marigold" : phase === "steps" && n === i ? "bg-persimmon" : "border border-dashed border-cream/35"}`} />
                ))}
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-bold text-cream/80" aria-label={`${elapsed} minutes so far`}>
              <Icon name="clock" size={15} /> {elapsed}m
            </span>
          </header>
        ) : null}

        {phase === "gear" ? (
          <section className="flex flex-1 flex-col pt-10">
            <p className="text-[15px] font-bold text-marigold">Before you start</p>
            <h1 className="font-display mt-2 text-[40px] leading-[1.02]">Gear check</h1>
            {q.supplies.length ? (
              <ul className="mt-6 space-y-2.5">
                {q.supplies.map((s, n) => {
                  const on = m?.supplies.includes(n) ?? false;
                  return (
                    <li key={n}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={on}
                        onClick={() => updateMission(key, { supplies: on ? m!.supplies.filter((x) => x !== n) : [...(m?.supplies ?? []), n] })}
                        className="flex w-full items-center gap-3 rounded-[18px] border-[1.5px] border-cream/20 px-4 py-3.5 text-left"
                      >
                        <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-[1.5px] border-cream ${on ? "bg-marigold text-pine" : ""}`}>{on ? <Icon name="check" size={16} /> : null}</span>
                        <span className={`text-[17px] ${on ? "text-cream/50 line-through" : ""}`}>{s}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-6 text-[18px] text-cream/80">Nothing to gather. Just you and your crew.</p>
            )}
            {q.safety.length ? (
              <div className="mt-6 rounded-[20px] bg-cream/10 p-4 text-[15px] leading-snug">
                <p className="inline-flex items-center gap-2 font-bold text-marigold">
                  <Icon name="shield" size={18} /> Grown-up note
                </p>
                <ul className="mt-2 space-y-1 text-cream/85">
                  {q.safety.map((s, n) => (
                    <li key={n}>{s}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="mt-auto pt-8">
              <button type="button" onClick={() => setPhase("steps")} className="h-16 w-full rounded-full bg-persimmon text-[18px] font-bold">
                Let&rsquo;s go
              </button>
            </div>
          </section>
        ) : null}

        {phase === "steps" && step ? (
          <section key={i} className="fade-in flex flex-1 flex-col pt-10">
            <p className="font-display text-[88px] leading-none text-marigold" aria-hidden="true">
              {i + 1}
            </p>
            <p className="sr-only">
              Step {i + 1} of {total}
            </p>
            {step.title ? <h1 className="font-display mt-2 text-[30px] leading-tight">{step.title}</h1> : null}
            <p className={`${step.title ? "mt-3" : "mt-4"} text-[24px] font-semibold leading-snug`}>{step.text}</p>
            {step.tip ? (
              <p className="mt-6 rounded-[20px] border-[1.5px] border-dashed border-cream/30 px-4 py-3 text-[16px] leading-snug text-cream/85">
                <span className="font-bold text-marigold">Tip: </span>
                {step.tip}
              </p>
            ) : null}
            <div className="mt-auto flex gap-2 pt-10">
              {i > 0 ? (
                <button type="button" onClick={() => setI(i - 1)} aria-label="Previous step" className="grid h-16 w-16 shrink-0 place-items-center rounded-full border-[1.5px] border-cream/30">
                  <Icon name="back" />
                </button>
              ) : null}
              <button type="button" onClick={next} className="flex h-16 flex-1 items-center justify-center gap-2 rounded-full bg-persimmon text-[18px] font-bold">
                {i + 1 >= total ? "We did it" : "Done, next"} <Icon name={i + 1 >= total ? "flag" : "arrow"} size={20} />
              </button>
            </div>
          </section>
        ) : null}

        {phase === "done" ? (
          <section className="flex flex-1 flex-col items-center pt-16 text-center">
            <div className="stamp-in">
              <Patch quest={q} size={200} date={new Date().toISOString()} />
            </div>
            <h1 className="font-display mt-8 text-[44px] leading-[0.98]">Quest complete.</h1>
            <p className="mt-3 text-[17px] text-cream/80">
              {minutes > 0 ? `${minutes} minutes well spent. ` : ""}A new patch for your jacket.
            </p>
            <div className="mt-auto w-full pt-10">
              <button type="button" onClick={() => setPhase("rate")} className="h-16 w-full rounded-full bg-marigold text-[18px] font-bold text-pine">
                Rate it (4 taps)
              </button>
              <Link href="/jacket" className="mt-3 block py-2 text-[15px] font-bold text-cream/80 underline decoration-dotted underline-offset-4">
                Skip to my jacket
              </Link>
            </div>
          </section>
        ) : null}

        {phase === "rate" ? (
          <section className="pt-8">
            <h1 className="font-display text-[36px] leading-[1.02]">How&rsquo;d it go?</h1>
            <p className="mt-2 text-cream/75">This is how Sidequest gets better at picking for your family.</p>
            <RatingForm
              questKey={q.key}
              onDone={() => {
                router.push("/jacket");
              }}
            />
          </section>
        ) : null}

        {phase !== "done" && phase !== "rate" ? (
          <button
            type="button"
            onClick={() => {
              abandonMission(key);
              track("quest_abandoned", { atStep: i + 1, of: total });
              router.push("/");
            }}
            className="mt-4 py-2 text-center text-[13px] text-cream/55 underline decoration-dotted underline-offset-4"
          >
            Stop this quest
          </button>
        ) : null}
      </div>
    </main>
  );
}
