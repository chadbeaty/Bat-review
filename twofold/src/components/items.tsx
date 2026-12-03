"use client";
import { useState } from "react";
import { TASK_CATEGORIES, type Recurrence } from "@/lib/ai/schema";
import { ALERT_CHOICES, clashesWith, defaultAlerts } from "@/lib/calendar";
import { addDays, dayInSentence, describeRecurrence, formatDay, formatLongDate, formatTime, upcomingOccurrence, weekdayOf } from "@/lib/dates";
import { completeReminder, completeTask, snoozeReminder } from "@/lib/data/ops";
import type { Reminder, ShoppingItem, Task } from "@/lib/data/types";
import { Icon } from "./Icon";
import { useHousehold } from "./household";
import { Button, Check, InkMark, Label, Pill, Segmented, Sheet, Toggle, useToast } from "./ui";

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

function repeatValue(r: Recurrence | null | undefined): string {
  if (!r) return "none";
  const hit = REPEATS.find((x) => x.r && x.r.freq === r.freq && x.r.interval === (r.interval ?? 1));
  return hit?.value ?? "custom";
}

function RepeatSelect({ value, onChange, id }: { value: Recurrence | null; onChange: (r: Recurrence | null) => void; id: string }) {
  const v = repeatValue(value);
  return (
    <select id={id} className="field" value={v} onChange={(e) => onChange(REPEATS.find((x) => x.value === e.target.value)?.r ?? value)}>
      {v === "custom" ? <option value="custom">{describeRecurrence(value)}</option> : null}
      {REPEATS.map((x) => (
        <option key={x.value} value={x.value}>
          {x.label}
        </option>
      ))}
    </select>
  );
}

