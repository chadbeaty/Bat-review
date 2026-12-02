"use client";

import Link from "next/link";
import { useState } from "react";
import type { Quest, RankedQuest } from "@/lib/quests/types";
import { CATEGORIES } from "@/lib/quests/types";
import { agesLabel, costLabel, durationLabel, whereLabel } from "@/lib/quests/format";
import { QuestArt } from "./QuestArt";
import { Icon } from "./Icon";
import { toggleSave, useStore } from "@/lib/store/store";
import { shareQuest } from "@/lib/share";
import { useToast } from "./Toast";

export function questHref(key: string) {
  return `/quest/${encodeURIComponent(key)}`;
}

export function Meta({ q, inverse = false }: { q: Quest; inverse?: boolean }) {
  const where = whereLabel(q);
  const cls = inverse ? "text-cream/85" : "text-pine-2";
  return (
    <div className={`flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[13px] font-medium ${cls}`}>
      <span className="inline-flex items-center gap-1">
        <Icon name="clock" size={15} />
        {durationLabel(q)}
      </span>
      <span className="inline-flex items-center gap-1">
        <Icon name="coin" size={15} />
        {costLabel(q)}
      </span>
      <span className="inline-flex items-center gap-1">
        <Icon name="people" size={15} />
        {agesLabel(q)}
      </span>
      {where ? (
        <span className={`inline-flex items-center gap-1 ${where.verified ? "" : "italic"}`}>
          <Icon name="pin" size={15} />
          {where.text}
        </span>
      ) : null}
    </div>
  );
}

export function QuestCard({
  quest,
  index = 0,
  onStart,
  onDismiss,
  featured = false,
}: {
  quest: RankedQuest | Quest;
  index?: number;
  onStart?: (q: Quest) => void;
  onDismiss?: (q: Quest) => void;
  featured?: boolean;
}) {
  const saved = useStore((s) => Boolean(s.saved[quest.key]));
  const toast = useToast();
  const [shareBusy, setShareBusy] = useState(false);
  const cat = CATEGORIES[quest.category];
  const why = "why" in quest ? quest.why : undefined;
  const tilt = [-3, 2.5, -1.5][index % 3];

  return (
    <article
      className="deal-in stitch overflow-hidden rounded-[28px] border-[1.5px] border-pine bg-cream"
      style={{ animationDelay: `${index * 110}ms`, ["--tilt" as string]: `${tilt}deg`, ["--stitch" as string]: "rgb(20 52 43 / 0.22)" }}
      aria-labelledby={`q-${index}-title`}
      data-testid="quest-card"
    >
      <Link href={questHref(quest.key)} className="relative block" aria-label={`Open ${quest.title}`}>
        <QuestArt quest={quest} className={`block w-full ${featured ? "h-44" : "h-32"}`} />
        <span className="absolute left-4 top-4 rounded-full border-[1.5px] border-pine bg-cream px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-pine">
          {cat.label}
        </span>
        {quest.source === "ai" ? (
          <span className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-full bg-pine px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-cream">
            <Icon name="sparkle" size={12} /> AI idea
          </span>
        ) : quest.place ? (
          <span className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-full bg-lagoon px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-cream">
            <Icon name="check" size={12} /> Real place
          </span>
        ) : null}
      </Link>
      <div className="px-5 pb-5 pt-4">
        <h3 id={`q-${index}-title`} className={`font-display ${featured ? "text-[30px]" : "text-[25px]"} leading-[1.05] text-pine`}>
          <Link href={questHref(quest.key)}>{quest.title}</Link>
        </h3>
        <p className="mt-2 text-[15px] leading-snug text-pine-2">{quest.tagline}</p>
        <div className="mt-3">
          <Meta q={quest} />
        </div>
        {why ? (
          <p className="mt-3 rounded-2xl bg-oat-2 px-3.5 py-2.5 text-[13.5px] leading-snug text-pine">
            <span className="font-bold">Why this: </span>
            {why}
          </p>
        ) : null}
        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={() => onStart?.(quest)}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-pine text-[15px] font-bold text-cream active:scale-[0.98]"
          >
            Start quest <Icon name="arrow" size={18} />
          </button>
          <button
            type="button"
            aria-label={saved ? "Unsave" : "Save for later"}
            aria-pressed={saved}
            onClick={() => {
              const on = toggleSave(quest);
              toast(on ? "Saved for later" : "Removed from saved");
            }}
            className="chip grid h-12 w-12 place-items-center rounded-full"
          >
            <Icon name={saved ? "bookmarkOn" : "bookmark"} />
          </button>
          <button
            type="button"
            aria-label="Share"
            disabled={shareBusy}
            onClick={async () => {
              setShareBusy(true);
              const r = await shareQuest(quest);
              setShareBusy(false);
              if (r === "copied") toast("Link copied");
            }}
            className="chip grid h-12 w-12 place-items-center rounded-full"
          >
            <Icon name="share" />
          </button>
          {onDismiss ? (
            <button type="button" aria-label="Not this one" onClick={() => onDismiss(quest)} className="chip grid h-12 w-12 place-items-center rounded-full">
              <Icon name="x" />
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}
