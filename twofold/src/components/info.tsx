"use client";
import { useMemo, useState } from "react";
import { dayInSentence, formatDay } from "@/lib/dates";
import type { InfoItem } from "@/lib/data/types";
import { Attachments } from "./files";
import { Icon } from "./Icon";
import { useHousehold } from "./household";
import { Button, Empty, Label, Pill, Sheet, Toggle, useToast } from "./ui";

/*
  Important information: appliances and model numbers, warranties, contractors, house instructions, product details,
  documents and receipts. Shared by default; an item marked private is visible only to the person who saved it,
  enforced by the database (and its files follow).
*/

export const INFO_LABEL: Record<InfoItem["kind"], string> = {
  appliance: "Appliance",
  warranty: "Warranty",
  contractor: "Contractor",
  instructions: "Instructions",
  product: "Product",
  document: "Document",
  other: "Other",
};

/** Fields people usually want for each kind; any field can be added or renamed. */
const SUGGESTED: Record<InfoItem["kind"], string[]> = {
  appliance: ["Brand", "Model", "Serial number", "Installed"],
  warranty: ["Store", "Receipt #", "Coverage"],
  contractor: ["Phone", "Email", "Last visit"],
  instructions: [],
  product: ["Brand", "Size", "Where we buy it"],
  document: ["Where it's kept"],
  other: [],
};

