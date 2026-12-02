"use client";
import Link from "next/link";
import { useEffect } from "react";
import { Mark } from "@/components/Brand";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="grain flex min-h-dvh flex-col items-center justify-center px-8 text-center">
      <Mark size={44} className="mb-6" />
      <h1 className="display mb-2 text-[32px]">Something tore.</h1>
      <p className="mb-8 max-w-sm text-ink-2">That screen hit a problem. Anything you saved is safe; changes waiting to sync will send once things are working.</p>
      <div className="flex gap-3">
        <button onClick={reset} className="inline-flex h-11 items-center rounded-full bg-ink px-5 font-medium text-paper hover:bg-ink-2">
          Try again
        </button>
        <Link href="/home" className="inline-flex h-11 items-center rounded-full border border-crease-2 px-5 font-medium hover:bg-paper-2">
          Go home
        </Link>
      </div>
    </main>
  );
}
