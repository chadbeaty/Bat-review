"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Mark } from "@/components/Logo";
import { Icon } from "@/components/Icon";
import { LocationPicker } from "@/components/LocationPicker";
import { track } from "@/lib/analytics";
import { DISLIKES, INTERESTS, emptyHousehold, newId, type Household, type Member } from "@/lib/household";
import { BUDGETS, BUDGET_LABEL } from "@/lib/quests/types";
import { getState, saveHousehold, useHydrated } from "@/lib/store/store";
import { cloudEnabled } from "@/lib/supabase/client";

const STEPS = ["crew", "loves", "nopes", "money", "where"] as const;
type Step = "intro" | (typeof STEPS)[number] | "done";

export default function Welcome() {
  const hydrated = useHydrated();
  if (!hydrated) return <div className="min-h-dvh" />;
  return <WelcomeFlow />;
}

function WelcomeFlow() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("intro");
  const [h, setH] = useState<Household>(() => {
    const existing = getState().household;
    return existing ? { ...existing } : emptyHousehold();
  });
  const idx = STEPS.indexOf(step as (typeof STEPS)[number]);
  const kids = h.members.filter((m) => m.kind === "child");

  function go(next: Step, skipped = false) {
    track(skipped ? "onboarding_step_skipped" : "onboarding_step", { step: String(step) });
    setStep(next);
    window.scrollTo({ top: 0 });
  }

  function finish() {
    const done = { ...h!, onboardedAt: new Date().toISOString() };
    saveHousehold(done);
    track("onboarding_completed", { kids: kids.length, adults: h!.members.length - kids.length, interests: h!.interests.length, dislikes: h!.dislikes.length, hasLocation: Boolean(h!.location), budget: h!.budget, radius: h!.radiusMiles });
    router.replace("/");
  }

  function setMember(id: string, patch: Partial<Member>) {
    setH({ ...h!, members: h!.members.map((m) => (m.id === id ? { ...m, ...patch } : m)) });
  }

  const next = (s: Step) => (
    <button type="button" onClick={() => go(s)} className="h-14 flex-1 rounded-full bg-pine text-[16px] font-bold text-cream">
      Next
    </button>
  );
  const skip = (s: Step) => (
    <button type="button" onClick={() => go(s, true)} className="chip h-14 rounded-full px-5 text-[15px] font-bold">
      Skip
    </button>
  );

  if (step === "intro") {
    return (
      <main className="mx-auto flex min-h-dvh max-w-[520px] flex-col px-6 pb-10 pt-[max(env(safe-area-inset-top),28px)]">
        <Mark size={64} />
        <h1 className="font-display mt-10 text-[52px] leading-[0.95]">
          Bored?
          <br />
          <span className="text-persimmon">Good.</span>
        </h1>
        <p className="mt-5 text-[18px] leading-snug text-pine-2">
          Sidequest turns &ldquo;there&rsquo;s nothing to do&rdquo; into something your kids will talk about at dinner. Tell me about your crew once. After that it&rsquo;s one button.
        </p>
        <ul className="mt-8 space-y-3 text-[15px] text-pine">
          <li className="flex gap-3">
            <Icon name="pin" size={20} className="shrink-0 text-persimmon" /> Real places near you, checked against map data. Never made up.
          </li>
          <li className="flex gap-3">
            <Icon name="sun" size={20} className="shrink-0 text-persimmon" /> Matched to your kids&rsquo; ages, your budget and today&rsquo;s weather.
          </li>
          <li className="flex gap-3">
            <Icon name="heart" size={20} className="shrink-0 text-persimmon" /> Learns what your family loves, every time you play.
          </li>
        </ul>
        <div className="mt-auto pt-10">
          <button
            type="button"
            onClick={() => {
              track("onboarding_started", {});
              setStep("crew");
            }}
            className="dome h-16 w-full rounded-full text-[18px] font-bold"
          >
            Set up my crew
          </button>
          <p className="mt-4 text-center text-[13px] text-pine-3">About a minute. Everything past the first step is optional.</p>
          {cloudEnabled ? (
            <p className="mt-2 text-center text-[13px]">
              <Link href="/signin" className="font-bold underline decoration-dotted underline-offset-4">
                Used Sidequest on another phone? Sign in
              </Link>
            </p>
          ) : null}
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-[520px] flex-col px-5 pb-8 pt-[max(env(safe-area-inset-top),20px)]">
      <div className="flex items-center gap-3">
        <button type="button" aria-label="Back" onClick={() => setStep(step === "done" ? "where" : idx <= 0 ? "intro" : STEPS[idx - 1])} className="chip grid h-11 w-11 shrink-0 place-items-center rounded-full">
          <Icon name="back" />
        </button>
        <div className="flex flex-1 gap-1.5" aria-label={`Step ${idx + 1} of ${STEPS.length}`}>
          {STEPS.map((s, i) => (
            <span key={s} className={`h-2 flex-1 rounded-full ${i <= idx || step === "done" ? "bg-persimmon" : "border border-dashed border-pine/30"}`} />
          ))}
        </div>
      </div>

      {step === "crew" ? (
        <section className="mt-8 flex flex-1 flex-col">
          <h1 className="font-display text-[36px] leading-[1.02]">Who&rsquo;s in your crew?</h1>
          <label className="mt-6 block text-[14px] font-bold text-pine-3" htmlFor="yourname">
            What should I call you? <span className="font-normal">(optional)</span>
          </label>
          <input
            id="yourname"
            value={h.displayName}
            maxLength={40}
            autoComplete="given-name"
            onChange={(e) => setH({ ...h, displayName: e.target.value, members: h.members.map((m, i) => (i === 0 && m.kind === "adult" ? { ...m, name: e.target.value } : m)) })}
            placeholder="First name"
            className="mt-2 h-14 w-full rounded-[18px] border-[1.5px] border-pine/25 bg-cream px-4 text-[17px] outline-none focus:border-pine"
          />

          <h2 className="mt-8 text-[14px] font-bold text-pine-3">Kids</h2>
          <div className="mt-2 space-y-3">
            {kids.map((k, i) => (
              <div key={k.id} className="rounded-[22px] border-[1.5px] border-pine bg-cream p-4">
                <div className="flex items-center gap-3">
                  <input
                    aria-label={`Kid ${i + 1} name`}
                    value={k.name}
                    maxLength={40}
                    onChange={(e) => setMember(k.id, { name: e.target.value })}
                    placeholder={`Kid ${i + 1} name (optional)`}
                    className="h-12 min-w-0 flex-1 rounded-[14px] bg-oat-2 px-3 text-[16px] outline-none"
                  />
                  <button type="button" aria-label="Remove kid" onClick={() => setH({ ...h, members: h.members.filter((m) => m.id !== k.id) })} className="grid h-10 w-10 place-items-center rounded-full text-pine-3">
                    <Icon name="x" size={18} />
                  </button>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-[14px] font-semibold text-pine-2">Age</span>
                  <div className="flex items-center gap-3">
                    <button type="button" aria-label="Younger" onClick={() => setMember(k.id, { age: Math.max(0, (k.age ?? 5) - 1) })} className="chip grid h-11 w-11 place-items-center rounded-full">
                      <Icon name="minus" size={18} />
                    </button>
                    <span className="font-display w-10 text-center text-[28px]" aria-live="polite">
                      {k.age}
                    </span>
                    <button type="button" aria-label="Older" onClick={() => setMember(k.id, { age: Math.min(17, (k.age ?? 5) + 1) })} className="chip grid h-11 w-11 place-items-center rounded-full">
                      <Icon name="plus" size={18} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => setH({ ...h, members: [...h.members, { id: newId(), kind: "child", name: "", age: 5, interests: [] }] })} className="chip inline-flex items-center gap-2 rounded-full px-4 py-3 text-[15px] font-bold">
              <Icon name="plus" size={18} /> Add a kid
            </button>
            <button type="button" onClick={() => setH({ ...h, members: [...h.members, { id: newId(), kind: "adult", name: "", interests: [] }] })} className="chip inline-flex items-center gap-2 rounded-full px-4 py-3 text-[15px] font-bold">
              <Icon name="plus" size={18} /> Another grown-up
            </button>
          </div>
          <p className="mt-4 text-[13px] leading-relaxed text-pine-3">Names stay on your phone and in your private account. They never go to an AI service: only ages do.</p>
          <div className="mt-auto flex gap-2 pt-8">{next("loves")}</div>
        </section>
      ) : null}

      {step === "loves" ? (
        <section className="mt-8 flex flex-1 flex-col">
          <h1 className="font-display text-[36px] leading-[1.02]">What are they into?</h1>
          <p className="mt-2 text-[15px] text-pine-2">Pick a few. I&rsquo;ll learn the rest from what you actually do.</p>
          <div className="mt-6 flex flex-wrap gap-2">
            {INTERESTS.map((i) => {
              const on = h.interests.includes(i.id);
              return (
                <button key={i.id} type="button" aria-pressed={on} onClick={() => setH({ ...h, interests: on ? h.interests.filter((x) => x !== i.id) : [...h.interests, i.id] })} className="chip rounded-full px-4 py-3 text-[15px] font-semibold">
                  {i.label}
                </button>
              );
            })}
          </div>
          <div className="mt-auto flex gap-2 pt-8">
            {skip("nopes")}
            {next("nopes")}
          </div>
        </section>
      ) : null}

      {step === "nopes" ? (
        <section className="mt-8 flex flex-1 flex-col">
          <h1 className="font-display text-[36px] leading-[1.02]">Anything that&rsquo;s a hard no?</h1>
          <p className="mt-2 text-[15px] text-pine-2">I&rsquo;ll never suggest these. Change it anytime.</p>
          <div className="mt-6 flex flex-wrap gap-2">
            {DISLIKES.map((d) => {
              const on = h.dislikes.includes(d.id);
              return (
                <button key={d.id} type="button" aria-pressed={on} onClick={() => setH({ ...h, dislikes: on ? h.dislikes.filter((x) => x !== d.id) : [...h.dislikes, d.id] })} className="chip rounded-full px-4 py-3 text-[15px] font-semibold">
                  {d.label}
                </button>
              );
            })}
          </div>
          <div className="mt-auto flex gap-2 pt-8">
            {skip("money")}
            {next("money")}
          </div>
        </section>
      ) : null}

      {step === "money" ? (
        <section className="mt-8 flex flex-1 flex-col">
          <h1 className="font-display text-[36px] leading-[1.02]">Budget and range</h1>
          <h2 className="mt-6 text-[14px] font-bold text-pine-3">A usual outing costs</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {BUDGETS.map((b) => (
              <button key={b} type="button" aria-pressed={h.budget === b} onClick={() => setH({ ...h, budget: b })} className="chip rounded-full px-4 py-3 text-[15px] font-semibold">
                {BUDGET_LABEL[b]}
              </button>
            ))}
          </div>
          <h2 className="mt-6 text-[14px] font-bold text-pine-3">We&rsquo;ll go up to</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {[0, 1, 5, 10, 25].map((r) => (
              <button key={r} type="button" aria-pressed={h.radiusMiles === r} onClick={() => setH({ ...h, radiusMiles: r })} className="chip rounded-full px-4 py-3 text-[15px] font-semibold">
                {r === 0 ? "Home only" : `${r} miles`}
              </button>
            ))}
          </div>
          <h2 className="mt-6 text-[14px] font-bold text-pine-3">Getting around by</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {(["car", "walk", "bike", "transit"] as const).map((t) => (
              <button key={t} type="button" aria-pressed={h.transport === t} onClick={() => setH({ ...h, transport: t })} className="chip rounded-full px-4 py-3 text-[15px] font-semibold capitalize">
                {t === "walk" ? "Walking" : t === "bike" ? "Bikes" : t === "transit" ? "Bus / train" : "Car"}
              </button>
            ))}
          </div>
          <div className="mt-auto flex gap-2 pt-8">
            {skip("where")}
            {next("where")}
          </div>
        </section>
      ) : null}

      {step === "where" ? (
        <section className="mt-8 flex flex-1 flex-col">
          <h1 className="font-display text-[36px] leading-[1.02]">Where&rsquo;s home base?</h1>
          <p className="mt-2 text-[15px] text-pine-2">For real parks, playgrounds and libraries nearby, plus the weather. I round it to about a kilometer and keep it to myself.</p>
          <div className="mt-6">
            <LocationPicker value={h.location} onChange={(location) => setH({ ...h, location })} />
          </div>
          <div className="mt-auto flex gap-2 pt-8">
            {!h.location ? (
              <button type="button" onClick={() => go("done", true)} className="chip h-14 rounded-full px-5 text-[15px] font-bold">
                Skip
              </button>
            ) : null}
            <button type="button" onClick={() => go("done")} className="h-14 flex-1 rounded-full bg-pine text-[16px] font-bold text-cream">
              {h.location ? "Next" : "Skip for now"}
            </button>
          </div>
        </section>
      ) : null}

      {step === "done" ? (
        <section className="mt-12 flex flex-1 flex-col">
          <div className="stamp-in">
            <Mark size={88} />
          </div>
          <h1 className="font-display mt-8 text-[44px] leading-[0.98]">Your crew is in.</h1>
          <p className="mt-4 text-[17px] leading-snug text-pine-2">
            {kids.length ? `${kids.length} kid${kids.length > 1 ? "s" : ""}, ` : ""}
            {h.budget === "free" ? "free stuff only" : BUDGET_LABEL[h.budget].toLowerCase()}, {h.radiusMiles ? `up to ${h.radiusMiles} miles out` : "staying close to home"}. Now the fun part.
          </p>
          <div className="mt-auto pt-10">
            <button type="button" onClick={finish} className="dome h-16 w-full rounded-full text-[18px] font-bold">
              Take me to the button
            </button>
          </div>
        </section>
      ) : null}
    </main>
  );
}
