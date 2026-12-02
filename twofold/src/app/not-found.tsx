import Link from "next/link";
import { Mark } from "@/components/Brand";

export default function NotFound() {
  return (
    <main className="grain flex min-h-dvh flex-col items-center justify-center px-8 text-center">
      <Mark size={44} className="mb-6 -rotate-6" />
      <h1 className="display mb-2 text-[34px]">
        This page got <span className="italic text-fern">misplaced.</span>
      </h1>
      <p className="mb-8 max-w-sm text-ink-2">Like the spare key. It isn&apos;t where it should be.</p>
      <Link href="/home" className="inline-flex h-11 items-center rounded-full bg-ink px-5 font-medium text-paper hover:bg-ink-2">
        Back to our household
      </Link>
    </main>
  );
}
