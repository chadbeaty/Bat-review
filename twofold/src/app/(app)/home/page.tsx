"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { AskBox } from "@/components/Ask";
import { ReviewSheet, useBrain } from "@/components/Brain";
import { DailyBrief } from "@/components/BriefText";
import { Doodle } from "@/components/Doodle";
import { Icon, type IconName } from "@/components/Icon";
import { useHousehold } from "@/components/household";
import { ReminderSheet, TaskSheet } from "@/components/items";
import { NoteSheet } from "@/components/notes";
import { useAddShopping } from "@/components/shopping";
import { UpkeepSheet } from "@/components/upkeep";
import { Check, InkMark, Sheet, useToast } from "@/components/ui";
import { detectIntent } from "@/lib/ask";
import { buildBrief, type BriefItem, type Suggestion } from "@/lib/briefing";
import { dayInSentence, formatLongDate, formatTime } from "@/lib/dates";
import { completeMaintenance, completeReminder, completeTask } from "@/lib/data/ops";
import type { Task } from "@/lib/data/types";

/*
  Today: the family command centre. A warm hello and the day in a sentence, the few things that matter today as one
  card you can check off (with Add right there), what's coming up, up to three things TwoFold noticed, and the box for
  telling TwoFold anything. The tab bar already covers Calendar, Lists and Ask, so there are no shortcut buttons.
*/

const MAX_TODAY = 4;

function TodayLine({ item }: { item: BriefItem }) {
  const { update, insert, today, me } = useHousehold();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const who = item.who;

  function check() {
    if (item.task) {
      const task = item.task;
      const { patch, next } = completeTask(task, me.user_id, today);
      update("tasks", task, patch);
      const created = next ? insert("tasks", next) : null;
      toast({
        text: created ? `Nice. Next one ${dayInSentence(created.due_date!, today)}.` : "Nice, that's done.",
        tone: "ok",
        action: {
          label: "Undo",
          run: () => {
            update("tasks", { ...task, ...patch }, { status: "open", completed_at: null, completed_by: null });
            if (created) update("tasks", created, { deleted_at: new Date().toISOString() });
          },
        },
      });
    } else if (item.reminder) {
      const r = item.reminder;
      const patch = completeReminder(r, today);
      update("reminders", r, patch);
      toast({ text: "Handled.", tone: "ok", action: { label: "Undo", run: () => update("reminders", { ...r, ...patch }, { remind_on: r.remind_on, done: false, done_at: null, snoozed_until: r.snoozed_until }) } });
    } else if (item.upkeep) {
      // One tap logs it as done today; details (cost, a note) can be added from Lists › House.
      const m = item.upkeep;
      const { patch, log } = completeMaintenance(m, me.user_id, today);
      update("maintenance", m, patch);
      const row = insert("maintenance_log", log);
      toast({
        text: `Nice. Next one ${dayInSentence(patch.next_due!, today)}.`,
        tone: "ok",
        action: {
          label: "Undo",
          run: () => {
            update("maintenance", { ...m, ...patch }, { last_done: m.last_done, next_due: m.next_due });
            update("maintenance_log", row, { deleted_at: new Date().toISOString() });
          },
        },
      });
    }
  }

  const meta = [item.time ? formatTime(item.time) : null, item.overdue && item.date ? `Was due ${dayInSentence(item.date, today)}` : null, item.upkeep ? "Home upkeep" : null].filter(Boolean).join(" · ");
  return (
    <li className="flex items-center gap-3.5 py-3" data-testid="today-item">
      <Check done={false} onToggle={check} label={`Done: ${item.title}`} ink={who ? `var(--color-${who.ink})` : "var(--color-fern)"} size={30} />
      <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(true)}>
        <span className="block text-[17px] leading-snug text-ink">{item.title}</span>
        {meta ? <span className={`mt-0.5 block text-[13.5px] ${item.overdue ? "font-semibold text-ochre" : "text-ink-3"}`}>{meta}</span> : null}
      </button>
      <InkMark member={who} size={30} />
      {editing && item.upkeep ? <UpkeepSheet m={item.upkeep} onClose={() => setEditing(false)} /> : null}
      {editing && item.task ? <TaskSheet task={item.task} onClose={() => setEditing(false)} /> : null}
      {editing && item.reminder ? <ReminderSheet reminder={item.reminder} onClose={() => setEditing(false)} /> : null}
    </li>
  );
}

function DoneLine({ task }: { task: Task }) {
  const { update } = useHousehold();
  return (
    <li className="flex items-center gap-3.5 py-2.5">
      <Check done onToggle={() => update("tasks", task, { status: "open", completed_at: null, completed_by: null })} label={`Reopen ${task.title}`} size={30} />
      <span className="min-w-0 flex-1 text-[16px] text-ink-4 line-through decoration-ink-4/60">{task.title}</span>
    </li>
  );
}

type AddKind = "task" | "event" | "idea" | null;

