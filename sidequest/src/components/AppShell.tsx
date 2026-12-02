"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

const TABS: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Today", icon: "home" },
  { href: "/saved", label: "Saved", icon: "bookmark" },
  { href: "/hunt", label: "Hunt", icon: "magnifier" },
  { href: "/jacket", label: "Jacket", icon: "jacket" },
  { href: "/family", label: "Family", icon: "family" },
];

/** Phone-first frame: content column capped for desktop, tab bar in the thumb zone. */
export function AppShell({ children, hideTabs = false }: { children: ReactNode; hideTabs?: boolean }) {
  const path = usePathname();
  return (
    <div className="mx-auto min-h-dvh max-w-[520px]">
      <main className={hideTabs ? "" : "pb-28"}>{children}</main>
      {hideTabs ? null : (
        <nav aria-label="Main" className="no-print safe-bottom fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[520px] px-3">
          <ul className="flex items-stretch justify-between rounded-[26px] border-[1.5px] border-pine bg-cream px-1.5 py-1.5">
            {TABS.map((t) => {
              const on = t.href === "/" ? path === "/" : path.startsWith(t.href);
              return (
                <li key={t.href} className="flex-1">
                  <Link
                    href={t.href}
                    aria-current={on ? "page" : undefined}
                    className={`flex flex-col items-center gap-0.5 rounded-[20px] py-2 text-[11px] font-bold tracking-wide transition-colors ${on ? "bg-pine text-cream" : "text-pine-2"}`}
                  >
                    <Icon name={t.icon} size={22} />
                    {t.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
}

export function PageHeader({ title, kicker, back, right }: { title: string; kicker?: string; back?: string; right?: ReactNode }) {
  return (
    <header className="px-5 pb-2 pt-[max(env(safe-area-inset-top),18px)]">
      <div className="flex items-center justify-between gap-3">
        {back ? (
          <Link href={back} aria-label="Back" className="chip grid h-11 w-11 place-items-center rounded-full">
            <Icon name="back" />
          </Link>
        ) : (
          <span />
        )}
        {right}
      </div>
      {kicker ? <p className="mt-3 text-[15px] font-semibold text-pine-3">{kicker}</p> : null}
      <h1 className="font-display mt-1 text-[38px] leading-[1.02]">{title}</h1>
    </header>
  );
}
