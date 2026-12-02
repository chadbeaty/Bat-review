import Link from "next/link";
import { Wordmark } from "./Brand";

/*
  The frame for sign-in, onboarding and invitations: one folded note on the linen counter. The left half carries a
  line of context in the serif; the right half is the form. On a phone the halves stack with a crease between them.
*/

export function PaperPage({ aside, children, wide = false }: { aside: React.ReactNode; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="grain flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 pt-5 sm:px-8 sm:pt-7">
        <Link href="/" aria-label="TwoFold home">
          <Wordmark size={21} />
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 items-start px-4 py-6 sm:items-center sm:px-8 sm:py-10">
        <div className={`unfold sheet grid w-full overflow-hidden ${wide ? "md:grid-cols-[minmax(0,0.8fr)_auto_minmax(0,1.2fr)]" : "md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]"}`}>
          <div className="bg-paper-2 px-6 py-7 sm:px-9 sm:py-10">{aside}</div>
          <div className="crease md:hidden" aria-hidden />
          <div className="crease-v hidden md:block" aria-hidden />
          <div className="px-6 pb-8 pt-2 sm:px-9 md:py-10">{children}</div>
        </div>
      </main>
      <footer className="mx-auto w-full max-w-5xl px-5 pb-6 text-[12.5px] text-ink-3 sm:px-8">
        <Link href="/privacy" className="hover:text-ink">
          Privacy
        </Link>
      </footer>
    </div>
  );
}

export function FormError({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-md bg-alert-wash px-3 py-2 text-[14px] text-alert">
      {children}
    </p>
  );
}
