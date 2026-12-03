"use client";
import Link from "next/link";
import { useState } from "react";
import { PageTitle } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { useHousehold } from "@/components/household";
import { ReminderRow, ReminderSheet, TaskRow, TaskSheet } from "@/components/items";
import { Button } from "@/components/ui";
import { calendarBetween } from "@/lib/calendar";
import { addDays, formatDay } from "@/lib/dates";
import { ageOn, isKidsTask, kidFor, kidsCalendar, kidsOf } from "@/lib/kids";

/*
  Kids: everything about the children in one place. This week's activities day by day, their to-dos with a tap to
  check off, the month ahead (birthdays, appointments, school), and one tap to add more, already set to the child.
*/

const WEEK = 7;
const AHEAD = 35;

export default function KidsPage() {
  const { snap, today, insert } = useHousehold();
  const kids = kidsOf(snap.people);
  const [who, setWho] = useState<string>(""); // "" = all the kids
  const [adding, setAdding] = useState<"activity" | "todo" | null>(null);
  const [kid, setKid] = useState({ name: "", birthdate: "" });

  const forWho = <T extends { title: string; related_person?: string | null; person?: string | null }>(x: T) => !who || kidFor(x, kids) === who || (kids.length > 1 && kidFor(x, kids) == null);

  const weekItems = kidsCalendar(calendarBetween(snap, today, addDays(today, WEEK - 1), { tasks: false, upkeep: false }), snap.reminders, kids);
  const week = Array.from({ length: WEEK }, (_, i) => addDays(today, i)).map((date) => ({ date, items: weekItems.filter((x) => x.date === date) }));
  // Further out: one-offs and birthdays (weekly practices already show in This week).
  const later = kidsCalendar(calendarBetween(snap, addDays(today, WEEK), addDays(today, AHEAD), { tasks: false, upkeep: false }), snap.reminders, kids).filter((i) => !i.recurring || i.kind === "birthday");
  const todos = snap.tasks.filter((t) => !t.deleted_at && t.status === "open" && isKidsTask(t, kids)).sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));

  const reminderById = new Map(snap.reminders.map((r) => [r.id, r]));
  const preset = who || (kids.length === 1 ? kids[0].name : null);

  if (!kids.length) {
    return (
      <div>
        <PageTitle title="Kids">Their activities and to-dos, all in one place.</PageTitle>
        <section className="card px-4 py-4 sm:px-5" data-testid="kids-empty">
          <h2 className="text-[19px] font-bold text-ink">Add your kids</h2>
          <p className="mt-1 mb-3 text-[15px] text-ink-3">Then their practices, school days and to-dos gather here.</p>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!kid.name.trim()) return;
              insert("household_people", { name: kid.name.trim(), kind: "child", birthdate: kid.birthdate || null });
              setKid({ name: "", birthdate: "" });
            }}
          >
            <input className="field min-w-0 flex-1" placeholder="First name" aria-label="Child's name" maxLength={40} value={kid.name} onChange={(e) => setKid({ ...kid, name: e.target.value })} />
            <input className="field w-auto" type="date" aria-label="Birthday (optional)" value={kid.birthdate} onChange={(e) => setKid({ ...kid, birthdate: e.target.value })} />
            <Button tone="fern" type="submit" disabled={!kid.name.trim()}>
              Add
            </Button>
          </form>
        </section>
      </div>
    );
  }

  const shownWeek = week.map((d) => ({ ...d, items: d.items.filter(forWho) }));
  const busyDays = shownWeek.filter((d) => d.items.length);
  const shownTodos = todos.filter(forWho);
  const shownLater = later.filter(forWho);

  return (
    <div>
      <PageTitle title="Kids">
        {kids.map((k, i) => {
          const age = ageOn(k.birthdate, today);
          return (
            <span key={k.id}>
              {i ? " · " : ""}
              {k.name}
              {age != null ? `, ${age}` : ""}
            </span>
          );
        })}
      </PageTitle>

      {kids.length > 1 ? (
        <div className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4" role="group" aria-label="Which kid">
          {[{ id: "", name: "Everyone" }, ...kids].map((k) => {
            const on = who === (k.id ? k.name : "");
            return (
              <button
                key={k.id || "all"}
                type="button"
                aria-pressed={on}
                onClick={() => setWho(k.id ? k.name : "")}
                className={`press h-11 shrink-0 rounded-full border px-4 text-[15px] font-medium ${on ? "border-coral bg-coral text-paper" : "border-crease-2 bg-paper text-ink-2"}`}
              >
                {k.name}
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="mb-7 grid grid-cols-2 gap-3">
        <button onClick={() => setAdding("activity")} className="card press flex items-center gap-3 px-4 py-3.5 text-left">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-coral-wash text-coral">
            <Icon name="calendar" size={20} />
          </span>
          <span className="text-[15.5px] font-semibold leading-tight text-ink">Add an activity</span>
        </button>
        <button onClick={() => setAdding("todo")} className="card press flex items-center gap-3 px-4 py-3.5 text-left">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-butter-wash text-butter">
            <Icon name="check" size={20} />
          </span>
          <span className="text-[15.5px] font-semibold leading-tight text-ink">Add a to-do</span>
        </button>
      </div>

      <section className="card folded mb-7 px-4 pt-4 pb-2 sm:px-5" aria-labelledby="kids-week" data-testid="kids-week">
        <div className="mb-1 flex items-baseline justify-between">
          <h2 id="kids-week" className="text-[19px] font-bold text-ink">
            This week
          </h2>
          <Link href="/our-time?view=week" className="text-[14px] font-semibold text-fern">
            Calendar
          </Link>
        </div>
        {busyDays.length ? (
          <div className="divide-y divide-crease">
            {busyDays.map((d) => (
              <div key={d.date} className="py-2" data-testid="kids-day">
                <p className="pt-1 text-[13.5px] font-semibold text-ink-3">{formatDay(d.date, today)}</p>
                <ul className="divide-y divide-crease">
                  {d.items.map((i) => {
                    const r = reminderById.get(i.id);
                    return r ? <ReminderRow key={i.key} reminder={r} on={i.date} /> : null;
                  })}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <p className="py-4 text-[15px] text-ink-3">Nothing on the calendar for the kids this week.</p>
        )}
      </section>

      <section className="card mb-7 px-4 pt-4 pb-2 sm:px-5" aria-labelledby="kids-todos" data-testid="kids-todos">
        <h2 id="kids-todos" className="mb-1 text-[19px] font-bold text-ink">
          To-dos for the kids
        </h2>
        {shownTodos.length ? (
          <ul className="divide-y divide-crease">
            {shownTodos.map((t) => (
              <TaskRow key={t.id} task={t} showCategory={false} />
            ))}
          </ul>
        ) : (
          <p className="py-4 text-[15px] text-ink-3">No kids&apos; to-dos right now.</p>
        )}
      </section>

      {shownLater.length ? (
        <section className="card mb-7 px-4 pt-4 pb-2 sm:px-5" aria-labelledby="kids-later" data-testid="kids-later">
          <h2 id="kids-later" className="mb-1 text-[19px] font-bold text-ink">
            Coming up
          </h2>
          <ul className="divide-y divide-crease">
            {shownLater.slice(0, 6).map((i) => {
              const r = reminderById.get(i.id);
              return r ? <ReminderRow key={i.key} reminder={r} on={i.date} /> : null;
            })}
          </ul>
        </section>
      ) : null}

      {adding === "activity" ? <ReminderSheet onClose={() => setAdding(null)} initial={{ kind: "event", related_person: preset }} /> : null}
      {adding === "todo" ? <TaskSheet onClose={() => setAdding(null)} initial={{ category: "kids", related_person: preset }} /> : null}
    </div>
  );
}
