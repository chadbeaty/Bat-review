"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { buildFreshHunt, HUNT_PLACES, HUNT_PLACE_LABEL, HUNT_THEMES, type HuntPlace, type HuntTheme } from "@/lib/quests/hunt";
import { cacheQuests, startMission, toggleSave, useHydrated, useStore } from "@/lib/store/store";
import type { Quest } from "@/lib/quests/types";
import { track } from "@/lib/analytics";
import { generateWithAI } from "@/lib/ai-client";
import { allowPremium } from "@/lib/context";

/*
  Scavenger Hunt Builder. Built on the phone in an instant, clues pitched at the youngest hunter (read-aloud,
  simple, or riddles for 8+). Printable. Premium adds a custom AI theme ("dinosaurs", "outer space").
*/
export default function Hunt() {
  const hydrated = useHydrated();
  const household = useStore((s) => s.household);
  const plan = useStore((s) => s.plan);
  const router = useRouter();
  const toast = useToast();
  const [where, setWhere] = useState<HuntPlace>("house");
  const [theme, setTheme] = useState<HuntTheme>("mixed");
  const [items, setItems] = useState<6 | 10 | 15>(10);
  const [hunt, setHunt] = useState<Quest | null>(null);
  const [found, setFound] = useState<number[]>([]);
  const [answers, setAnswers] = useState(false);
  const [custom, setCustom] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const ages = (household?.members ?? []).filter((m) => m.kind === "child" && m.age !== undefined).map((m) => m.age!);
  const premium = allowPremium(plan);

  function build() {
    const q = buildFreshHunt({ where, theme, items, ages: ages.length ? ages : [6] });
    cacheQuests([q]);
    setHunt(q);
    setFound([]);
    setAnswers(false);
    track("hunt_built", { where, theme, items, youngest: ages.length ? Math.min(...ages) : 0 });
  }

  async function buildAi() {
    if (!custom.trim() || aiBusy) return;
    setAiBusy(true);
    const res = await generateWithAI({ minutes: 45, template: "scavenger", theme: custom.trim().slice(0, 60) });
    setAiBusy(false);
    if (res.kind === "ok" && res.quests[0]) {
      cacheQuests(res.quests);
      setHunt(res.quests[0]);
      setFound([]);
      track("hunt_built", { where: "ai", theme: "custom", items: res.quests[0].steps.length });
    } else toast(res.kind === "error" ? res.message : "Try a different theme");
  }

  if (!hydrated) return <AppShell><div /></AppShell>;

  return (
    <AppShell>
      <div className="no-print">
        <PageHeader title="Scavenger Hunt Builder" kicker={ages.length ? `Pitched for ages ${[...new Set(ages)].sort((a, b) => a - b).join(", ")}` : "Add kids in Family for age-matched clues"} />
        <section className="mt-4 px-5">
          <h2 className="mb-2 text-[13px] font-bold text-pine-3">Where</h2>
          <div className="flex flex-wrap gap-2">
            {HUNT_PLACES.map((p) => (
              <button key={p} type="button" aria-pressed={where === p} onClick={() => setWhere(p)} className="chip rounded-full px-4 py-2.5 text-[14px] font-semibold">
                {HUNT_PLACE_LABEL[p]}
              </button>
            ))}
          </div>
          <h2 className="mb-2 mt-5 text-[13px] font-bold text-pine-3">Theme</h2>
          <div className="flex flex-wrap gap-2">
            {HUNT_THEMES.map((t) => (
              <button key={t} type="button" aria-pressed={theme === t} onClick={() => setTheme(t)} className="chip rounded-full px-4 py-2.5 text-[14px] font-semibold">
                {t === "mixed" ? "A bit of everything" : t.charAt(0).toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
          <h2 className="mb-2 mt-5 text-[13px] font-bold text-pine-3">How many things</h2>
          <div className="flex gap-2">
            {([6, 10, 15] as const).map((n) => (
              <button key={n} type="button" aria-pressed={items === n} onClick={() => setItems(n)} className="chip rounded-full px-5 py-2.5 text-[14px] font-bold">
                {n}
              </button>
            ))}
          </div>
          <button type="button" onClick={build} className="dome mt-7 h-16 w-full rounded-full text-[18px] font-bold">
            Build my hunt
          </button>

          <div className="mt-6 rounded-[24px] border-[1.5px] border-dashed border-pine/35 p-4">
            <p className="inline-flex items-center gap-2 font-bold">
              <Icon name="sparkle" size={18} /> Custom theme {premium ? null : <Icon name="lock" size={16} />}
            </p>
            <p className="mt-1 text-[14px] text-pine-2">Dinosaurs, outer space, pirates: AI writes the clues around it.</p>
            <form
              className="mt-3 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!premium) return router.push("/upgrade");
                void buildAi();
              }}
            >
              <label htmlFor="theme" className="sr-only">
                Theme
              </label>
              <input id="theme" value={custom} maxLength={60} onChange={(e) => setCustom(e.target.value)} placeholder="e.g. dinosaurs" className="h-12 min-w-0 flex-1 rounded-[16px] border-[1.5px] border-pine/25 bg-cream px-4 outline-none focus:border-pine" />
              <button type="submit" disabled={aiBusy} className="rounded-full bg-plum px-4 text-[14px] font-bold text-cream disabled:opacity-60">
                {aiBusy ? "Writing…" : premium ? "Make it" : "Unlock"}
              </button>
            </form>
          </div>
        </section>
      </div>

      {hunt ? (
        <section id="hunt" className="mx-4 mt-8 rounded-[28px] border-[1.5px] border-pine bg-cream p-5 print:border-0">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-[30px] leading-tight">{hunt.title}</h2>
              <p className="mt-1 text-[14px] text-pine-2">{hunt.tagline}</p>
            </div>
            <span className="font-display shrink-0 rounded-full bg-marigold px-3 py-1 text-[18px]" aria-live="polite">
              {found.length}/{hunt.steps.length}
            </span>
          </div>
          <ol className="mt-4 space-y-2">
            {hunt.steps.map((s, i) => {
              const on = found.includes(i);
              return (
                <li key={i}>
                  <button type="button" role="checkbox" aria-checked={on} onClick={() => setFound(on ? found.filter((x) => x !== i) : [...found, i])} className="flex w-full items-start gap-3 rounded-[14px] px-1 py-2 text-left">
                    <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md border-[1.5px] border-pine ${on ? "bg-lagoon text-cream" : ""}`}>{on ? <Icon name="check" size={16} /> : null}</span>
                    <span className={`text-[17px] leading-snug ${on ? "text-pine-3 line-through" : ""}`}>
                      {s.text}
                      {answers && s.tip ? <span className="mt-0.5 block text-[13px] text-pine-3">{s.tip}</span> : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          {found.length === hunt.steps.length ? <p className="stamp-in font-display mt-4 text-center text-[28px] text-persimmon">All found!</p> : null}
          {hunt.safety.length ? <p className="mt-4 text-[13px] text-pine-3">{hunt.safety.join(" ")}</p> : null}
          <div className="no-print mt-5 flex flex-wrap gap-2">
            <button type="button" onClick={() => { startMission(hunt); router.push(`/mission/${encodeURIComponent(hunt.key)}`); }} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-pine px-4 font-bold text-cream">
              Mission mode <Icon name="arrow" size={18} />
            </button>
            <button type="button" aria-label="Print" onClick={() => { track("hunt_printed", {}); window.print(); }} className="chip grid h-12 w-12 place-items-center rounded-full">
              <Icon name="print" />
            </button>
            <button type="button" aria-label="Save" onClick={() => toast(toggleSave(hunt) ? "Saved" : "Removed")} className="chip grid h-12 w-12 place-items-center rounded-full">
              <Icon name="bookmark" />
            </button>
            {hunt.steps.some((s) => s.tip) ? (
              <button type="button" onClick={() => setAnswers(!answers)} className="chip h-12 rounded-full px-4 text-[14px] font-bold">
                {answers ? "Hide answers" : "Answers (grown-ups)"}
              </button>
            ) : null}
          </div>
        </section>
      ) : null}
    </AppShell>
  );
}
