"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { AskAnswer, AskIdea } from "@/lib/ask";
import type { CalItem } from "@/lib/calendar";
import { addDays, formatDay, formatTime, weekdayOf, type IsoDate } from "@/lib/dates";
import { DICTATION_MESSAGES, startDictation, type RecognitionCtor } from "@/lib/dictation";
import { canRecord, startRecording, transcribe, transcriptionAvailable } from "@/lib/recorder";
import { Art } from "./Art";
import { Icon } from "./Icon";
import { useHousehold } from "./household";
import { ReminderRow, ReminderSheet, TaskRow } from "./items";
import { useAddShopping } from "./shopping";
import { useToast } from "./ui";
import type { Meal } from "@/lib/ideas";

/*
  The one box for telling TwoFold anything, everywhere in the app: type it or say it. Questions get answered as cards
  from your own calendar and lists; everything else is sorted and shown back to you before anything is filed.
*/

function getRecognition(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const noop = () => () => undefined;

/** iPhone and iPad (any browser there is Safari underneath). Their keyboard mic is the dependable way to talk to a web app. */
function isApplePhone(): boolean {
  if (typeof navigator === "undefined") return false;
  const apple = (navigator.vendor ?? "").startsWith("Apple");
  return apple && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
}

const RECORD_MESSAGES = {
  blocked: "Your phone isn't letting TwoFold use the microphone. Allow it in Settings, or tap the box and use the mic on your keyboard.",
  unsupported: "This phone can't record here. Tap the box and use the mic on your keyboard.",
  failed: "Couldn't write that out. Try again, or type it.",
};

/**
  Talk instead of type. Two ways, picked when you tap the mic:
  - Record and write out (lib/recorder + /api/transcribe), when the server has a speech-to-text key. Works in iPhone
    home-screen apps, which often refuse the phone's own speech recognition. Stops by itself when you pause.
  - Otherwise the phone's own speech recognition (lib/dictation): words appear as you speak.
  Either way what you said is sent as soon as you've finished (having to find Send felt like nothing happened).
*/
export function useDictation(onText: (t: string) => void, onDone?: (t: string) => void, onFail?: (why: string) => void, onKeyboard?: () => void) {
  const speech = useSyncExternalStore(noop, () => Boolean(getRecognition()), () => false);
  const iphone = useSyncExternalStore(noop, isApplePhone, () => false);
  const [server, setServer] = useState(false);
  const [listening, setListening] = useState(false);
  const [writing, setWriting] = useState(false);
  const session = useRef<{ stop: () => void; cancel?: () => void } | null>(null);
  const cb = useRef({ onText, onDone, onFail });
  useEffect(() => {
    cb.current = { onText, onDone, onFail };
  });
  useEffect(() => {
    if (!canRecord()) return;
    let live = true;
    void transcriptionAvailable().then((ok) => live && setServer(ok));
    return () => {
      live = false;
    };
  }, []);
  useEffect(
    () => () => {
      // Leaving the screen mid-sentence: stop listening without sending.
      cb.current = { onText: () => undefined, onDone: undefined, onFail: undefined };
      if (session.current?.cancel) session.current.cancel();
      else session.current?.stop();
    },
    [],
  );
  const lang = () => (typeof navigator !== "undefined" && navigator.language) || "en-US";

  function toggle() {
    if (writing) return;
    if (session.current) {
      session.current.stop();
      return;
    }
    if (server && canRecord()) {
      setListening(true);
      session.current = startRecording({
        onAudio: (audio) => {
          session.current = null;
          setListening(false);
          if (audio.size < 800) return cb.current.onFail?.(DICTATION_MESSAGES.nothing);
          setWriting(true);
          void transcribe(audio, lang()).then((text) => {
            setWriting(false);
            if (text === null) cb.current.onFail?.(RECORD_MESSAGES.failed);
            else if (!text) cb.current.onFail?.(DICTATION_MESSAGES.nothing);
            else {
              cb.current.onText(text);
              cb.current.onDone?.(text);
            }
          });
        },
        onFail: (why) => {
          session.current = null;
          setListening(false);
          cb.current.onFail?.(RECORD_MESSAGES[why]);
        },
      });
      return;
    }
    // iPhone without speech-to-text on the server: Apple's speech feature for web apps is unreliable (home-screen
    // apps mostly refuse it), but the keyboard's own mic always works. Open the keyboard, right from this tap.
    if (iphone && onKeyboard) {
      onKeyboard();
      return;
    }
    const R = getRecognition();
    if (!R) return;
    setListening(true);
    session.current = startDictation(R, lang(), {
      onText: (t) => cb.current.onText(t),
      onDone: (t) => cb.current.onDone?.(t),
      onFail: (why) => cb.current.onFail?.(DICTATION_MESSAGES[why]),
      onIdle: () => {
        session.current = null;
        setListening(false);
      },
    });
  }
  const keyboard = iphone && !server && Boolean(onKeyboard);
  return { supported: speech || server || keyboard, mode: server ? "record" : keyboard ? "keyboard" : "speech", listening, writing, toggle };
}

export function AskBox({ onAsk, busy = false, autoFocus = false, label = "Anything on your mind?", hint = "Tell TwoFold anything…", pinned = false }: { onAsk: (text: string) => Promise<boolean> | boolean; busy?: boolean; autoFocus?: boolean; label?: string | null; hint?: string; pinned?: boolean }) {
  const [text, setText] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  const toast = useToast();
  const dictation = useDictation(
    setText,
    (heard) => void send(heard),
    (why) => {
      toast({ text: why, tone: "error" });
      ref.current?.focus();
    },
    () => {
      setKeyboardHint(true);
      ref.current?.focus();
    },
  );
  const [keyboardHint, setKeyboardHint] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  async function send(value: string) {
    if (!value.trim() || busy) return;
    const ok = await onAsk(value.trim());
    if (ok) setText("");
  }
  const submit = () => send(text);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className={pinned ? "" : "card px-4 pt-4 pb-3"}
    >
      {label ? (
        <label htmlFor="ask" className="mb-2 block text-[17px] font-semibold text-ink">
          {label}
        </label>
      ) : null}
      <div className={`flex items-end gap-2 rounded-[22px] border bg-paper py-1.5 pl-4 pr-1.5 transition-colors ${dictation.listening ? "border-fern" : "border-crease-2 focus-within:border-fern-2"}`}>
        <textarea
          id="ask"
          ref={ref}
          rows={1}
          autoFocus={autoFocus}
          value={text}
          maxLength={2000}
          aria-label={label ? undefined : "Tell TwoFold anything"}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => setKeyboardHint(false)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
          }}
          placeholder={dictation.writing ? "Writing it down…" : dictation.listening ? "Listening…" : keyboardHint ? "Tap the mic on your keyboard and talk" : hint}
          className="min-h-[44px] flex-1 resize-none bg-transparent py-[10px] text-[17px] leading-snug text-ink placeholder:text-ink-4 focus:outline-none"
        />
        {dictation.supported ? (
          <button
            type="button"
            onClick={dictation.toggle}
            aria-label={dictation.writing ? "Writing it down" : dictation.listening ? "Stop listening" : "Say it instead"}
            aria-busy={dictation.writing}
            data-voice={dictation.mode}
            aria-pressed={dictation.listening}
            className={`press grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors ${dictation.listening ? "bg-fern-wash text-fern" : "text-ink-3 hover:bg-paper-2"}`}
          >
            {dictation.writing ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-fern border-t-transparent" aria-hidden /> : <Icon name="mic" size={21} />}
          </button>
        ) : null}
        <button
          type="submit"
          disabled={!text.trim() || busy}
          aria-label="Send"
          className="press grid h-11 w-11 shrink-0 place-items-center rounded-full bg-fern text-paper transition-opacity disabled:opacity-35"
        >
          {busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-paper border-t-transparent" aria-hidden /> : <Icon name="send" size={19} strokeWidth={2} />}
        </button>
      </div>
    </form>
  );
}

