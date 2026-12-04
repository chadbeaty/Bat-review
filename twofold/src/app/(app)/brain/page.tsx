"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { AnswerCards, AskBox } from "@/components/Ask";
import { ReviewSheet, useBrain } from "@/components/Brain";
import { Icon, type IconName } from "@/components/Icon";
import { useHousehold } from "@/components/household";
import { ReminderSheet } from "@/components/items";
import { NoteRow } from "@/components/notes";
import { Empty, InkMark, Pill, Segmented, Sheet } from "@/components/ui";
import { answer, type AskAnswer } from "@/lib/ask";
import { DESTINATION_LABEL, TYPE_LABEL, US_KINDS } from "@/lib/ai/route";
import type { ItemType } from "@/lib/ai/schema";
import { formatDay } from "@/lib/dates";
import { Doodle } from "@/components/Doodle";

/*
  Ask TwoFold: a friendly conversation, not a chatbot. Questions are answered with cards from your own household;
  anything else ("add milk", "dentist Thursday at 3") is sorted and shown back for a yes, then filed with Undo.
  The full record of what was captured and who did what lives under History.
*/

/* The suggested prompts. Each one does something real: an answer from your own household with buttons that file
   things (with Undo), or, for the calendar, the add-an-event sheet itself. */
type Prompt = { text: string; chip: string; room: string; icon: IconName; sub: string; opens?: "event" };
const PROMPTS: Prompt[] = [
  { text: "Plan our weekend", chip: "Weekend", room: "today", icon: "sun", sub: "What's on, when you're free, ideas" },
  { text: "What should we have for dinner?", chip: "Dinner", room: "kids", icon: "bread", sub: "Easy ideas, ingredients in one tap" },
  { text: "Help me organize the week", chip: "The week", room: "calendar", icon: "checklist", sub: "What's late, what has no owner" },
  { text: "Add something to our calendar", chip: "Add an event", room: "us", icon: "calendar", sub: "An appointment, a practice, a plan", opens: "event" },
  { text: "Make a shopping list", chip: "Shopping", room: "lists", icon: "cart", sub: "Your list, plus the usuals you ran out of" },
];

type Msg =
  | { id: number; who: "me"; text: string }
  | { id: number; who: "tf"; kind: "answer"; answer: AskAnswer }
  | { id: number; who: "tf"; kind: "filed"; entryId: string; titles: string[] }
  | { id: number; who: "tf"; kind: "note"; text: string };

let seq = 0;
type NewMsg = Msg extends infer M ? (M extends Msg ? Omit<M, "id"> : never) : never;

function Bubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex justify-end">
      <p className="pop max-w-[85%] rounded-[22px] rounded-br-md bg-fern px-4 py-2.5 text-[16px] leading-snug text-paper">{children}</p>
    </div>
  );
}

