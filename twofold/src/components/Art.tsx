import type { ArtKind } from "@/lib/ideas";

/*
  Small illustrated scenes for ideas and plans, drawn here so every card matches: flat shapes, the app's own palette,
  a soft sky and one warm object. (Real photos would need a licensed source; these keep the cards warm without one.)
*/

const BG: Record<ArtKind, string> = {
  dinner: "#efe1d3",
  outdoors: "#e3ebdf",
  coffee: "#efe6d8",
  movie: "#e6e3ea",
  music: "#f1e2df",
  cook: "#f3e9d6",
  home: "#ebe6dc",
  night: "#3b4a52",
  family: "#e4ebe3",
};

const FERN = "#3d5f4c";
const SAGE = "#7d9a87";
const CLAY = "#8a6750";
const ROSE = "#b07a76";
const OCHRE = "#c79a4a";
const INK = "#3a3b36";
const PAPER = "#fffdf9";

function Scene({ kind }: { kind: ArtKind }) {
  switch (kind) {
    case "dinner":
      return (
        <>
          <circle cx="250" cy="52" r="26" fill="#f6d9a8" opacity=".8" />
          <rect x="40" y="132" width="240" height="14" rx="7" fill={CLAY} />
          <rect x="70" y="146" width="10" height="40" fill={CLAY} />
          <rect x="240" y="146" width="10" height="40" fill={CLAY} />
          <ellipse cx="120" cy="128" rx="30" ry="6" fill={PAPER} />
          <ellipse cx="200" cy="128" rx="30" ry="6" fill={PAPER} />
          <rect x="155" y="92" width="10" height="36" rx="3" fill={PAPER} />
          <path d="M160 78c5 6 5 10 0 14-5-4-5-8 0-14z" fill={OCHRE} />
          <path d="M98 96h18l-3 16a6 6 0 0 1-12 0z" fill={ROSE} opacity=".85" />
          <rect x="106" y="112" width="2.5" height="14" fill={INK} />
          <path d="M210 96h18l-3 16a6 6 0 0 1-12 0z" fill={ROSE} opacity=".85" />
          <rect x="218" y="112" width="2.5" height="14" fill={INK} />
        </>
      );
    case "outdoors":
      return (
        <>
          <circle cx="232" cy="62" r="28" fill="#f6d9a8" />
          <path d="M0 150c60-40 120-46 170-22s100 18 150-6v78H0z" fill={SAGE} />
          <path d="M0 172c70-24 150-28 210-8s80 10 110 0v36H0z" fill={FERN} />
          <path d="M92 158l28-14 28 14-28 10z" fill={ROSE} />
          <path d="M92 158l28 10 28-10" fill="none" stroke={PAPER} strokeWidth="2" opacity=".6" />
          <circle cx="60" cy="118" r="14" fill={FERN} />
          <rect x="58" y="128" width="4" height="22" fill={CLAY} />
        </>
      );
    case "coffee":
      return (
        <>
          <circle cx="70" cy="56" r="22" fill="#f6d9a8" opacity=".8" />
          <rect x="30" y="150" width="260" height="10" rx="5" fill={CLAY} opacity=".5" />
          <path d="M110 100h56v34a20 20 0 0 1-20 20h-16a20 20 0 0 1-20-20z" fill={PAPER} />
          <path d="M166 110h8a10 10 0 0 1 0 20h-8" fill="none" stroke={PAPER} strokeWidth="6" />
          <path d="M184 112h50v28a16 16 0 0 1-16 16h-18a16 16 0 0 1-16-16z" fill={FERN} />
          <path d="M126 92c-4-8 4-12 0-20M142 92c-4-8 4-12 0-20" stroke={CLAY} strokeWidth="3" strokeLinecap="round" fill="none" opacity=".6" />
          <ellipse cx="138" cy="104" rx="22" ry="4" fill={CLAY} />
        </>
      );
    case "movie":
      return (
        <>
          <rect x="56" y="34" width="208" height="112" rx="10" fill={INK} />
          <rect x="66" y="44" width="188" height="92" rx="6" fill="#8fa3b0" />
          <circle cx="210" cy="74" r="14" fill="#f6d9a8" />
          <path d="M66 136l52-44 40 30 34-22 62 36z" fill={SAGE} />
          <path d="M120 186v-20a14 14 0 0 1 14-14h52a14 14 0 0 1 14 14v20" fill={CLAY} />
          <path d="M96 150h24l-4 36h-16z" fill={ROSE} />
          <circle cx="102" cy="146" r="5" fill={PAPER} />
          <circle cx="112" cy="143" r="5" fill={PAPER} />
        </>
      );
    case "music":
      return (
        <>
          <circle cx="240" cy="60" r="24" fill="#f6d9a8" opacity=".75" />
          <path d="M120 60v74" stroke={INK} strokeWidth="5" strokeLinecap="round" />
          <path d="M120 60c22 2 34 12 40 26" stroke={INK} strokeWidth="5" fill="none" strokeLinecap="round" />
          <ellipse cx="108" cy="136" rx="16" ry="12" fill={ROSE} />
          <path d="M190 80v60" stroke={FERN} strokeWidth="5" strokeLinecap="round" />
          <ellipse cx="178" cy="142" rx="14" ry="10" fill={FERN} />
          <rect x="30" y="170" width="260" height="12" rx="6" fill={CLAY} opacity=".45" />
        </>
      );
    case "cook":
      return (
        <>
          <circle cx="250" cy="50" r="20" fill="#f6d9a8" opacity=".7" />
          <rect x="40" y="150" width="240" height="12" rx="6" fill={CLAY} opacity=".5" />
          <path d="M100 112h120v12a26 26 0 0 1-26 26h-68a26 26 0 0 1-26-26z" fill={FERN} />
          <rect x="220" y="114" width="44" height="7" rx="3.5" fill={INK} />
          <ellipse cx="160" cy="112" rx="60" ry="8" fill={SAGE} />
          <circle cx="140" cy="104" r="8" fill={OCHRE} />
          <circle cx="166" cy="102" r="7" fill={ROSE} />
          <circle cx="184" cy="106" r="6" fill={OCHRE} opacity=".8" />
          <path d="M142 86c-4-8 4-12 0-20M168 84c-4-8 4-12 0-20" stroke={CLAY} strokeWidth="3" strokeLinecap="round" fill="none" opacity=".5" />
        </>
      );
    case "night":
      return (
        <>
          <circle cx="236" cy="58" r="20" fill="#f3e6c4" />
          <circle cx="246" cy="52" r="18" fill={BG.night} />
          {[
            [60, 40],
            [110, 70],
            [160, 36],
            [200, 90],
            [80, 96],
            [280, 110],
          ].map(([x, y]) => (
            <circle key={`${x}${y}`} cx={x} cy={y} r="2.2" fill="#f3e6c4" />
          ))}
          <path d="M0 160c80-26 180-30 320-8v48H0z" fill="#2c383e" />
          <path d="M110 168h100l-10 12h-80z" fill={ROSE} />
        </>
      );
    case "family":
      return (
        <>
          <circle cx="250" cy="56" r="24" fill="#f6d9a8" />
          <path d="M0 160c80-30 200-30 320-6v46H0z" fill={SAGE} />
          <circle cx="110" cy="104" r="11" fill={CLAY} />
          <path d="M96 160v-30a14 14 0 0 1 28 0v30z" fill={FERN} />
          <circle cx="150" cy="118" r="8" fill={CLAY} />
          <path d="M140 160v-20a10 10 0 0 1 20 0v20z" fill={OCHRE} />
          <circle cx="190" cy="104" r="11" fill={CLAY} />
          <path d="M176 160v-30a14 14 0 0 1 28 0v30z" fill={ROSE} />
        </>
      );
    default:
      return (
        <>
          <rect x="196" y="40" width="64" height="56" rx="6" fill={PAPER} />
          <path d="M228 40v56M196 68h64" stroke={BG.home} strokeWidth="4" />
          <path d="M70 120a20 20 0 0 1 20-20h140a20 20 0 0 1 20 20v30H70z" fill={FERN} />
          <rect x="60" y="130" width="200" height="30" rx="12" fill={SAGE} />
          <rect x="72" y="160" width="8" height="18" fill={CLAY} />
          <rect x="240" y="160" width="8" height="18" fill={CLAY} />
          <rect x="96" y="112" width="40" height="22" rx="8" fill={ROSE} />
          <path d="M60 40v60M48 100h24" stroke={OCHRE} strokeWidth="5" strokeLinecap="round" />
          <path d="M44 40h32l-6 18H50z" fill={OCHRE} opacity=".7" />
        </>
      );
  }
}

export function Art({ kind, className = "" }: { kind: ArtKind; className?: string }) {
  return (
    <svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden>
      <rect width="320" height="200" fill={BG[kind]} />
      <Scene kind={kind} />
    </svg>
  );
}
