import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/Brand";

export const metadata: Metadata = { title: "Privacy", description: "What TwoFold keeps, who can see it, and what the AI sees." };

const SECTIONS: { h: string; p: React.ReactNode }[] = [
  {
    h: "Who can see your household",
    p: "Only the people in it. Every row in the database is locked to its household, and the database itself checks that on every read and write, not just the app. An invitation link lets one person join, once, within seven days.",
  },
  {
    h: "Private notes",
    p: "A note marked “Only me” is visible to the person who wrote it and nobody else, your partner included. It doesn't appear in the shared history either.",
  },
  {
    h: "What the AI sees",
    p: (
      <>
        When you use the Brain, the text you typed is sent to our AI provider (OpenAI) to be sorted, along with today&apos;s date and, if you allow it in Settings, the first names and ages of the people in your household. Never your email, never anything else in your household. Under the provider&apos;s API terms, that text isn&apos;t used to train their models. If the AI is unavailable, TwoFold sorts it on our own server or on your device instead. The AI only suggests: anything involving money, the shared calendar or your partner waits for you to confirm, and everything it files can be undone.
      </>
    ),
  },
  {
    h: "What we keep",
    p: "Your email and password (handled by our database provider, Supabase; we never see the password), your name, and what you add: tasks, lists, reminders, notes and what you've told the Brain. We keep a count of AI requests to keep costs fair. No ads, no selling data, no tracking pixels.",
  },
  {
    h: "The demo",
    p: "The demo household lives only in your browser's storage. Nothing typed there is sent anywhere unless the site owner has switched on AI for the demo, in which case it's handled as above, with only the demo's made-up names.",
  },
  {
    h: "Leaving",
    p: "Settings → Delete my account removes your account and your private notes immediately. If you were the only member, the household goes with it. If your partner stays, the shared things stay with them.",
  },
];

export default function PrivacyPage() {
  return (
    <div className="grain min-h-dvh">
      <header className="mx-auto max-w-3xl px-5 pt-6 sm:px-8">
        <Link href="/" aria-label="TwoFold home">
          <Wordmark size={21} />
        </Link>
      </header>
      <main className="mx-auto max-w-3xl px-5 pb-20 pt-12 sm:px-8">
        <h1 className="display mb-3 text-[40px] sm:text-[52px]">
          Your life, <span className="italic text-fern">kept between you.</span>
        </h1>
        <p className="mb-12 max-w-xl text-[17px] text-ink-2">TwoFold holds the details of a home. Here&apos;s plainly what happens to them.</p>
        <div className="space-y-10">
          {SECTIONS.map((s) => (
            <section key={s.h} className="grid gap-2 border-t border-crease pt-5 sm:grid-cols-[200px_1fr] sm:gap-8">
              <h2 className="display text-[21px]">{s.h}</h2>
              <p className="text-[15.5px] leading-relaxed text-ink-2">{s.p}</p>
            </section>
          ))}
        </div>
        <p className="mt-14 text-[13px] text-ink-3">Last updated 2 December 2026.</p>
      </main>
    </div>
  );
}
