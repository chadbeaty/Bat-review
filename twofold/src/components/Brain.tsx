"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { parseLocally } from "@/lib/ai/local";
import { DESTINATION_LABEL, TYPE_LABEL, destinationFor, riskFor } from "@/lib/ai/route";
import type { CaptureItem, CaptureResult } from "@/lib/ai/schema";
import { describeRecurrence, formatDay, formatTime, nowIn } from "@/lib/dates";
import { buildFromProposal } from "@/lib/data/ops";
import { FIELD, type AiAction, type BrainEntry } from "@/lib/data/types";
import { Icon } from "./Icon";
import { useHousehold } from "./household";
import { Button, Pill, Sheet, useToast } from "./ui";

/*
  The Brain: say anything, TwoFold sorts it. The original words are saved first (so the interpretation can always be
  audited and corrected), every proposed item is recorded, and nothing is filed without a yes — except low-risk items
  when the household has turned on automatic organizing, and even those come with Undo.
*/

const EXAMPLES = [
  "We're almost out of diapers and detergent",
  "Mom's birthday is next month. We need a present.",
  "Soccer practice every Tuesday at 5:30",
  "The furnace filter needs changing",
  "I promised to pick up the groceries Friday",
  "I want to plan a date night next weekend",
];

const ALREADY = " (already on the list)";
function filedText(verb: string, titles: string[]): string {
  if (titles.length === 1 && titles[0].endsWith(ALREADY)) return `${titles[0].slice(0, -ALREADY.length)} is already on the list.`;
  return `${verb} ${titles.length === 1 ? `“${titles[0]}”` : `${titles.length} things`}.`;
}

type Draft = { action: AiAction; item: CaptureItem; include: boolean };

