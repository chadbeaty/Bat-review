"use client";
import { useState } from "react";
import { PageTitle } from "@/components/AppShell";
import { useHousehold } from "@/components/household";
import { ReminderRow, ReminderSheet } from "@/components/items";
import { NoteRow, NoteSheet } from "@/components/notes";
import { Button, Empty } from "@/components/ui";
import type { NoteKind } from "@/lib/ai/route";
import { upcomingOccurrence } from "@/lib/dates";

/*
  Us: deliberately not a to-do list. Date ideas, things you want to do together someday, shared goals and the dates
  that matter. Private notes (surprises) are visible only to the person who wrote them.
*/

const SECTIONS: { kind: NoteKind; title: string; blurb: string; add: string }[] = [
  { kind: "date_idea", title: "Date ideas", blurb: "Places to try and nights to plan.", add: "Add a date idea" },
  { kind: "goal", title: "Things we're working toward", blurb: "A trip, a habit, a big purchase.", add: "Add a goal" },
  { kind: "bucket", title: "Someday", blurb: "The shared bucket list.", add: "Add to someday" },
];

export default function UsPage() {
  const { snap, today, partner } = useHousehold();
  const [adding, setAdding] = useState<NoteKind | null>(null);
  const [addingDate, setAddingDate] = useState(false);
  const dates = snap.reminders
    .filter((r) => !r.done && (r.kind === "birthday" || r.kind === "anniversary"))
    .sort((a, b) => upcomingOccurrence(a.remind_on, a.recurrence, today).localeCompare(upcomingOccurrence(b.remind_on, b.recurrence, today)));
  const plans = snap.notes.filter((n) => (n.kind === "anniversary" || n.kind === "birthday") && n.status === "open");

  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle eyebrow="Us" title="More of the good stuff" tone="var(--color-rose)">
        The house runs better when you make time for each other. Keep the ideas and the dates that matter here.
      </PageTitle>

      <section className="mb-10" aria-labelledby="dates-h">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 id="dates-h" className="display text-[22px]">
            Dates that matter
          </h2>
          <Button size="sm" tone="quiet" icon="plus" onClick={() => setAddingDate(true)}>
            Add
          </Button>
        </div>
        {dates.length || plans.length ? (
          <ul className="sheet divide-y divide-crease px-4">
            {dates.map((r) => (
              <ReminderRow key={r.id} reminder={r} />
            ))}
            {plans.map((n) => (
              <NoteRow key={n.id} note={n} />
            ))}
          </ul>
        ) : (
          <Empty title="No dates yet">Add your anniversary and the birthdays you never want to scramble for.</Empty>
        )}
      </section>

      <div className="grid gap-10 md:grid-cols-2">
        {SECTIONS.map((s, i) => {
          const notes = snap.notes.filter((n) => n.kind === s.kind);
          return (
            <section key={s.kind} aria-labelledby={`${s.kind}-h`} className={i === 0 ? "md:col-span-2" : ""}>
              <div className="mb-1 flex items-baseline justify-between">
                <h2 id={`${s.kind}-h`} className="display text-[22px]">
                  {s.title}
                </h2>
                <Button size="sm" tone="quiet" icon="plus" onClick={() => setAdding(s.kind)}>
                  Add
                </Button>
              </div>
              <p className="mb-2 text-[13px] text-ink-3">{s.blurb}</p>
              {notes.length ? (
                <ul className="sheet divide-y divide-crease px-4">
                  {notes.map((n) => (
                    <NoteRow key={n.id} note={n} />
                  ))}
                </ul>
              ) : (
                <button onClick={() => setAdding(s.kind)} className="w-full rounded-lg border border-dashed border-crease-2 px-4 py-6 text-[14px] text-ink-3 hover:border-rose/40 hover:text-rose">
                  {s.add}
                </button>
              )}
            </section>
          );
        })}
      </div>

      <p className="mt-10 text-center text-[13px] text-ink-3">
        Planning a surprise{partner ? ` for ${partner.display_name}` : ""}? Add a note and switch on “Only me”. It stays invisible to them.
      </p>

      {adding ? <NoteSheet onClose={() => setAdding(null)} initial={{ kind: adding }} /> : null}
      {addingDate ? <ReminderSheet onClose={() => setAddingDate(false)} initial={{ kind: "anniversary", recurrence: { freq: "yearly", interval: 1 } }} /> : null}
    </div>
  );
}
