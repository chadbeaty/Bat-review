import type { Metadata } from "next";
import Link from "next/link";
import { Mark, Wordmark } from "@/components/Brand";
import { LandingNav } from "@/components/LandingNav";
import { parseLocally } from "@/lib/ai/local";
import { DESTINATION_LABEL, destinationFor, NOTE_KIND, TYPE_LABEL, US_KINDS } from "@/lib/ai/route";
import { describeRecurrence, formatDay, formatTime, nowIn } from "@/lib/dates";

/*
  Landing page, "the note on the counter". The hero is a real brain dump and, below its crease, what TwoFold's own
  sorter actually made of it (computed here on the server from the same code the app runs, refreshed daily). Then a
  letter about the invisible list, the five rooms as panels of one folded map, two inks, and the rules the AI follows.
*/

export const revalidate = 86400;
export const metadata: Metadata = { alternates: { canonical: "/" } };

const DUMP = "Out of milk and diapers. Iris has a dentist appointment Thursday at 3. Theo needs to call about the water heater. We should plan a date night next weekend.";

function sorted() {
  const now = nowIn("America/Chicago");
  const ctx = { today: now.date, now: now.time, weekday: now.weekday, me: "Maya", partner: "Theo", people: [{ name: "Iris", kind: "child" as const, age: 6 }] };
  return parseLocally(DUMP, ctx).items.map((i) => {
    const dest = destinationFor(i);
    const kind = NOTE_KIND[i.type];
    const where = dest === "notes" && kind && US_KINDS.includes(kind) ? "Us" : DESTINATION_LABEL[dest];
    const when = [i.due_date ? formatDay(i.due_date, now.date) : null, formatTime(i.due_time) || null, describeRecurrence(i.recurrence) || null].filter(Boolean).join(" · ");
    const who = i.owner === "partner" ? "T" : i.owner === "me" ? "M" : null;
    return { title: i.title, label: TYPE_LABEL[i.type], where, when, who };
  });
}

const ROOMS = [
  { name: "Home", tone: "var(--color-fern)", line: "This morning's brief", detail: "What's on today, what needs both of you, what's coming this week. Read it over coffee." },
  { name: "The Brain", tone: "var(--color-ink)", line: "Say anything", detail: "Type or paste it the way you'd say it out loud. It splits it up and files each piece." },
  { name: "Our Home", tone: "var(--color-walnut)", line: "Tasks and lists", detail: "Chores with owners and due dates. Shopping sorted by aisle, with the usuals one tap away." },
  { name: "Our Time", tone: "var(--color-slate)", line: "One calendar line", detail: "Appointments, practices, birthdays, bills. Repeats roll forward on their own." },
  { name: "Us", tone: "var(--color-rose)", line: "The good stuff", detail: "Date ideas, shared goals, someday plans. Surprise notes stay hidden from the other one." },
];

const RULES = [
  { h: "It asks before it acts.", p: "Anything that costs money, lands on the shared calendar or puts something on your partner's plate waits for a yes. The small stuff can file itself, if you switch that on." },
  { h: "Nothing is lost.", p: "Your original words are kept with everything made from them. One tap undoes a whole capture." },
  { h: "Private means private.", p: "Notes marked “Only me” are invisible to your partner. Planning a birthday surprise is safe here." },
  { h: "No points, no scoreboard.", p: "You can see who's holding what, so it's easy to rebalance. Nobody gets graded." },
  { h: "Works with bad signal.", p: "Changes save on the phone and sync the moment you're back online. Your partner sees them within a second or two." },
];

const INKED = [
  { t: "Call about the water heater", w: "T", d: "Today" },
  { t: "Sign Iris's field trip form", w: "M", d: "Fri" },
  { t: "Change the furnace filter", w: "T", d: "Every 3 months" },
  { t: "Book Sol's checkup", w: "M", d: "" },
  { t: "Return the library books", w: null, d: "Sat" },
];

function Initial({ who, size = 26 }: { who: string | null; size?: number }) {
  if (!who) {
    return (
      <span className="grid place-items-center" style={{ width: size, height: size }} title="Either of you">
        <Mark size={size - 6} />
      </span>
    );
  }
  const fern = who === "M";
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full font-serif italic"
      style={{ width: size, height: size, fontSize: size * 0.55, background: fern ? "var(--color-fern-wash)" : "var(--color-walnut-wash)", color: fern ? "var(--color-fern)" : "var(--color-walnut)" }}
    >
      {who}
    </span>
  );
}

