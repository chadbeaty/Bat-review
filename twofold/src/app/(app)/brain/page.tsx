"use client";
import { useState } from "react";
import { PageTitle } from "@/components/AppShell";
import { CaptureBar, ReviewSheet, useBrain } from "@/components/Brain";
import { Icon } from "@/components/Icon";
import { useHousehold } from "@/components/household";
import { NoteRow } from "@/components/notes";
import { Empty, InkMark, Pill, Segmented } from "@/components/ui";
import { DESTINATION_LABEL, TYPE_LABEL, US_KINDS } from "@/lib/ai/route";
import type { ItemType } from "@/lib/ai/schema";
import { formatDay } from "@/lib/dates";

const TRY = [
  "Add milk, eggs, bananas, and diapers",
  "Schedule the kids' dentist appointments",
  "We need to renew the car registration",
  "Let's take the kids somewhere this weekend",
  "We should do something for our anniversary",
];

const VERB: Record<string, string> = { added: "added", updated: "changed", completed: "finished", reopened: "reopened", removed: "removed", restored: "brought back", joined: "", left: "" };
const ENTITY: Record<string, string> = { tasks: "task", shopping_items: "list item", reminders: "reminder", notes: "note", household_members: "" };

export default function BrainPage() {
  const brain = useBrain();
  const { snap, memberById, today } = useHousehold();
  const [view, setView] = useState<"captured" | "kept" | "activity">("captured");
  const kept = snap.notes.filter((n) => !US_KINDS.includes(n.kind) && n.status === "open");

  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle eyebrow="The Brain" title="Say it once. We'll sort it." tone="var(--color-fern)">
        Type it the way you&apos;d say it to each other. TwoFold pulls out the tasks, lists, dates and plans, shows you what it understood, and files it where you&apos;ll both find it.
      </PageTitle>

      <CaptureBar brain={brain} autoFocus />
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1 no-scrollbar" aria-label="Try saying">
        {TRY.map((t) => (
          <button key={t} onClick={() => brain.capture(t)} disabled={brain.busy} className="shrink-0 rounded-full border border-crease-2 bg-paper px-3 py-1.5 text-[13px] text-ink-2 hover:border-fern-2 hover:text-fern">
            “{t}”
          </button>
        ))}
      </div>

      <div className="mt-8 mb-3">
        <Segmented
          label="Show"
          value={view}
          onChange={setView}
          options={[
            { value: "captured", label: "Captured" },
            { value: "kept", label: `Kept for later${kept.length ? ` · ${kept.length}` : ""}` },
            { value: "activity", label: "Who did what" },
          ]}
        />
      </div>

      {view === "captured" ? (
        snap.entries.length ? (
          <ul className="space-y-3" data-testid="brain-history">
            {snap.entries.map((e) => {
              const actions = snap.actions.filter((a) => a.entry_id === e.id);
              const applied = actions.filter((a) => a.status === "applied");
              return (
                <li key={e.id} className="sheet px-4 py-3.5">
                  <div className="flex items-start gap-3">
                    <InkMark member={memberById(e.created_by)} size={24} className="mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[16px] italic text-ink" style={{ fontFamily: "var(--font-serif)" }}>
                        “{e.input}”
                      </p>
                      <p className="mt-0.5 text-[12px] text-ink-3">
                        {formatDay(e.created_at.slice(0, 10), today)} · {e.provider === "openai" ? "sorted by AI" : "sorted on device"}
                        {e.status === "dismissed" ? " · not filed" : e.status === "review" ? " · waiting for a yes" : ""}
                      </p>
                      {actions.length ? (
                        <ul className="mt-2 space-y-1">
                          {actions.map((a) => (
                            <li key={a.id} className={`flex flex-wrap items-center gap-2 text-[13.5px] ${a.status === "applied" ? "text-ink-2" : "text-ink-4 line-through"}`}>
                              <Pill>{TYPE_LABEL[a.item_type as ItemType] ?? a.item_type}</Pill>
                              <span>{a.proposal.title}</span>
                              <span className="text-[12px] text-ink-4">{a.status === "applied" ? `→ ${DESTINATION_LABEL[a.destination]}` : a.status === "undone" ? "undone" : a.status}</span>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                    {applied.length ? (
                      <button onClick={() => brain.undoEntry(e.id)} className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[13px] text-ink-3 hover:bg-paper-2 hover:text-ink" aria-label={`Undo everything filed from “${e.input}”`}>
                        <Icon name="undo" size={15} /> Undo
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty title="Nothing captured yet">Try one of the examples above. Everything you tell TwoFold is kept here with exactly what it became.</Empty>
        )
      ) : null}

      {view === "kept" ? (
        kept.length ? (
          <ul className="sheet divide-y divide-crease px-4">
            {kept.map((n) => (
              <NoteRow key={n.id} note={n} />
            ))}
          </ul>
        ) : (
          <Empty title="Nothing kept for later">Projects, notes and reference details the Brain saves will collect here.</Empty>
        )
      ) : null}

      {view === "activity" ? (
        snap.activity.length ? (
          <ol className="sheet divide-y divide-crease px-4" data-testid="activity">
            {snap.activity.map((a) => {
              const who = memberById(a.actor_id);
              const line = a.verb === "joined" || a.verb === "left" ? a.summary : `${VERB[a.verb] ?? a.verb} ${ENTITY[a.entity] ? `the ${ENTITY[a.entity]} ` : ""}“${a.summary}”`;
              return (
                <li key={String(a.id)} className="flex items-start gap-3 py-3">
                  <InkMark member={who} size={24} />
                  <p className="flex-1 text-[14.5px] text-ink-2">
                    {a.verb !== "joined" && a.verb !== "left" ? <span className="font-medium text-ink">{who?.display_name ?? "A former member"} </span> : null}
                    {line}
                  </p>
                  <time className="shrink-0 text-[12px] text-ink-4" dateTime={a.created_at}>
                    {new Date(a.created_at).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}
                  </time>
                </li>
              );
            })}
          </ol>
        ) : (
          <Empty title="No activity yet" />
        )
      ) : null}

      <ReviewSheet brain={brain} />
    </div>
  );
}
