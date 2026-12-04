"use client";
import { useState } from "react";
import type { NoteKind } from "@/lib/ai/route";
import { formatDay } from "@/lib/dates";
import type { Note } from "@/lib/data/types";
import { Icon } from "./Icon";
import { useHousehold } from "./household";
import { Button, Check, InkMark, Label, Pill, Sheet, Toggle, useToast } from "./ui";

export const NOTE_LABEL: Record<NoteKind, string> = {
  note: "Note",
  reference: "Reference",
  appointment: "Appointment",
  event: "Event",
  project: "Project",
  maintenance: "Maintenance",
  bill: "Bill",
  birthday: "Birthday",
  anniversary: "Anniversary",
  date_idea: "Date idea",
  goal: "Shared goal",
  family_activity: "Family plan",
  bucket: "Someday",
};

export function NoteRow({ note }: { note: Note }) {
  const { update, today, memberById } = useHousehold();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const done = note.status === "done";
  return (
    <li className="flex items-start gap-3 py-3" data-testid="note-row">
      <Check
        done={done}
        label={`${done ? "Reopen" : "Mark done"} ${note.title}`}
        ink="var(--color-rose)"
        onToggle={() => {
          update("notes", note, { status: done ? "open" : "done" });
          if (!done) toast({ text: "Marked done.", tone: "ok", action: { label: "Undo", run: () => update("notes", note, { status: "open" }) } });
        }}
      />
      <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(true)}>
        <span className={`block text-[15.5px] ${done ? "text-ink-4 line-through" : "text-ink"}`}>{note.title}</span>
        {note.body ? <span className="block text-[13px] text-ink-3">{note.body}</span> : null}
        <span className="mt-1 flex flex-wrap items-center gap-2 text-[12.5px] text-ink-3">
          <Pill>{NOTE_LABEL[note.kind]}</Pill>
          {note.on_date ? <span>{formatDay(note.on_date, today)}</span> : null}
          {note.is_private ? (
            <span className="inline-flex items-center gap-1 text-rose">
              <Icon name="lock" size={13} /> Only you
            </span>
          ) : null}
        </span>
      </button>
      <InkMark member={memberById(note.created_by)} size={22} className="mt-1" />
      {editing ? <NoteSheet note={note} onClose={() => setEditing(false)} /> : null}
    </li>
  );
}

export function NoteSheet({ note, onClose, initial }: { note?: Note; onClose: () => void; initial?: Partial<Note> }) {
  const { insert, update } = useHousehold();
  const toast = useToast();
  const [n, setN] = useState<Partial<Note>>(note ?? { kind: "note", title: "", body: null, on_date: null, is_private: false, ...initial });
  function save() {
    const title = (n.title ?? "").trim();
    if (!title) return;
    const clean = { kind: n.kind, title, body: n.body?.trim() || null, on_date: n.on_date || null, is_private: Boolean(n.is_private) };
    if (note) update("notes", note, clean);
    else insert("notes", clean);
    onClose();
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title={note ? NOTE_LABEL[note.kind] : `New ${NOTE_LABEL[n.kind as NoteKind].toLowerCase()}`}
      footer={
        <div className="flex items-center justify-between">
          {note ? (
            <Button
              tone="quiet"
              icon="trash"
              className="text-alert"
              onClick={() => {
                update("notes", note, { deleted_at: new Date().toISOString() });
                toast({ text: "Removed.", tone: "ok", action: { label: "Undo", run: () => update("notes", { ...note, deleted_at: "x" }, { deleted_at: null }) } });
                onClose();
              }}
            >
              Remove
            </Button>
          ) : (
            <span />
          )}
          <Button onClick={save} disabled={!n.title?.trim()}>
            Save
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <Label htmlFor="n-title">Title</Label>
          <input id="n-title" data-autofocus className="field" value={n.title ?? ""} maxLength={200} onChange={(e) => setN({ ...n, title: e.target.value })} />
        </div>
        <div>
          <Label htmlFor="n-body" hint="optional">
            Details
          </Label>
          <textarea id="n-body" rows={3} className="field resize-none" value={n.body ?? ""} maxLength={4000} onChange={(e) => setN({ ...n, body: e.target.value })} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="n-kind">Kind</Label>
            <select id="n-kind" className="field" value={n.kind} onChange={(e) => setN({ ...n, kind: e.target.value as NoteKind })}>
              {Object.entries(NOTE_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="n-date" hint="optional">
              Date
            </Label>
            <input id="n-date" type="date" className="field" value={n.on_date ?? ""} onChange={(e) => setN({ ...n, on_date: e.target.value || null })} />
          </div>
        </div>
        {!note || note.is_private || !note.created_by ? (
          <Toggle checked={Boolean(n.is_private)} onChange={(v) => setN({ ...n, is_private: v })} label="Only me" description="Private notes are invisible to your partner. Good for surprises." />
        ) : null}
      </div>
    </Sheet>
  );
}
