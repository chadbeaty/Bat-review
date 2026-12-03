"use client";
import { useState } from "react";
import { formatDay } from "@/lib/dates";
import type { Project } from "@/lib/data/types";
import { Attachments } from "./files";
import { Icon } from "./Icon";
import { useHousehold } from "./household";
import { money, TaskRow } from "./items";
import { Button, Empty, Label, Pill, Segmented, Sheet, useToast } from "./ui";

/*
  Household projects: bigger jobs with their own tasks, a budget, notes, photos and a target date. Progress is the
  share of the project's tasks that are done.
*/

export const STATUS_LABEL: Record<Project["status"], string> = { idea: "Idea", planning: "Planning", active: "Underway", paused: "On hold", done: "Done" };
const STATUS_TONE: Record<Project["status"], "plain" | "fern" | "walnut" | "slate" | "ochre"> = { idea: "plain", planning: "slate", active: "walnut", paused: "ochre", done: "fern" };

function parseMoney(s: string): number | null | "bad" {
  if (!s.trim()) return null;
  const n = Number(s.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : "bad";
}

function progressOf(snap: ReturnType<typeof useHousehold>["snap"], id: string) {
  const tasks = snap.tasks.filter((t) => t.project_id === id);
  return { done: tasks.filter((t) => t.status === "done").length, total: tasks.length };
}

function ProjectCard({ p, onOpen }: { p: Project; onOpen: () => void }) {
  const { snap, today } = useHousehold();
  const { done, total } = progressOf(snap, p.id);
  const photos = snap.files.filter((f) => f.entity === "project" && f.entity_id === p.id).length;
  const over = p.budget != null && p.spent != null && p.spent > p.budget;
  return (
    <li>
      <button onClick={onOpen} className="sheet block w-full px-4 py-3.5 text-left hover:border-crease-2" data-testid="project-card">
        <span className="flex items-start justify-between gap-3">
          <span className="display text-[18px] leading-snug">{p.title}</span>
          <Pill tone={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status]}</Pill>
        </span>
        <span className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[12.5px] text-ink-3">
          {total ? <span>{done} of {total} done</span> : <span>No tasks yet</span>}
          {p.target_date ? <span className={p.target_date < today && p.status !== "done" ? "text-ochre" : ""}>Aim: {formatDay(p.target_date, today)}</span> : null}
          {p.budget != null ? <span className={over ? "text-alert" : ""}>{money(p.spent ?? 0)} of {money(p.budget)}</span> : null}
          {photos ? <span className="inline-flex items-center gap-1"><Icon name="clip" size={12} /> {photos}</span> : null}
        </span>
        {total ? (
          <span className="mt-2.5 block h-1 overflow-hidden rounded-full bg-paper-2" aria-hidden>
            <span className="block h-full bg-walnut" style={{ width: `${Math.round((done / total) * 100)}%` }} />
          </span>
        ) : null}
      </button>
    </li>
  );
}