/* ── Answers ───────────────────────────────────────────────────────────────────────────────────── */

/** The next Friday after today (a sensible default evening for a date). */
export function nextFriday(today: IsoDate): IsoDate {
  for (let i = 1; i <= 7; i++) {
    const d = addDays(today, i);
    if (weekdayOf(d) === "FR") return d;
  }
  return addDays(today, 7);
}

function EventLine({ item }: { item: CalItem }) {
  const { memberById } = useHousehold();
  const who = memberById(item.who);
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className="w-[62px] shrink-0 text-[13.5px] font-semibold tabular text-ink-2">{item.start ? formatTime(item.start) : "All day"}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15.5px] leading-snug text-ink">{item.title}</span>
        {item.location ? <span className="block truncate text-[13px] text-ink-3">{item.location}</span> : null}
      </span>
      {who ? (
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: `var(--color-${who.ink})` }} title={who.display_name} aria-label={`For ${who.display_name}`} />
      ) : null}
    </li>
  );
}

export function IdeaCard({ idea, date, wide = false }: { idea: AskIdea; date?: IsoDate | null; wide?: boolean }) {
  const { insert, update, today, snap } = useHousehold();
  const toast = useToast();
  const [planning, setPlanning] = useState(false);
  const saved = idea.saved || snap.notes.some((n) => !n.deleted_at && n.kind === "date_idea" && n.title.toLowerCase() === idea.title.toLowerCase());
  const on = date ?? nextFriday(today);
  return (
    <li className={`card flex shrink-0 snap-start flex-col overflow-hidden ${wide ? "w-full" : "w-[232px]"}`} data-testid="idea-card">
      <Art kind={idea.art} className="block aspect-[16/10] w-full" />
      <div className="flex flex-1 flex-col px-4 pt-3 pb-4">
        <p className="text-[16.5px] font-semibold leading-snug text-ink">{idea.title}</p>
        <p className="mt-0.5 text-[13px] text-ink-3">{saved ? "On your idea list" : "An idea to try"}</p>
        <div className="mt-auto flex gap-2 pt-3">
          <button onClick={() => setPlanning(true)} className="press h-10 flex-1 rounded-full bg-ink px-3 text-[14px] font-semibold text-paper">
            Plan it
          </button>
          {!saved ? (
            <button
              onClick={() => {
                const n = insert("notes", { kind: "date_idea", title: idea.title, body: null, on_date: null, is_private: false });
                toast({ text: "Saved to your ideas.", tone: "ok", action: { label: "Undo", run: () => update("notes", n, { deleted_at: new Date().toISOString() }) } });
              }}
              aria-label={`Save idea: ${idea.title}`}
              className="press grid h-10 w-10 place-items-center rounded-full border border-crease-2 text-ink-2 hover:border-ink-4"
            >
              <Icon name="heart" size={18} />
            </button>
          ) : null}
        </div>
      </div>
      {planning ? <ReminderSheet onClose={() => setPlanning(false)} initial={{ title: idea.title, kind: "event", remind_on: on, remind_time: "19:00", end_time: "21:00" }} /> : null}
    </li>
  );
}

