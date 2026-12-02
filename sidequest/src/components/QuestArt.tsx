import { CATEGORIES, type Quest } from "@/lib/quests/types";

/*
  Quest art, drawn in code. Each quest gets a flat, screen-printed scene picked from its tags (rain, stars, boxes,
  flasks, books...) on its category's color, with small variations seeded from the quest key so no two cards look
  identical. Free, instant, no stock photos of strangers' kids, and it all matches.
*/

type Palette = { bg: string; fg: string; accent: string; ink: string };
const PALETTES: Record<string, Palette> = {
  persimmon: { bg: "#ff5a2c", fg: "#fffaf2", accent: "#ffb627", ink: "#14342b" },
  marigold: { bg: "#ffb627", fg: "#14342b", accent: "#ff5a2c", ink: "#14342b" },
  lagoon: { bg: "#1c9a91", fg: "#fffaf2", accent: "#ffb627", ink: "#0d241d" },
  pine: { bg: "#14342b", fg: "#f7efe3", accent: "#ffb627", ink: "#0d241d" },
  blush: { bg: "#f5c3b1", fg: "#14342b", accent: "#ff5a2c", ink: "#14342b" },
  plum: { bg: "#4a2340", fg: "#f7efe3", accent: "#f5c3b1", ink: "#2a1124" },
};

