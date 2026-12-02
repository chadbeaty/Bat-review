"use client";

import Link from "next/link";
import { use, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { QuestArt } from "@/components/QuestArt";
import { Icon } from "@/components/Icon";
import { Meta } from "@/components/QuestCard";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { CATEGORIES, PLACE_LABEL } from "@/lib/quests/types";
import { logEvent, startMission, toggleSave, useStore } from "@/lib/store/store";
import { useQuest } from "@/lib/useQuest";
import { shareQuest } from "@/lib/share";
import { reportQuest } from "@/lib/report";

export default function QuestPage({ params }: { params: Promise<{ key: string }> }) {
  const { key: raw } = use(params);
  const key = decodeURIComponent(raw);
  const { quest: q, ready } = useQuest(key);
  const saved = useStore((s) => Boolean(s.saved[key]));
  const inMission = useStore((s) => Boolean(s.missions[key]));
  const router = useRouter();
  const toast = useToast();
  const [reportOpen, setReportOpen] = useState(false);
  const [have, setHave] = useState<number[]>([]);
  const viewed = useRef(false);

  useEffect(() => {
    if (q && !viewed.current) {
      viewed.current = true;
      logEvent(q, "viewed");
    }
  }, [q]);

  if (!ready) return <div className="min-h-dvh" />;
  if (!q) {
    return (
      <main className="mx-auto max-w-[520px] px-6 pt-20 text-center">
        <h1 className="font-display text-[34px]">That quest wandered off.</h1>
        <p className="mt-3 text-pine-2">It may have been on another phone. Head back and deal a fresh hand.</p>
        <Link href="/" className="mt-6 inline-block rounded-full bg-pine px-6 py-3.5 font-bold text-cream">
          Back to the button
        </Link>
      </main>
    );
  }

  const p = q.place;
  return (
    <main className="mx-auto min-h-dvh max-w-[520px] pb-36">
      <div className="relative">
        <QuestArt quest={q} className="block h-64 w-full" />
        <button type="button" onClick={() => (history.length > 1 ? router.back() : router.push("/"))} aria-label="Back" className="chip absolute left-4 top-[max(env(safe-area-inset-top),16px)] grid h-11 w-11 place-items-center rounded-full">
          <Icon name="back" />
        </button>
      </div>
      <div className="-mt-8 rounded-t-[32px] border-t-[1.5px] border-pine bg-oat px-5 pt-6">
        <p className="text-[13px] font-bold text-persimmon-deep">{CATEGORIES[q.category].label}</p>
        <h1 className="font-display mt-1 text-[38px] leading-[1.02]">{q.title}</h1>
        <p className="mt-3 text-[17px] leading-snug text-pine-2">{q.tagline}</p>
        <div className="mt-4">
          <Meta q={q} />
        </div>

        {q.source === "ai" ? (
          <p className="mt-5 flex gap-2.5 rounded-[20px] bg-plum px-4 py-3.5 text-[14px] leading-snug text-cream">
            <Icon name="sparkle" size={18} className="mt-0.5 shrink-0" />
            Dreamed up by AI for your crew and checked by our safety rules. Give it a quick read first: you know your kids best.
          </p>
        ) : null}

        {q.kind === "place" ? (
          p ? (
            <section className="mt-6 rounded-[24px] border-[1.5px] border-pine bg-cream p-4" aria-label="The place">
              <p className="inline-flex items-center gap-1.5 text-[12px] font-bold text-lagoon-deep">
                <Icon name="check" size={14} /> Found in {p.source === "google" ? "Google Maps" : "OpenStreetMap"} data
              </p>
              <h2 className="font-display mt-1 text-[24px] leading-tight">{p.name}</h2>
              <p className="mt-1 text-[14px] text-pine-2">
                {p.distanceMiles.toFixed(1)} miles away{p.address ? ` · ${p.address}` : ""}
              </p>
              <p className="mt-2 text-[14px] text-pine-2">{p.openingHours ? `Listed hours: ${p.openingHours}. Check before you go.` : "Hours aren't listed. Check before you go."}</p>
              {p.fee === "free" ? <p className="mt-1 text-[14px] text-pine-2">Listed as free to enter.</p> : p.fee === "paid" ? <p className="mt-1 text-[14px] text-pine-2">Listed as charging admission. Check prices on their site.</p> : null}
              <div className="mt-3 flex flex-wrap gap-2">
                <a href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-lagoon px-4 py-2.5 text-[14px] font-bold text-cream">
                  <Icon name="route" size={16} /> Directions
                </a>
                {p.website ? (
                  <a href={p.website} target="_blank" rel="noopener noreferrer" className="chip inline-flex items-center rounded-full px-4 py-2.5 text-[14px] font-bold">
                    Their website
                  </a>
                ) : null}
                <a href={p.sourceUrl} target="_blank" rel="noopener noreferrer" className="chip inline-flex items-center rounded-full px-4 py-2.5 text-[14px] font-bold">
                  Map listing
                </a>
              </div>
              {p.source === "openstreetmap" ? <p className="mt-3 text-[11px] text-pine-3">Map data © OpenStreetMap contributors.</p> : null}
            </section>
          ) : (
            <section className="mt-6 rounded-[24px] border-[1.5px] border-dashed border-pine/40 p-4">
              <p className="text-[12px] font-bold text-pine-3">An idea, not a verified place</p>
              <p className="mt-1 text-[15px] leading-snug">Pick any {PLACE_LABEL[q.placeKind!]} you like. Sidequest couldn&rsquo;t check one near you right now, so it won&rsquo;t guess a name or hours.</p>
            </section>
          )
        ) : null}

        {q.supplies.length ? (
          <section className="mt-7">
            <h2 className="font-display text-[24px]">Grab these</h2>
            <ul className="mt-3 space-y-2">
              {q.supplies.map((s, i) => {
                const on = have.includes(i);
                return (
                  <li key={i}>
                    <button type="button" role="checkbox" aria-checked={on} onClick={() => setHave(on ? have.filter((x) => x !== i) : [...have, i])} className="flex w-full items-start gap-3 rounded-[16px] px-1 py-1.5 text-left">
                      <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border-[1.5px] border-pine ${on ? "bg-pine text-cream" : ""}`}>{on ? <Icon name="check" size={14} /> : null}</span>
                      <span className={`text-[16px] ${on ? "text-pine-3 line-through" : ""}`}>{s}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        <section className="mt-7">
          <h2 className="font-display text-[24px]">How it goes</h2>
          <ol className="mt-3 space-y-4">
            {q.steps.map((s, i) => (
              <li key={i} className="flex gap-3.5">
                <span className="font-display grid h-9 w-9 shrink-0 place-items-center rounded-full bg-marigold text-[17px]">{i + 1}</span>
                <div className="pt-1">
                  {s.title ? <p className="font-bold">{s.title}</p> : null}
                  <p className="text-[16px] leading-snug">{s.text}</p>
                  {s.tip ? <p className="mt-1.5 text-[14px] leading-snug text-pine-3">{s.tip}</p> : null}
                </div>
              </li>
            ))}
          </ol>
        </section>

        {q.safety.length ? (
          <section className="mt-7 rounded-[24px] bg-pine p-4 text-cream" aria-label="Safety">
            <p className="inline-flex items-center gap-2 font-bold">
              <Icon name="shield" size={18} /> Safety
            </p>
            <ul className="mt-2 space-y-1.5 text-[14px] leading-snug text-cream/90">
              {q.safety.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </section>
        ) : null}

        <div className="mt-8 flex flex-wrap justify-center gap-x-5 gap-y-2 text-[14px] font-bold">
          <button
            type="button"
            onClick={() => {
              logEvent(q, "dismissed");
              toast("Got it. We won't suggest that again.");
              router.push("/");
            }}
            className="underline decoration-dotted underline-offset-4"
          >
            Not for us
          </button>
          <button type="button" onClick={() => setReportOpen(true)} className="underline decoration-dotted underline-offset-4">
            Report a problem
          </button>
        </div>
      </div>

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-20 mx-auto flex max-w-[520px] gap-2 border-t-[1.5px] border-pine bg-oat px-4 pt-3">
        <button
          type="button"
          onClick={() => {
            startMission(q);
            router.push(`/mission/${encodeURIComponent(q.key)}`);
          }}
          className="flex h-14 flex-1 items-center justify-center gap-2 rounded-full bg-persimmon text-[16px] font-bold text-cream"
        >
          {inMission ? "Keep going" : "Start quest"} <Icon name="arrow" size={18} />
        </button>
        <button type="button" aria-label={saved ? "Unsave" : "Save"} aria-pressed={saved} onClick={() => toast(toggleSave(q) ? "Saved for later" : "Removed from saved")} className="chip grid h-14 w-14 place-items-center rounded-full">
          <Icon name={saved ? "bookmarkOn" : "bookmark"} />
        </button>
        <button type="button" aria-label="Share" onClick={async () => (await shareQuest(q)) === "copied" && toast("Link copied")} className="chip grid h-14 w-14 place-items-center rounded-full">
          <Icon name="share" />
        </button>
      </div>

      <Sheet open={reportOpen} onClose={() => setReportOpen(false)} title="What's wrong?">
        <div className="flex flex-col gap-2 pb-6">
          {(
            [
              ["unsafe", "Not safe for kids"],
              ["wrong-info", "Wrong place info or price"],
              ["inappropriate", "Inappropriate"],
              ["not-fun", "Just not good"],
              ["other", "Something else"],
            ] as const
          ).map(([reason, label]) => (
            <button
              key={reason}
              type="button"
              onClick={async () => {
                await reportQuest(q, reason);
                setReportOpen(false);
                toast("Thanks. A human will look at it.");
              }}
              className="rounded-[18px] border-[1.5px] border-pine bg-cream px-4 py-3.5 text-left font-semibold"
            >
              {label}
            </button>
          ))}
        </div>
      </Sheet>
    </main>
  );
}
