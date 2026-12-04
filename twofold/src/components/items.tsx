"use client";
import { useState } from "react";
import { TASK_CATEGORIES, type Recurrence, type Weekday } from "@/lib/ai/schema";
import { ALERT_CHOICES, clashesWith, defaultAlerts } from "@/lib/calendar";
import { addDays, type IsoDate, dayInSentence, describeRecurrence, formatDay, formatLongDate, formatTime, upcomingOccurrence, weekdayOf } from "@/lib/dates";
import { completeReminder, completeTask, snoozeReminder } from "@/lib/data/ops";
import type { Reminder, ShoppingItem, Task } from "@/lib/data/types";
import { kidsOf } from "@/lib/kids";
import { Icon } from "./Icon";
import { useHousehold } from "./household";
import { Button, Check, InkMark, Label, More, Pill, Segmented, Sheet, Toggle, useToast } from "./ui";

/* ── Recurrence choices people actually use ──────────────────────────────────────────────────── */

const REPEATS: { value: string; label: string; r: Recurrence | null }[] = [
  { value: "none", label: "Doesn't repeat", r: null },
  { value: "daily", label: "Every day", r: { freq: "daily", interval: 1 } },
  { value: "weekly", label: "Every week", r: { freq: "weekly", interval: 1 } },
  { value: "weekly2", label: "Every other week", r: { freq: "weekly", interval: 2 } },
  { value: "monthly", label: "Every month", r: { freq: "monthly", interval: 1 } },
  { value: "monthly3", label: "Every 3 months", r: { freq: "monthly", interval: 3 } },
  { value: "monthly6", label: "Every 6 months", r: { freq: "monthly", interval: 6 } },
  { value: "yearly", label: "Every year", r: { freq: "yearly", interval: 1 } },
];