export default function Landing() {
  const items = sorted();
  return (
    <div className="grain overflow-x-clip">
      <LandingNav />

      {/* Hero: the note, written and then sorted. */}
      <section className="mx-auto grid max-w-6xl gap-12 px-5 pb-20 pt-10 sm:px-8 md:grid-cols-[1.05fr_1fr] md:items-center md:gap-14 md:pt-16 lg:pb-28">
        <div>
          <h1 className="display text-[46px] leading-[1.02] sm:text-[64px] lg:text-[76px]">
            Less mental load.
            <br />
            <span className="italic text-fern">More life together.</span>
          </h1>
          <p className="mt-6 max-w-[34rem] text-[17px] leading-relaxed text-ink-2 sm:text-[18px]">
            TwoFold is the shared brain for two people running one home. Say what&apos;s on your mind the way you&apos;d tell each other. It turns it into tasks, lists, reminders and plans you both see, the moment it&apos;s said.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
            <Link href="/signin?mode=signup" className="inline-flex h-12 items-center rounded-full bg-ink px-6 text-[15.5px] font-medium text-paper transition-colors hover:bg-ink-2">
              Start your household
            </Link>
            <Link href="/demo" className="text-[15.5px] text-ink underline decoration-crease-2 decoration-2 underline-offset-[6px] hover:decoration-fern">
              Walk around the demo home first
            </Link>
          </div>
        </div>

        <figure className="relative mx-auto w-full max-w-[470px]">
          <div className="sheet unfold overflow-hidden shadow-[var(--shadow-lift)] md:rotate-[1.2deg]">
            <div className="bg-paper-2 px-6 pb-5 pt-5">
              <p className="eyebrow mb-1 flex items-center gap-2">
                <Initial who="M" size={20} /> Maya, on the way to work
              </p>
              <p className="ruled font-serif text-[19px] italic text-ink-2">{DUMP}</p>
            </div>
            <div className="crease" aria-hidden />
            <ul className="divide-y divide-crease px-6 pb-3">
              {items.map((i, n) => (
                <li key={n} className="settle flex items-center gap-3 py-3" style={{ animationDelay: `${0.5 + n * 0.12}s` }}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15.5px] text-ink">{i.title}</span>
                    <span className="block text-[12.5px] text-ink-3">
                      {i.label} → {i.where}
                      {i.when ? ` · ${i.when}` : ""}
                    </span>
                  </span>
                  {i.who ? <Initial who={i.who} size={24} /> : null}
                </li>
              ))}
            </ul>
          </div>
          <figcaption className="mt-4 text-center text-[12.5px] text-ink-3 md:text-left">Real output from TwoFold&apos;s sorter, worked out fresh for today&apos;s date.</figcaption>
        </figure>
      </section>

      {/* The letter. */}
      <section className="border-y border-crease bg-paper">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-20 sm:px-8 md:grid-cols-[220px_1fr] md:py-28">
          <p className="eyebrow md:pt-3">A note on the counter</p>
          <div className="max-w-[40rem] font-serif text-[21px] leading-[1.6] text-ink sm:text-[24px]">
            <p>Dear both of you,</p>
            <p className="mt-5">
              Somebody in your house is carrying a list in their head. The dentist. The permission slip. The furnace filter. The gift for Saturday&apos;s party. The fact that you&apos;re out of coffee. It&apos;s invisible work, it&apos;s heavy, and it tends to land on one of you.
            </p>
            <p className="mt-5">
              TwoFold moves that list out of one head and onto one page you share. Not to keep score. <span className="italic text-fern">So neither of you has to be the one who remembers everything.</span>
            </p>
          </div>
        </div>
      </section>

      {/* Five rooms, panels of one folded map. */}
      <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8 md:py-28">
        <h2 className="display max-w-2xl text-[36px] sm:text-[46px]">
          Five rooms. <span className="italic">One folded page.</span>
        </h2>
        <p className="mt-4 max-w-xl text-[16.5px] text-ink-2">Everything in TwoFold lives in one of five places, so you always know where to look and so does your partner.</p>
        <ol className="mt-12 grid overflow-hidden rounded-[var(--radius-lg)] border border-crease md:grid-cols-5">
          {ROOMS.map((r, i) => (
            <li
              key={r.name}
              className="relative border-crease px-5 pb-7 pt-6 max-md:border-b max-md:last:border-b-0 md:border-r md:last:border-r-0"
              style={{ background: i % 2 ? "linear-gradient(100deg, #f1ebe0, var(--color-paper) 70%)" : "linear-gradient(100deg, var(--color-paper), #f4eee4)" }}
            >
              <span className="absolute inset-x-0 top-0 h-[3px]" style={{ background: r.tone }} aria-hidden />
              <h3 className="display text-[24px]" style={{ color: r.tone }}>
                {r.name}
              </h3>
              <p className="mt-1 text-[14px] font-medium text-ink">{r.line}</p>
              <p className="mt-3 text-[14px] leading-relaxed text-ink-2">{r.detail}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Two inks. */}
      <section className="mx-auto grid max-w-6xl gap-12 px-5 pb-20 sm:px-8 md:grid-cols-[1fr_1.1fr] md:items-center md:pb-28">
        <div>
          <h2 className="display text-[36px] sm:text-[46px]">
            Two people. <span className="italic text-walnut">Two inks.</span>
          </h2>
          <p className="mt-5 max-w-md text-[16.5px] leading-relaxed text-ink-2">
            Each of you writes in your own color, so at a glance you can see who added what, who&apos;s got what, and what&apos;s still up for grabs. When one of you takes something on, the other sees it a second later.
          </p>
          <p className="mt-4 max-w-md text-[16.5px] leading-relaxed text-ink-2">Hand something over and it asks first. Nobody wakes up to a chore they didn&apos;t agree to.</p>
        </div>
        <div className="sheet px-5 py-2" aria-label="Example shared task list">
          <ul className="divide-y divide-crease">
            {INKED.map((t) => (
              <li key={t.t} className="flex items-center gap-3 py-3">
                <span className="h-[18px] w-[18px] shrink-0 rounded-[5px] border-[1.5px] border-crease-2" aria-hidden />
                <span className="min-w-0 flex-1 text-[15px]">
                  {t.t}
                  {t.d ? <span className="block text-[12.5px] text-ink-3">{t.d}</span> : null}
                </span>
                <Initial who={t.w} />
              </li>
            ))}
          </ul>
          <div className="crease -mx-5 mt-1" aria-hidden />
          <p className="flex flex-wrap items-center gap-x-5 gap-y-2 pb-3 text-[13px] text-ink-2">
            <span className="flex items-center gap-2">
              <Initial who="M" size={20} /> Maya has 2
            </span>
            <span className="flex items-center gap-2">
              <Initial who="T" size={20} /> Theo has 2
            </span>
            <span className="flex items-center gap-2">
              <Initial who={null} size={20} /> 1 for whoever gets there first
            </span>
          </p>
        </div>
      </section>

      {/* The rules it follows. */}
      <section className="bg-ink text-paper">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 md:py-28">
          <h2 className="display max-w-2xl text-[36px] sm:text-[46px]">
            An assistant with <span className="italic" style={{ color: "#a9c2a9" }}>good manners.</span>
          </h2>
          <dl className="mt-12 border-t border-white/15">
            {RULES.map((r) => (
              <div key={r.h} className="grid gap-2 border-b border-white/15 py-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:gap-10">
                <dt className="display text-[22px]">{r.h}</dt>
                <dd className="text-[15.5px] leading-relaxed text-paper/75">{r.p}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Phone + close. */}
      <section className="mx-auto grid max-w-6xl gap-10 px-5 py-20 sm:px-8 md:grid-cols-[1.3fr_1fr] md:items-end md:py-28">
        <div>
          <h2 className="display text-[40px] leading-[1.05] sm:text-[58px]">
            Put it on paper.
            <br />
            <span className="italic text-fern">Together.</span>
          </h2>
          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
            <Link href="/signin?mode=signup" className="inline-flex h-12 items-center rounded-full bg-ink px-6 text-[15.5px] font-medium text-paper transition-colors hover:bg-ink-2">
              Start your household
            </Link>
            <Link href="/demo" className="text-[15.5px] text-ink underline decoration-crease-2 decoration-2 underline-offset-[6px] hover:decoration-fern">
              Try the demo
            </Link>
          </div>
        </div>
        <p className="text-[15px] leading-relaxed text-ink-2 md:border-l md:border-crease md:pl-8">
          Lives on your phone&apos;s home screen like any other app. On iPhone, open it in Safari, tap Share, then Add to Home Screen. On Android, your browser offers to install it.
        </p>
      </section>

      <footer className="border-t border-crease">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-[13.5px] text-ink-3 sm:px-8">
          <Wordmark size={19} />
          <nav className="flex gap-5" aria-label="Footer">
            <Link href="/privacy" className="hover:text-ink">
              Privacy
            </Link>
            <Link href="/signin" className="hover:text-ink">
              Sign in
            </Link>
            <Link href="/demo" className="hover:text-ink">
              Demo
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