export function InfoSheet({ item, onClose }: { item?: InfoItem; onClose: () => void }) {
  const { insert, update, me, snap, today } = useHousehold();
  const toast = useToast();
  const live = item ? (snap.info.find((i) => i.id === item.id) ?? item) : null;
  const mine = !live || live.created_by === me.user_id;
  const [d, setD] = useState<Partial<InfoItem>>(item ?? { kind: "appliance", title: "", details: {}, notes: null, expires_on: null, is_private: false });
  const [rows, setRows] = useState<[string, string][]>(() => {
    const existing = Object.entries(item?.details ?? {});
    return existing.length ? existing : SUGGESTED[item?.kind ?? "appliance"].map((k) => [k, ""]);
  });
  const upkeep = live ? snap.maintenance.filter((m) => m.info_id === live.id) : [];
  const size = JSON.stringify(Object.fromEntries(rows)).length;
  const valid = Boolean(d.title?.trim()) && size < 7500;

  function save() {
    if (!valid) return;
    const details = Object.fromEntries(rows.map(([k, v]) => [k.trim(), v.trim()] as const).filter(([k, v]) => k && v).slice(0, 30));
    const clean = { kind: d.kind, title: d.title!.trim(), details, notes: d.notes?.trim() || null, expires_on: d.expires_on || null, ...(mine ? { is_private: Boolean(d.is_private) } : {}) };
    if (live) update("info_items", live, clean);
    else {
      insert("info_items", clean);
      toast({ text: d.is_private ? "Saved, just for you." : "Saved for both of you.", tone: "ok" });
    }
    onClose();
  }

  return (
    <Sheet
      open
      wide
      onClose={onClose}
      title={item ? item.title : "Save information"}
      footer={
        <div className="flex items-center justify-between">
          {live ? (
            <Button tone="quiet" icon="trash" className="text-alert" onClick={() => {
              update("info_items", live, { deleted_at: new Date().toISOString() });
              toast({ text: "Removed.", tone: "ok", action: { label: "Undo", run: () => update("info_items", { ...live, deleted_at: "x" }, { deleted_at: null }) } });
              onClose();
            }}>
              Remove
            </Button>
          ) : <span />}
          <Button onClick={save} disabled={!valid}>Save</Button>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
          <div>
            <Label htmlFor="i-title">Name</Label>
            <input id="i-title" data-autofocus className="field" maxLength={200} placeholder="Furnace, dishwasher warranty, our plumber…" value={d.title ?? ""} onChange={(e) => setD({ ...d, title: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="i-kind">Kind</Label>
            <select id="i-kind" className="field" value={d.kind} onChange={(e) => {
              const kind = e.target.value as InfoItem["kind"];
              setD({ ...d, kind });
              if (rows.every(([, v]) => !v)) setRows(SUGGESTED[kind].map((k) => [k, ""]));
            }}>
              {Object.entries(INFO_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-[13px] text-ink-2">Details</legend>
          <div className="space-y-2">
            {rows.map(([k, v], i) => (
              <div key={i} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] gap-2">
                <input className="field" aria-label={`Detail ${i + 1} name`} placeholder="Label" maxLength={60} value={k} onChange={(e) => setRows(rows.map((r, j) => (j === i ? [e.target.value, r[1]] : r)))} />
                <input className="field" aria-label={k ? k : `Detail ${i + 1} value`} placeholder="Value" maxLength={400} value={v} onChange={(e) => setRows(rows.map((r, j) => (j === i ? [r[0], e.target.value] : r)))} />
                <button type="button" className="grid w-9 place-items-center text-ink-3 hover:text-alert" aria-label="Remove this detail" onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                  <Icon name="x" size={16} />
                </button>
              </div>
            ))}
          </div>
          <Button type="button" size="sm" tone="quiet" icon="plus" className="mt-1" onClick={() => setRows([...rows, ["", ""]])} disabled={rows.length >= 30}>
            Add a detail
          </Button>
        </fieldset>
        {d.kind === "warranty" || d.kind === "document" || d.kind === "product" ? (
          <div className="max-w-xs">
            <Label htmlFor="i-exp" hint="optional">{d.kind === "warranty" ? "Warranty ends" : "Expires"}</Label>
            <input id="i-exp" type="date" className="field" value={d.expires_on ?? ""} onChange={(e) => setD({ ...d, expires_on: e.target.value || null })} />
            {d.expires_on && d.expires_on >= today ? <p className="mt-1 text-[12.5px] text-ink-3">Shows in your briefing a month before {formatDay(d.expires_on, today)}.</p> : null}
          </div>
        ) : null}
        <div>
          <Label htmlFor="i-notes" hint="optional">Notes</Label>
          <textarea id="i-notes" rows={3} className="field py-2" maxLength={5000} value={d.notes ?? ""} onChange={(e) => setD({ ...d, notes: e.target.value })} />
        </div>
        {mine ? (
          <Toggle checked={Boolean(d.is_private)} onChange={(v) => setD({ ...d, is_private: v })} label="Just for me" description="Hidden from your partner, along with its files, and left out of shared history." />
        ) : null}
        {live ? <Attachments entity="info" entityId={live.id} label="Manuals, receipts and photos" /> : <p className="text-[13px] text-ink-3">Once it&apos;s saved you can attach manuals, receipts and photos.</p>}
        {upkeep.length ? (
          <p className="text-[13px] text-ink-3">
            Upkeep: {upkeep.map((m) => m.title).join(", ")}
          </p>
        ) : null}
      </div>
    </Sheet>
  );
}

export function Info() {
  const { snap, today } = useHousehold();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<InfoItem | null | "new">(null);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return snap.info;
    return snap.info.filter((i) => [i.title, i.notes ?? "", INFO_LABEL[i.kind], ...Object.entries(i.details).flat()].join(" ").toLowerCase().includes(needle));
  }, [snap.info, q]);
  const files = (id: string) => snap.files.filter((f) => f.entity === "info" && f.entity_id === id).length;
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Button tone="ink" icon="plus" onClick={() => setOpen("new")}>Save something</Button>
        <input type="search" className="field max-w-xs" placeholder="Find a model number, a phone…" aria-label="Search saved information" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {shown.length ? (
        <ul className="sheet divide-y divide-crease px-4">
          {shown.map((i) => {
            const first = Object.entries(i.details)[0];
            const n = files(i.id);
            const expiring = i.expires_on && i.expires_on >= today && i.expires_on <= addDaysLocal(today, 30);
            return (
              <li key={i.id}>
                <button className="flex w-full items-center gap-3 py-3 text-left" onClick={() => setOpen(i)} data-testid="info-row">
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-[15.5px] text-ink">
                      {i.title}
                      {i.is_private ? <Icon name="lock" size={14} className="text-ink-3" title="Only you can see this" /> : null}
                    </span>
                    <span className="mt-0.5 flex flex-wrap gap-x-2.5 text-[12.5px] text-ink-3">
                      {first ? <span className="truncate">{first[0]}: {first[1]}</span> : null}
                      {n ? <span className="inline-flex items-center gap-1"><Icon name="clip" size={12} /> {n}</span> : null}
                      {expiring ? <span className="text-ochre">Ends {dayInSentence(i.expires_on!, today)}</span> : null}
                    </span>
                  </span>
                  <Pill>{INFO_LABEL[i.kind]}</Pill>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty title={q ? "Nothing matches" : "Nothing saved yet"}>
          {q ? "Try a different word." : "Model numbers, warranties, the plumber's number, the guest wifi. Save it once, find it when you need it."}
        </Empty>
      )}
      {open ? <InfoSheet item={open === "new" ? undefined : open} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

function addDaysLocal(iso: string, n: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