/** "Which kid": optional, one tap, shown only when the household has children. Stored by name, as the Brain does. */
function KidPicker({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const { snap } = useHousehold();
  const kids = kidsOf(snap.people);
  if (!kids.length) return null;
  const current = value?.toLowerCase() ?? "";
  return (
    <fieldset>
      <legend className="mb-1.5 text-[14px] font-semibold text-ink-2">Which kid</legend>
      <div className="flex flex-wrap gap-1.5">
        {kids.map((k) => {
          const on = current === k.name.toLowerCase();
          return (
            <button
              key={k.id}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? null : k.name)}
              className={`press h-10 rounded-full px-4 text-[14px] font-medium ${on ? "bg-fern text-paper" : "bg-paper-2 text-ink-2 hover:bg-crease/60"}`}
            >
              {k.name}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function OwnerPicker({ value, onChange, label = "Who's on it" }: { value: string | null; onChange: (v: string | null) => void; label?: string }) {
  const { me, partner } = useHousehold();
  return (
    <Segmented
      label={label}
      value={value ?? ""}
      onChange={(v) => onChange(v || null)}
      options={[{ value: "", label: "Either" }, { value: me.user_id, label: me.display_name }, ...(partner ? [{ value: partner.user_id, label: partner.display_name }] : [])]}
      full
    />
  );
}

/** Today / Tomorrow / pick a date: the common answers are one tap. */
const SHORT_DAY: Record<Weekday, string> = { MO: "Mon", TU: "Tue", WE: "Wed", TH: "Thu", FR: "Fri", SA: "Sat", SU: "Sun" };
/** Monday-first, the way people say a schedule ("Monday, Wednesday, Friday"). */
const WEEK_ORDER: Weekday[] = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];

/** The next date (today or later) that falls on `wd`. */
export function nextDateOn(today: IsoDate, wd: Weekday): IsoDate {
  for (let i = 0; i < 7; i++) {
    const d = addDays(today, i);
    if (weekdayOf(d) === wd) return d;
  }
  return today;
}

/** Days in week order, as "Mon, Wed and Fri". */
export function daysInWords(days: Weekday[]): string {
  const names = WEEK_ORDER.filter((d) => days.includes(d)).map((d) => SHORT_DAY[d]);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : (names[0] ?? "");
}

/**
 * Today / Tomorrow / pick a date, plus Mon–Sun. Tapping a weekday picks its next date. With `days`, the weekday row
 * becomes multi-select ("Mon, Wed, Fri") for schedules that repeat on several days.
 */
export function DayChoice({ id, value, onChange, allowNone = false, days, onDays }: { id: string; value: string | null; onChange: (v: string | null) => void; allowNone?: boolean; days?: Weekday[]; onDays?: (d: Weekday[]) => void }) {
  const { today } = useHousehold();
  const tomorrow = addDays(today, 1);
  const multi = Boolean(onDays);
  const picked = multi && (days?.length ?? 0) > 0;
  const week = WEEK_ORDER.map((wd) => ({ wd, date: nextDateOn(today, wd) }));
  const inWeek = Boolean(value && week.some((w) => w.date === value));
  const quick = picked ? "week" : value === today ? "today" : value === tomorrow ? "tomorrow" : inWeek ? "week" : value ? "pick" : "none";
  const [picking, setPicking] = useState(quick === "pick");
  const chip = (on: boolean) => `press h-11 rounded-full border px-4 text-[15px] font-medium ${on ? "border-fern bg-fern text-paper" : "border-crease-2 bg-paper text-ink-2"}`;
  const top = (v: string | null) => {
    setPicking(false);
    onDays?.([]);
    onChange(v);
  };
  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap gap-2" role="group" aria-label="When">
        {allowNone ? (
          <button type="button" aria-pressed={quick === "none" && !picking} className={chip(quick === "none" && !picking)} onClick={() => top(null)}>
            Anytime
          </button>
        ) : null}
        <button type="button" aria-pressed={quick === "today" && !picking} className={chip(quick === "today" && !picking)} onClick={() => top(today)}>
          Today
        </button>
        <button type="button" aria-pressed={quick === "tomorrow" && !picking} className={chip(quick === "tomorrow" && !picking)} onClick={() => top(tomorrow)}>
          Tomorrow
        </button>
        <button
          type="button"
          aria-pressed={picking || quick === "pick"}
          className={chip(picking || quick === "pick")}
          onClick={() => {
            setPicking(true);
            onDays?.([]);
          }}
        >
          {quick === "pick" && value ? formatDay(value, today) : "Pick a date"}
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1" role="group" aria-label="Day of the week">
        {week.map(({ wd, date }) => {
          const on = !picking && (multi && picked ? Boolean(days?.includes(wd)) : value === date);
          return (
            <button
              key={wd}
              type="button"
              aria-pressed={on}
              aria-label={formatLongDate(date)}
              onClick={() => {
                setPicking(false);
                if (!multi) return onChange(date);
                // Several days: toggle this one in or out; the series starts on the soonest chosen day.
                const base = picked ? (days ?? []) : [];
                const next = base.includes(wd) ? base.filter((d) => d !== wd) : [...base, wd];
                const ordered = WEEK_ORDER.filter((d) => next.includes(d));
                onDays?.(ordered);
                onChange(ordered.length ? ordered.map((d) => nextDateOn(today, d)).sort()[0] : today);
              }}
              className={`press flex h-[52px] flex-col items-center justify-center rounded-[14px] border leading-tight ${on ? "border-fern bg-fern text-paper" : "border-crease-2 bg-paper text-ink-2"}`}
            >
              <span className="text-[13.5px] font-semibold">{SHORT_DAY[wd]}</span>
              <span className={`text-[12px] tabular ${on ? "text-paper/80" : "text-ink-4"}`}>{Number(date.slice(8, 10))}</span>
            </button>
          );
        })}
      </div>
      {multi ? <p className="text-[12.5px] text-ink-3">{(days?.length ?? 0) > 1 ? `${daysInWords(days ?? [])}, each week` : "Tap more than one day for a weekly schedule."}</p> : null}
      {picking || quick === "pick" ? <input id={id} type="date" className="field" value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} aria-label="Date" /> : <input id={id} type="hidden" value={value ?? ""} readOnly />}
    </div>
  );
}

const CATEGORY_LABEL: Record<Task["category"], string> = {
  kids: "Kids",
  cleaning: "Cleaning",
  shopping: "Shopping",
  errands: "Errands",
  household: "Household",
  financial: "Financial",
  administrative: "Admin",
  personal: "Personal",
  other: "Other",
};

/* ── Tasks ───────────────────────────────────────────────────────────────────────────────────── */

export function TaskRow({ task, showCategory = true }: { task: Task; showCategory?: boolean }) {
  const { memberById, today, me, insert, update, snap } = useHousehold();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const done = task.status === "done";
  const overdue = !done && task.due_date && task.due_date < today;
  const comments = snap.comments.filter((c) => c.task_id === task.id).length;
  const assignee = memberById(task.assignee_id);

  function toggle() {
    if (done) {
      update("tasks", task, { status: "open", completed_at: null, completed_by: null });
      return;
    }
    const { patch, next } = completeTask(task, me.user_id, today);
    update("tasks", task, patch);
    const created = next ? insert("tasks", next) : null;
    toast({
      text: created ? `Done. Next one ${dayInSentence(created.due_date!, today)}.` : "Done.",
      tone: "ok",
      action: {
        label: "Undo",
        run: () => {
          update("tasks", { ...task, ...patch }, { status: "open", completed_at: null, completed_by: null });
          if (created) update("tasks", created, { deleted_at: new Date().toISOString() });
        },
      },
    });
  }

  return (
    <li className={`group flex items-center gap-3.5 py-3.5 ${done ? "done-out" : ""}`} data-testid="task-row">
      <Check done={done} onToggle={toggle} label={`${done ? "Reopen" : "Complete"} ${task.title}`} ink={assignee ? `var(--color-${assignee.ink})` : "var(--color-fern)"} />
      <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(true)}>
        <span className={`block text-[16.5px] leading-snug transition-colors ${done ? "text-ink-4 line-through decoration-ink-4/60" : "text-ink"}`}>{task.title}</span>
        {task.due_date || task.recurrence || comments || (task.priority === "high" && !done) ? (
          <span className="mt-0.5 flex items-center gap-2 text-[13.5px] text-ink-3">
            {task.priority === "high" && !done ? <span className="h-2 w-2 shrink-0 rounded-full bg-walnut" title="Important" aria-label="Important" /> : null}
            {task.due_date ? (
              <span className={overdue ? "font-semibold text-ochre" : ""}>
                {formatDay(task.due_date, today)}
                {task.due_time ? ` · ${formatTime(task.due_time)}` : ""}
              </span>
            ) : null}
            {task.recurrence ? <Icon name="repeat" size={14} title={describeRecurrence(task.recurrence)} /> : null}
            {comments ? (
              <span className="inline-flex items-center gap-0.5">
                <Icon name="chat" size={14} /> {comments}
              </span>
            ) : null}
            {showCategory ? <span className="sr-only">{CATEGORY_LABEL[task.category]}</span> : null}
          </span>
        ) : null}
      </button>
      <InkMark member={assignee} size={30} />
      {editing ? <TaskSheet task={task} onClose={() => setEditing(false)} /> : null}
    </li>
  );
}

export function TaskSheet({ task, onClose, initial }: { task?: Task; onClose: () => void; initial?: Partial<Task> }) {
  const { insert, update, snap, me, memberById, today } = useHousehold();
  const toast = useToast();
  const [t, setT] = useState<Partial<Task>>(task ?? { title: "", category: "household", priority: "normal", assignee_id: null, due_date: null, due_time: null, recurrence: null, notes: null, ...initial });
  const [comment, setComment] = useState("");
  const comments = task ? snap.comments.filter((c) => c.task_id === task.id) : [];

  function save() {
    const title = (t.title ?? "").trim();
    if (!title) return;
    const clean = { ...t, title, notes: t.notes?.trim() || null, due_time: t.due_date ? t.due_time || null : null };
    if (task) {
      const patch: Partial<Task> = {};
      for (const k of ["title", "notes", "category", "assignee_id", "due_date", "due_time", "priority", "recurrence", "related_person"] as const) {
        if (JSON.stringify(clean[k] ?? null) !== JSON.stringify(task[k] ?? null)) (patch as Record<string, unknown>)[k] = clean[k] ?? null;
      }
      if (Object.keys(patch).length) update("tasks", task, patch);
    } else {
      insert("tasks", clean);
      toast({ text: `Added “${title}”.`, tone: "ok" });
    }
    onClose();
  }

  function remove() {
    if (!task) return;
    update("tasks", task, { deleted_at: new Date().toISOString() });
    toast({ text: `Removed “${task.title}”.`, tone: "ok", action: { label: "Undo", run: () => update("tasks", { ...task, deleted_at: "x" }, { deleted_at: null }) } });
    onClose();
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={task ? "To-do" : "New to-do"}
      footer={
        <div className="flex items-center justify-between gap-3">
          {task ? (
            <Button tone="quiet" icon="trash" onClick={remove} className="text-alert">
              Remove
            </Button>
          ) : (
            <span />
          )}
          <Button tone="fern" size="lg" onClick={save} disabled={!t.title?.trim()}>
            {task ? "Save" : "Add to-do"}
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <div>
          <Label htmlFor="task-title">What needs doing</Label>
          <input id="task-title" data-autofocus className="field" value={t.title ?? ""} maxLength={200} onChange={(e) => setT({ ...t, title: e.target.value })} onKeyDown={(e) => e.key === "Enter" && save()} />
        </div>
        <div>
          <Label>Who&apos;s on it</Label>
          <OwnerPicker value={t.assignee_id ?? null} onChange={(v) => setT({ ...t, assignee_id: v })} />
        </div>
        <KidPicker value={t.related_person ?? null} onChange={(v) => setT({ ...t, related_person: v, category: v ? "kids" : t.category })} />
        <div>
          <Label htmlFor="task-date">When</Label>
          <DayChoice id="task-date" value={t.due_date ?? null} onChange={(v) => setT({ ...t, due_date: v })} allowNone />
        </div>
        <EventRepeat id="task" date={t.due_date || today} value={t.recurrence ?? null} onChange={(r) => setT({ ...t, recurrence: r, due_date: r && !t.due_date ? today : t.due_date })} />
        <More open={Boolean(task && (task.due_time || task.notes || task.priority !== "normal"))}>
          <div>
            <Label htmlFor="task-time">Time</Label>
            <input id="task-time" type="time" className="field" disabled={!t.due_date} value={t.due_time?.slice(0, 5) ?? ""} onChange={(e) => setT({ ...t, due_time: e.target.value || null })} />
          </div>
          <div>
            <Label>Priority</Label>
            <Segmented label="Priority" value={t.priority ?? "normal"} onChange={(v) => setT({ ...t, priority: v })} options={[{ value: "low", label: "Whenever" }, { value: "normal", label: "Normal" }, { value: "high", label: "Important" }]} />
          </div>
          <div>
            <Label htmlFor="task-cat">Kind</Label>
            <select id="task-cat" className="field" value={t.category} onChange={(e) => setT({ ...t, category: e.target.value as Task["category"] })}>
              {TASK_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABEL[c]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="task-notes">Notes</Label>
            <textarea id="task-notes" rows={2} className="field resize-none" value={t.notes ?? ""} maxLength={4000} onChange={(e) => setT({ ...t, notes: e.target.value })} />
          </div>
        </More>
        {task ? (
          <div className="border-t border-crease pt-5">
            <p className="mb-2 text-[14px] font-semibold text-ink-2">Notes between you</p>
            {comments.length ? (
              <ul className="mb-3 space-y-2.5">
                {comments.map((c) => (
                  <li key={c.id} className="flex items-start gap-2.5">
                    <InkMark member={memberById(c.created_by)} size={22} />
                    <p className="text-[14px] text-ink-2">{c.body}</p>
                  </li>
                ))}
              </ul>
            ) : null}
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!comment.trim()) return;
                insert("task_comments", { task_id: task.id, body: comment.trim() });
                setComment("");
              }}
            >
              <input className="field" placeholder={`Add a note for ${me.display_name === snap.members[0]?.display_name ? (snap.members[1]?.display_name ?? "later") : snap.members[0]?.display_name}`} value={comment} maxLength={2000} onChange={(e) => setComment(e.target.value)} aria-label="Add a note" />
              <Button tone="line" type="submit" disabled={!comment.trim()}>
                Add
              </Button>
            </form>
          </div>
        ) : null}
      </div>
    </Sheet>
  );
}

