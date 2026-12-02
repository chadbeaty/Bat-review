"use client";
import { useMemo, useState } from "react";
import { PageTitle } from "@/components/AppShell";
import { useHousehold } from "@/components/household";
import { ReminderRow, ReminderSheet, TaskRow } from "@/components/items";
import { Button, Empty } from "@/components/ui";
import { addDays, formatDay, formatLongDate, upcomingOccurrence } from "@/lib/dates";
import type { Reminder, Task } from "@/lib/data/types";

/*
  Our Time: one agenda for both of you. Reminders, appointments, events and dated tasks, day by day.
  Recurring items show at their next date.
*/

type Row = { date: string; reminder?: Reminder; task?: Task };

export default function OurTimePage() {
  const { snap, today } = useHousehold();
  const [adding, setAdding] = useState(false);
  const [range, setRange] = useState(30);

  const days = useMemo(() => {
    const end = addDays(today, range);
    const rows: Row[] = [
      ...snap.reminders.filter((r) => !r.done).map((r) => ({ date: upcomingOccurrence(r.remind_on, r.recurrence, today), reminder: r })),
      ...snap.tasks.filter((t) => t.status === "open" && t.due_date).map((t) => ({ date: t.due_date! < today ? today : t.due_date!, task: t })),
    ].filter((r) => r.date <= end);
    const map = new Map<string, Row[]>();
    for (const r of rows.sort((a, b) => a.date.localeCompare(b.date) || (a.reminder?.remind_time ?? a.task?.due_time ?? "99").localeCompare(b.reminder?.remind_time ?? b.task?.due_time ?? "99"))) {
      map.set(r.date, [...(map.get(r.date) ?? []), r]);
    }
    return [...map];
  }, [snap.reminders, snap.tasks, today, range]);

  const later = snap.reminders.filter((r) => !r.done && upcomingOccurrence(r.remind_on, r.recurrence, today) > addDays(today, range)).length;

  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle eyebrow="Our Time" title="Our next few weeks" tone="var(--color-slate)">
        Appointments, practices, birthdays and deadlines for both of you, in one line.
      </PageTitle>
      <div className="mb-6 flex items-center justify-between gap-3">
        <Button tone="ink" icon="plus" onClick={() => setAdding(true)}>
          Add a reminder
        </Button>
        <p className="text-[13px] text-ink-3">Next {range} days</p>
      </div>
      {days.length ? (
        <ol className="space-y-6">
          {days.map(([date, rows]) => (
            <li key={date} className="grid gap-x-5 sm:grid-cols-[120px_1fr]">
              <div className="mb-1 sm:pt-3">
                <p className={`display text-[19px] ${date === today ? "text-slate" : ""}`}>{formatDay(date, today)}</p>
                <p className="text-[12px] text-ink-3">{formatLongDate(date)}</p>
              </div>
              <ul className="sheet divide-y divide-crease px-4">
                {rows.map((r) => (r.reminder ? <ReminderRow key={`r${r.reminder.id}`} reminder={r.reminder} /> : <TaskRow key={`t${r.task!.id}`} task={r.task!} />))}
              </ul>
            </li>
          ))}
        </ol>
      ) : (
        <Empty title="A quiet stretch" action={<Button tone="line" onClick={() => setAdding(true)}>Add a reminder</Button>}>
          Nothing dated in the next {range} days. Tell the Brain “soccer practice every Tuesday at 5:30” and it lands here.
        </Empty>
      )}
      {later ? (
        <div className="mt-6 text-center">
          <Button tone="quiet" onClick={() => setRange(range + 60)}>
            Show further ahead ({later} more)
          </Button>
        </div>
      ) : null}
      {adding ? <ReminderSheet onClose={() => setAdding(false)} /> : null}
    </div>
  );
}
