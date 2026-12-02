"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell, PageHeader } from "@/components/AppShell";
import { QuestCard } from "@/components/QuestCard";
import { LIBRARY_BY_KEY } from "@/lib/quests/library";
import { baseKey } from "@/lib/history";
import { startMission, useHydrated, useStore } from "@/lib/store/store";
import type { Quest } from "@/lib/quests/types";

export default function Saved() {
  const hydrated = useHydrated();
  const saved = useStore((s) => s.saved) ?? {};
  const quests = useStore((s) => s.quests) ?? {};
  const router = useRouter();
  const list = Object.entries(saved)
    .sort((a, b) => b[1].at.localeCompare(a[1].at))
    .map(([k]) => quests[k] ?? LIBRARY_BY_KEY.get(baseKey(k)))
    .filter(Boolean) as Quest[];

  return (
    <AppShell>
      <PageHeader title="Saved for later" kicker={list.length ? `${list.length} quest${list.length > 1 ? "s" : ""} in your back pocket` : undefined} />
      <div className="mt-4 flex flex-col gap-5 px-4">
        {hydrated && !list.length ? (
          <div className="rounded-[26px] border-[1.5px] border-dashed border-pine/35 px-6 py-10 text-center">
            <p className="font-display text-[26px] leading-tight">Nothing saved yet.</p>
            <p className="mt-2 text-[15px] text-pine-2">Tap the bookmark on any quest to keep it for a rainy Saturday.</p>
            <Link href="/" className="mt-5 inline-block rounded-full bg-pine px-5 py-3 font-bold text-cream">
              Deal some quests
            </Link>
          </div>
        ) : null}
        {list.map((q, i) => (
          <QuestCard
            key={q.key}
            quest={q}
            index={i}
            onStart={(x) => {
              startMission(x);
              router.push(`/mission/${encodeURIComponent(x.key)}`);
            }}
          />
        ))}
      </div>
    </AppShell>
  );
}
