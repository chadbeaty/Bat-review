"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { InvitePartner } from "@/components/Invite";
import { BootMessage, setMode } from "@/components/household";
import { FormError, PaperPage } from "@/components/PaperPage";
import { Button, Label } from "@/components/ui";
import { friendlyAuthError } from "@/lib/authErrors";
import { cloudEnabled, supabase } from "@/lib/supabase/client";

/*
  First run, about two minutes: name the household, bring your partner in, tell TwoFold who else lives there and the
  dates that matter, choose how loud it should be, then meet the Brain. Everything after the first step is skippable
  and can be changed later in Settings. Progress is remembered for the tab, so a reload resumes where you were.
*/

const STEPS = ["household", "partner", "people", "dates", "notify", "brain"] as const;
type Step = (typeof STEPS)[number];
const RESUME = "twofold:onboarding";

function zones(): string[] {
  try {
    return (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf("timeZone");
  } catch {
    return ["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "Europe/London", "UTC"];
  }
}

function Progress({ step }: { step: Step }) {
  const i = STEPS.indexOf(step);
  return (
    <div className="mb-7 flex items-center gap-1.5" aria-label={`Part ${i + 1} of ${STEPS.length}`}>
      {STEPS.map((s, j) => (
        <span key={s} className={`h-[3px] flex-1 rounded-full transition-colors duration-300 ${j <= i ? "bg-fern" : "bg-crease"}`} />
      ))}
    </div>
  );
}

const ASIDE: Record<Step, React.ReactNode> = {
  household: (
    <>
      First, a name for the place <span className="italic text-fern">you both</span> run.
    </>
  ),
  partner: (
    <>
      It takes two. Bring your partner <span className="italic text-fern">in.</span>
    </>
  ),
  people: (
    <>
      Who else is <span className="italic text-fern">counting on you</span> two?
    </>
  ),
  dates: (
    <>
      The dates you never want to <span className="italic text-fern">scramble for.</span>
    </>
  ),
  notify: (
    <>
      Helpful, <span className="italic text-fern">not naggy.</span>
    </>
  ),
  brain: (
    <>
      Say it once. <span className="italic text-fern">It lands where it belongs.</span>
    </>
  ),
};

export default function OnboardingPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState<Step>("household");
  const [hid, setHid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [household, setHousehold] = useState("");
  const [myName, setMyName] = useState("");
  const [tz, setTz] = useState("America/Chicago");
  const [kids, setKids] = useState<{ name: string; birthdate: string }[]>([{ name: "", birthdate: "" }]);
  const [anniversary, setAnniversary] = useState("");
  const [partnerBirthday, setPartnerBirthday] = useState("");
  const [quiet, setQuiet] = useState({ start: "21:30", end: "07:00" });
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("default");
  const allZones = useMemo(() => zones(), []);

  useEffect(() => {
    if (!cloudEnabled) {
      router.replace("/demo");
      return;
    }
    (async () => {
      const sb = supabase()!;
      const { data } = await sb.auth.getSession();
      const user = data.session?.user;
      if (!user) {
        router.replace("/signin?mode=signup&next=/onboarding");
        return;
      }
      let pendingInvite: string | null = null;
      try {
        pendingInvite = localStorage.getItem("twofold:invite");
      } catch {
        /* ignore */
      }
      const { data: m } = await sb.from("household_members").select("household_id").eq("user_id", user.id).limit(1);
      let resume: { hid: string; step: Step } | null = null;
      try {
        resume = JSON.parse(sessionStorage.getItem(RESUME) ?? "null");
      } catch {
        /* ignore */
      }
      if (m?.length) {
        if (resume && resume.hid === m[0].household_id) {
          setHid(resume.hid);
          setStep(resume.step);
          setReady(true);
        } else router.replace("/home");
        return;
      }
      if (pendingInvite) {
        router.replace(`/invite/${pendingInvite}`);
        return;
      }
      let saved = "";
      try {
        saved = localStorage.getItem("twofold:my-name") ?? "";
      } catch {
        /* ignore */
      }
      setMyName(String(user.user_metadata?.display_name ?? saved ?? ""));
      setTz(Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Chicago");
      setPerm(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
      setReady(true);
    })();
  }, [router]);

  function go(s: Step, id = hid) {
    setError(null);
    setStep(s);
    try {
      if (id) sessionStorage.setItem(RESUME, JSON.stringify({ hid: id, step: s }));
    } catch {
      /* ignore */
    }
  }

  function finish() {
    try {
      sessionStorage.removeItem(RESUME);
      localStorage.removeItem("twofold:my-name");
    } catch {
      /* ignore */
    }
    setMode("cloud");
    router.replace("/home");
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      const msg = e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : String(e);
      setError(friendlyAuthError(msg));
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return <BootMessage text="Getting things ready…" />;
  const sb = supabase()!;

  return (
    <PaperPage aside={<p className="display text-[27px] leading-[1.2] sm:text-[31px]">{ASIDE[step]}</p>}>
      <Progress step={step} />

      {step === "household" ? (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const { data, error } = await sb.rpc("create_household", { household_name: household.trim(), my_name: myName.trim(), tz });
              if (error) throw error;
              setHid(data as string);
              setMode("cloud");
              go("partner", data as string);
            });
          }}
        >
          <h1 className="display text-[28px]">Set up your household</h1>
          <div>
            <Label htmlFor="hh">Household name</Label>
            <input id="hh" className="field" placeholder="The Rivera home" required maxLength={60} value={household} onChange={(e) => setHousehold(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="me">Your first name</Label>
            <input id="me" className="field" required maxLength={40} autoComplete="given-name" value={myName} onChange={(e) => setMyName(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="tz" hint="for “tomorrow” and reminders">
              Time zone
            </Label>
            <select id="tz" className="field" value={tz} onChange={(e) => setTz(e.target.value)}>
              {(allZones.includes(tz) ? allZones : [tz, ...allZones]).map((z) => (
                <option key={z} value={z}>
                  {z.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </div>
          <FormError>{error}</FormError>
          <Button type="submit" size="lg" className="w-full" busy={busy} disabled={!household.trim() || !myName.trim()}>
            Create household
          </Button>
        </form>
      ) : null}

      {step === "partner" && hid ? (
        <div className="space-y-5">
          <h1 className="display text-[28px]">Invite your partner</h1>
          <p className="text-ink-2">They get a private link. Once they join, you&apos;ll both see every change as it happens, each in your own ink.</p>
          <InvitePartner householdId={hid} />
          <div className="flex justify-end pt-2">
            <Button tone="quiet" onClick={() => go("people")}>
              Next
            </Button>
          </div>
        </div>
      ) : null}

      {step === "people" && hid ? (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const list = kids.filter((k) => k.name.trim());
              if (list.length) {
                const { error } = await sb.from("household_people").insert(list.map((k) => ({ household_id: hid, name: k.name.trim(), kind: "child", birthdate: k.birthdate || null })));
                if (error) throw error;
                const birthdays = list.filter((k) => k.birthdate).map((k) => ({ household_id: hid, title: `${k.name.trim()}'s birthday`, kind: "birthday", remind_on: k.birthdate, recurrence: { freq: "yearly", interval: 1 }, related_person: k.name.trim() }));
                if (birthdays.length) {
                  const { error: e2 } = await sb.from("reminders").insert(birthdays);
                  if (e2) throw e2;
                }
              }
              go("dates");
            });
          }}
        >
          <h1 className="display text-[28px]">Kids at home?</h1>
          <p className="text-ink-2">Add them so “Iris needs new cleats” or “Sol&apos;s checkup” lands in the right place. Birthdays go on your shared calendar.</p>
          {kids.map((k, i) => (
            <div key={i} className="flex flex-wrap gap-2">
              <input className="field min-w-0 flex-1" placeholder="First name" aria-label={`Child ${i + 1} name`} maxLength={40} value={k.name} onChange={(e) => setKids(kids.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
              <input className="field w-auto" type="date" aria-label={`Child ${i + 1} birthday (optional)`} value={k.birthdate} onChange={(e) => setKids(kids.map((x, j) => (j === i ? { ...x, birthdate: e.target.value } : x)))} />
            </div>
          ))}
          {kids.length < 8 ? (
            <Button type="button" tone="quiet" size="sm" icon="plus" onClick={() => setKids([...kids, { name: "", birthdate: "" }])}>
              Another child
            </Button>
          ) : null}
          <FormError>{error}</FormError>
          <div className="flex items-center justify-between gap-3 pt-2">
            <Button type="button" tone="quiet" onClick={() => go("dates")}>
              No kids, skip
            </Button>
            <Button type="submit" busy={busy} disabled={!kids.some((k) => k.name.trim())}>
              Save and continue
            </Button>
          </div>
        </form>
      ) : null}

      {step === "dates" && hid ? (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const rows = [
                anniversary ? { household_id: hid, title: "Our anniversary", kind: "anniversary", remind_on: anniversary, recurrence: { freq: "yearly", interval: 1 } } : null,
                partnerBirthday ? { household_id: hid, title: "My partner's birthday", kind: "birthday", remind_on: partnerBirthday, recurrence: { freq: "yearly", interval: 1 } } : null,
              ].filter((r) => r !== null);
              if (rows.length) {
                const { error } = await sb.from("reminders").insert(rows);
                if (error) throw error;
              }
              go("notify");
            });
          }}
        >
          <h1 className="display text-[28px]">Dates that matter</h1>
          <p className="text-ink-2">TwoFold gives you a heads-up early enough to actually plan something.</p>
          <div>
            <Label htmlFor="anniv" hint="optional">
              Your anniversary
            </Label>
            <input id="anniv" type="date" className="field" value={anniversary} onChange={(e) => setAnniversary(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="pbday" hint="optional">
              Your partner&apos;s birthday
            </Label>
            <input id="pbday" type="date" className="field" value={partnerBirthday} onChange={(e) => setPartnerBirthday(e.target.value)} />
          </div>
          <FormError>{error}</FormError>
          <div className="flex items-center justify-between gap-3 pt-2">
            <Button type="button" tone="quiet" onClick={() => go("notify")}>
              Skip
            </Button>
            <Button type="submit" busy={busy} disabled={!anniversary && !partnerBirthday}>
              Save and continue
            </Button>
          </div>
        </form>
      ) : null}

      {step === "notify" && hid ? (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const { data: u } = await sb.auth.getUser();
              const { error } = await sb.from("household_member_preferences").update({ quiet_start: quiet.start || null, quiet_end: quiet.end || null }).eq("household_id", hid).eq("user_id", u.user!.id);
              if (error) throw error;
              go("brain");
            });
          }}
        >
          <h1 className="display text-[28px]">How loud should it be?</h1>
          <p className="text-ink-2">You&apos;ll hear about reminders when they&apos;re due and anything handed to you. Not every little change your partner makes.</p>
          <div className="sheet px-4 py-3 text-[14px]">
            {perm === "granted" ? (
              <p className="text-fern">Notifications are on for this device.</p>
            ) : perm === "denied" ? (
              <p className="text-ink-3">Notifications are blocked in this browser&apos;s settings. You&apos;ll still see everything in the app.</p>
            ) : perm === "unsupported" ? (
              <p className="text-ink-3">On iPhone, add TwoFold to your Home Screen first (Share, then Add to Home Screen), then allow notifications in Settings.</p>
            ) : (
              <Button type="button" tone="line" size="sm" icon="bell" onClick={async () => setPerm(await Notification.requestPermission())}>
                Allow notifications on this device
              </Button>
            )}
          </div>
          <div>
            <Label>Quiet hours</Label>
            <div className="flex items-center gap-2">
              <input type="time" className="field w-auto" aria-label="Quiet from" value={quiet.start} onChange={(e) => setQuiet({ ...quiet, start: e.target.value })} />
              <span className="text-ink-3">to</span>
              <input type="time" className="field w-auto" aria-label="Quiet until" value={quiet.end} onChange={(e) => setQuiet({ ...quiet, end: e.target.value })} />
            </div>
          </div>
          <FormError>{error}</FormError>
          <div className="flex justify-end pt-2">
            <Button type="submit" busy={busy}>
              Continue
            </Button>
          </div>
        </form>
      ) : null}

      {step === "brain" ? (
        <div className="space-y-5">
          <h1 className="display text-[28px]">Meet the Brain</h1>
          <p className="text-ink-2">Whenever something pops into your head, tell TwoFold the way you&apos;d tell your partner. It sorts it into tasks, lists, reminders and plans, then checks with you before anything touches money, the shared calendar or your partner&apos;s plate.</p>
          <div className="ruled rounded-md bg-paper-2 px-4 text-[15px] italic text-ink-2">
            We need milk and eggs, the water bill is due on the 15th, and remind me to call the dentist tomorrow.
          </div>
          <ul className="space-y-1.5 text-[14px] text-ink-2">
            <li className="flex items-center gap-2">
              <Icon name="cart" size={16} className="text-fern" /> Milk and eggs go on Groceries
            </li>
            <li className="flex items-center gap-2">
              <Icon name="calendar" size={16} className="text-slate" /> The water bill becomes a reminder for the 15th
            </li>
            <li className="flex items-center gap-2">
              <Icon name="check" size={16} className="text-walnut" /> Calling the dentist becomes your task for tomorrow
            </li>
          </ul>
          <Button size="lg" className="w-full" onClick={finish}>
            Open our household
          </Button>
        </div>
      ) : null}
    </PaperPage>
  );
}