export function FreeEvenings({ dates, title = "Free evenings" }: { dates: IsoDate[]; title?: string }) {
  const { today } = useHousehold();
  const [plan, setPlan] = useState<IsoDate | null>(null);
  if (!dates.length) return null;
  return (
    <div className="card px-4 py-3.5" data-testid="ask-free">
      <p className="mb-2 text-[14px] font-semibold text-ink-2">{title}</p>
      <div className="flex flex-wrap gap-2">
        {dates.map((d) => (
          <button key={d} onClick={() => setPlan(d)} className="press inline-flex h-10 items-center gap-1.5 rounded-full bg-fern-wash px-4 text-[14px] font-semibold text-fern">
            <Icon name="heart" size={15} /> {formatDay(d, today)}
          </button>
        ))}
      </div>
      {plan ? <ReminderSheet onClose={() => setPlan(null)} initial={{ title: "Date night", kind: "event", remind_on: plan, remind_time: "19:00", end_time: "21:00" }} /> : null}
    </div>
  );
}

/** True once every name is on the shopping list and not yet bought. */
function useOnList(names: string[]) {
  const { snap } = useHousehold();
  const open = new Set(snap.items.filter((i) => !i.deleted_at && !i.purchased).map((i) => i.name.trim().toLowerCase()));
  return names.every((n) => open.has(n.toLowerCase()));
}