export function useBrain(opts: { onFiled?: (entryId: string, titles: string[]) => void; onDismissed?: () => void; onNothing?: () => void } = {}) {
  const h = useHousehold();
  const hooks = useRef(opts);
  useEffect(() => {
    hooks.current = opts;
  });
  const { snap, me, partner, mode, insert, update, today } = h;
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<{ entry: BrainEntry; drafts: Draft[]; summary: string; note?: string } | null>(null);
  // Undo runs later (from a toast), so it must read the newest snapshot, not the one from when the toast was made.
  const latest = useRef(h);
  useEffect(() => {
    latest.current = h;
  });

  const capture = useCallback(
    async (input: string): Promise<boolean> => {
      const text = input.trim();
      if (!text) return false;
      setBusy(true);
      let result: CaptureResult;
      let provider = "local";
      let model: string | null = null;
      let note: string | undefined;
      try {
        const res = await fetch("/api/brain/parse", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(
            mode === "cloud"
              ? { input: text, householdId: snap.household.id }
              : {
                  input: text,
                  demoContext: {
                    me: me.display_name,
                    partner: partner?.display_name,
                    timezone: snap.household.timezone,
                    people: snap.people.map((p) => ({ name: p.name, kind: p.kind, age: p.birthdate ? Number(today.slice(0, 4)) - Number(p.birthdate.slice(0, 4)) : null })),
                  },
                },
          ),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error ?? "The Brain is unavailable");
        result = body.result;
        provider = body.provider;
        model = body.model;
        if (body.allowance?.limited) note = "You've used this month's AI captures, so TwoFold sorted this on your device.";
        else if (body.fellBack) note = "The AI was slow to answer, so TwoFold sorted this on your device.";
      } catch {
        // Offline or the server is down: the same rules run right here, so the capture still works.
        const now = nowIn(snap.household.timezone);
        result = parseLocally(text, { today: now.date, now: now.time, weekday: now.weekday, me: me.display_name, partner: partner?.display_name, people: snap.people.map((p) => ({ name: p.name, kind: p.kind })) });
        note = "Sorted on your device while TwoFold couldn't reach the server.";
      }

      const entry = insert("brain_entries", { input: text, interpretation: { summary: result.summary, items: result.items, fellBack: Boolean(note) }, provider, model, status: "review" });
      const drafts: Draft[] = result.items.map((item) => {
        const { risk } = riskFor(item);
        const action = insert("ai_actions", { entry_id: entry.id, item_type: item.type, destination: destinationFor(item), proposal: item, risk, status: "proposed" });
        return { action, item, include: true };
      });

      if (!drafts.length) {
        update("brain_entries", entry, { status: "dismissed" });
        hooks.current.onNothing?.();
        toast({ text: "TwoFold kept your note but couldn't find anything to file. Try saying it another way.", tone: "ok" });
        setBusy(false);
        return true;
      }

      const auto = snap.prefs.auto_organize_low_risk;
      const lowRisk = drafts.filter((d) => d.action.risk === "low");
      if (auto && lowRisk.length === drafts.length) {
        const applied = applyDrafts(entry, drafts);
        hooks.current.onFiled?.(entry.id, applied);
        toast({ text: filedText("Filed", applied), tone: "ok", action: { label: "Undo", run: () => undoEntry(entry.id) } });
      } else {
        setReview({ entry, drafts: auto ? drafts.map((d) => ({ ...d, include: true })) : drafts, summary: result.summary, note });
      }
      setBusy(false);
      return true;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [snap, me, partner, mode, insert, update, today, toast],
  );

  function applyDrafts(entry: BrainEntry, drafts: Draft[]): string[] {
    const titles: string[] = [];
    const now = new Date().toISOString();
    for (const d of drafts) {
      if (!d.include) {
        update("ai_actions", d.action, { status: "dismissed", decided_by: me.user_id, decided_at: now, proposal: d.item });
        continue;
      }
      const dest = destinationFor(d.item);
      const built = buildFromProposal(d.item, { householdId: snap.household.id, me, partner, lists: snap.lists, entryId: entry.id }, dest);
      if (dest === "shopping_items") {
        // Already on that list and not bought yet: keep one line. Undo leaves the existing item alone.
        const r = built.row as { list_id?: string; name?: string };
        const same = snap.items.find((i) => !i.purchased && i.list_id === r.list_id && i.name.trim().toLowerCase() === (r.name ?? "").trim().toLowerCase());
        if (same) {
          update("ai_actions", d.action, { status: "applied", target_id: null, destination: dest, decided_by: me.user_id, decided_at: now, proposal: d.item });
          titles.push(`${d.item.title}${ALREADY}`);
          continue;
        }
      }
      const row = insert(built.table, built.row as never) as { id: string };
      update("ai_actions", d.action, { status: "applied", target_id: row.id, destination: dest, decided_by: me.user_id, decided_at: now, proposal: d.item });
      titles.push(d.item.title);
    }
    const kept = drafts.filter((d) => d.include).length;
    update("brain_entries", entry, { status: kept === 0 ? "dismissed" : kept === drafts.length ? "applied" : "partial" });
    return titles;
  }

  function undoEntry(entryId: string) {
    const h = latest.current;
    const { update, me } = h;
    const actions = h.snap.actions.filter((a) => a.entry_id === entryId && a.status === "applied");
    const now = new Date().toISOString();
    for (const a of actions) {
      const key = FIELD[a.destination];
      const list = key ? (h.snap as unknown as Record<string, { id: string }[]>)[key] : undefined;
      const target = list?.find((r: { id: string }) => r.id === a.target_id);
      if (target) update(a.destination, target as never, { deleted_at: now } as never);
      update("ai_actions", a, { status: "undone", decided_by: me.user_id, decided_at: now });
    }
    const entry = h.snap.entries.find((e) => e.id === entryId);
    if (entry) update("brain_entries", entry, { status: "dismissed" });
  }

  return {
    busy,
    capture,
    review,
    closeReview: () => {
      if (review) {
        const now = new Date().toISOString();
        for (const d of review.drafts) update("ai_actions", d.action, { status: "dismissed", decided_by: me.user_id, decided_at: now });
        update("brain_entries", review.entry, { status: "dismissed" });
        hooks.current.onDismissed?.();
      }
      setReview(null);
    },
    confirm: (drafts: Draft[]) => {
      if (!review) return;
      const titles = applyDrafts(review.entry, drafts);
      const id = review.entry.id;
      setReview(null);
      if (titles.length) hooks.current.onFiled?.(id, titles);
      else hooks.current.onDismissed?.();
      if (titles.length) toast({ text: filedText("Added", titles), tone: "ok", action: { label: "Undo", run: () => undoEntry(id) } });
    },
    undoEntry,
  };
}

/** The writing line. Used on Home and in The Brain. */
export function CaptureBar({ brain, autoFocus = false, compact = false }: { brain: ReturnType<typeof useBrain>; autoFocus?: boolean; compact?: boolean }) {
  const [text, setText] = useState("");
  const [hint, setHint] = useState(0);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (text) return;
    const id = setInterval(() => setHint((i) => (i + 1) % EXAMPLES.length), 4200);
    return () => clearInterval(id);
  }, [text]);

  async function submit() {
    if (!text.trim() || brain.busy) return;
    const ok = await brain.capture(text);
    if (ok) setText("");
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="sheet relative overflow-hidden"
    >
      <label htmlFor="capture" className="flex items-center gap-2 px-4 pt-3.5 text-[13px] text-fern">
        <Icon name="spark" size={15} />
        Tell TwoFold what&apos;s going on…
      </label>
      <textarea
        id="capture"
        ref={ref}
        autoFocus={autoFocus}
        value={text}
        maxLength={2000}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            void submit();
          }
        }}
        rows={compact ? 2 : 3}
        placeholder={EXAMPLES[hint]}
        className="ruled block w-full resize-none bg-transparent px-4 pt-0.5 pb-1 text-[17px] text-ink placeholder:text-ink-4 focus:outline-none"
        style={{ fontFamily: "var(--font-serif)" }}
      />
      <div className="flex items-center justify-between gap-3 px-3 pb-3 pt-1">
        <span className="pl-1 text-[12px] text-ink-4">{text.length > 1600 ? `${2000 - text.length} left` : "Lists, dates, chores, plans. Say it how you'd say it."}</span>
        <Button type="submit" tone="fern" size="sm" icon={brain.busy ? undefined : "send"} busy={brain.busy} disabled={!text.trim()}>
          Sort it
        </Button>
      </div>
    </form>
  );
}

