import { ImageResponse } from "next/og";
import { getSharedQuest } from "@/lib/sharedQuest";
import { paletteFor } from "@/components/QuestArt";
import { agesLabel, costLabel, durationLabel } from "@/lib/quests/format";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "A Sidequest family adventure";

async function displayFont(): Promise<ArrayBuffer | null> {
  try {
    const css = await (await fetch("https://fonts.googleapis.com/css2?family=Caprasimo", { next: { revalidate: 604800 } })).text();
    const url = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/)?.[1];
    return url ? await (await fetch(url, { next: { revalidate: 604800 } })).arrayBuffer() : null;
  } catch {
    return null;
  }
}

/** The share card: the quest's color, its title in the display face, the facts, and the Sidequest patch. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const q = await getSharedQuest(slug);
  const font = await displayFont();
  const p = q ? paletteFor(q) : { bg: "#ff5a2c", fg: "#fffaf2", accent: "#ffb627", ink: "#14342b" };
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: p.bg, color: p.fg, padding: 64, border: "14px solid #14342b" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 34, fontFamily: font ? "Caprasimo" : "serif" }}>
          <div style={{ width: 64, height: 64, borderRadius: 64, background: "#ff5a2c", border: "4px solid #14342b", display: "flex", alignItems: "center", justifyContent: "center", color: "#ffb627", fontSize: 40 }}>★</div>
          sidequest
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: q && q.title.length > 26 ? 84 : 104, lineHeight: 1, fontFamily: font ? "Caprasimo" : "serif" }}>{q?.title ?? "I'm bored. Fix it."}</div>
          <div style={{ fontSize: 34, marginTop: 22, opacity: 0.92, maxWidth: 980 }}>{q?.tagline ?? "Three family adventures in five seconds."}</div>
        </div>
        <div style={{ display: "flex", gap: 16, fontSize: 28 }}>
          {(q ? [durationLabel(q), costLabel(q), agesLabel(q)] : []).map((t) => (
            <div key={t} style={{ display: "flex", padding: "10px 22px", borderRadius: 40, background: "#fffaf2", color: "#14342b", border: "3px solid #14342b" }}>
              {t}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size, fonts: font ? [{ name: "Caprasimo", data: font, weight: 400, style: "normal" }] : undefined },
  );
}