/** A dinner idea: what it is, what you still need, and one tap to put that on the shopping list. */
function MealCard({ meal, missing }: { meal: Meal; missing: string[] }) {
  const add = useAddShopping();
  const covered = useOnList(meal.ingredients);
  return (
    <li className="card flex w-[248px] shrink-0 snap-start flex-col overflow-hidden" data-testid="meal-card">
      <Art kind="cook" className="block aspect-[16/9] w-full" />
      <div className="flex flex-1 flex-col px-4 pt-3 pb-4">
        <p className="text-[16.5px] font-semibold leading-snug text-ink">{meal.title}</p>
        <p className="mt-0.5 text-[13px] text-ink-3">{meal.quick ? "About 30 minutes" : "Takes a little longer"}</p>
        <p className="mt-2 line-clamp-2 text-[13.5px] leading-snug text-ink-2">{meal.ingredients.join(", ")}</p>
        <div className="mt-auto pt-3">
          {covered ? (
            <p className="inline-flex h-10 items-center gap-1.5 text-[14px] font-semibold text-fern">
              <Icon name="check" size={16} strokeWidth={2.4} /> All on the list
            </p>
          ) : (
            <button onClick={() => add(missing.join(", "))} className="press inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-ink px-3 text-[14px] font-semibold text-paper">
              <Icon name="cart" size={16} /> Add {missing.length === meal.ingredients.length ? "ingredients" : `the ${missing.length} we need`}
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

/** Usual items that ran out: add them back one at a time, or all at once. */
function Restock({ names }: { names: string[] }) {
  const add = useAddShopping();
  const { snap } = useHousehold();
  const open = new Set(snap.items.filter((i) => !i.deleted_at && !i.purchased).map((i) => i.name.trim().toLowerCase()));
  const left = names.filter((n) => !open.has(n.toLowerCase()));
  return (
    <div className="card px-4 py-3.5" data-testid="ask-restock">
      <div className="flex flex-wrap gap-2">
        {names.map((n) => {
          const on = !left.includes(n);
          return (
            <button key={n} disabled={on} onClick={() => add(n)} aria-label={on ? `${n} is on the list` : `Add ${n}`} className={`press inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-semibold ${on ? "bg-fern-wash text-fern" : "border border-crease-2 bg-paper text-ink-2 hover:border-ink-4"}`}>
              <Icon name={on ? "check" : "plus"} size={15} strokeWidth={2.2} /> {n}
            </button>
          );
        })}
      </div>
      {left.length > 1 ? (
        <button onClick={() => add(left.join(", "))} className="press mt-3 inline-flex h-11 items-center gap-1.5 rounded-full bg-ink px-5 text-[14.5px] font-semibold text-paper">
          Add all {left.length}
        </button>
      ) : null}
    </div>
  );
}

export function AnswerCards({ answer }: { answer: AskAnswer }) {
  const { today } = useHousehold();
  return (
    <div className="space-y-3" data-testid="ask-answer">
      {answer.days?.map((d) => (
        <div key={d.date} className="card px-4 py-3">
          <p className="flex items-baseline justify-between text-[14px] font-semibold text-ink-2">
            <span>{formatDay(d.date, today)}</span>
            <Link href={`/our-time?view=day&d=${d.date}`} className="text-[13px] font-semibold text-fern">
              Open
            </Link>
          </p>
          {d.items.length ? (
            <ul className="divide-y divide-crease">
              {d.items.map((i) => (
                <EventLine key={i.key} item={i} />
              ))}
            </ul>
          ) : (
            <p className="py-2 text-[15px] text-ink-3">Nothing planned.</p>
          )}
        </div>
      ))}
      {answer.free?.length && answer.intent !== "idea" ? <FreeEvenings dates={answer.free} title="Free evenings for a plan" /> : null}
      {answer.ideas?.length ? (
        <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1" aria-label="Ideas">
          {answer.ideas.map((i) => (
            <IdeaCard key={i.title} idea={i} date={answer.free?.[0]} />
          ))}
        </ul>
      ) : null}
      {answer.intent === "idea" && answer.free?.length ? <FreeEvenings dates={answer.free} title="You're both free" /> : null}
      {answer.tasks?.length ? (
        <div className="card px-4">
          <ul className="divide-y divide-crease">
            {answer.tasks.map((t) => (
              <TaskRow key={t.id} task={t} />
            ))}
          </ul>
        </div>
      ) : null}
      {answer.shopping ? (
        <Link href="/our-home?tab=shopping" className="card press flex items-center gap-3 px-4 py-3.5">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-walnut-wash text-walnut">
            <Icon name="cart" size={20} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-semibold text-ink">{answer.shopping.count ? `${answer.shopping.count} on the shopping list` : "Shopping list"}</span>
            <span className="block truncate text-[13.5px] text-ink-3">{answer.shopping.names.join(", ") || "Nothing on it yet"}</span>
          </span>
          <Icon name="chevron" className="text-ink-4" />
        </Link>
      ) : null}
      {answer.bills?.length ? (
        <div className="card px-4">
          <ul className="divide-y divide-crease">
            {answer.bills.map((b) => (
              <ReminderRow key={b.reminder.id} reminder={b.reminder} on={b.on} />
            ))}
          </ul>
        </div>
      ) : null}
      {answer.meals?.length ? (
        <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1" aria-label="Dinner ideas">
          {answer.meals.map((m) => (
            <MealCard key={m.meal.title} meal={m.meal} missing={m.missing} />
          ))}
        </ul>
      ) : null}
      {answer.restock?.length ? <Restock names={answer.restock} /> : null}
      {answer.plan ? (
        <Link href="/our-time/plan" className="press inline-flex h-11 items-center gap-1.5 rounded-full bg-ink px-5 text-[14.5px] font-semibold text-paper">
          <Icon name="calendar" size={17} /> Plan the week together
        </Link>
      ) : null}
    </div>
  );
}