/** "Here's what I understood." Each item can be edited, left out, or answered before anything is filed. */
export function ReviewSheet({ brain }: { brain: ReturnType<typeof useBrain> }) {
  if (!brain.review) return null;
  return <ReviewBody key={brain.review.entry.id} brain={brain} review={brain.review} />;
}

function ReviewBody({ brain, review }: { brain: ReturnType<typeof useBrain>; review: NonNullable<ReturnType<typeof useBrain>["review"]> }) {
  const { me, partner, snap, today } = useHousehold();
  const [drafts, setDrafts] = useState<Draft[]>(review.drafts);
  const set = (i: number, patch: Partial<CaptureItem>) =>
    setDrafts((ds) => ds.map((d, j) => (j === i ? { ...d, item: { ...d.item, ...patch, needs: d.item.needs.filter((n) => !(n === "date" && patch.due_date) && !(n === "owner" && "owner" in patch)) } } : d)));
  const count = drafts.filter((d) => d.include).length;
  const ownerOptions = [
    { value: "", label: "Shared" },
    { value: "me", label: me.display_name },
    ...(partner ? [{ value: "partner", label: partner.display_name }] : []),
  ];

  return (
    <Sheet
      open
      wide
      onClose={brain.closeReview}
      title="Here's what I heard"
      footer={
        <div className="flex items-center justify-between gap-3">
          <Button tone="quiet" onClick={brain.closeReview}>
            Not now
          </Button>
          <Button tone="fern" size="lg" disabled={!count} onClick={() => brain.confirm(drafts)} data-testid="confirm-capture">
            {count === 0 ? "Nothing selected" : count === 1 ? "Add it" : `Add all ${count}`}
          </Button>
        </div>
      }
    >
      <blockquote className="mb-4 border-l-2 border-fern-2 pl-3 text-[15px] italic text-ink-2" style={{ fontFamily: "var(--font-serif)" }}>
        “{review.entry.input}”
      </blockquote>
      {review.note ? <p className="mb-3 rounded-md bg-ochre-wash px-3 py-2 text-[13px] text-ochre">{review.note}</p> : null}
      <ul className="space-y-3">
        {drafts.map((d, i) => {
          const dest = destinationFor(d.item);
          const { reason } = riskFor(d.item);
          const isShop = d.item.type === "shopping_item";
          return (
            <li key={d.action.id} className={`rounded-lg border px-3.5 py-3 transition-opacity ${d.include ? "border-crease-2 bg-paper" : "border-crease bg-paper-2 opacity-60"}`}>
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={d.include}
                  onChange={(e) => setDrafts((ds) => ds.map((x, j) => (j === i ? { ...x, include: e.target.checked } : x)))}
                  aria-label={`Include ${d.item.title}`}
                  className="mt-2.5 h-[18px] w-[18px] accent-[var(--color-fern)]"
                />
                <div className="min-w-0 flex-1">
                  <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                    <Pill tone={d.item.type === "shopping_item" ? "walnut" : ["reminder", "appointment", "calendar_event", "birthday"].includes(d.item.type) ? "slate" : ["date_idea", "anniversary", "shared_goal"].includes(d.item.type) ? "rose" : "fern"}>{TYPE_LABEL[d.item.type]}</Pill>
                    <span className="text-[12px] text-ink-3">→ {DESTINATION_LABEL[dest]}</span>
                    {reason ? (
                      <span className="inline-flex items-center gap-1 text-[12px] text-ochre">
                        <Icon name="alert" size={13} /> {reason}
                      </span>
                    ) : null}
                  </div>
                  <input
                    value={d.item.title}
                    onChange={(e) => set(i, { title: e.target.value })}
                    aria-label="Title"
                    className="w-full rounded-sm bg-transparent py-0.5 text-[16px] font-medium text-ink focus:bg-paper-2 focus:outline-none"
                  />
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
                    {!isShop ? (
                      <label className="inline-flex items-center gap-1.5 rounded-md bg-paper-2 px-2 py-1 text-ink-2">
                        <Icon name="calendar" size={14} />
                        <input type="date" value={d.item.due_date ?? ""} min={today} onChange={(e) => set(i, { due_date: e.target.value || null })} aria-label="Date" className="bg-transparent text-[13px] focus:outline-none" />
                      </label>
                    ) : null}
                    {d.item.due_time ? <span className="text-ink-3">{formatTime(d.item.due_time)}{d.item.end_time ? `–${formatTime(d.item.end_time)}` : ""}</span> : null}
                    {d.item.location ? <span className="text-ink-3">{d.item.location}</span> : null}
                    {d.item.recurrence ? (
                      <span className="inline-flex items-center gap-1 text-ink-3">
                        <Icon name="repeat" size={14} /> {describeRecurrence(d.item.recurrence)}
                      </span>
                    ) : null}
                    {dest !== "notes" && dest !== "projects" && dest !== "info_items" ? (
                      <select
                        value={d.item.owner === "me" || d.item.owner === "partner" ? d.item.owner : ""}
                        onChange={(e) => set(i, { owner: e.target.value || null })}
                        aria-label="Who's on it"
                        className="rounded-md bg-paper-2 px-2 py-1 text-[13px] text-ink-2 focus:outline-none"
                      >
                        {ownerOptions.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    ) : null}
                    {isShop ? (
                      <select value={d.item.list ?? "groceries"} onChange={(e) => set(i, { list: e.target.value as CaptureItem["list"] })} aria-label="List" className="rounded-md bg-paper-2 px-2 py-1 text-[13px] text-ink-2 focus:outline-none">
                        {snap.lists.map((l) => (
                          <option key={l.id} value={l.kind}>
                            {l.name}
                          </option>
                        ))}
                      </select>
                    ) : null}
                    {d.item.quantity ? <span className="text-ink-3">× {d.item.quantity}</span> : null}
                  </div>
                  {d.item.question && d.item.needs.length ? (
                    <p className="mt-2 text-[13px] text-slate">
                      {d.item.question}
                      {d.item.needs.includes("date") ? " Add a date above, or file it without one." : ""}
                    </p>
                  ) : null}
                  {d.item.description ? <p className="mt-1 text-[13px] text-ink-3">{d.item.description}</p> : null}
                  {d.item.due_date && !d.item.needs.includes("date") ? <p className="sr-only">Date: {formatDay(d.item.due_date, today)}</p> : null}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-[12px] text-ink-4">TwoFold never books, buys, pays or messages anyone. You can undo anything it files.</p>
    </Sheet>
  );
}