/* ── Shopping ────────────────────────────────────────────────────────────────────────────────── */

export function ShoppingRow({ item }: { item: ShoppingItem }) {
  const { update, me, memberById } = useHousehold();
  const [editing, setEditing] = useState(false);
  return (
    <li className="flex items-center gap-3.5 py-3" data-testid="shopping-row">
      <Check
        size={30}
        done={item.purchased}
        label={`${item.purchased ? "Put back" : "Got"} ${item.name}`}
        ink="var(--color-fern)"
        onToggle={() => update("shopping_items", item, item.purchased ? { purchased: false, purchased_at: null, purchased_by: null } : { purchased: true, purchased_at: new Date().toISOString(), purchased_by: me.user_id })}
      />
      <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(true)}>
        <span className={`text-[17px] ${item.purchased ? "text-ink-4 line-through decoration-ink-4/60" : "text-ink"}`}>{item.name}</span>
        {item.quantity ? <span className="ml-2 rounded-full bg-paper-2 px-2 py-0.5 text-[13px] font-semibold text-ink-2 tabular">{item.quantity}</span> : null}
        {item.notes ? <span className="block truncate text-[13.5px] text-ink-3">{item.notes}</span> : null}
      </button>
      {item.recurring ? <Icon name="repeat" size={15} className="text-ink-4" title="One of our usuals" /> : null}
      {item.assignee_id ? <InkMark member={memberById(item.assignee_id)} size={22} /> : null}
      {editing ? <ShoppingSheet item={item} onClose={() => setEditing(false)} /> : null}
    </li>
  );
}

