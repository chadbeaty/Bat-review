"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { PageTitle } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { useHousehold } from "@/components/household";
import { money, ReminderRow, ReminderSheet, TaskRow } from "@/components/items";
import { UpkeepRow } from "@/components/upkeep";
import { Button, InkMark } from "@/components/ui";
import { WeeklyBrief } from "@/components/BriefText";
import { addDays, formatDay, formatLongDate, formatTime, weekStart } from "@/lib/dates";
import { planWeek } from "@/lib/weekly";

/*
  Plan the week: a ten-minute Sunday review for two. What's on, what clashes, what nobody owns, what's due, and the
  evenings that are free for both of you.
*/

function Section({ title, children, count }: { title: string; children: React.ReactNode; count?: number }) {
  return (
    <section className="mb-8">
      <h2 className="display mb-2 text-[20px]">
        {title} {count ? <span className="text-[15px] text-ink-4 tabular">{count}</span> : null}
      </h2>
      {children}
    </section>
  );
}

export default function PlanWeekPage() {
  const { snap, today, me, partner, update } = useHousehold();
  const [offset, setOffset] = useState(0);
  // Planning on a weekend looks at the coming week.
  const base = weekStart(today);
  const thisWeekLeft = addDays(base, 6) >= today && new Date(`${today}T12:00:00Z`).getUTCDay() % 6 !== 0;
  const from = addDays(thisWeekLeft ? today : addDays(base, 7), offset * 7);
  const plan = useMemo(() => planWeek(snap, from), [snap, from]);
  const [dateNight, setDateNight] = useState<string | null>(null);

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/our-time" className="mb-3 inline-flex items-center gap-1 text-[14px] text-ink-3 hover:text-ink">
        <Icon name="back" size={16} /> Our Time
      </Link>
      <PageTitle eyebrow="Plan the week" title={`${formatLongDate(plan.from).split(", ")[1]} to ${formatLongDate(plan.to).split(", ")[1]}`} tone="var(--color-slate)">
        Sit down together for ten minutes. Sort out who&apos;s doing what, catch the clashes, and find a night for the two of you.
      </PageTitle>
      <div className="mb-6 flex gap-2">
        <Button size="sm" tone={offset === 0 ? "ink" : "line"} onClick={() => setOffset(0)}>This week</Button>
        <Button size="sm" tone={offset === 1 ? "ink" : "line"} onClick={() => setOffset(1)}>The week after</Button>
      </div>

      <WeeklyBrief from={plan.from} />

      <Section title="The week at a glance">
        <ol className="sheet divide-y divide-crease px-4">
          {plan.days.map((d) => (
            <li key={d.date} className="grid grid-cols-[92px_1fr] gap-3 py-2.5 text-[14px]">
              <span className={`${d.date === today ? "font-medium text-slate" : "text-ink-2"}`}>{formatDay(d.date, today)}</span>
              <span className="text-ink-2">
                {d.items.length ? d.items.map((i) => `${i.start ? `${formatTime(i.start)} ` : ""}${i.title}`).join(" · ") : <span className="text-ink-4">Nothing planned</span>}
              </span>
            </li>
          ))}
        </ol>
      </Section>

      {plan.conflicts.length ? (
        <Section title="Clashes to sort out" count={plan.conflicts.length}>
          <ul className="space-y-2" data-testid="plan-conflicts">
            {plan.conflicts.map((c) => (
              <li key={`${c.a.key}${c.b.key}`} className="rounded-md border border-ochre/50 bg-ochre-wash px-4 py-3 text-[14px]">
                <p className="font-medium">{formatDay(c.date, today)}</p>
                <p className="text-ink-2">
                  {c.a.title} ({formatTime(c.a.start)}{c.a.end ? `–${formatTime(c.a.end)}` : ""}) overlaps {c.b.title} ({formatTime(c.b.start)}{c.b.end ? `–${formatTime(c.b.end)}` : ""}). Who&apos;s covering which?
                </p>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Section title="Nobody's on these yet" count={plan.unassigned.length}>
        {plan.unassigned.length ? (
          <ul className="sheet divide-y divide-crease px-4">
            {plan.unassigned.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-2 py-1">
                <div className="min-w-0 flex-1">
                  <ul>
                    <TaskRow task={t} />
                  </ul>
                </div>
                <div className="flex gap-1.5 pb-2 sm:pb-0">
                  {[me, partner].filter(Boolean).map((m) => (
                    <Button key={m!.user_id} size="sm" tone="line" onClick={() => update("tasks", t, { assignee_id: m!.user_id })} aria-label={`Give ${t.title} to ${m!.display_name}`}>
                      <InkMark member={m} size={16} /> {m!.user_id === me.user_id ? "Me" : m!.display_name}
                    </Button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[14px] text-ink-3">Everything due this week has an owner.</p>
        )}
      </Section>

      {plan.overdue.length ? (
        <Section title="Carried over" count={plan.overdue.length}>
          <ul className="sheet divide-y divide-crease px-4">
            {plan.overdue.map((t) => <TaskRow key={t.id} task={t} />)}
          </ul>
        </Section>
      ) : null}

      {plan.money.length ? (
        <Section title="Bills and deadlines" count={plan.money.length}>
          <ul className="sheet divide-y divide-crease px-4">
            {plan.money.map(({ r, on }) => <ReminderRow key={`${r.id}${on}`} reminder={r} on={on} />)}
          </ul>
          {plan.money.some((m) => m.r.amount) ? <p className="mt-2 text-[13px] text-ink-3">About {money(plan.money.reduce((n, m) => n + (m.r.amount ?? 0), 0))} in total, from the amounts you&apos;ve entered.</p> : null}
        </Section>
      ) : null}

      {plan.upkeep.length ? (
        <Section title="House upkeep" count={plan.upkeep.length}>
          <ul className="sheet divide-y divide-crease px-4">
            {plan.upkeep.map((m) => <UpkeepRow key={m.id} m={m} compact />)}
          </ul>
        </Section>
      ) : null}

      <Section title="Free evenings for the two of you">
        {plan.freeEvenings.length ? (
          <div className="flex flex-wrap gap-2" data-testid="free-evenings">
            {plan.freeEvenings.map((d) => (
              <Button key={d} tone="line" size="sm" onClick={() => setDateNight(d)} aria-label={`Plan a date night on ${formatLongDate(d)}`}>
                {formatDay(d, today)}
              </Button>
            ))}
          </div>
        ) : (
          <p className="text-[14px] text-ink-3">Every evening has something on. Maybe trade one?</p>
        )}
        <p className="mt-2 text-[13px] text-ink-3">Tap an evening to put a date night on it.</p>
      </Section>

      <Section title="Shopping">
        <p className="text-[14px] text-ink-2">
          {plan.shopping ? `${plan.shopping} thing${plan.shopping === 1 ? "" : "s"} on the lists. ` : "The lists are clear. "}
          <Link href="/our-home?tab=shopping" className="text-walnut underline decoration-crease underline-offset-4">Open shopping</Link>
        </p>
      </Section>

      <Section title="Who's carrying what">
        <ul className="grid gap-2 sm:grid-cols-2">
          {plan.load.map((l) => (
            <li key={l.name} className="sheet px-4 py-3 text-[14px]">
              <p className="font-medium">{l.name}</p>
              <p className="text-ink-3">
                {l.tasks} task{l.tasks === 1 ? "" : "s"} · {l.events} event{l.events === 1 ? "" : "s"} this week
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[13px] text-ink-3">Counts, not a score. One job can be much bigger than another.</p>
      </Section>

      {dateNight ? <ReminderSheet onClose={() => setDateNight(null)} initial={{ title: "Date night", kind: "event", remind_on: dateNight, remind_time: "19:00", end_time: "22:00" }} /> : null}
    </div>
  );
}
