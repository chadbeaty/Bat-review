"use client";
import { useState } from "react";
import { addDays, addEvery, dayInSentence, describeEvery, formatDay, type EveryUnit } from "@/lib/dates";
import { completeMaintenance, UPKEEP_STARTERS } from "@/lib/data/ops";
import type { Maintenance } from "@/lib/data/types";
import { Icon } from "./Icon";
import { useHousehold } from "./household";
import { Button, Empty, InkMark, Label, Segmented, Sheet, useToast } from "./ui";

/*
  Upkeep: the jobs a home needs on a schedule. Marking one done logs who did it and when, and the next one is
  scheduled from the day it was actually done (late filters don't shorten the next cycle).
*/

export const AREA_LABEL: Record<Maintenance["area"], string> = {
  hvac: "Heating & cooling",
  safety: "Safety",
  water: "Water",
  appliance: "Appliances",
  seasonal: "Seasonal",
  vehicle: "Car",
  inspection: "Inspection",
  exterior: "Outside",
  other: "Other",
};
const UNITS: EveryUnit[] = ["days", "weeks", "months", "years"];

export function UpkeepRow({ m, compact = false }: { m: Maintenance; compact?: boolean }) {
  const { today, memberById } = useHousehold();
  const [editing, setEditing] = useState(false);
  const [marking, setMarking] = useState(false);
  const overdue = m.next_due && m.next_due < today;
  const who = memberById(m.assignee_id);
  return (
    <li className="flex items-center gap-3 py-3" data-testid="upkeep-row">
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-md border ${overdue ? "border-ochre/60 text-ochre" : "border-crease text-ink-3"}`} aria-hidden>
        <Icon name="wrench" size={18} />
      </span>
      <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(true)}>
        <span className="block text-[15.5px] text-ink">{m.title}</span>
        <span className="mt-0.5 flex flex-wrap gap-x-2.5 text-[12.5px] text-ink-3">
          <span className={overdue ? "font-medium text-ochre" : ""}>{m.next_due ? (overdue ? `Due ${dayInSentence(m.next_due, today)}` : `Next ${dayInSentence(m.next_due, today)}`) : "Not scheduled"}</span>
          <span>{describeEvery(m.every_n, m.every_unit)}</span>
          {!compact && m.last_done ? <span>Last done {dayInSentence(m.last_done, today)}</span> : null}
        </span>
      </button>
      {who ? <InkMark member={who} size={22} /> : null}
      <Button size="sm" tone="line" onClick={() => setMarking(true)} aria-label={`Mark done: ${m.title}`}>
        Done
      </Button>
      {editing ? <UpkeepSheet m={m} onClose={() => setEditing(false)} /> : null}
      {marking ? <MarkDoneSheet m={m} onClose={() => setMarking(false)} /> : null}
    </li>
  );
}

export function MarkDoneSheet({ m, onClose }: { m: Maintenance; onClose: () => void }) {
  const { today, me, update, insert } = useHousehold();
  const toast = useToast();
  const [on, setOn] = useState(today);
  const [note, setNote] = useState("");
  const [cost, setCost] = useState("");
  const costN = cost.trim() ? Number(cost.replace(/[$,\s]/g, "")) : null;
  const bad = costN != null && (!Number.isFinite(costN) || costN < 0);
  function save() {
    if (bad || !on || on > today) return;
    const { patch, log } = completeMaintenance(m, me.user_id, on, { note: note.trim() || null, cost: costN });
    update("maintenance", m, patch);
    const row = insert("maintenance_log", log);
    toast({
      text: `Logged. Next one ${dayInSentence(patch.next_due!, today)}.`,
      tone: "ok",
      action: {
        label: "Undo",
        run: () => {
          update("maintenance", { ...m, ...patch }, { last_done: m.last_done, next_due: m.next_due });
          update("maintenance_log", row, { deleted_at: new Date().toISOString() });
        },
      },
    });
    onClose();
  }
  return (
    <Sheet open onClose={onClose} title={m.title} footer={<div className="flex justify-end"><Button onClick={save} disabled={bad || !on || on > today}>Log it</Button></div>}>
      <div className="space-y-4">
        <div>
          <Label htmlFor="u-on">Done on</Label>
          <input id="u-on" type="date" className="field" max={today} value={on} onChange={(e) => setOn(e.target.value)} />
          <p className="mt-1 text-[12.5px] text-ink-3">The next one is {on ? dayInSentence(addEvery(on, m.every_n, m.every_unit), today) : "…"}.</p>
        </div>
        <div>
          <Label htmlFor="u-note" hint="optional">Note</Label>
          <input id="u-note" className="field" maxLength={500} placeholder="Used the pleated ones" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="u-cost" hint="optional">Cost</Label>
          <input id="u-cost" inputMode="decimal" className="field" placeholder="$0" value={cost} onChange={(e) => setCost(e.target.value)} />
          {bad ? <p className="mt-1 text-[13px] text-alert">That doesn&apos;t look like an amount.</p> : null}
        </div>
      </div>
    </Sheet>
  );
}

export function UpkeepSheet({ m, onClose, initial }: { m?: Maintenance; onClose: () => void; initial?: Partial<Maintenance> }) {
  const { insert, update, today, snap, me, partner, memberById } = useHousehold();
  const toast = useToast();
  const [d, setD] = useState<Partial<Maintenance>>(m ?? { title: "", area: "other", every_n: 3, every_unit: "months", next_due: addDays(today, 7), assignee_id: null, notes: null, info_id: null, ...initial });
  const log = m ? snap.maintenanceLog.filter((l) => l.maintenance_id === m.id) : [];
  const n = Number(d.every_n);
  const valid = Boolean(d.title?.trim()) && Number.isInteger(n) && n >= 1 && n <= 120;
  function save() {
    if (!valid) return;
    const clean = { title: d.title!.trim(), area: d.area, every_n: n, every_unit: d.every_unit, next_due: d.next_due || null, assignee_id: d.assignee_id ?? null, notes: d.notes?.trim() || null, info_id: d.info_id || null };
    if (m) update("maintenance", m, clean);
    else {
      insert("maintenance", clean);
      toast({ text: "Added to upkeep.", tone: "ok" });
    }
    onClose();
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title={m ? "Upkeep" : "New upkeep"}
      footer={
        <div className="flex items-center justify-between">
          {m ? (
            <Button tone="quiet" icon="trash" className="text-alert" onClick={() => {
              update("maintenance", m, { deleted_at: new Date().toISOString() });
              toast({ text: "Removed.", tone: "ok", action: { label: "Undo", run: () => update("maintenance", { ...m, deleted_at: "x" }, { deleted_at: null }) } });
              onClose();
            }}>
              Remove
            </Button>
          ) : <span />}
          <Button onClick={save} disabled={!valid}>{m ? "Save" : "Add"}</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <Label htmlFor="m-title">What needs doing</Label>
          <input id="m-title" data-autofocus className="field" maxLength={200} value={d.title ?? ""} onChange={(e) => setD({ ...d, title: e.target.value })} />
        </div>
        <div className="grid grid-cols-[1fr_1fr] gap-3">
          <div>
            <Label htmlFor="m-n">Every</Label>
            <div className="flex gap-2">
              <input id="m-n" type="number" min={1} max={120} className="field w-20" value={d.every_n ?? ""} onChange={(e) => setD({ ...d, every_n: e.target.value === "" ? (undefined as unknown as number) : Number(e.target.value) })} />
              <select aria-label="Unit" className="field" value={d.every_unit} onChange={(e) => setD({ ...d, every_unit: e.target.value as EveryUnit })}>
                {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
          </div>
          <div>
            <Label htmlFor="m-next">Next due</Label>
            <input id="m-next" type="date" className="field" value={d.next_due ?? ""} onChange={(e) => setD({ ...d, next_due: e.target.value || null })} />
          </div>
        </div>
        <div>
          <Label htmlFor="m-area">Area</Label>
          <select id="m-area" className="field" value={d.area} onChange={(e) => setD({ ...d, area: e.target.value as Maintenance["area"] })}>
            {Object.entries(AREA_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <Segmented
          label="Who usually does it"
          value={d.assignee_id ?? ""}
          onChange={(v) => setD({ ...d, assignee_id: v || null })}
          options={[{ value: "", label: "Either of us" }, { value: me.user_id, label: me.display_name }, ...(partner ? [{ value: partner.user_id, label: partner.display_name }] : [])]}
        />
        <div>
          <Label htmlFor="m-info" hint="optional">Appliance or product</Label>
          <select id="m-info" className="field" value={d.info_id ?? ""} onChange={(e) => setD({ ...d, info_id: e.target.value || null })}>
            <option value="">None</option>
            {snap.info.map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}
          </select>
        </div>
        <div>
          <Label htmlFor="m-notes" hint="optional">Notes</Label>
          <input id="m-notes" className="field" maxLength={2000} value={d.notes ?? ""} onChange={(e) => setD({ ...d, notes: e.target.value })} />
        </div>
        {log.length ? (
          <section className="border-t border-crease pt-4">
            <h3 className="mb-2 text-[13px] text-ink-3">History</h3>
            <ul className="space-y-1.5 text-[14px]">
              {log.map((l) => (
                <li key={l.id} className="flex items-baseline gap-2">
                  <InkMark member={memberById(l.done_by)} size={18} />
                  <span>{formatDay(l.done_on, today)}</span>
                  {l.note ? <span className="text-ink-3">· {l.note}</span> : null}
                  {l.cost != null ? <span className="ml-auto tabular text-ink-3">${l.cost}</span> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </Sheet>
  );
}

export function Upkeep() {
  const { snap, today, insert, update } = useHousehold();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [showStarters, setShowStarters] = useState(false);
  const items = [...snap.maintenance].sort((a, b) => (a.next_due ?? "9").localeCompare(b.next_due ?? "9"));
  const soon = addDays(today, 30);
  const groups = [
    { label: "Past due", items: items.filter((m) => m.next_due && m.next_due < today) },
    { label: "Next 30 days", items: items.filter((m) => m.next_due && m.next_due >= today && m.next_due <= soon) },
    { label: "Later", items: items.filter((m) => m.next_due && m.next_due > soon) },
    { label: "Not scheduled", items: items.filter((m) => !m.next_due) },
  ].filter((g) => g.items.length);
  const have = new Set(items.map((m) => m.title.toLowerCase()));
  const starters = UPKEEP_STARTERS.filter((s) => !have.has(s.title.toLowerCase()));

  function addStarter(s: (typeof UPKEEP_STARTERS)[number]) {
    const row = insert("maintenance", { title: s.title, area: s.area, every_n: s.every_n, every_unit: s.every_unit, next_due: addDays(today, 7), notes: s.note || null });
    toast({ text: `Added ${s.title.toLowerCase()}, first one in a week.`, tone: "ok", action: { label: "Undo", run: () => update("maintenance", row, { deleted_at: new Date().toISOString() }) } });
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_280px]">
      <div>
        <div className="mb-5 flex items-center justify-between gap-3">
          <Button tone="ink" icon="plus" onClick={() => setAdding(true)}>Add upkeep</Button>
          {starters.length && items.length ? (
            <Button tone="quiet" onClick={() => setShowStarters(!showStarters)} aria-expanded={showStarters}>Common jobs</Button>
          ) : null}
        </div>
        {groups.length ? (
          groups.map((g) => (
            <section key={g.label} className="mb-6">
              <h2 className={`mb-1 text-[13px] ${g.label === "Past due" ? "text-ochre" : "text-ink-3"}`}>{g.label}</h2>
              <ul className="sheet divide-y divide-crease px-4">
                {g.items.map((m) => <UpkeepRow key={m.id} m={m} />)}
              </ul>
            </section>
          ))
        ) : (
          <Empty title="No upkeep yet">Pick the jobs your home needs below, or tell the Brain “the furnace filter needs changing”.</Empty>
        )}
        {starters.length && (!items.length || showStarters) ? (
          <section className="mt-6" aria-label="Common jobs">
            <h2 className="mb-2 text-[13px] text-ink-3">Common jobs, with usual intervals</h2>
            <ul className="divide-y divide-crease border-y border-crease">
              {starters.map((s) => (
                <li key={s.title} className="flex items-center gap-3 py-2.5">
                  <span className="flex-1 text-[15px]">
                    {s.title} <span className="text-[12.5px] text-ink-3">· {describeEvery(s.every_n, s.every_unit).toLowerCase()}</span>
                  </span>
                  <Button size="sm" tone="line" icon="plus" onClick={() => addStarter(s)} aria-label={`Add ${s.title}`}>Add</Button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
      <aside className="text-[14px] text-ink-2">
        <h2 className="display mb-2 text-[18px]">How upkeep works</h2>
        <p>Mark a job done and the next one is set from that day. Every job keeps a history of who did it, when, and what it cost.</p>
        <p className="mt-3 text-ink-3">Due dates also show on Our Time and in your briefing.</p>
      </aside>
      {adding ? <UpkeepSheet onClose={() => setAdding(false)} /> : null}
    </div>
  );
}
