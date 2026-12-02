import Link from "next/link";
import { Mark } from "@/components/Logo";

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-[520px] place-items-center px-6 text-center">
      <div>
        <Mark size={64} className="mx-auto" />
        <h1 className="font-display mt-6 text-[40px] leading-none">Wrong turn.</h1>
        <p className="mt-3 text-pine-2">This page took a sidequest of its own.</p>
        <Link href="/" className="mt-6 inline-block rounded-full bg-pine px-6 py-3.5 font-bold text-cream">
          Back to the button
        </Link>
      </div>
    </main>
  );
}