function OwnerPicker({ value, onChange, label = "Who's on it" }: { value: string | null; onChange: (v: string | null) => void; label?: string }) {
  const { me, partner } = useHousehold();
  return (
    <Segmented
      label={label}
      value={value ?? ""}
      onChange={(v) => onChange(v || null)}
      options={[{ value: "", label: "Either of us" }, { value: me.user_id, label: me.display_name }, ...(partner ? [{ value: partner.user_id, label: partner.display_name }] : [])]}
    />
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
    <li className="group flex items-start gap-3 py-3" data-testid="task-row">
      <Check done={done} onToggle={toggle} label={`${done ? "Reopen" : "Complete"} ${task.title}`} ink={assignee ? `var(--color-${assignee.ink})` : "var(--color-ink)"} />
      <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(true)}>
        <span className={`block text-[15.5px] leading-snug ${done ? "text-ink-4 line-through decoration-ink-4/60" : "text-ink"}`}>{task.title}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12.5px] text-ink-3">
          {task.due_date ? (
            <span className={overdue ? "text-ochre font-medium" : ""}>
              {formatDay(task.due_date, today)}
              {task.due_time ? ` · ${formatTime(task.due_time)}` : ""}
            </span>
          ) : null}
          {task.recurrence ? (
            <span className="inline-flex items-center gap-1">
              <Icon name="repeat" size={13} />
              {describeRecurrence(task.recurrence)}
            </span>
          ) : null}
          {showCategory ? <span>{CATEGORY_LABEL[task.category]}</span> : null}
          {task.priority === "high" && !done ? <span className="text-walnut">Important</span> : null}
          {comments ? <span>{comments} note{comments > 1 ? "s" : ""}</span> : null}
        </span>
      </button>
      <InkMark member={assignee} size={26} className="mt-1" />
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
      for (const k of ["title", "notes", "category", "assignee_id", "due_date", "due_time", "priority", "recurrence"] as const) {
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
      title={task ? "Task" : "New task"}
      footer={
        <div className="flex items-center justify-between gap-3">
          {task ? (
            <Button tone="quiet" icon="trash" onClick={remove} className="text-alert">
              Remove
            </Button>
          ) : (
            <span />
          )}
          <Button tone="ink" onClick={save} disabled={!t.title?.trim()}>
            {task ? "Save" : "Add task"}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <Label htmlFor="task-title">What needs doing</Label>
          <input id="task-title" data-autofocus className="field" value={t.title ?? ""} maxLength={200} onChange={(e) => setT({ ...t, title: e.target.value })} onKeyDown={(e) => e.key === "Enter" && save()} />
        </div>
        <div>
          <Label>Who&apos;s on it</Label>
          <OwnerPicker value={t.assignee_id ?? null} onChange={(v) => setT({ ...t, assignee_id: v })} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="task-date">Due</Label>
            <input id="task-date" type="date" className="field" value={t.due_date ?? ""} onChange={(e) => setT({ ...t, due_date: e.target.value || null })} />
          </div>
          <div>
            <Label htmlFor="task-time" hint="optional">
              Time
            </Label>
            <input id="task-time" type="time" className="field" disabled={!t.due_date} value={t.due_time?.slice(0, 5) ?? ""} onChange={(e) => setT({ ...t, due_time: e.target.value || null })} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="task-cat">Category</Label>
            <select id="task-cat" className="field" value={t.category} onChange={(e) => setT({ ...t, category: e.target.value as Task["category"] })}>
              {TASK_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABEL[c]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="task-repeat">Repeats</Label>
            <RepeatSelect id="task-repeat" value={t.recurrence ?? null} onChange={(r) => setT({ ...t, recurrence: r, due_date: r && !t.due_date ? today : t.due_date })} />
          </div>
        </div>
        <div>
          <Label>Priority</Label>
          <Segmented label="Priority" value={t.priority ?? "normal"} onChange={(v) => setT({ ...t, priority: v })} options={[{ value: "low", label: "Whenever" }, { value: "normal", label: "Normal" }, { value: "high", label: "Important" }]} />
        </div>
        <div>
          <Label htmlFor="task-notes" hint="optional">
            Notes
          </Label>
          <textarea id="task-notes" rows={2} className="field resize-none" value={t.notes ?? ""} maxLength={4000} onChange={(e) => setT({ ...t, notes: e.target.value })} />
        </div>
        {task ? (
          <div className="border-t border-crease pt-4">
            <p className="mb-2 text-[13px] font-medium text-ink-2">Between you two</p>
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
    <li className="flex items-center gap-3 py-2.5" data-testid="shopping-row">
      <Check
        done={item.purchased}
        label={`${item.purchased ? "Put back" : "Got"} ${item.name}`}
        ink="var(--color-walnut)"
        onToggle={() => update("shopping_items", item, item.purchased ? { purchased: false, purchased_at: null, purchased_by: null } : { purchased: true, purchased_at: new Date().toISOString(), purchased_by: me.user_id })}
      />
      <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(true)}>
        <span className={`text-[15.5px] ${item.purchased ? "text-ink-4 line-through decoration-ink-4/60" : "text-ink"}`}>{item.name}</span>
        {item.quantity ? <span className="ml-2 text-[13px] text-ink-3 tabular">× {item.quantity}</span> : null}
        {item.notes ? <span className="block text-[12.5px] text-ink-3">{item.notes}</span> : null}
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

const KIND_TONE: Record<Reminder["kind"], "slate" | "rose" | "ochre" | "plain" | "fern"> = {
  general: "plain",
  birthday: "rose",
  anniversary: "rose",
  appointment: "slate",
  bill: "ochre",
  deadline: "ochre",
  event: "slate",
  renewal: "ochre",
  school: "slate",
  activity: "slate",
};
export const KIND_LABEL: Record<Reminder["kind"], string> = { general: "Reminder", birthday: "Birthday", anniversary: "Anniversary", appointment: "Appointment", bill: "Bill", deadline: "Deadline", event: "Event", renewal: "Renewal", school: "School", activity: "Activity" };

export function ReminderRow({ reminder, on, clash }: { reminder: Reminder; on?: string; clash?: string | null }) {
  const { today, update, memberById } = useHousehold();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const date = on ?? upcomingOccurrence(reminder.remind_on, reminder.recurrence, today);
  const [, m, d] = date.split("-");
  const month = new Date(`${date}T12:00:00Z`).toLocaleString("en-US", { month: "short", timeZone: "UTC" });
  return (
    <li className="flex items-center gap-3 py-3" data-testid="reminder-row">
      <div className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-md border ${date === today ? "border-slate bg-slate text-paper" : "border-crease bg-paper"}`} aria-hidden>
        <span className="text-[10.5px] uppercase leading-none tracking-wide opacity-75">{month}</span>
        <span className="display text-[20px] leading-tight tabular">{Number(d)}</span>
        <span className="sr-only">{m}</span>
      </div>
      <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(true)}>
        <span className="block text-[15.5px] text-ink">{reminder.title}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12.5px] text-ink-3">
          <span>{formatDay(date, today)}</span>
          {reminder.remind_time ? <span>{formatTime(reminder.remind_time)}{reminder.end_time ? `–${formatTime(reminder.end_time)}` : ""}</span> : null}
          {reminder.amount != null ? <span className="tabular text-ink-2">{money(reminder.amount)}</span> : null}
          {reminder.location ? (
            <span className="inline-flex items-center gap-0.5">
              <Icon name="pin" size={12} /> {reminder.location}
            </span>
          ) : null}
          {reminder.snoozed_until && new Date(reminder.snoozed_until) > new Date() ? <span>Snoozed</span> : null}
          {clash ? <span className="font-medium text-ochre">Overlaps {clash}</span> : null}
          {reminder.recurrence ? (
            <span className="inline-flex items-center gap-1">
              <Icon name="repeat" size={13} /> {describeRecurrence(reminder.recurrence)}
            </span>
          ) : null}
        </span>
      </button>
      <Pill tone={KIND_TONE[reminder.kind]}>{KIND_LABEL[reminder.kind]}</Pill>
      {reminder.for_user_id ? <InkMark member={memberById(reminder.for_user_id)} size={22} /> : null}
      <Check
        done={reminder.done}
        label={`${MONEY_KINDS.includes(reminder.kind) ? "Mark paid:" : "Mark handled:"} ${reminder.title}`}
        ink="var(--color-slate)"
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

function EventRepeat({ date, value, onChange }: { date: string; value: Recurrence | null; onChange: (r: Recurrence | null) => void }) {
  const options = repeatOptionsFor(date);
  const hit = options.find((o) => sameRule(o.r, value));
  return (
    <div className="space-y-3">
      <div>
        <Label htmlFor="r-repeat">Repeats</Label>
        <select id="r-repeat" className="field" value={hit?.value ?? "custom"} onChange={(e) => {
          const r = options.find((o) => o.value === e.target.value)?.r ?? null;
          onChange(r ? { ...r, ...(value?.until ? { until: value.until } : {}) } : null);
        }}>
          {!hit ? <option value="custom">{describeRecurrence(value)}</option> : null}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      {value ? (
        <div>
          <Label htmlFor="r-until" hint="optional">
            Last time
          </Label>
          <input id="r-until" type="date" className="field" min={date} value={value.until ?? ""} onChange={(e) => {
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
      <legend className="mb-1.5 text-[13px] text-ink-2">
        Alerts <span className="text-ink-4">{value ? "" : "· the usual for this kind"}</span>
      </legend>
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
              className={`h-8 rounded-full px-3 text-[12.5px] ${on ? "bg-slate text-paper" : "bg-paper-2 text-ink-2 hover:bg-crease/60"}`}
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
    reminder ?? { title: "", kind: "general", remind_on: today, remind_time: null, end_time: null, location: null, amount: null, alerts: null, recurrence: null, for_user_id: null, notes: null, ...initial },
  );
  const [amountText, setAmountText] = useState(r.amount != null ? String(r.amount) : "");
  const isMoney = MONEY_KINDS.includes(r.kind ?? "general");
  const start = r.remind_time?.slice(0, 5) || null;
  const end = start && r.end_time ? r.end_time.slice(0, 5) : null;
  const clashes = r.remind_on && start && !MONEY_KINDS.includes(r.kind ?? "general") ? clashesWith(snap, { date: r.remind_on, start, end, ignoreId: reminder?.id }) : [];
  const badEnd = Boolean(start && end && end <= start);
  const amount = amountText.trim() ? Number(amountText.replace(/[$,\s]/g, "")) : null;
  const badAmount = amount != null && (!Number.isFinite(amount) || amount < 0);

  function save() {
    const title = (r.title ?? "").trim();
    if (!title || !r.remind_on || badEnd || badAmount) return;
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
      title={reminder ? r.title || "Event" : "Add to Our Time"}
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
          <Button onClick={save} disabled={!r.title?.trim() || !r.remind_on || badEnd || badAmount}>
            {reminder ? "Save" : clashes.length ? "Add anyway" : "Add it"}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <Label htmlFor="r-title">What</Label>
          <input id="r-title" data-autofocus className="field" value={r.title ?? ""} maxLength={200} onChange={(e) => setR({ ...r, title: e.target.value })} />
        </div>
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
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-3 sm:col-span-1">
            <Label htmlFor="r-date">{isMoney ? "Due" : "Date"}</Label>
            <input id="r-date" type="date" className="field" value={r.remind_on ?? ""} onChange={(e) => setR({ ...r, remind_on: e.target.value })} />
          </div>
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
        {badEnd ? <p className="text-[13px] text-alert">The end time is before the start.</p> : null}
        {clashes.length ? (
          <div className="rounded-md border border-ochre/50 bg-ochre/10 px-3 py-2.5 text-[13.5px] text-ink-2" role="status" data-testid="clash-warning">
            <p className="font-medium text-ink">That overlaps with {clashes.map((c) => c.title).join(" and ")}.</p>
            <p className="mt-0.5">
              {clashes.map((c) => `${c.title} ${formatTime(c.start)}${c.end ? `–${formatTime(c.end)}` : ""}`).join(" · ")}. You can still add it.
            </p>
          </div>
        ) : null}
        {isMoney ? (
          <div>
            <Label htmlFor="r-amount" hint="optional">
              Amount
            </Label>
            <input id="r-amount" inputMode="decimal" className="field" placeholder="$0" value={amountText} onChange={(e) => setAmountText(e.target.value)} />
            {badAmount ? <p className="mt-1 text-[13px] text-alert">That doesn&apos;t look like an amount.</p> : <p className="mt-1 text-[12.5px] text-ink-3">For your own tracking. TwoFold never pays anything.</p>}
          </div>
        ) : (
          <div>
            <Label htmlFor="r-where" hint="optional">
              Where
            </Label>
            <input id="r-where" className="field" maxLength={200} value={r.location ?? ""} onChange={(e) => setR({ ...r, location: e.target.value })} />
          </div>
        )}
        <EventRepeat date={r.remind_on || today} value={r.recurrence ?? null} onChange={(rec) => setR({ ...r, recurrence: rec })} />
        <AlertPicker kind={r.kind ?? "general"} timed={Boolean(start)} value={r.alerts ?? null} onChange={(v) => setR({ ...r, alerts: v })} />
        <div>
          <Label>For</Label>
          <OwnerPicker value={r.for_user_id ?? null} onChange={(v) => setR({ ...r, for_user_id: v })} label="For" />
        </div>
        <div>
          <Label htmlFor="r-notes" hint="optional">
            Notes
          </Label>
          <input id="r-notes" className="field" value={r.notes ?? ""} maxLength={2000} onChange={(e) => setR({ ...r, notes: e.target.value })} />
        </div>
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
