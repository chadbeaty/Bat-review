"use client";

import { useState } from "react";

/** The signature button. Big, round-shouldered, pressable like an arcade cabinet, right in the thumb zone. */
export function BoredButton({ onPress, busy }: { onPress: () => void; busy: boolean }) {
  const [pressed, setPressed] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        if (busy) return;
        if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(12);
        onPress();
      }}
      onPointerDown={() => setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      data-pressed={pressed || busy}
      aria-busy={busy}
      className="dome stitch relative block w-full rounded-[40px] px-6 pb-8 pt-7 text-left"
      style={{ ["--stitch" as string]: "rgb(255 250 242 / 0.55)", ["--r" as string]: "40px" }}
    >
      <span className="block text-[14px] font-bold text-cream/85">{busy ? "Shuffling the deck…" : "One tap. Three ideas."}</span>
      <span className="font-display mt-1 block text-[46px] leading-[0.95] sm:text-[52px]">
        I&rsquo;M BORED.
        <br />
        <span className="text-marigold">FIX IT.</span>
      </span>
      <svg className="absolute bottom-6 right-6 h-14 w-14" viewBox="0 0 56 56" aria-hidden="true">
        <circle cx="28" cy="28" r="26" fill="#fffaf2" stroke="#14342b" strokeWidth="2" />
        <path d="M18 28h19m0 0-7-7m7 7-7 7" stroke="#14342b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
    </button>
  );
}

/** Loading state: three card backs shuffling in place. */
export function Dealing() {
  return (
    <div className="flex h-56 items-center justify-center" role="status" aria-label="Dealing your quests">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="shuffling -mx-6 h-44 w-32 rounded-[22px] border-[1.5px] border-pine"
          style={{
            background: ["#ff5a2c", "#ffb627", "#1c9a91"][i],
            ["--r0" as string]: `${(i - 1) * 8}deg`,
            ["--r1" as string]: `${(1 - i) * 8}deg`,
            ["--dx" as string]: `${(i - 1) * -26}px`,
            animationDelay: `${i * 90}ms`,
            backgroundImage: "repeating-linear-gradient(135deg, rgb(255 250 242 / 0.22) 0 3px, transparent 3px 10px)",
          }}
        />
      ))}
    </div>
  );
}