function AddSheet({ onClose, onPick }: { onClose: () => void; onPick: (k: Exclude<AddKind, null>) => void }) {
  const add = useAddShopping();
  const [shop, setShop] = useState("");
  const rows: { k: Exclude<AddKind, null>; icon: IconName; label: string; sub: string }[] = [
    { k: "task", icon: "checklist", label: "A to-do", sub: "Something one of you needs to do" },
    { k: "event", icon: "calendar", label: "Something on the calendar", sub: "Appointments, plans, birthdays" },
    { k: "idea", icon: "heart", label: "A date idea", sub: "Save it for later" },
  ];
  return (
    <Sheet open onClose={onClose} title="Add something">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (add(shop)) setShop("");
        }}
        className="mb-4"
      >
        <label htmlFor="add-shop" className="mb-1.5 flex items-center gap-2 text-[15px] font-semibold text-ink">
          <Icon name="cart" size={18} className="text-walnut" /> To the shopping list
        </label>
        <div className="flex gap-2">
          <input id="add-shop" className="field" placeholder="Milk, eggs, bananas" value={shop} onChange={(e) => setShop(e.target.value)} autoComplete="off" />
          <button type="submit" disabled={!shop.trim()} className="press h-[50px] shrink-0 rounded-full bg-fern px-5 text-[15px] font-semibold text-paper disabled:opacity-40">
            Add
          </button>
        </div>
      </form>
      <ul className="divide-y divide-crease border-t border-crease">
        {rows.map((r) => (
          <li key={r.k}>
            <button onClick={() => onPick(r.k)} className="press flex w-full items-center gap-3.5 py-3.5 text-left">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-crease-2 text-ink-2">
                <Icon name={r.icon} size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16.5px] font-semibold text-ink">{r.label}</span>
                <span className="block text-[13.5px] text-ink-3">{r.sub}</span>
              </span>
              <Icon name="chevron" className="text-ink-4" />
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function NextCard({ item }: { item: BriefItem }) {
  const date = item.date!;
  const month = new Date(`${date}T12:00:00Z`).toLocaleString("en-US", { month: "short", timeZone: "UTC" });
  const k = item.reminder?.kind;
  const room = k === "birthday" || k === "anniversary" ? "us" : k === "school" || k === "activity" ? "kids" : item.upkeep || item.task ? "lists" : k === "bill" || k === "renewal" || k === "deadline" ? "today" : "calendar";
  return (
    <li className={`room-${room} w-[184px] shrink-0 snap-start rounded-[22px] bg-[var(--room-wash)] px-4 py-3.5`} data-testid="next-card">
      <span className="inline-flex h-12 w-12 flex-col items-center justify-center rounded-[14px] bg-paper text-[var(--room)]" aria-hidden>
        <span className="text-[10.5px] font-bold uppercase leading-none tracking-wide">{month}</span>
        <span className="text-[19px] font-bold leading-tight tabular">{Number(date.slice(8))}</span>
      </span>
      <p className="mt-2.5 line-clamp-2 text-[15.5px] font-semibold leading-snug text-ink">{item.title}</p>
      <p className="mt-0.5 text-[13px] text-ink-3">{item.when}</p>
    </li>
  );
}

/** What TwoFold noticed: at most three, each going somewhere real. A task idea is shown back for a yes first. */
function Noticed({ items, onCapture }: { items: Suggestion[]; onCapture: (text: string) => void }) {
  if (!items.length) return null;
  return (
    <section className="settle mb-7" aria-labelledby="noticed-h">
      <h2 id="noticed-h" className="t-section mb-3 text-ink">
        TwoFold noticed
      </h2>
      <ul className="card divide-y divide-crease px-1" data-testid="suggestions">
        {items.map((s) => {
          const inner = (
            <>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ochre-wash text-ochre">
                <Icon name={(s.icon ?? "spark") as IconName} size={19} />
              </span>
              <span className="min-w-0 flex-1 text-[15.5px] leading-snug text-ink">{s.text}</span>
              <Icon name={s.capture ? "plus" : "chevron"} size={18} className="shrink-0 text-ink-4" />
            </>
          );
          const cls = "press flex min-h-[60px] w-full items-center gap-3 px-3 py-3 text-left";
          return (
            <li key={s.id}>
              {s.href ? (
                <Link href={s.href} className={cls}>
                  {inner}
                </Link>
              ) : (
                <button className={cls} onClick={() => s.capture && onCapture(s.capture)} aria-label={`${s.text} Add a to-do for it`}>
                  {inner}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default function HomePage() {
  const { snap, today, hour, me, partner } = useHousehold();
  const router = useRouter();
  const brain = useBrain();
  const brief = useMemo(() => buildBrief(snap, today, hour, me.user_id), [snap, today, hour, me.user_id]);
  const [adding, setAdding] = useState(false);
  const [sheet, setSheet] = useState<AddKind>(null);

  // Today's card: what's on today, then anything overdue or important, at most four.
  const todayItems = useMemo(() => {
    const extra = brief.priorities.filter((p) => p.overdue || p.task?.priority === "high");
    return [...brief.today, ...extra];
  }, [brief]);
  const shown = todayItems.slice(0, MAX_TODAY);
  const more = todayItems.length - shown.length;
  const doneToday = snap.tasks.filter((t) => !t.deleted_at && t.status === "done" && t.completed_at && t.completed_at.slice(0, 10) === today).slice(0, 3);
  const total = shown.length + doneToday.length;

  const first = me.display_name.split(" ")[0];

  return (
    <div className="mx-auto max-w-2xl">
      <section className="room-today slip settle mb-6 px-5 pb-4 pt-5 sm:px-7">
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[14.5px] font-semibold text-[var(--room)]">{formatLongDate(today)}</p>
            <h1 className="t-title mt-1">
              {brief.greeting}, <span className="scribble-room">{first}</span>
              {brief.greeting === "Still up" ? "?" : ""}
            </h1>
          </div>
          <Doodle name={hour >= 5 && hour < 18 ? "sun" : "moon"} size={64} className="doodle-in -mr-1 -mt-1 shrink-0" />
        </div>
        <DailyBrief compact />
      </section>

      <section className="card folded settle mb-7 px-4 pt-3 pb-2 sm:px-5" aria-labelledby="together-h">
        {/* Room on the right for the folded corner. */}
        <div className="flex items-center justify-between pr-6">
          <h2 id="together-h" className="t-section text-ink">
            Today, together
          </h2>
          <div className="flex items-center gap-2">
            {doneToday.length ? <span className="pop rounded-full bg-fern-wash px-2.5 py-1 text-[13px] font-semibold text-fern tabular">{doneToday.length} done</span> : null}
            <button onClick={() => setAdding(true)} className="press inline-flex h-11 items-center gap-1 rounded-full bg-ink pl-3 pr-4 text-[14.5px] font-semibold text-paper">
              <Icon name="plus" size={17} strokeWidth={2.2} />
              Add
            </button>
          </div>
        </div>
        {total ? (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-paper-2" aria-hidden>
            <div className="h-full rounded-full bg-fern transition-[width] duration-500" style={{ width: `${(doneToday.length / total) * 100}%` }} />
          </div>
        ) : null}
        {shown.length ? (
          <ul className="stagger mt-1 divide-y divide-crease">
            {shown.map((i) => (
              <TodayLine key={i.key} item={i} />
            ))}
          </ul>
        ) : (
          <div className="flex items-center gap-3 py-5">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-ochre-wash text-ochre">
              <Icon name="sun" size={24} />
            </span>
            <p className="text-[16px] text-ink-2">{doneToday.length ? "All done for today. Nicely done, you two." : "A clear day. Nothing needs you."}</p>
          </div>
        )}
        {doneToday.length ? (
          <ul className="divide-y divide-crease border-t border-crease">
            {doneToday.map((t) => (
              <DoneLine key={t.id} task={t} />
            ))}
          </ul>
        ) : null}
        {more > 0 ? (
          <Link href="/our-home?tab=tasks" className="flex h-12 items-center justify-center border-t border-crease text-[14.5px] font-semibold text-fern">
            {more} more to-do{more === 1 ? "" : "s"}
          </Link>
        ) : null}
      </section>

      {brief.upcoming.length ? (
        <section className="mb-7" aria-labelledby="next-h">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 id="next-h" className="t-section text-ink">
              Coming up
            </h2>
            <Link href="/our-time" className="text-[14px] font-semibold text-fern">
              See all
            </Link>
          </div>
          <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            {brief.upcoming.map((i) => (
              <NextCard key={i.key} item={i} />
            ))}
          </ul>
        </section>
      ) : null}

      <Noticed items={brief.suggestions} onCapture={(t) => void brain.capture(t)} />

      <section className="mb-4">
        <AskBox
          busy={brain.busy}
          onAsk={(text) => {
            if (detectIntent(text)) {
              router.push(`/brain?q=${encodeURIComponent(text)}`);
              return true;
            }
            return brain.capture(text);
          }}
        />
        {partner ? null : (
          <p className="mt-3 px-1 text-[13.5px] text-ink-3">
            TwoFold is better with two.{" "}
            <Link href="/settings" className="font-semibold text-fern">
              Invite your partner
            </Link>
          </p>
        )}
      </section>

      {adding ? (
        <AddSheet
          onClose={() => setAdding(false)}
          onPick={(k) => {
            setAdding(false);
            setSheet(k);
          }}
        />
      ) : null}
      {sheet === "task" ? <TaskSheet onClose={() => setSheet(null)} initial={{ due_date: today }} /> : null}
      {sheet === "event" ? <ReminderSheet onClose={() => setSheet(null)} initial={{ kind: "event" }} /> : null}
      {sheet === "idea" ? <NoteSheet onClose={() => setSheet(null)} initial={{ kind: "date_idea" }} /> : null}
      <ReviewSheet brain={brain} />
    </div>
  );
}
