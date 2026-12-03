"use client";
import { useState } from "react";
import { addDays, upcomingOccurrence } from "@/lib/dates";
import type { Reminder } from "@/lib/data/types";
import { useHousehold } from "./household";
import { money, ReminderRow, ReminderSheet } from "./items";
import { Button, Empty } from "./ui";

/*
  Bills and deadlines: bills, renewals (insurance, registration, subscriptions) and other dated money matters,
  tracked by hand. Marking one paid moves a repeating bill to its next date. TwoFold never moves money.
*/

export const MONEY_KINDS: Reminder["kind"][] = ["bill", "deadline", "renewal"];

export function Bills() {
  const { snap, today } = useHousehold();
  const [adding, setAdding] = useState(false);
  const bills = snap.reminders
    .filter((r) => MONEY_KINDS.includes(r.kind) && !r.done)
    .map((r) => ({ r, on: upcomingOccurrence(r.remind_on, r.recurrence, today) }))
    .sort((a, b) => a.on.localeCompare(b.on));
  const month = addDays(today, 30);
  // A bill that wasn't marked paid stays on its date (it doesn't quietly roll on), so it shows as past due.
  const late = bills.filter((b) => b.r.remind_on < today && !b.r.recurrence);
  const lateRecurring = bills.filter((b) => b.r.recurrence && b.r.remind_on < today);
  const pastDue = [...late, ...lateRecurring.map((b) => ({ ...b, on: b.r.remind_on }))];
  const soon = bills.filter((b) => b.r.remind_on >= today && b.on <= month);
  const later = bills.filter((b) => b.r.remind_on >= today && b.on > month);
  const soonTotal = [...pastDue, ...soon].reduce((n, b) => n + (b.r.amount ?? 0), 0);
  const groups = [
    { label: "Past due", items: pastDue },
    { label: "Next 30 days", items: soon },
    { label: "Later", items: later },
  ].filter((g) => g.items.length);

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_280px]">
      <div>
        <div className="mb-5">
          <Button tone="ink" icon="plus" onClick={() => setAdding(true)}>Add a bill or deadline</Button>
        </div>
        {groups.length ? (
          groups.map((g) => (
            <section key={g.label} className="mb-6">
              <h2 className={`mb-1 text-[13px] ${g.label === "Past due" ? "text-ochre" : "text-ink-3"}`}>{g.label}</h2>
              <ul className="sheet divide-y divide-crease px-4">
                {g.items.map(({ r, on }) => <ReminderRow key={r.id} reminder={r} on={on} />)}
              </ul>
            </section>
          ))
        ) : (
          <Empty title="No bills tracked">Add the water bill, the car registration, insurance renewals. Or tell the Brain “the water bill is due on the 15th, $84”.</Empty>
        )}
      </div>
      <aside className="text-[14px] text-ink-2">
        {soonTotal > 0 ? (
          <div className="mb-5">
            <p className="text-[13px] text-ink-3">Due in the next 30 days</p>
            <p className="display text-[30px] tabular" data-testid="bills-total">{money(soonTotal)}</p>
            <p className="text-[12.5px] text-ink-3">From the amounts you&apos;ve entered.</p>
          </div>
        ) : null}
        <p>Tick a bill when it&apos;s paid and a monthly one moves to next month. You&apos;ll get a heads-up three days before and on the day.</p>
        <p className="mt-3 text-ink-3">TwoFold only keeps track. It never pays, transfers or connects to a bank.</p>
      </aside>
      {adding ? <ReminderSheet onClose={() => setAdding(false)} initial={{ kind: "bill", recurrence: { freq: "monthly", interval: 1 } }} /> : null}
    </div>
  );
}
