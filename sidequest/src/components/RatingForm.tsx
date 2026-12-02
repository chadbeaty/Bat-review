"use client";

import { useState } from "react";
import { rateQuest } from "@/lib/store/store";
import { Icon } from "./Icon";

/** Quest Ratings: fun, difficulty, cost accuracy, would-do-again. Four taps, one optional note. */
export function RatingForm({ questKey, onDone, light = false }: { questKey: string; onDone: () => void; light?: boolean }) {
  const [fun, setFun] = useState(0);
  const [difficulty, setDifficulty] = useState(0);
  const [cost, setCost] = useState<"less" | "right" | "more" | "">("");
  const [again, setAgain] = useState<boolean | null>(null);
  const [note, setNote] = useState("");
  const ready = fun > 0 && difficulty > 0 && cost && again !== null;
  const on = light ? "bg-pine text-cream border-pine" : "bg-marigold text-pine border-marigold";
  const off = light ? "border-pine/25" : "border-cream/30";
  const pill = (active: boolean) => `rounded-full border-[1.5px] px-4 py-3 text-[15px] font-bold ${active ? on : off}`;

  return (
    <form
      className="mt-6 space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready) return;
        rateQuest({ questKey, fun, difficulty, costAccuracy: cost as "less" | "right" | "more", again: again!, note: note.trim() || undefined });
        onDone();
      }}
    >
      <fieldset>
        <legend className="mb-2 font-bold">How fun was it?</legend>
        <div className="flex gap-1.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-label={`${n} of 5`} aria-pressed={fun === n} onClick={() => setFun(n)} className={`grid h-12 w-12 place-items-center rounded-full ${n <= fun ? "text-marigold" : light ? "text-pine/25" : "text-cream/30"}`}>
              <svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true">
                <path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" fill="currentColor" stroke={light ? "#14342b" : "#fffaf2"} strokeWidth="1.2" strokeLinejoin="round" />
              </svg>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-bold">Difficulty for your crew</legend>
        <div className="flex flex-wrap gap-2">
          {(
            [
              [1, "Too easy"],
              [3, "Just right"],
              [5, "Too hard"],
            ] as const
          ).map(([v, l]) => (
            <button key={v} type="button" aria-pressed={difficulty === v} onClick={() => setDifficulty(v)} className={pill(difficulty === v)}>
              {l}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-bold">What it cost</legend>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["less", "Less than said"],
              ["right", "About right"],
              ["more", "More than said"],
            ] as const
          ).map(([v, l]) => (
            <button key={v} type="button" aria-pressed={cost === v} onClick={() => setCost(v)} className={pill(cost === v)}>
              {l}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-bold">Do it again?</legend>
        <div className="flex gap-2">
          <button type="button" aria-pressed={again === true} onClick={() => setAgain(true)} className={pill(again === true)}>
            Yes, again
          </button>
          <button type="button" aria-pressed={again === false} onClick={() => setAgain(false)} className={pill(again === false)}>
            Once was enough
          </button>
        </div>
      </fieldset>
      <label className="block">
        <span className="mb-2 block font-bold">
          Anything to remember? <span className={light ? "font-normal text-pine-3" : "font-normal text-cream/60"}>(optional)</span>
        </span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
          rows={2}
          placeholder="Bring more snacks next time…"
          className={`w-full rounded-[18px] border-[1.5px] bg-transparent px-4 py-3 text-[16px] outline-none ${light ? "border-pine/25" : "border-cream/30 placeholder:text-cream/40"}`}
        />
      </label>
      <button type="submit" disabled={!ready} className="flex h-16 w-full items-center justify-center gap-2 rounded-full bg-persimmon text-[18px] font-bold text-cream disabled:opacity-40">
        Save rating <Icon name="check" size={20} />
      </button>
    </form>
  );
}