function ShoppingSheet({ item, onClose }: { item: ShoppingItem; onClose: () => void }) {
  const { update, snap } = useHousehold();
  const toast = useToast();
  const [s, setS] = useState(item);
  function save() {
    if (!s.name.trim()) return;
    update("shopping_items", item, { name: s.name.trim(), quantity: s.quantity?.trim() || null, notes: s.notes?.trim() || null, list_id: s.list_id, recurring: s.recurring, assignee_id: s.assignee_id });
    onClose();
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title="Shopping item"
      footer={
        <div className="flex items-center justify-between">
          <Button
            tone="quiet"
            icon="trash"
            className="text-alert"
            onClick={() => {
              update("shopping_items", item, { deleted_at: new Date().toISOString() });
              toast({ text: `Removed ${item.name}.`, tone: "ok", action: { label: "Undo", run: () => update("shopping_items", { ...item, deleted_at: "x" }, { deleted_at: null }) } });
              onClose();
            }}
          >
            Remove
          </Button>
          <Button onClick={save}>Save</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-[1fr_7rem] gap-3">
          <div>
            <Label htmlFor="si-name">Item</Label>
            <input id="si-name" className="field" value={s.name} maxLength={120} onChange={(e) => setS({ ...s, name: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="si-q">How many</Label>
            <input id="si-q" className="field" value={s.quantity ?? ""} maxLength={40} onChange={(e) => setS({ ...s, quantity: e.target.value })} />
          </div>
        </div>
        <div>
          <Label htmlFor="si-list">List</Label>
          <select id="si-list" className="field" value={s.list_id} onChange={(e) => setS({ ...s, list_id: e.target.value })}>
            {snap.lists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="si-notes" hint="brand, size…">
            Notes
          </Label>
          <input id="si-notes" className="field" value={s.notes ?? ""} maxLength={500} onChange={(e) => setS({ ...s, notes: e.target.value })} />
        </div>
        <div>
          <Label>Who&apos;s picking it up</Label>
          <OwnerPicker value={s.assignee_id} onChange={(v) => setS({ ...s, assignee_id: v })} label="Who's picking it up" />
        </div>
        <Toggle checked={s.recurring} onChange={(v) => setS({ ...s, recurring: v })} label="One of our usuals" description="Restock adds it back to the list after you've bought it." />
      </div>
    </Sheet>
  );
}

/* ── Reminders ───────────────────────────────────────────────────────────────────────────────── */

/* The date tile takes the colour of the paper it belongs on: kids coral, birthdays rose, money butter, plans sage. */
const KIND_TILE: Record<Reminder["kind"], string> = {
  general: "bg-paper-2 text-ink-2",
  birthday: "bg-rose-wash text-rose",
  anniversary: "bg-rose-wash text-rose",
  appointment: "bg-sky-wash text-sky",
  bill: "bg-butter-wash text-butter",
  deadline: "bg-butter-wash text-butter",
  event: "bg-fern-wash text-fern",
  renewal: "bg-butter-wash text-butter",
  school: "bg-coral-wash text-coral",
  activity: "bg-coral-wash text-coral",
};
export const KIND_LABEL: Record<Reminder["kind"], string> = { general: "Reminder", birthday: "Birthday", anniversary: "Anniversary", appointment: "Appointment", bill: "Bill", deadline: "Deadline", event: "Event", renewal: "Renewal", school: "School", activity: "Activity" };

export function ReminderRow({ reminder, on, clash }: { reminder: Reminder; on?: string; clash?: string | null }) {
  const { today, update, memberById } = useHousehold();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const date = on ?? upcomingOccurrence(reminder.remind_on, reminder.recurrence, today);
  const [, m, d] = date.split("-");
  const month = new Date(`${date}T12:00:00Z`).toLocaleString("en-US", { month: "short", timeZone: "UTC" });
  const isToday = date === today;
  const isMoney = MONEY_KINDS.includes(reminder.kind);
  const meta = [reminder.remind_time ? `${formatTime(reminder.remind_time)}${reminder.end_time ? `–${formatTime(reminder.end_time)}` : ""}` : null, reminder.location].filter(Boolean).join(" · ");
  return (
    <li className="flex items-center gap-3.5 py-3.5" data-testid="reminder-row">
      <div className={`flex h-[52px] w-[52px] shrink-0 flex-col items-center justify-center rounded-[14px] ${isToday ? "bg-fern text-paper" : KIND_TILE[reminder.kind]}`} aria-hidden>
        <span className="text-[11px] font-bold uppercase leading-none tracking-wide opacity-80">{month}</span>
        <span className="text-[21px] font-bold leading-tight tabular">{Number(d)}</span>
        <span className="sr-only">{m}</span>
      </div>
      <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(true)}>
        <span className="block text-[16.5px] leading-snug text-ink">{reminder.title}</span>
        <span className="mt-0.5 flex min-w-0 items-center gap-2 text-[13.5px] text-ink-3">
          <span className="shrink-0">{formatDay(date, today)}</span>
          {meta ? <span className="truncate">{meta}</span> : null}
          {reminder.recurrence ? <Icon name="repeat" size={14} className="shrink-0" title={describeRecurrence(reminder.recurrence)} /> : null}
          {reminder.snoozed_until && new Date(reminder.snoozed_until) > new Date() ? <span className="shrink-0">Snoozed</span> : null}
          <span className="sr-only">{KIND_LABEL[reminder.kind]}</span>
        </span>
        {clash ? <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-ochre-wash px-2 py-0.5 text-[12.5px] font-semibold text-ochre">Overlaps {clash}</span> : null}
      </button>
      {isMoney && reminder.amount != null ? <Pill tone="ochre" className="tabular">{money(reminder.amount)}</Pill> : null}
      {reminder.for_user_id ? <InkMark member={memberById(reminder.for_user_id)} size={28} /> : null}
      <Check
        done={reminder.done}
        label={`${MONEY_KINDS.includes(reminder.kind) ? "Mark paid:" : "Mark handled:"} ${reminder.title}`}
        ink="var(--color-fern)"
        onToggle={() => {
          const patch = completeReminder(reminder, today);
          update("reminders", reminder, patch);
          toast({
            text: patch.remind_on ? `${MONEY_KINDS.includes(reminder.kind) ? "Marked paid" : "Handled"}. Next on ${formatDay(patch.remind_on, today)}.` : MONEY_KINDS.includes(reminder.kind) ? "Marked paid." : "Handled.",
            tone: "ok",
            action: { label: "Undo", run: () => update("reminders", { ...reminder, ...patch }, { remind_on: reminder.remind_on, done: false, done_at: null, snoozed_until: reminder.snoozed_until }) },
          });
        }}
      />
      {editing ? <ReminderSheet reminder={reminder} onClose={() => setEditing(false)} /> : null}
    </li>
  );
}

const MONEY_KINDS: Reminder["kind"][] = ["bill", "deadline", "renewal"];
export const money = (n: number | null | undefined) => (n == null ? "" : `$${n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`);

/** Repeat options, including "the second Tuesday" worked out from the chosen date. */
function repeatOptionsFor(date: string): { value: string; label: string; r: Recurrence | null }[] {
  const wd = weekdayOf(date);
  const day = Number(date.slice(8, 10));
  const nth = Math.ceil(day / 7);
  const isLast = addDays(date, 7).slice(5, 7) !== date.slice(5, 7);
  const ord = ["", "first", "second", "third", "fourth"][Math.min(nth, 4)];
  const dayName = formatLongDate(date).split(",")[0];
  const extra: { value: string; label: string; r: Recurrence }[] = [];
  if (nth <= 4) extra.push({ value: "nth", label: `Every month on the ${ord} ${dayName}`, r: { freq: "monthly", interval: 1, weekdays: [wd], setpos: nth } });
  if (isLast) extra.push({ value: "last", label: `Every month on the last ${dayName}`, r: { freq: "monthly", interval: 1, weekdays: [wd], setpos: -1 } });
  const weekly = REPEATS.map((x) => (x.r?.freq === "weekly" ? { ...x, r: { ...x.r, weekdays: [wd] } } : x));
  return [...weekly.slice(0, 5), ...extra, ...weekly.slice(5)];
}

function sameRule(a: Recurrence | null | undefined, b: Recurrence | null | undefined) {
  if (!a || !b) return !a && !b;
  return a.freq === b.freq && (a.interval ?? 1) === (b.interval ?? 1) && (a.setpos ?? 0) === (b.setpos ?? 0) && (!a.setpos || a.weekdays?.[0] === b.weekdays?.[0]);
}

/** The everyday answers are one tap; "Other" opens the full list (every other week, the second Tuesday, …). */
const QUICK_REPEATS = ["none", "weekly", "monthly", "yearly"] as const;
const QUICK_LABEL: Record<(typeof QUICK_REPEATS)[number], string> = { none: "Just once", weekly: "Every week", monthly: "Every month", yearly: "Every year" };

function EventRepeat({ date, value, onChange, id = "r" }: { date: string; value: Recurrence | null; onChange: (r: Recurrence | null) => void; id?: string }) {
  const options = repeatOptionsFor(date);
  const hit = options.find((o) => sameRule(o.r, value));
  const quickHit = hit && (QUICK_REPEATS as readonly string[]).includes(hit.value);
  const [other, setOther] = useState(Boolean(value && !quickHit));
  const pick = (r: Recurrence | null) => onChange(r ? { ...r, ...(value?.until ? { until: value.until } : {}) } : null);
  return (
    <div className="space-y-3">
      <fieldset>
        <legend className="mb-1.5 text-[14px] font-semibold text-ink-2">Repeats</legend>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_REPEATS.map((q) => {
            const on = !other && (hit?.value ?? "custom") === q;
            return (
              <button
                key={q}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setOther(false);
                  pick(options.find((o) => o.value === q)?.r ?? null);
                }}
                className={`press inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-medium ${on ? "bg-fern text-paper" : "bg-paper-2 text-ink-2 hover:bg-crease/60"}`}
              >
                {q !== "none" ? <Icon name="repeat" size={14} /> : null}
                {QUICK_LABEL[q]}
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={other}
            onClick={() => setOther(true)}
            className={`press h-10 rounded-full px-3.5 text-[14px] font-medium ${other ? "bg-fern text-paper" : "bg-paper-2 text-ink-2 hover:bg-crease/60"}`}
          >
            Other
          </button>
        </div>
        {value && !other ? <p className="mt-1.5 text-[13px] text-ink-3">{describeRecurrence(value)}</p> : null}
      </fieldset>
      {other ? (
        <div>
          <Label htmlFor={`${id}-repeat`}>How often</Label>
          <select id={`${id}-repeat`} className="field" value={hit?.value ?? "custom"} onChange={(e) => pick(options.find((o) => o.value === e.target.value)?.r ?? null)}>
            {!hit ? <option value="custom">{describeRecurrence(value)}</option> : null}
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      {value ? (
        <div>
          <Label htmlFor={`${id}-until`} hint="optional">
            Last time
          </Label>
          <input id={`${id}-until`} type="date" className="field" min={date} value={value.until ?? ""} onChange={(e) => {
            const { until: _drop, ...rest } = value;
            void _drop;
            onChange(e.target.value ? { ...rest, until: e.target.value } : rest);
          }} />
        </div>
      ) : null}
    </div>
  );
}

function AlertPicker({ kind, timed, value, onChange }: { kind: string; timed: boolean; value: number[] | null; onChange: (v: number[] | null) => void }) {
  const current = value ?? defaultAlerts(kind, timed);
  const choices = ALERT_CHOICES.filter((c) => timed || c.value === 0 || c.value >= 1440);
  return (
    <fieldset>
      <legend className="mb-1.5 text-[14px] font-semibold text-ink-2">Remind us</legend>
      <div className="flex flex-wrap gap-1.5">
        {choices.map((c) => {
          const on = current.includes(c.value);
          return (
            <button
              key={c.value}
              type="button"
              aria-pressed={on}
              onClick={() => {
                const next = on ? current.filter((x) => x !== c.value) : [...current, c.value].sort((a, b) => b - a);
                onChange(next.slice(0, 4));
              }}
              className={`press h-10 rounded-full px-3.5 text-[14px] font-medium ${on ? "bg-fern text-paper" : "bg-paper-2 text-ink-2 hover:bg-crease/60"}`}
            >
              {c.value === 0 ? (timed ? "At the time" : "On the day") : c.label}
            </button>
          );
        })}
      </div>
      {value ? (
        <button type="button" className="mt-1.5 text-[12.5px] text-ink-3 underline decoration-crease underline-offset-4" onClick={() => onChange(null)}>
          Back to the usual
        </button>
      ) : null}
    </fieldset>
  );
}

export function ReminderSheet({ reminder, onClose, initial }: { reminder?: Reminder; onClose: () => void; initial?: Partial<Reminder> }) {
  const { insert, update, today, snap } = useHousehold();
  const toast = useToast();
  const [r, setR] = useState<Partial<Reminder>>(
    reminder ?? { title: "", kind: "general", remind_on: today, remind_time: null, end_time: null, location: null, amount: null, alerts: null, recurrence: null, for_user_id: null, related_person: null, notes: null, ...initial },
  );
  const [amountText, setAmountText] = useState(r.amount != null ? String(r.amount) : "");
  const isMoney = MONEY_KINDS.includes(r.kind ?? "general");
  const start = r.remind_time?.slice(0, 5) || null;
  const end = start && r.end_time ? r.end_time.slice(0, 5) : null;

  // Several weekdays ("preschool Mon, Wed, Fri"), each with the same time or its own.
  const startRule = reminder?.recurrence;
  const [days, setDays] = useState<Weekday[]>(startRule?.freq === "weekly" && (startRule.weekdays?.length ?? 0) > 1 ? WEEK_ORDER.filter((d) => startRule.weekdays!.includes(d)) : []);
  const multi = days.length > 1 && !isMoney;
  const [sameTime, setSameTime] = useState(true);
  const [dayTimes, setDayTimes] = useState<Partial<Record<Weekday, { start: string | null; end: string | null }>>>({});
  const [multiRepeat, setMultiRepeat] = useState<"weekly" | "weekly2" | "once">(startRule?.interval === 2 ? "weekly2" : "weekly");
  const [until, setUntil] = useState(startRule?.until ?? "");
  const slot = (d: Weekday) => {
    const t = sameTime ? { start, end } : { start: dayTimes[d]?.start ?? start, end: dayTimes[d]?.end ?? end };
    return { start: t.start || null, end: t.start && t.end ? t.end : null };
  };
  const badDay = multi && days.some((d) => {
    const t = slot(d);
    return Boolean(t.start && t.end && t.end <= t.start);
  });

  const clashes = !multi && r.remind_on && start && !MONEY_KINDS.includes(r.kind ?? "general") ? clashesWith(snap, { date: r.remind_on, start, end, ignoreId: reminder?.id }) : [];
  const badEnd = Boolean(start && end && end <= start) || badDay;
  const amount = amountText.trim() ? Number(amountText.replace(/[$,\s]/g, "")) : null;
  const badAmount = amount != null && (!Number.isFinite(amount) || amount < 0);

  function saveDays(title: string) {
    const base: Partial<Reminder> = { title, kind: r.kind, location: r.location?.trim() || null, amount: null, alerts: r.alerts ?? null, for_user_id: r.for_user_id ?? null, related_person: r.related_person ?? null, notes: r.notes?.trim() || null };
    const rows: Partial<Reminder>[] = [];
    if (multiRepeat === "once") {
      for (const d of days) rows.push({ ...base, remind_on: nextDateOn(today, d), remind_time: slot(d).start, end_time: slot(d).end, recurrence: null });
    } else {
      // One weekly series per distinct time, so "Mon & Wed 8:30, Fri 9:00" is two tidy series.
      const groups = new Map<string, Weekday[]>();
      for (const d of days) {
        const t = slot(d);
        const key = `${t.start ?? ""}|${t.end ?? ""}`;
        groups.set(key, [...(groups.get(key) ?? []), d]);
      }
      for (const [key, group] of groups) {
        const [s0, e0] = key.split("|");
        rows.push({
          ...base,
          remind_on: group.map((d) => nextDateOn(today, d)).sort()[0],
          remind_time: s0 || null,
          end_time: e0 || null,
          recurrence: { freq: "weekly", interval: multiRepeat === "weekly2" ? 2 : 1, weekdays: group, ...(until ? { until } : {}) },
        });
      }
    }
    const [first, ...rest] = rows;
    if (reminder) update("reminders", reminder, first);
    const added = (reminder ? rest : rows).map((row) => insert("reminders", row));
    toast({
      text: `${title} on ${daysInWords(days)}${multiRepeat === "once" ? "." : multiRepeat === "weekly2" ? ", every other week." : ", every week."}`,
      tone: "ok",
      ...(added.length && !reminder ? { action: { label: "Undo", run: () => added.forEach((a) => update("reminders", a, { deleted_at: new Date().toISOString() })) } } : {}),
    });
    onClose();
  }

  function save() {
    const title = (r.title ?? "").trim();
    if (!title || !r.remind_on || badEnd || badAmount) return;
    if (multi) return saveDays(title);
    const clean: Partial<Reminder> = {
      title,
      kind: r.kind,
      remind_on: r.remind_on,
      remind_time: start,
      end_time: end,
      location: r.location?.trim() || null,
      amount: isMoney ? amount : null,
      alerts: r.alerts ?? null,
      recurrence: r.recurrence ?? null,
      for_user_id: r.for_user_id ?? null,
      related_person: r.related_person ?? null,
      notes: r.notes?.trim() || null,
    };
    if (reminder) update("reminders", reminder, clean);
    else {
      insert("reminders", clean);
      toast({ text: `On the calendar for ${dayInSentence(r.remind_on, today)}.`, tone: "ok" });
    }
    onClose();
  }

  const happening = reminder && upcomingOccurrence(reminder.remind_on, reminder.recurrence, today) <= today;
  return (
    <Sheet
      open
      onClose={onClose}
      title={reminder ? r.title || "Event" : isMoney ? "New bill" : "New event"}
      footer={
        <div className="flex items-center justify-between gap-2">
          {reminder ? (
            <Button
              tone="quiet"
              icon="trash"
              className="text-alert"
              onClick={() => {
                update("reminders", reminder, { deleted_at: new Date().toISOString() });
                toast({ text: "Removed.", tone: "ok", action: { label: "Undo", run: () => update("reminders", { ...reminder, deleted_at: "x" }, { deleted_at: null }) } });
                onClose();
              }}
            >
              Remove
            </Button>
          ) : (
            <span />
          )}
          <Button tone="fern" size="lg" onClick={save} disabled={!r.title?.trim() || !r.remind_on || badEnd || badAmount}>
            {reminder ? "Save" : clashes.length ? "Add anyway" : "Add it"}
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <div>
          <Label htmlFor="r-title">What</Label>
          <input id="r-title" data-autofocus className="field" value={r.title ?? ""} maxLength={200} onChange={(e) => setR({ ...r, title: e.target.value })} />
        </div>
        <div>
          <Label htmlFor="r-date">{isMoney ? "Due" : "When"}</Label>
          <DayChoice id="r-date" value={r.remind_on ?? null} onChange={(v) => setR({ ...r, remind_on: v ?? today })} {...(isMoney ? {} : { days, onDays: setDays })} />
        </div>
        {isMoney ? (
          <div>
            <Label htmlFor="r-amount" hint="optional">
              Amount
            </Label>
            <input id="r-amount" inputMode="decimal" className="field" placeholder="$0" value={amountText} onChange={(e) => setAmountText(e.target.value)} />
            {badAmount ? <p className="mt-1 text-[13.5px] text-alert">That doesn&apos;t look like an amount.</p> : null}
          </div>
        ) : (
          <div className="space-y-2">
          {multi ? <Toggle checked={sameTime} onChange={setSameTime} label="Same time each day" description={sameTime ? undefined : "Set a time for each day below."} /> : null}
          {multi && !sameTime ? (
            <div className="space-y-2" data-testid="day-times">
              <div className="grid grid-cols-[44px_1fr_1fr] gap-2 text-[13px] font-semibold text-ink-3" aria-hidden>
                <span />
                <span>Starts</span>
                <span>Ends</span>
              </div>
              {days.map((d) => (
                <div key={d} className="grid grid-cols-[44px_1fr_1fr] items-center gap-2">
                  <span className="text-[15px] font-semibold text-ink-2">{SHORT_DAY[d]}</span>
                  <input type="time" className="field" aria-label={`${SHORT_DAY[d]} starts`} value={slot(d).start ?? ""} onChange={(e) => setDayTimes({ ...dayTimes, [d]: { start: e.target.value || null, end: slot(d).end } })} />
                  <input type="time" className="field" aria-label={`${SHORT_DAY[d]} ends`} disabled={!slot(d).start} value={slot(d).end ?? ""} onChange={(e) => setDayTimes({ ...dayTimes, [d]: { start: slot(d).start, end: e.target.value || null } })} />
                </div>
              ))}
            </div>
          ) : (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="r-time" hint="optional">
                Starts
              </Label>
              <input id="r-time" type="time" className="field" value={start ?? ""} onChange={(e) => setR({ ...r, remind_time: e.target.value || null })} />
            </div>
            <div>
              <Label htmlFor="r-end" hint="optional">
                Ends
              </Label>
              <input id="r-end" type="time" className="field" disabled={!start} value={end ?? ""} onChange={(e) => setR({ ...r, end_time: e.target.value || null })} />
            </div>
          </div>
          )}
          </div>
        )}
        {badEnd ? <p className="text-[13.5px] text-alert">{badDay ? "One of the end times is before its start." : "The end time is before the start."}</p> : null}
        {multi ? (
          <div className="space-y-3">
            <fieldset>
              <legend className="mb-1.5 text-[14px] font-semibold text-ink-2">Repeats</legend>
              <div className="flex flex-wrap gap-1.5">
                {([["weekly", "Every week"], ["weekly2", "Every other week"], ["once", "Just this week"]] as const).map(([v, label]) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={multiRepeat === v}
                    onClick={() => setMultiRepeat(v)}
                    className={`press inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-medium ${multiRepeat === v ? "bg-fern text-paper" : "bg-paper-2 text-ink-2 hover:bg-crease/60"}`}
                  >
                    {v !== "once" ? <Icon name="repeat" size={14} /> : null}
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
            {multiRepeat !== "once" ? (
              <div>
                <Label htmlFor="r-until-days" hint="optional">
                  Last time
                </Label>
                <input id="r-until-days" type="date" className="field" min={today} value={until} onChange={(e) => setUntil(e.target.value)} />
              </div>
            ) : null}
          </div>
        ) : (
          <EventRepeat date={r.remind_on || today} value={r.recurrence ?? null} onChange={(rec) => setR({ ...r, recurrence: rec })} />
        )}
        {clashes.length ? (
          <div className="settle flex items-start gap-2.5 rounded-[14px] bg-ochre-wash px-3.5 py-3 text-[14px] text-ink-2" role="status" data-testid="clash-warning">
            <Icon name="alert" size={18} className="mt-0.5 shrink-0 text-ochre" />
            <p>
              <span className="font-semibold text-ink">Overlaps {clashes.map((c) => c.title).join(" and ")}</span>
              <span className="block text-ink-3">{clashes.map((c) => `${formatTime(c.start)}${c.end ? `–${formatTime(c.end)}` : ""}`).join(" · ")}</span>
            </p>
          </div>
        ) : null}
        <div>
          <Label>For</Label>
          <OwnerPicker value={r.for_user_id ?? null} onChange={(v) => setR({ ...r, for_user_id: v })} label="For" />
        </div>
        {isMoney ? null : <KidPicker value={r.related_person ?? null} onChange={(v) => setR({ ...r, related_person: v })} />}
        <More open={Boolean(reminder && (reminder.location || reminder.notes || reminder.alerts))}>
          <div>
            <Label htmlFor="r-kind">Kind</Label>
            <select
              id="r-kind"
              className="field"
              value={r.kind}
              onChange={(e) => setR({ ...r, kind: e.target.value as Reminder["kind"], recurrence: ["birthday", "anniversary"].includes(e.target.value) && !r.recurrence ? { freq: "yearly", interval: 1 } : r.recurrence })}
            >
              {Object.entries(KIND_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          {isMoney ? null : (
            <div>
              <Label htmlFor="r-where">Where</Label>
              <input id="r-where" className="field" maxLength={200} value={r.location ?? ""} onChange={(e) => setR({ ...r, location: e.target.value })} />
            </div>
          )}
          <AlertPicker kind={r.kind ?? "general"} timed={Boolean(start)} value={r.alerts ?? null} onChange={(v) => setR({ ...r, alerts: v })} />
          <div>
            <Label htmlFor="r-notes">Notes</Label>
            <input id="r-notes" className="field" value={r.notes ?? ""} maxLength={2000} onChange={(e) => setR({ ...r, notes: e.target.value })} />
          </div>
        </More>
        {reminder && happening ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-crease pt-4">
            <span className="text-[13px] text-ink-3">Not now?</span>
            {[
              [60, "Remind me in an hour"],
              [60 * 24, "Tomorrow"],
            ].map(([m, label]) => (
              <Button
                key={m}
                size="sm"
                tone="line"
                onClick={() => {
                  update("reminders", reminder, snoozeReminder(Number(m)));
                  toast({ text: `Snoozed. We'll nudge you ${Number(m) === 60 ? "in an hour" : "tomorrow"}.`, tone: "ok" });
                  onClose();
                }}
              >
                {label}
              </Button>
            ))}
          </div>
        ) : null}
      </div>
    </Sheet>
  );
}