export function paletteFor(q: Pick<Quest, "category">): Palette {
  return PALETTES[CATEGORIES[q.category].hue];
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

type Motif = "rain" | "night" | "hills" | "boxes" | "flask" | "paint" | "bubbles" | "music" | "hunt" | "books" | "food" | "slide" | "zigzag" | "snow" | "leaf" | "map";

export function motifFor(q: Pick<Quest, "tags" | "category">): Motif {
  const t = new Set(q.tags);
  const has = (...xs: string[]) => xs.some((x) => t.has(x));
  if (has("snow", "winter")) return "snow";
  if (has("rain")) return "rain";
  if (has("stars", "evening", "camping")) return "night";
  if (q.category === "scavenger-hunt" || has("mystery", "detective", "spy")) return "hunt";
  if (has("science", "experiment", "chemistry")) return "flask";
  if (has("building", "cardboard", "fort")) return "boxes";
  if (has("art", "painting", "drawing")) return "paint";
  if (has("bubbles", "water", "beach")) return "bubbles";
  if (has("music", "dance")) return "music";
  if (has("reading", "books", "library", "storytelling")) return "books";
  if (has("food", "cooking", "treat", "picnic")) return "food";
  if (has("playground")) return "slide";
  if (has("fall", "nature", "plants", "bugs")) return "leaf";
  if (has("active", "obstacle", "gross-motor")) return "zigzag";
  if (has("walk", "exploring", "hiking")) return "hills";
  return "map";
}

function Scene({ motif, p, r }: { motif: Motif; p: Palette; r: () => number }) {
  const j = (n: number) => (r() - 0.5) * n;
  switch (motif) {
    case "rain":
      return (
        <g>
          <path d={`M70 ${78 + j(8)}a26 26 0 0 1 48-14 22 22 0 0 1 40 4 18 18 0 0 1-2 36H72a14 14 0 0 1-2-26Z`} fill={p.fg} />
          <path d={`M178 ${64 + j(8)}a20 20 0 0 1 36-10 16 16 0 0 1 30 4 13 13 0 0 1-2 26h-62a11 11 0 0 1-2-20Z`} fill={p.fg} opacity="0.7" />
          {Array.from({ length: 14 }, (_, i) => {
            const x = 70 + i * 13 + j(6);
            const y = 118 + ((i * 17) % 34);
            return <path key={i} d={`M${x} ${y}l-5 12`} stroke={p.accent} strokeWidth="4" strokeLinecap="round" />;
          })}
          <path d="M0 170c60-10 120 6 180-2s100-10 140-4v16H0Z" fill={p.ink} opacity="0.25" />
        </g>
      );
    case "night":
      return (
        <g>
          <rect width="320" height="180" fill={p.ink} opacity="0.35" />
          <circle cx={240 + j(20)} cy={52 + j(10)} r="22" fill={p.accent} />
          <circle cx={250 + j(20)} cy={46} r="20" fill={p.bg} opacity="0.9" />
          {Array.from({ length: 16 }, (_, i) => (
            <circle key={i} cx={20 + r() * 280} cy={12 + r() * 90} r={1 + r() * 2.2} fill={p.fg} />
          ))}
          <path d="M60 150l40-50 40 50Z" fill={p.accent} />
          <path d="M100 100v50" stroke={p.ink} strokeWidth="3" />
          <path d="M0 150h320v30H0Z" fill={p.ink} opacity="0.6" />
        </g>
      );
    case "snow":
      return (
        <g>
          <path d="M0 140c70-18 140-18 200-6s90 6 120 0v46H0Z" fill={p.fg} />
          <circle cx="160" cy="112" r="22" fill={p.fg} stroke={p.ink} strokeWidth="2" />
          <circle cx="160" cy="80" r="15" fill={p.fg} stroke={p.ink} strokeWidth="2" />
          <path d="M160 82l14 3-14 3Z" fill={p.accent} />
          {Array.from({ length: 22 }, (_, i) => (
            <circle key={i} cx={r() * 320} cy={r() * 120} r={1.5 + r() * 2.5} fill={p.fg} opacity="0.9" />
          ))}
        </g>
      );
    case "hills":
      return (
        <g>
          <circle cx={230 + j(40)} cy={58 + j(12)} r="24" fill={p.accent} />
          <path d="M0 130c50-40 100-40 160 0s110 30 160-6v56H0Z" fill={p.fg} opacity="0.85" />
          <path d="M0 154c80-26 150-20 220 0s70 8 100 0v26H0Z" fill={p.ink} opacity="0.35" />
          <path d="M110 180c10-24 40-32 30-60s30-30 40-50" stroke={p.accent} strokeWidth="4" strokeDasharray="2 9" strokeLinecap="round" fill="none" />
        </g>
      );
    case "leaf":
      return (
        <g>
          {Array.from({ length: 5 }, (_, i) => {
            const x = 40 + i * 60 + j(16);
            const y = 60 + j(40) + (i % 2) * 30;
            const rot = j(120);
            return (
              <g key={i} transform={`translate(${x} ${y}) rotate(${rot})`}>
                <path d="M0 30C-22 10-14-22 0-34 14-22 22 10 0 30Z" fill={i % 2 ? p.accent : p.fg} />
                <path d="M0 30V-30" stroke={p.ink} strokeWidth="2" opacity="0.5" />
              </g>
            );
          })}
        </g>
      );
    case "boxes":
      return (
        <g stroke={p.ink} strokeWidth="2.5" strokeLinejoin="round">
          <rect x={90 + j(10)} y="96" width="64" height="60" fill={p.fg} />
          <rect x="158" y="76" width="74" height="80" fill={p.accent} />
          <rect x={110 + j(8)} y="46" width="54" height="50" fill={p.fg} transform={`rotate(${j(10)} 137 71)`} />
          <path d="M175 96h20v20h-20zM200 120h18v36h-18z" fill={p.bg} />
          <path d="M60 156h200" />
        </g>
      );
    case "flask":
      return (
        <g>
          <path d="M140 40h40M148 40v34l-34 62a10 10 0 0 0 9 15h74a10 10 0 0 0 9-15l-34-62V40" fill={p.fg} stroke={p.ink} strokeWidth="3" strokeLinejoin="round" />
          <path d="M126 120h68l12 22a6 6 0 0 1-5 9h-82a6 6 0 0 1-5-9Z" fill={p.accent} />
          {Array.from({ length: 6 }, (_, i) => (
            <circle key={i} cx={150 + j(30)} cy={30 - i * 4 + j(10)} r={4 + r() * 6} fill="none" stroke={p.fg} strokeWidth="2.5" />
          ))}
        </g>
      );
    case "paint":
      return (
        <g strokeLinecap="round" fill="none">
          <path d={`M30 ${120 + j(10)}c40-60 80 30 120-20s80 40 140-30`} stroke={p.fg} strokeWidth="16" />
          <path d={`M40 ${60 + j(10)}c50 30 90-30 140 0s70 20 110-10`} stroke={p.accent} strokeWidth="10" />
          {Array.from({ length: 7 }, (_, i) => (
            <circle key={i} cx={r() * 320} cy={r() * 180} r={3 + r() * 6} fill={i % 2 ? p.fg : p.accent} stroke="none" />
          ))}
        </g>
      );
    case "bubbles":
      return (
        <g fill="none" strokeWidth="3">
          {Array.from({ length: 9 }, (_, i) => (
            <circle key={i} cx={40 + r() * 240} cy={30 + r() * 120} r={10 + r() * 28} stroke={i % 3 ? p.fg : p.accent} />
          ))}
          <path d="M0 160c40-10 80 10 120 0s80-10 120 0 60 6 80 0v20H0Z" fill={p.ink} opacity="0.25" stroke="none" />
        </g>
      );
    case "music":
      return (
        <g fill={p.fg} stroke={p.fg} strokeWidth="4" strokeLinecap="round">
          <path d="M120 120V50l70-14v70" fill="none" />
          <ellipse cx="108" cy="122" rx="14" ry="10" stroke="none" />
          <ellipse cx="178" cy="108" rx="14" ry="10" stroke="none" />
          <path d="M120 66l70-14" />
          <path d={`M230 ${70 + j(20)}c10 10 10 20 0 30M246 ${60 + j(20)}c16 16 16 34 0 50`} stroke={p.accent} fill="none" />
        </g>
      );
    case "hunt":
      return (
        <g>
          <path d={`M30 140c40-50 70 10 110-30s70-40 100-10`} stroke={p.fg} strokeWidth="4" strokeDasharray="1 11" strokeLinecap="round" fill="none" />
          <path d="M232 92l18 18M250 92l-18 18" stroke={p.accent} strokeWidth="6" strokeLinecap="round" />
          <circle cx="96" cy="72" r="26" fill="none" stroke={p.fg} strokeWidth="7" />
          <path d="M115 91l22 22" stroke={p.fg} strokeWidth="9" strokeLinecap="round" />
        </g>
      );
    case "books":
      return (
        <g stroke={p.ink} strokeWidth="2.5" strokeLinejoin="round">
          <rect x="86" y="120" width="150" height="24" fill={p.fg} transform={`rotate(${j(4)} 160 132)`} />
          <rect x="98" y="96" width="130" height="24" fill={p.accent} />
          <rect x="92" y="72" width="140" height="24" fill={p.fg} transform={`rotate(${j(6)} 160 84)`} />
          <path d="M150 72c10-24 30-30 40-30" fill="none" stroke={p.fg} strokeWidth="3" strokeDasharray="3 6" />
        </g>
      );
    case "food":
      return (
        <g stroke={p.ink} strokeWidth="2.5" strokeLinejoin="round">
          <path d="M100 100h120a60 60 0 0 1-120 0Z" fill={p.fg} />
          <circle cx="135" cy="92" r="16" fill={p.accent} />
          <circle cx="165" cy="86" r="18" fill={p.bg} />
          <circle cx="192" cy="94" r="14" fill={p.accent} />
          <path d="M240 50v40M252 50v40M246 90v50" fill="none" stroke={p.fg} strokeWidth="4" strokeLinecap="round" />
        </g>
      );
    case "slide":
      return (
        <g stroke={p.ink} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
          <path d="M90 156V60M120 156V60M90 80h30M90 104h30M90 128h30" stroke={p.fg} strokeWidth="5" />
          <path d="M120 60c40 0 60 40 80 70s30 26 50 26" fill="none" stroke={p.accent} strokeWidth="12" />
          <circle cx={260 + j(10)} cy="44" r="18" fill={p.fg} stroke="none" />
        </g>
      );
    case "zigzag":
      return (
        <g strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d={`M20 140l50-40 40 30 50-60 40 40 50-50 50 30`} stroke={p.fg} strokeWidth="8" />
          <path d="M260 60V20l26 10-26 10" stroke={p.accent} strokeWidth="4" fill={p.accent} />
          {Array.from({ length: 5 }, (_, i) => (
            <circle key={i} cx={60 + i * 50 + j(10)} cy={160} r="5" fill={p.accent} stroke="none" />
          ))}
        </g>
      );
    default:
      return (
        <g>
          <path d={`M40 150c30-60 80-20 110-60s70-50 110-20`} stroke={p.fg} strokeWidth="4" strokeDasharray="2 10" strokeLinecap="round" fill="none" />
          <path d={`M262 56l5 10 11 1.6-8 7.8 2 11-10-5.2-10 5.2 2-11-8-7.8 11-1.6z`} fill={p.accent} stroke={p.ink} strokeWidth="2" />
          <circle cx="40" cy="150" r="7" fill={p.fg} />
        </g>
      );
  }
}

function seeded(key: string) {
  let s = hash(key) || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 10_000) / 10_000;
  };
}

