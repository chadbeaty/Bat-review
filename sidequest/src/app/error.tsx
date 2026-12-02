"use client";

import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="mx-auto grid min-h-dvh max-w-[520px] place-items-center px-6 text-center">
      <div>
        <h1 className="font-display text-[38px] leading-none">Well, that fizzled.</h1>
        <p className="mt-3 text-pine-2">Something broke on our side. Your family and history are safe on this phone.</p>
        <button type="button" onClick={reset} className="mt-6 rounded-full bg-pine px-6 py-3.5 font-bold text-cream">
          Try again
        </button>
      </div>
    </main>
  );
}