export function ProjectSheet({ p, onClose }: { p?: Project; onClose: () => void }) {
  const { insert, update, snap } = useHousehold();
  const toast = useToast();
  const [d, setD] = useState<Partial<Project>>(p ?? { title: "", status: "planning", budget: null, spent: null, target_date: null, notes: null });
  const [budget, setBudget] = useState(p?.budget != null ? String(p.budget) : "");
  const [spent, setSpent] = useState(p?.spent != null ? String(p.spent) : "");
  const [task, setTask] = useState("");
  const b = parseMoney(budget);
  const s = parseMoney(spent);
  const valid = Boolean(d.title?.trim()) && b !== "bad" && s !== "bad";
  const tasks = p ? snap.tasks.filter((t) => t.project_id === p.id) : [];
  const live = p ? (snap.projects.find((x) => x.id === p.id) ?? p) : null;

  function save() {
    if (!valid) return;
    const clean = { title: d.title!.trim(), status: d.status, budget: b as number | null, spent: s as number | null, target_date: d.target_date || null, notes: d.notes?.trim() || null };
    if (live) update("projects", live, clean);
    else {
      insert("projects", clean);
      toast({ text: "Project added.", tone: "ok" });
    }
    onClose();
  }

  return (
    <Sheet
      open
      wide
      onClose={onClose}
      title={p ? "Project" : "New project"}
      footer={
        <div className="flex items-center justify-between">
          {live ? (
            <Button tone="quiet" icon="trash" className="text-alert" onClick={() => {
              update("projects", live, { deleted_at: new Date().toISOString() });
              toast({ text: "Project removed. Its tasks stay on your list.", tone: "ok", action: { label: "Undo", run: () => update("projects", { ...live, deleted_at: "x" }, { deleted_at: null }) } });
              onClose();
            }}>
              Remove
            </Button>
          ) : <span />}
          <Button onClick={save} disabled={!valid}>{p ? "Save" : "Add project"}</Button>
        </div>
      }
    >
      <div className="space-y-5">
        <div>
          <Label htmlFor="p-title">Project</Label>
          <input id="p-title" data-autofocus className="field" maxLength={200} placeholder="Organize the garage" value={d.title ?? ""} onChange={(e) => setD({ ...d, title: e.target.value })} />
        </div>
        <div className="overflow-x-auto no-scrollbar">
          <Segmented label="Status" value={d.status ?? "planning"} onChange={(v) => setD({ ...d, status: v })} options={(Object.keys(STATUS_LABEL) as Project["status"][]).map((k) => ({ value: k, label: STATUS_LABEL[k] }))} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-3 sm:col-span-1">
            <Label htmlFor="p-date" hint="optional">Aim to finish</Label>
            <input id="p-date" type="date" className="field" value={d.target_date ?? ""} onChange={(e) => setD({ ...d, target_date: e.target.value || null })} />
          </div>
          <div>
            <Label htmlFor="p-budget" hint="optional">Budget</Label>
            <input id="p-budget" inputMode="decimal" className="field" placeholder="$0" value={budget} onChange={(e) => setBudget(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="p-spent" hint="optional">Spent so far</Label>
            <input id="p-spent" inputMode="decimal" className="field" placeholder="$0" value={spent} onChange={(e) => setSpent(e.target.value)} />
          </div>
        </div>
        {b === "bad" || s === "bad" ? <p className="text-[13px] text-alert">Amounts should be numbers, like 450 or $1,200.</p> : null}
        <div>
          <Label htmlFor="p-notes" hint="optional">Notes</Label>
          <textarea id="p-notes" rows={4} className="field py-2" maxLength={5000} value={d.notes ?? ""} onChange={(e) => setD({ ...d, notes: e.target.value })} />
        </div>
        {live ? (
          <>
            <section>
              <h3 className="mb-1 text-[13px] text-ink-3">Tasks</h3>
              {tasks.length ? (
                <ul className="divide-y divide-crease">
                  {tasks.map((t) => <TaskRow key={t.id} task={t} showCategory={false} />)}
                </ul>
              ) : null}
              <form
                className="mt-2 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!task.trim()) return;
                  insert("tasks", { title: task.trim(), project_id: live.id, category: "household" });
                  setTask("");
                }}
              >
                <input className="field" aria-label="Add a task to this project" placeholder="Add a task to this project" maxLength={200} value={task} onChange={(e) => setTask(e.target.value)} />
                <Button type="submit" tone="line" disabled={!task.trim()}>Add</Button>
              </form>
            </section>
            <Attachments entity="project" entityId={live.id} label="Photos and receipts" />
          </>
        ) : (
          <p className="text-[13px] text-ink-3">Once it&apos;s saved you can add tasks, photos and receipts.</p>
        )}
      </div>
    </Sheet>
  );
}

export function Projects() {
  const { snap } = useHousehold();
  const [open, setOpen] = useState<Project | null | "new">(null);
  const [showDone, setShowDone] = useState(false);
  const order: Project["status"][] = ["active", "planning", "paused", "idea"];
  const current = snap.projects.filter((p) => p.status !== "done").sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  const done = snap.projects.filter((p) => p.status === "done");
  return (
    <div>
      <div className="mb-5">
        <Button tone="ink" icon="plus" onClick={() => setOpen("new")}>New project</Button>
      </div>
      {current.length ? (
        <ul className="grid gap-3 sm:grid-cols-2">
          {current.map((p) => <ProjectCard key={p.id} p={p} onOpen={() => setOpen(p)} />)}
        </ul>
      ) : (
        <Empty title="No projects on the go">The bathroom, the garage, the landscaping. Add one, or tell the Brain “we should organize the garage”.</Empty>
      )}
      {done.length ? (
        <div className="mt-6">
          <button className="inline-flex items-center gap-1.5 text-[14px] text-ink-3" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
            <Icon name={showDone ? "down" : "chevron"} size={16} /> Finished · {done.length}
          </button>
          {showDone ? (
            <ul className="mt-2 grid gap-3 sm:grid-cols-2">
              {done.map((p) => <ProjectCard key={p.id} p={p} onOpen={() => setOpen(p)} />)}
            </ul>
          ) : null}
        </div>
      ) : null}
      {open ? <ProjectSheet p={open === "new" ? undefined : open} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}
