"use client";
import Link from "next/link";
import { Wordmark } from "./Brand";
import { getMode } from "./household";
import { useClientValue } from "@/lib/useClient";

/** Top bar for the public site. Someone who already uses TwoFold on this device gets a way straight back in. */
export function LandingNav() {
  const inside = useClientValue(() => getMode() !== null, false);
  return (
    <header className="mx-auto flex max-w-6xl items-center justify-between px-5 pt-5 sm:px-8 sm:pt-7">
      <Link href="/" aria-label="TwoFold home">
        <Wordmark size={22} />
      </Link>
      <nav className="flex items-center gap-5 text-[14.5px]" aria-label="Account">
        {inside ? (
          <Link href="/home" className="inline-flex h-10 items-center rounded-full bg-ink px-4 font-medium text-paper hover:bg-ink-2">
            Open TwoFold
          </Link>
        ) : (
          <>
            <Link href="/demo" className="hidden text-ink-2 hover:text-ink sm:inline">
              Demo
            </Link>
            <Link href="/signin" className="inline-flex h-10 items-center rounded-full border border-crease-2 px-4 font-medium text-ink hover:bg-paper">
              Sign in
            </Link>
          </>
        )}
      </nav>
    </header>
  );
}