function Reply({ children }: { children: React.ReactNode }) {
  return (
    <div className="settle flex items-start gap-2.5">
      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-fern-wash text-fern" aria-hidden>
        <Icon name="spark" size={16} />
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function Filed({ entryId, titles, undo }: { entryId: string; titles: string[]; undo: (id: string) => void }) {
  const { snap } = useHousehold();
  const undone = !snap.actions.some((a) => a.entry_id === entryId && a.status === "applied");
  return (
    <div className="card px-4 py-3" data-testid="ask-filed">
      <ul className="space-y-2">
        {titles.map((t) => (
          <li key={t} className={`flex items-center gap-2.5 text-[16px] ${undone ? "text-ink-4 line-through" : "text-ink"}`}>
            <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${undone ? "bg-paper-2 text-ink-4" : "bg-fern text-paper"}`}>
              <Icon name="check" size={14} strokeWidth={2.4} />
            </span>
            {t}
          </li>
        ))}
      </ul>
      {!undone ? (
        <button onClick={() => undo(entryId)} className="mt-2.5 inline-flex h-10 items-center gap-1.5 rounded-full border border-crease-2 px-4 text-[14px] font-semibold text-ink-2">
          <Icon name="undo" size={15} /> Undo
        </button>
      ) : (
        <p className="mt-2 text-[13.5px] text-ink-3">Undone.</p>
      )}
    </div>
  );
}

function AskPage() {
  const { snap, today, me } = useHousehold();
  const router = useRouter();
  const params = useSearchParams();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [history, setHistory] = useState(false);
  const [addingEvent, setAddingEvent] = useState(false);
  const push = (m: NewMsg) => setMsgs((ms) => [...ms, { ...m, id: ++seq } as Msg]);
  const brain = useBrain({
    onFiled: (entryId, titles) => push({ who: "tf", kind: "filed", entryId, titles }),
    onDismissed: () => push({ who: "tf", kind: "note", text: "Okay, I didn't file anything." }),
    onNothing: () => push({ who: "tf", kind: "note", text: "I kept your note, but couldn't find anything to file. Try saying it another way?" }),
  });
  const end = useRef<HTMLDivElement>(null);

  function ask(text: string): Promise<boolean> | boolean {
    push({ who: "me", text });
    const a = answer(snap, text, today);
    if (a) {
      push({ who: "tf", kind: "answer", answer: a });
      return true;
    }
    return brain.capture(text);
  }

  // A question asked from Today arrives here as ?q=.
  const q = params.get("q");
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (!q || asked.current === q) return;
    asked.current = q;
    void ask(q);
    router.replace("/brain");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs.length]);

  const first = me.display_name.split(" ")[0];

  return (
    <div className="mx-auto flex max-w-2xl flex-col pb-[calc(150px+var(--safe-b))] lg:pb-0">
      <div className="room-ask slip settle mb-5 flex items-center gap-3 py-4 pl-5 pr-3 sm:px-6 sm:py-5">
        <Doodle name="ask" size={52} className="doodle-in -ml-1 shrink-0" />
        <h1 className="t-title min-w-0 flex-1">Ask TwoFold</h1>
        <button onClick={() => setHistory(true)} aria-label="History" title="History" className="press grid h-11 w-11 shrink-0 place-items-center rounded-full bg-paper text-ink-2">
          <Icon name="history" size={20} />
        </button>
      </div>

      {msgs.length === 0 ? (
        <section className="settle">
          <p className="text-[17px] leading-relaxed text-ink-2">Hi {first}. Ask about your week, or just tell me what needs doing. Anything I file, you can undo.</p>
          <ul className="card mt-5 divide-y divide-crease px-1" aria-label="Try asking">
            {PROMPTS.map((p) => (
              <li key={p.text} className={`room-${p.room}`}>
                <button onClick={() => (p.opens === "event" ? setAddingEvent(true) : void ask(p.text))} disabled={brain.busy} className="press flex min-h-[60px] w-full items-center gap-3 px-3 py-2.5 text-left">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--room-wash)] text-[var(--room)]">
                    <Icon name={p.icon} size={19} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-semibold leading-snug text-ink">{p.text}</span>
                    <span className="block truncate text-[13px] text-ink-3">{p.sub}</span>
                  </span>
                  <Icon name="chevron" size={18} className="shrink-0 text-ink-4" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <div className="space-y-4" data-testid="ask-thread">
          {msgs.map((m) =>
            m.who === "me" ? (
              <Bubble key={m.id}>{m.text}</Bubble>
            ) : (
              <Reply key={m.id}>
                {m.kind === "answer" ? (
                  <>
                    <p className="mb-3 pt-1 text-[16.5px] leading-relaxed text-ink">{m.answer.lead}</p>
                    <AnswerCards answer={m.answer} />
                  </>
                ) : m.kind === "filed" ? (
                  <>
                    <p className="mb-2 pt-1 text-[16.5px] text-ink">Done. Added {m.titles.length === 1 ? "it" : `all ${m.titles.length}`}.</p>
                    <Filed entryId={m.entryId} titles={m.titles} undo={brain.undoEntry} />
                  </>
                ) : (
                  <p className="pt-1 text-[16.5px] leading-relaxed text-ink">{m.text}</p>
                )}
              </Reply>
            ),
          )}
          {brain.busy ? (
            <Reply>
              <p className="pt-1.5 text-[16px] text-ink-3">Sorting that out…</p>
            </Reply>
          ) : null}
          <div ref={end} />
        </div>
      )}

      {/* The box sits at the bottom, within thumb reach, above the tab bar. */}
      <div className="fixed inset-x-0 bottom-[calc(var(--nav-h)+var(--safe-b))] z-30 border-t border-crease bg-linen px-4 pt-2.5 pb-2.5 lg:sticky lg:bottom-0 lg:mt-6 lg:rounded-t-[var(--radius-lg)] lg:border-x lg:pb-4">
        <div className="mx-auto max-w-2xl">
          {msgs.length ? (
            // Mid-conversation, the suggestions stay one tap away as a row of chips.
            <ul aria-label="More to ask" className="no-scrollbar scroll-fade -mx-4 mb-2 flex gap-2 overflow-x-auto px-4">
              {PROMPTS.map((p) => (
                <li key={p.text} className={`room-${p.room} shrink-0`}>
                  <button
                    onClick={() => (p.opens === "event" ? setAddingEvent(true) : void ask(p.text))}
                    disabled={brain.busy}
                    className="press inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full border border-crease-2 bg-paper pl-2.5 pr-3.5 text-[14px] font-semibold text-ink-2 disabled:opacity-50"
                  >
                    <span className="text-[var(--room)]">
                      <Icon name={p.icon} size={16} />
                    </span>
                    {p.chip}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <AskBox label={null} pinned busy={brain.busy} onAsk={ask} hint="Ask or tell TwoFold anything…" />
        </div>
      </div>

      {history ? <History onClose={() => setHistory(false)} undo={brain.undoEntry} /> : null}
      {addingEvent ? <ReminderSheet onClose={() => setAddingEvent(false)} initial={{ kind: "event", remind_on: today }} /> : null}
      <ReviewSheet brain={brain} />
    </div>
  );
}

const VERB: Record<string, string> = { added: "added", updated: "changed", completed: "finished", reopened: "reopened", removed: "removed", restored: "brought back", joined: "", left: "" };
const ENTITY: Record<string, string> = { tasks: "task", shopping_items: "list item", reminders: "reminder", notes: "note", household_members: "" };

function History({ onClose, undo }: { onClose: () => void; undo: (id: string) => void }) {
  const { snap, memberById, today } = useHousehold();
  const [view, setView] = useState<"captured" | "kept" | "activity">("captured");
  const kept = snap.notes.filter((n) => !US_KINDS.includes(n.kind) && n.status === "open");
  return (
    <Sheet open wide onClose={onClose} title="History">
      <div className="mb-4">
        <Segmented
          full
          label="Show"
          value={view}
          onChange={setView}
          options={[
            { value: "captured", label: "Said" },
            { value: "kept", label: `Kept${kept.length ? ` · ${kept.length}` : ""}` },
            { value: "activity", label: "Who did what" },
          ]}
        />
      </div>

      {view === "captured" ? (
        snap.entries.length ? (
          <ul className="divide-y divide-crease" data-testid="brain-history">
            {snap.entries.map((e) => {
              const actions = snap.actions.filter((a) => a.entry_id === e.id);
              const applied = actions.filter((a) => a.status === "applied");
              return (
                <li key={e.id} className="py-3.5">
                  <div className="flex items-start gap-3">
                    <InkMark member={memberById(e.created_by)} size={28} className="mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[16px] text-ink">“{e.input}”</p>
                      <p className="mt-0.5 text-[13px] text-ink-3">
                        {formatDay(e.created_at.slice(0, 10), today)}
                        {e.status === "dismissed" ? " · not filed" : e.status === "review" ? " · waiting for a yes" : ""}
                      </p>
                      {actions.length ? (
                        <ul className="mt-2 space-y-1">
                          {actions.map((a) => (
                            <li key={a.id} className={`flex flex-wrap items-center gap-2 text-[14px] ${a.status === "applied" ? "text-ink-2" : "text-ink-4 line-through"}`}>
                              <Pill>{TYPE_LABEL[a.item_type as ItemType] ?? a.item_type}</Pill>
                              <span>{a.proposal.title}</span>
                              <span className="text-[12.5px] text-ink-4">{a.status === "applied" ? `→ ${DESTINATION_LABEL[a.destination]}` : a.status === "undone" ? "undone" : a.status}</span>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                    {applied.length ? (
                      <button onClick={() => undo(e.id)} className="inline-flex h-10 shrink-0 items-center gap-1 rounded-full px-3 text-[13.5px] font-semibold text-ink-3 hover:bg-paper-2" aria-label={`Undo everything filed from “${e.input}”`}>
                        <Icon name="undo" size={15} /> Undo
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty title="Nothing yet">What you tell TwoFold shows up here, with what it became.</Empty>
        )
      ) : null}

      {view === "kept" ? (
        kept.length ? (
          <ul className="divide-y divide-crease">
            {kept.map((n) => (
              <NoteRow key={n.id} note={n} />
            ))}
          </ul>
        ) : (
          <Empty title="Nothing kept for later">Notes and details TwoFold saves land here.</Empty>
        )
      ) : null}

      {view === "activity" ? (
        snap.activity.length ? (
          <ol className="divide-y divide-crease" data-testid="activity">
            {snap.activity.map((a) => {
              const who = memberById(a.actor_id);
              const line = a.verb === "joined" || a.verb === "left" ? a.summary : `${VERB[a.verb] ?? a.verb} ${ENTITY[a.entity] ? `the ${ENTITY[a.entity]} ` : ""}“${a.summary}”`;
              return (
                <li key={String(a.id)} className="flex items-start gap-3 py-3">
                  <InkMark member={who} size={28} />
                  <p className="flex-1 text-[15px] text-ink-2">
                    {a.verb !== "joined" && a.verb !== "left" ? <span className="font-semibold text-ink">{who?.display_name ?? "A former member"} </span> : null}
                    {line}
                  </p>
                  <time className="shrink-0 text-[12.5px] text-ink-4" dateTime={a.created_at}>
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
    </Sheet>
  );
}

export default function Page() {
  return (
    <Suspense>
      <AskPage />
    </Suspense>
  );
}