export function QuestArt({ quest, className = "", rounded = true }: { quest: Pick<Quest, "key" | "category" | "tags" | "title">; className?: string; rounded?: boolean }) {
  const p = paletteFor(quest);
  const motif = motifFor(quest);
  const r = seeded(quest.key.split("@")[0]);
  return (
    <svg viewBox="0 0 320 180" className={className} role="img" aria-label={`Illustration for ${quest.title}`} preserveAspectRatio="xMidYMid slice">
      <rect width="320" height="180" fill={p.bg} rx={rounded ? 0 : 0} />
      <g opacity="0.08">
        {Array.from({ length: 24 }, (_, i) => (
          <path key={i} d={`M${i * 16 - 60} 0l60 180`} stroke={p.ink} strokeWidth="3" />
        ))}
      </g>
      <Scene motif={motif} p={p} r={r} />
    </svg>
  );
}

/** A finished quest becomes an embroidered patch for the Quest Jacket. */
export function Patch({ quest, size = 104, date }: { quest: Pick<Quest, "key" | "category" | "tags" | "title">; size?: number; date?: string }) {
  const p = paletteFor(quest);
  const motif = motifFor(quest);
  const r = seeded(quest.key.split("@")[0]);
  const id = `arc-${hash(quest.key + (date ?? "")).toString(36)}`;
  const label = quest.title.length > 22 ? `${quest.title.slice(0, 21)}…` : quest.title;
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label={`Patch: ${quest.title}`}>
      <defs>
        <clipPath id={`${id}-clip`}>
          <circle cx="60" cy="60" r="38" />
        </clipPath>
        <path id={id} d="M14 60a46 46 0 0 0 92 0" />
      </defs>
      <circle cx="60" cy="60" r="57" fill={p.bg} stroke={p.ink} strokeWidth="2.5" />
      <circle cx="60" cy="60" r="52" fill="none" stroke={p.fg} strokeWidth="1.6" strokeDasharray="3 2.4" opacity="0.85" />
      <g clipPath={`url(#${id}-clip)`}>
        <g transform="translate(-100 -30) scale(1)">
          <Scene motif={motif} p={p} r={r} />
        </g>
      </g>
      <circle cx="60" cy="60" r="38" fill="none" stroke={p.fg} strokeWidth="2" />
      <text fontSize="9.5" fontFamily="var(--font-albert), sans-serif" fontWeight="700" letterSpacing="0.6" fill={p.fg}>
        <textPath href={`#${id}`} startOffset="50%" textAnchor="middle">
          {label.toUpperCase()}
        </textPath>
      </text>
    </svg>
  );
}
