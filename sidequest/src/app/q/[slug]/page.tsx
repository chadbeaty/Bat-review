import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { QuestArt } from "@/components/QuestArt";
import { Mark } from "@/components/Logo";
import { CATEGORIES } from "@/lib/quests/types";
import { agesLabel, costLabel, durationLabel } from "@/lib/quests/format";
import { getSharedQuest } from "@/lib/sharedQuest";
import { LIBRARY } from "@/lib/quests/library";

/*
  Public quest page: what a friend sees when a parent shares a quest. Works without the app, reads well on a phone,
  and invites the visitor to get three ideas of their own. No names, no location, nothing private.
*/

export const revalidate = 3600;

export function generateStaticParams() {
  return LIBRARY.map((q) => ({ slug: q.key.slice(4) }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const q = await getSharedQuest(slug);
  if (!q) return { title: "Quest not found" };
  return {
    title: q.title,
    description: q.tagline,
    openGraph: { title: `${q.title} · a Sidequest`, description: q.tagline, type: "article" },
    twitter: { card: "summary_large_image", title: q.title, description: q.tagline },
  };
}

export default async function SharedQuest({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const q = await getSharedQuest(slug);
  if (!q) notFound();
  return (
    <main className="mx-auto min-h-dvh max-w-[620px] pb-16">
      <header className="flex items-center justify-between px-5 pt-5">
        <Link href="/" className="inline-flex items-center gap-2">
          <Mark size={30} />
          <span className="font-display text-[22px]">sidequest</span>
        </Link>
        <Link href="/" className="rounded-full bg-pine px-4 py-2 text-[14px] font-bold text-cream">
          Try it free
        </Link>
      </header>
      <div className="mx-4 mt-5 overflow-hidden rounded-[30px] border-[1.5px] border-pine bg-cream">
        <QuestArt quest={q} className="block h-56 w-full" />
        <div className="p-5">
          <p className="text-[13px] font-bold text-persimmon-deep">{CATEGORIES[q.category].label}</p>
          <h1 className="font-display mt-1 text-[40px] leading-[1.02]">{q.title}</h1>
          <p className="mt-3 text-[17px] leading-snug text-pine-2">{q.tagline}</p>
          <p className="mt-4 text-[14px] font-semibold text-pine-2">
            {durationLabel(q)} · {costLabel(q)} · {agesLabel(q)}
          </p>
          {q.source === "ai" ? <p className="mt-3 text-[13px] text-pine-3">An AI-written idea from a family using Sidequest. Read it through first.</p> : null}

          {q.supplies.length ? (
            <>
              <h2 className="font-display mt-7 text-[24px]">You&rsquo;ll need</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-[16px]">
                {q.supplies.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </>
          ) : null}
          <h2 className="font-display mt-7 text-[24px]">How it goes</h2>
          <ol className="mt-3 space-y-3">
            {q.steps.map((s, i) => (
              <li key={i} className="flex gap-3">
                <span className="font-display grid h-8 w-8 shrink-0 place-items-center rounded-full bg-marigold text-[15px]">{i + 1}</span>
                <span className="pt-0.5 text-[16px] leading-snug">
                  {s.text}
                  {s.tip ? <span className="mt-1 block text-[14px] text-pine-3">{s.tip}</span> : null}
                </span>
              </li>
            ))}
          </ol>
          {q.safety.length ? <p className="mt-6 rounded-[18px] bg-pine p-4 text-[14px] leading-snug text-cream">{q.safety.join(" ")}</p> : null}
        </div>
      </div>
      <section className="mx-4 mt-8 rounded-[30px] border-[1.5px] border-pine bg-persimmon p-6 text-cream">
        <p className="font-display text-[32px] leading-[1.02]">Kids bored right now?</p>
        <p className="mt-2 text-[16px] text-cream/90">Sidequest deals three ideas that fit your kids&rsquo; ages, your time and today&rsquo;s weather. One tap.</p>
        <Link href="/" className="mt-5 inline-block rounded-full bg-cream px-6 py-3.5 text-[16px] font-bold text-pine">
          I&rsquo;m bored. Fix it.
        </Link>
      </section>
    </main>
  );
}
