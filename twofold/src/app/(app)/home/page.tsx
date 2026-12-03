"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CaptureBar, ReviewSheet, useBrain } from "@/components/Brain";
import { Icon } from "@/components/Icon";
import { useHousehold } from "@/components/household";
import { TaskRow } from "@/components/items";
import { Button, Empty, InkMark, Pill } from "@/components/ui";
import { buildBrief, type BriefItem } from "@/lib/briefing";
import { DailyBrief } from "@/components/BriefText";
import { UpkeepRow } from "@/components/upkeep";
import { formatLongDate } from "@/lib/dates";
import { completeReminder } from "@/lib/data/ops";

function BriefLine({ item }: { item: BriefItem }) {
  const { update, today } = useHousehold();
  if (item.task) return <TaskRow task={item.task} showCategory={false} />;
  if (item.upkeep) return <UpkeepRow m={item.upkeep} compact />;
  return (
    <li className="flex items-center gap-3 py-3">
      <span className="flex h-11 w-11 -m-2 shrink-0 items-center justify-center">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: item.reminder?.kind === "birthday" || item.reminder?.kind === "anniversary" ? "var(--color-rose)" : "var(--color-slate)" }} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15.5px] text-ink">{item.title}</p>
        <p className="text-[12.5px] text-ink-3">
          {item.label ? `${item.label} · ` : ""}
          {item.when}
        </p>
      </div>
      <InkMark member={item.who} size={24} />
      {item.reminder ? (
        <Button size="sm" tone="quiet" onClick={() => update("reminders", item.reminder!, completeReminder(item.reminder!, today))} aria-label={`Mark ${item.title} handled`}>
          <Icon name="check" size={16} />
        </Button>
      ) : null}
    </li>
  );
}

export default function HomePage() {
  const { snap, today, hour, me, partner } = useHousehold();
  const brain = useBrain();
  const brief = useMemo(() => buildBrief(snap, today, hour, me.user_id), [snap, today, hour, me.user_id]);
  const [hidden, setHidden] = useState<string | null>(null);
  const suggestion = brief.suggestion && brief.suggestion.id !== hidden ? brief.suggestion : null;
  const names = partner ? `${me.display_name} & ${partner.display_name}` : me.display_name;

  return (
    <div className="mx-auto max-w-5xl">
      {/* The note on the counter: greeting and the briefing. */}
      <section className="settle mb-6">
        <p className="eyebrow mb-2">
          {formatLongDate(today)} · {names}
        </p>
        <h1 className="display text-[34px] font-normal sm:text-[46px]">{brief.greeting}</h1>
        <DailyBrief />
      </section>

      <div className="mb-8">
        <CaptureBar brain={brain} compact />
      </div>

      {suggestion ? (
        <aside className="settle mb-8 flex items-start gap-3 rounded-lg border border-fern/20 bg-fern-wash px-4 py-3.5" aria-label="Suggestion">
          <Icon name="spark" className="mt-0.5 shrink-0 text-fern" size={18} />
          <div className="flex-1">
            <p className="text-[15px] text-ink">{suggestion.text}</p>
            <div className="mt-2 flex gap-2">
              {suggestion.capture ? (
                <Button size="sm" tone="fern" onClick={() => brain.capture(suggestion.capture!)}>
                  Add it
                </Button>
              ) : suggestion.href ? (
                <Link href={suggestion.href} className="inline-flex h-9 items-center rounded-md bg-fern px-3 text-[13px] font-medium text-paper">
                  Take a look
                </Link>
              ) : null}
              <Button size="sm" tone="quiet" onClick={() => setHidden(suggestion.id)}>
                Not now
              </Button>
            </div>
          </div>
        </aside>
      ) : null}

      {/* Two halves of one sheet: today on the left, what needs us on the right. */}
      <div className="sheet grid overflow-hidden lg:grid-cols-[1fr_12px_1fr]">
        <section className="px-4 py-4 sm:px-5" aria-labelledby="today-h">
          <div className="mb-1 flex items-baseline justify-between">
            <h2 id="today-h" className="display text-[22px]">
              Today
            </h2>
            <Link href="/our-time" className="text-[13px] text-slate hover:underline">
              Our Time
            </Link>
          </div>
          {brief.today.length ? (
            <ul className="divide-y divide-crease">
              {brief.today.map((i) => (
                <BriefLine key={i.key} item={i} />
              ))}
            </ul>
          ) : (
            <p className="py-6 text-[15px] text-ink-3">A clear day. Nothing is scheduled.</p>
          )}
        </section>
        <div className="crease lg:hidden" aria-hidden />
        <div className="crease-v hidden lg:block" aria-hidden />
        <section className="px-4 py-4 sm:px-5" aria-labelledby="needs-h">
          <div className="mb-1 flex items-baseline justify-between">
            <h2 id="needs-h" className="display text-[22px]">
              Needs us
            </h2>
            <Link href="/our-home" className="text-[13px] text-walnut hover:underline">
              Our Home
            </Link>
          </div>
          {brief.priorities.length ? (
            <ul className="divide-y divide-crease">
              {brief.priorities.map((i) => (
                <BriefLine key={i.key} item={i} />
              ))}
            </ul>
          ) : (
            <p className="py-6 text-[15px] text-ink-3">Nothing urgent. Nicely done, you two.</p>
          )}
        </section>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <section aria-labelledby="up-h">
          <h2 id="up-h" className="display mb-2 text-[22px]">
            Coming up
          </h2>
          {brief.upcoming.length ? (
            <ol className="relative border-l border-crease-2 pl-5">
              {brief.upcoming.map((i) => (
                <li key={i.key} className="relative pb-4 last:pb-0">
                  <span className="absolute -left-[25px] top-1.5 h-2 w-2 rounded-full border border-paper" style={{ background: i.reminder?.kind === "birthday" || i.reminder?.kind === "anniversary" ? "var(--color-rose)" : i.task || i.upkeep ? "var(--color-walnut)" : "var(--color-slate)" }} />
                  <p className="text-[13px] text-ink-3">{i.when}</p>
                  <p className="text-[15.5px] text-ink">
                    {i.title} {i.label && i.label !== "Reminder" ? <Pill className="ml-1 align-middle">{i.label}</Pill> : null}
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <Empty title="Nothing on the horizon">Birthdays, appointments and deadlines you add will line up here.</Empty>
          )}
        </section>
        <section aria-labelledby="list-h">
          <h2 id="list-h" className="display mb-2 text-[22px]">
            On the list
          </h2>
          <Link href="/our-home?tab=shopping" className="sheet flex items-center justify-between px-4 py-4 hover:border-crease-2">
            <span>
              <span className="display text-[30px] tabular">{brief.openShopping}</span>
              <span className="ml-2 text-ink-2">{brief.openShopping === 1 ? "thing to pick up" : "things to pick up"}</span>
            </span>
            <Icon name="chevron" className="text-ink-3" />
          </Link>
          <Link href="/brain" className="mt-3 flex items-center gap-2 px-1 text-[14px] text-fern hover:underline">
            <Icon name="history" size={16} /> What the Brain has filed
          </Link>
        </section>
      </div>

      <ReviewSheet brain={brain} />
    </div>
  );
}
