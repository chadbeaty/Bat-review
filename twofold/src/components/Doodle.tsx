/*
  The fridge-door doodles: one per screen, drawn like a crayon drawing stuck to the fridge. Wobbly strokes in the
  room's ink, filled with the room's doodle colour (set by the .room-* class around them). Decorative only.
*/

export type DoodleName = "sun" | "moon" | "calendar" | "kids" | "lists" | "us" | "ask" | "house";

const S = { stroke: "var(--room)", strokeWidth: 3, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
const F = { ...S, fill: "var(--room-mid)" };

export function Doodle({ name, size = 84, className = "" }: { name: DoodleName; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 96 96" width={size} height={size} className={className} aria-hidden focusable="false">
      {name === "sun" ? (
        <g>
          <g className="doodle-sway" style={{ transformBox: "fill-box" }}>
            <path {...S} d="M48 9v9M48 78v9M9 49h9M78 47h9M20 19l7 6M70 71l6 6M76 20l-6 7M21 76l6-7" />
          </g>
          <path {...F} d="M48 26c13-1 23 9 22 22 0 12-10 22-23 21-12 0-21-10-21-22 1-12 10-21 22-21Z" />
          <path {...S} strokeWidth={2.6} d="M40 44v1M56 43v1M40 53c5 5 12 5 17-1" />
        </g>
      ) : name === "moon" ? (
        <g>
          <path {...F} d="M56 14C40 16 27 30 28 48c1 18 16 33 35 32 6 0 11-2 15-5-17 1-30-12-31-29 0-13 4-25 9-32Z" />
          <path {...S} strokeWidth={2.6} d="M73 25l1 6 6 1-6 2-1 6-2-6-6-1 6-2ZM20 66l1 4 4 1-4 1-1 4-1-4-4-1 4-1Z" />
        </g>
      ) : name === "calendar" ? (
        <g>
          <path {...F} d="M17 24c20-2 42-2 63 0 1 17 1 36-1 55-20 2-41 2-61 0-2-18-2-37-1-55Z" />
          <path {...S} d="M18 39c20-1 41-1 61 0" />
          <path {...S} d="M33 16v15M63 16v15" />
          <path {...S} strokeWidth={2.4} d="M30 52h7M45 52h7M60 52h7M30 65h7M45 65h7" />
          <path {...S} strokeWidth={2.4} d="M58 60c4-5 11-1 8 4-2 3-6 5-7 6-2-2-6-4-6-8 0-4 4-5 5-2" fill="var(--color-paper)" />
        </g>
      ) : name === "kids" ? (
        <g>
          <path {...F} d="M33 13c6 0 10 4 10 10s-5 10-10 10-10-4-10-10 4-10 10-10Z" />
          <path {...F} d="M33 35c-8 9-12 22-14 34 9 2 20 2 29 0-2-12-6-25-15-34Z" />
          <path {...S} d="M27 69l-1 15M39 69l1 15M24 47l-9 9M42 47l12 8" />
          <path {...F} d="M66 38c5 0 8 3 8 8s-3 8-8 8-8-3-8-8 3-8 8-8Z" />
          <path {...F} d="M58 57c5-1 11-1 16 0l1 16c-6 1-12 1-18 0Z" />
          <path {...S} d="M62 73v11M71 73v11M58 61l-4-6M75 61l6 6" />
        </g>
      ) : name === "lists" ? (
        <g>
          <path {...F} d="M20 16c18-2 36-2 52 0 2 22 2 44 0 66-17 2-34 2-52 0-2-22-2-44 0-66Z" />
          <path {...S} strokeWidth={2.8} d="M29 34l4 4 7-8M29 52l4 4 7-8M29 70h0" />
          <path {...S} strokeWidth={2.6} d="M47 35c7-1 12-1 17 0M47 53c7-1 12-1 17 0M47 70c6-1 10-1 14 0" />
          <path {...S} d="M64 88l18-30 6 4-18 30-7 2Z" fill="var(--color-paper)" />
        </g>
      ) : name === "us" ? (
        <g>
          <path {...F} d="M38 78C24 67 12 56 13 41c1-10 9-16 17-14 5 1 8 5 9 9 2-5 6-9 12-9 9 1 14 9 12 19-3 13-14 22-25 32Z" />
          <path {...S} fill="var(--color-paper)" d="M64 74c-6-4-12-9-12-16 0-5 4-8 8-7 3 0 5 2 5 5 1-3 4-5 7-5 5 1 7 5 6 10-2 6-8 10-14 13Z" />
        </g>
      ) : name === "house" ? (
        <g>
          <path {...F} d="M18 46 48 18l30 28v34c-20 2-40 2-60 0Z" />
          <path {...S} d="M12 50 48 15l36 35" />
          <path {...S} fill="var(--color-paper)" d="M41 80V60c4-1 9-1 14 0v20" />
          <path {...S} strokeWidth={2.4} d="M64 22v12" />
        </g>
      ) : (
        <g>
          <path {...F} d="M48 12c3 15 9 26 24 30-15 4-21 15-24 30-3-15-9-26-24-30 15-4 21-15 24-30Z" />
          <path {...S} strokeWidth={2.6} d="M76 64l1 6 6 1-6 2-1 6-2-6-6-1 6-2ZM20 18l1 5 5 1-5 1-1 5-1-5-5-1 5-1Z" />
        </g>
      )}
    </svg>
  );
}
