"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell, PageHeader } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { LocationPicker } from "@/components/LocationPicker";
import { AccountPanel } from "@/components/AccountPanel";
import { useToast } from "@/components/Toast";
import { DISLIKES, INTERESTS, newId, type Household, type Member } from "@/lib/household";
import { BUDGETS, BUDGET_LABEL } from "@/lib/quests/types";
import { getState, resetAll, saveHousehold, useHydrated, useStore } from "@/lib/store/store";
import { allowPremium, refreshPlaces, refreshWeather } from "@/lib/context";
import { ensureUser, supabase } from "@/lib/supabase/client";
import { track } from "@/lib/analytics";

const FREE_MEMBER_LIMIT = 6;

export default function Family() {
  const hydrated = useHydrated();
  if (!hydrated) return <AppShell><div /></AppShell>;
  return <FamilyEditor />;
}

function FamilyEditor() {
  const plan = useStore((s) => s.plan);
  const router = useRouter();
  const [h, setH] = useState<Household | null>(() => getState().household ?? null);
  const [dirty, setDirty] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const toast = useToast();
  const premium = allowPremium(plan);

  if (!h) {
    return (
      <AppShell>
        <PageHeader title="Your family" />
        <div className="px-5">
          <Link href="/welcome" className="mt-6 inline-block rounded-full bg-pine px-5 py-3 font-bold text-cream">
            Set up your crew
          </Link>
        </div>
      </AppShell>
    );
  }

  const edit = (patch: Partial<Household>) => {
    setH({ ...h, ...patch });
    setDirty(true);
  };
  const setMember = (id: string, patch: Partial<Member>) => edit({ members: h.members.map((m) => (m.id === id ? { ...m, ...patch } : m)) });
  const canAdd = premium || h.members.length < FREE_MEMBER_LIMIT;

  function save() {
    saveHousehold(h!);
    setDirty(false);
    toast("Saved. Your next deal uses this.");
    track("family_updated", { members: h!.members.length });
    void refreshWeather(true);
    void refreshPlaces(true);
  }

  return (
    <AppShell>
      <PageHeader title="Your family" kicker="Everything here shapes what Sidequest deals you." />

      <section className="mt-4 px-4">
        <h2 className="mb-2 px-1 text-[13px] font-bold text-pine-3">The crew</h2>
        <ul className="space-y-2">
          {h.members.map((m, i) => {
            const label = m.name || (m.kind === "child" ? `Kid, ${m.age}` : i === 0 ? "You" : "Grown-up");
            const isOpen = open === m.id;
            return (
              <li key={m.id} className="rounded-[22px] border-[1.5px] border-pine bg-cream">
                <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : m.id)} className="flex w-full items-center justify-between px-4 py-3.5 text-left">
                  <span>
                    <span className="font-display text-[20px]">{label}</span>
                    <span className="ml-2 text-[13px] text-pine-3">{m.kind === "child" ? `age ${m.age}` : "grown-up"}</span>
                  </span>
                  <Icon name={isOpen ? "minus" : "plus"} size={18} />
                </button>
                {isOpen ? (
                  <div className="border-t border-pine/10 px-4 pb-4 pt-3">
                    <label className="block text-[13px] font-bold text-pine-3" htmlFor={`n-${m.id}`}>
                      Name (stays private)
                    </label>
                    <input id={`n-${m.id}`} value={m.name} maxLength={40} onChange={(e) => setMember(m.id, { name: e.target.value })} className="mt-1 h-12 w-full rounded-[14px] bg-oat-2 px-3 outline-none" />
                    {m.kind === "child" ? (
                      <div className="mt-3 flex items-center justify-between">
                        <span className="text-[14px] font-semibold">Age</span>
                        <div className="flex items-center gap-3">
                          <button type="button" aria-label="Younger" onClick={() => setMember(m.id, { age: Math.max(0, (m.age ?? 5) - 1) })} className="chip grid h-10 w-10 place-items-center rounded-full">
                            <Icon name="minus" size={16} />
                          </button>
                          <span className="font-display w-8 text-center text-[24px]">{m.age}</span>
                          <button type="button" aria-label="Older" onClick={() => setMember(m.id, { age: Math.min(17, (m.age ?? 5) + 1) })} className="chip grid h-10 w-10 place-items-center rounded-full">
                            <Icon name="plus" size={16} />
                          </button>
                        </div>
                      </div>
                    ) : null}
                    <p className="mt-3 text-[13px] font-bold text-pine-3">{m.name || "They"} love{m.name ? "s" : ""}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {INTERESTS.map((x) => {
                        const on = m.interests.includes(x.id);
                        return (
                          <button key={x.id} type="button" aria-pressed={on} onClick={() => setMember(m.id, { interests: on ? m.interests.filter((y) => y !== x.id) : [...m.interests, x.id] })} className="chip rounded-full px-3 py-1.5 text-[13px] font-semibold">
                            {x.label}
                          </button>
                        );
                      })}
                    </div>
                    {h.members.length > 1 ? (
                      <button type="button" onClick={() => edit({ members: h.members.filter((x) => x.id !== m.id) })} className="mt-4 text-[13px] font-bold text-persimmon-deep">
                        Remove from crew
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
        <div className="mt-2 flex flex-wrap gap-2">
          {canAdd ? (
            <>
              <button type="button" onClick={() => { const id = newId(); edit({ members: [...h.members, { id, kind: "child", name: "", age: 5, interests: [] }] }); setOpen(id); }} className="chip inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-[14px] font-bold">
                <Icon name="plus" size={16} /> Kid
              </button>
              <button type="button" onClick={() => { const id = newId(); edit({ members: [...h.members, { id, kind: "adult", name: "", interests: [] }] }); setOpen(id); }} className="chip inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-[14px] font-bold">
                <Icon name="plus" size={16} /> Grown-up
              </button>
            </>
          ) : (
            <Link href="/upgrade" className="chip inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-[14px] font-bold">
              <Icon name="lock" size={16} /> More than {FREE_MEMBER_LIMIT} people is Plus
            </Link>
          )}
        </div>
      </section>

      <section className="mt-7 px-5">
        <h2 className="mb-2 text-[13px] font-bold text-pine-3">Family favorites</h2>
        <div className="flex flex-wrap gap-2">
          {INTERESTS.map((x) => {
            const on = h.interests.includes(x.id);
            return (
              <button key={x.id} type="button" aria-pressed={on} onClick={() => edit({ interests: on ? h.interests.filter((y) => y !== x.id) : [...h.interests, x.id] })} className="chip rounded-full px-3.5 py-2 text-[14px] font-semibold">
                {x.label}
              </button>
            );
          })}
        </div>
        <h2 className="mb-2 mt-6 text-[13px] font-bold text-pine-3">Hard nos</h2>
        <div className="flex flex-wrap gap-2">
          {DISLIKES.map((x) => {
            const on = h.dislikes.includes(x.id);
            return (
              <button key={x.id} type="button" aria-pressed={on} onClick={() => edit({ dislikes: on ? h.dislikes.filter((y) => y !== x.id) : [...h.dislikes, x.id] })} className="chip rounded-full px-3.5 py-2 text-[14px] font-semibold">
                {x.label}
              </button>
            );
          })}
        </div>
        <h2 className="mb-2 mt-6 text-[13px] font-bold text-pine-3">Usual budget</h2>
        <div className="flex flex-wrap gap-2">
          {BUDGETS.map((b) => (
            <button key={b} type="button" aria-pressed={h.budget === b} onClick={() => edit({ budget: b })} className="chip rounded-full px-3.5 py-2 text-[14px] font-semibold">
              {BUDGET_LABEL[b]}
            </button>
          ))}
        </div>
        <h2 className="mb-2 mt-6 text-[13px] font-bold text-pine-3">Travel radius</h2>
        <div className="flex flex-wrap gap-2">
          {[0, 1, 5, 10, 25].map((r) => (
            <button key={r} type="button" aria-pressed={h.radiusMiles === r} onClick={() => edit({ radiusMiles: r })} className="chip rounded-full px-3.5 py-2 text-[14px] font-semibold">
              {r === 0 ? "Home only" : `${r} mi`}
            </button>
          ))}
        </div>
        <h2 className="mb-2 mt-6 text-[13px] font-bold text-pine-3">Getting around</h2>
        <div className="flex flex-wrap gap-2">
          {(["car", "walk", "bike", "transit"] as const).map((t) => (
            <button key={t} type="button" aria-pressed={h.transport === t} onClick={() => edit({ transport: t })} className="chip rounded-full px-3.5 py-2 text-[14px] font-semibold">
              {t === "walk" ? "Walking" : t === "bike" ? "Bikes" : t === "transit" ? "Bus / train" : "Car"}
            </button>
          ))}
        </div>
        <h2 className="mb-2 mt-6 text-[13px] font-bold text-pine-3">Usually prefer</h2>
        <div className="flex flex-wrap gap-2">
          {(["either", "indoor", "outdoor"] as const).map((s) => (
            <button key={s} type="button" aria-pressed={h.setting === s} onClick={() => edit({ setting: s })} className="chip rounded-full px-3.5 py-2 text-[14px] font-semibold">
              {s === "either" ? "Either" : s === "indoor" ? "Indoors" : "Outdoors"}
            </button>
          ))}
        </div>
        <h2 id="where" className="mb-2 mt-6 scroll-mt-6 text-[13px] font-bold text-pine-3">
          Home base
        </h2>
        <LocationPicker value={h.location} onChange={(location) => edit({ location })} />
      </section>

      <section className="mt-9 px-4">
        <AccountPanel />
      </section>

      <section className="mt-6 px-4">
        <div className="rounded-[24px] border-[1.5px] border-pine bg-cream p-4">
          <h2 className="font-display text-[22px]">Tell us how it&rsquo;s going</h2>
          <p className="mt-1 text-[14px] text-pine-2">You&rsquo;re one of our first families. What would make this better?</p>
          <form
            className="mt-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const text = feedback.trim();
              if (!text) return;
              const sb = supabase();
              const uid = sb ? await ensureUser() : null;
              if (sb && uid) await sb.from("feedback").insert({ user_id: uid, message: text.slice(0, 2000) });
              track("feedback_sent", { length: text.length });
              setFeedback("");
              toast(sb && uid ? "Thank you. A real person reads every one." : "Thanks! (Saved once cloud is connected.)");
            }}
          >
            <label htmlFor="fb" className="sr-only">
              Feedback
            </label>
            <textarea id="fb" value={feedback} onChange={(e) => setFeedback(e.target.value)} rows={3} maxLength={2000} className="w-full rounded-[16px] border-[1.5px] border-pine/25 bg-oat px-3 py-2.5 outline-none focus:border-pine" />
            <button type="submit" className="mt-2 rounded-full bg-pine px-5 py-2.5 text-[14px] font-bold text-cream">
              Send
            </button>
          </form>
        </div>
      </section>

      <section className="mt-6 px-5 pb-6 text-[13px] text-pine-3">
        <p>
          <Link href="/privacy" className="font-bold underline decoration-dotted underline-offset-4">
            Privacy
          </Link>{" "}
          ·{" "}
          <button
            type="button"
            className="font-bold underline decoration-dotted underline-offset-4"
            onClick={() => {
              if (confirm("Erase your family, history and saved quests from this phone? Your cloud copy (if any) stays until you delete your account.")) {
                resetAll();
                router.replace("/welcome");
              }
            }}
          >
            Erase this phone&rsquo;s data
          </button>
        </p>
      </section>

      {dirty ? (
        <div className="safe-bottom fixed inset-x-0 bottom-[84px] z-30 mx-auto max-w-[520px] px-4">
          <button type="button" onClick={save} className="h-14 w-full rounded-full border-[1.5px] border-pine bg-persimmon text-[16px] font-bold text-cream">
            Save changes
          </button>
        </div>
      ) : null}
    </AppShell>
  );
}
