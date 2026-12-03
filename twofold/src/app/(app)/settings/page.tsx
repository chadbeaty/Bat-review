"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PageTitle } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { CalendarLink, PushSetup } from "@/components/Connect";
import { InvitePartner } from "@/components/Invite";
import { setMode, useHousehold } from "@/components/household";
import { Button, InkMark, Label, Sheet, Toggle, useToast } from "@/components/ui";
import { resetDemo } from "@/lib/data/local";
import type { MemberPrefs } from "@/lib/data/types";
import { supabase } from "@/lib/supabase/client";
import { useClientValue } from "@/lib/useClient";

function Section({ title, children, id }: { title: string; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="mb-8" aria-labelledby={`${title}-h`}>
      <h2 id={`${title}-h`} className="display mb-2 text-[21px]">
        {title}
      </h2>
      <div className="sheet px-4 py-2">{children}</div>
    </section>
  );
}

function InstallHint() {
  const standalone = useClientValue(() => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true, false);
  const ios = useClientValue(() => /iphone|ipad|ipod/i.test(navigator.userAgent), false);
  if (standalone) return <p className="py-3 text-[14px] text-fern">TwoFold is installed on this device.</p>;
  return (
    <div className="flex items-start gap-3 py-3 text-[14px] text-ink-2">
      <Icon name="install" className="mt-0.5 shrink-0 text-ink-3" />
      <p>
        {ios ? (
          <>
            On iPhone: tap <b>Share</b> <Icon name="share" size={14} className="inline align-[-2px]" /> in Safari, then <b>Add to Home Screen</b>. TwoFold opens full-screen like any other app.
          </>
        ) : (
          <>Open your browser menu and choose <b>Install app</b> or <b>Add to Home screen</b>. TwoFold opens in its own window.</>
        )}
      </p>
    </div>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const toast = useToast();
  const { snap, me, partner, mode, update, insert, store, memberById } = useHousehold();
  const [name, setName] = useState(snap.household.name);
  const [myName, setMyName] = useState(me.display_name);
  const [kid, setKid] = useState({ name: "", birthdate: "" });
  const [confirm, setConfirm] = useState<null | "leave" | "delete" | "remove" | "transfer">(null);
  const [busy, setBusy] = useState(false);
  const [asked, setPerm] = useState<NotificationPermission | null>(null);
  const perm = useClientValue<NotificationPermission | "unsupported">(() => (typeof Notification === "undefined" ? "unsupported" : Notification.permission), "default");
  const isOwner = snap.household.owner_id === me.user_id;
  const prefs = snap.memberPrefs;

  function setNotify(patch: Partial<MemberPrefs["notify"]>) {
    if (!prefs) return;
    update("household_member_preferences", prefs, { notify: { ...prefs.notify, ...patch } });
  }

  async function runDanger(kind: NonNullable<typeof confirm>) {
    setBusy(true);
    try {
      if (mode === "demo") {
        resetDemo();
        setMode(null);
        router.replace("/");
        return;
      }
      if (kind === "remove" && partner) await store.rpc("remove_member", { hid: snap.household.id, member: partner.user_id });
      if (kind === "transfer" && partner) await store.rpc("transfer_ownership", { hid: snap.household.id, new_owner: partner.user_id });
      if (kind === "leave") await store.rpc("leave_household", { hid: snap.household.id });
      if (kind === "delete") await store.rpc("delete_my_account", {});
      if (kind === "leave" || kind === "delete") {
        await supabase()?.auth.signOut();
        setMode(null);
        router.replace(kind === "delete" ? "/?deleted=1" : "/onboarding");
        return;
      }
      await store.load();
      toast({ text: kind === "remove" ? "Your partner was removed." : "Ownership handed over.", tone: "ok" });
      location.reload();
    } catch (e) {
      toast({ text: e instanceof Error ? e.message : "That didn't work.", tone: "error" });
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  const people = snap.people;

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle eyebrow="Settings" title="Your household" doodle="house" />

      <Section title="Household">
        <div className="py-3">
          <Label htmlFor="hh-name">Household name</Label>
          <div className="flex gap-2">
            <input id="hh-name" className="field" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
            <Button tone="line" disabled={!name.trim() || name === snap.household.name} onClick={() => update("households", snap.household, { name: name.trim() })}>
              Save
            </Button>
          </div>
        </div>
        <div className="border-t border-crease py-3">
          <Label htmlFor="my-name">Your name</Label>
          <div className="flex gap-2">
            <input id="my-name" className="field" value={myName} maxLength={40} onChange={(e) => setMyName(e.target.value)} />
            <Button tone="line" disabled={!myName.trim() || myName === me.display_name} onClick={() => update("household_members", me, { display_name: myName.trim() })}>
              Save
            </Button>
          </div>
        </div>
      </Section>

      <Section title="The two of you" id="partner">
        <ul className="divide-y divide-crease">
          {snap.members.map((m) => (
            <li key={m.user_id} className="flex items-center gap-3 py-3">
              <InkMark member={m} size={30} />
              <span className="flex-1">
                {m.display_name}
                {m.user_id === me.user_id ? <span className="text-ink-3"> (you)</span> : null}
              </span>
              <span className="text-[13px] text-ink-3">{snap.household.owner_id === m.user_id ? "Owner" : "Partner"}</span>
            </li>
          ))}
        </ul>
        {!partner ? (
          <div className="border-t border-crease py-4">
            <p className="mb-3 text-[14px] text-ink-2">TwoFold works best with both of you in it. Invite your partner and you&apos;ll see each other&apos;s changes as they happen.</p>
            <InvitePartner householdId={snap.household.id} demo={mode === "demo"} />
          </div>
        ) : isOwner && mode === "cloud" ? (
          <div className="flex flex-wrap gap-2 border-t border-crease py-3">
            <Button size="sm" tone="line" onClick={() => setConfirm("transfer")}>
              Make {partner.display_name} the owner
            </Button>
            <Button size="sm" tone="danger" onClick={() => setConfirm("remove")}>
              Remove {partner.display_name}
            </Button>
          </div>
        ) : null}
      </Section>

      <Section title="Who else lives here">
        {people.length ? (
          <ul className="divide-y divide-crease">
            {people.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2.5">
                <span className="flex-1">
                  {p.name} <span className="text-[13px] text-ink-3">{p.kind === "child" ? "child" : p.kind}</span>
                  {p.birthdate ? <span className="text-[13px] text-ink-3"> · born {p.birthdate}</span> : null}
                </span>
                <Button size="sm" tone="quiet" onClick={() => update("household_people", p, { deleted_at: new Date().toISOString() })} aria-label={`Remove ${p.name}`}>
                  <Icon name="x" size={16} />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-3 text-[14px] text-ink-3">Add children (or anyone else) so the Brain knows who “Iris” is.</p>
        )}
        <form
          className="flex flex-wrap gap-2 border-t border-crease py-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!kid.name.trim()) return;
            insert("household_people", { name: kid.name.trim(), kind: "child", birthdate: kid.birthdate || null });
            setKid({ name: "", birthdate: "" });
          }}
        >
          <input className="field min-w-0 flex-1" placeholder="Name" aria-label="Child's name" maxLength={40} value={kid.name} onChange={(e) => setKid({ ...kid, name: e.target.value })} />
          <input className="field w-auto" type="date" aria-label="Birthday (optional)" value={kid.birthdate} onChange={(e) => setKid({ ...kid, birthdate: e.target.value })} />
          <Button tone="line" type="submit" disabled={!kid.name.trim()}>
            Add
          </Button>
        </form>
      </Section>

      <Section title="The Brain">
        <Toggle
          checked={snap.prefs.auto_organize_low_risk}
          onChange={(v) => update("household_preferences", snap.prefs, { auto_organize_low_risk: v })}
          label="File simple things automatically"
          description="Shopping items, notes and your own tasks go straight in, with Undo. Anything involving money, the shared schedule or your partner still waits for a yes."
        />
        <div className="border-t border-crease" />
        <Toggle
          checked={snap.prefs.ai_uses_household_context}
          onChange={(v) => update("household_preferences", snap.prefs, { ai_uses_household_context: v })}
          label="Let the Brain know our first names"
          description="Helps it understand “Theo will…” or “Iris's form”. Only first names and ages are shared, never emails or anything else."
        />
        <div className="border-t border-crease py-3">
          <label htmlFor="brief-pref" className="text-[15px] text-ink">Briefings</label>
          <p className="mb-2 text-[13px] text-ink-3">A short summary on Home each morning, and a weekly one on Plan the week. Written by AI when it&apos;s on, from your calendar and lists only.</p>
          <select id="brief-pref" className="field w-auto" value={snap.prefs.briefing} onChange={(e) => update("household_preferences", snap.prefs, { briefing: e.target.value as typeof snap.prefs.briefing })}>
            <option value="daily_weekly">Daily and weekly</option>
            <option value="daily">Daily only</option>
            <option value="weekly">Weekly only</option>
            <option value="off">Off (no AI, plain summary only)</option>
          </select>
        </div>
      </Section>

      <Section title="Notifications">
        {prefs ? (
          <>
            <PushSetup />
            <div className="border-t border-crease" />
            <Toggle checked={prefs.notify.reminders} onChange={(v) => setNotify({ reminders: v })} label="Reminders and appointments" description="At the times you set on each one, or the usual for its kind." />
            <div className="border-t border-crease" />
            <Toggle checked={prefs.notify.deadlines ?? prefs.notify.reminders} onChange={(v) => setNotify({ deadlines: v })} label="Bills and deadlines" description="Three days ahead and on the day." />
            <div className="border-t border-crease" />
            <Toggle checked={prefs.notify.briefing} onChange={(v) => setNotify({ briefing: v })} label="Morning briefing at 7" />
            <div className="border-t border-crease" />
            <Toggle checked={prefs.notify.assigned} onChange={(v) => setNotify({ assigned: v })} label="When something is handed to me" />
            <div className="border-t border-crease" />
            <Toggle checked={prefs.notify.partner_activity} onChange={(v) => setNotify({ partner_activity: v })} label="Every change my partner makes" description="Off by default. Most couples find it too much." />
            {mode === "cloud" ? (
              <>
                <div className="border-t border-crease" />
                <Toggle checked={Boolean(prefs.notify.email)} onChange={(v) => setNotify({ email: v })} label="Email me as well" description="The same reminders, to the address you signed up with." />
              </>
            ) : null}
            <div className="border-t border-crease py-3">
              <Label>Quiet hours</Label>
              <div className="flex items-center gap-2">
                <input type="time" className="field w-auto" aria-label="Quiet from" value={prefs.quiet_start?.slice(0, 5) ?? ""} onChange={(e) => update("household_member_preferences", prefs, { quiet_start: e.target.value || null })} />
                <span className="text-ink-3">to</span>
                <input type="time" className="field w-auto" aria-label="Quiet until" value={prefs.quiet_end?.slice(0, 5) ?? ""} onChange={(e) => update("household_member_preferences", prefs, { quiet_end: e.target.value || null })} />
              </div>
            </div>
            <div className="border-t border-crease py-3 text-[14px]">
              {(asked ?? perm) === "granted" ? (
                <p className="text-fern">This device will show reminders while TwoFold is open.</p>
              ) : (asked ?? perm) === "denied" ? (
                <p className="text-ink-3">Notifications are blocked for TwoFold in this browser&apos;s settings.</p>
              ) : (asked ?? perm) === "unsupported" ? (
                <p className="text-ink-3">On iPhone, install TwoFold to your Home Screen first to allow notifications.</p>
              ) : (
                <Button size="sm" tone="line" icon="bell" onClick={async () => setPerm(await Notification.requestPermission())}>
                  Allow notifications on this device
                </Button>
              )}
            </div>
          </>
        ) : null}
      </Section>

      <Section title="Your calendar">
        <CalendarLink />
      </Section>

      <Section title="Install on your phone">
        <InstallHint />
      </Section>

      <Section title="Account">
        {mode === "demo" ? (
          <div className="flex flex-wrap gap-2 py-3">
            <Button tone="line" onClick={() => runDanger("leave")}>
              Leave the demo
            </Button>
            <Button
              tone="quiet"
              onClick={() => {
                resetDemo();
                location.reload();
              }}
            >
              Reset the demo household
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2 py-3">
            <Button
              tone="line"
              onClick={async () => {
                await supabase()?.auth.signOut();
                setMode(null);
                router.replace("/signin");
              }}
            >
              Sign out
            </Button>
            <Button tone="quiet" onClick={() => setConfirm("leave")}>
              Leave household
            </Button>
            <Button tone="danger" onClick={() => setConfirm("delete")}>
              Delete my account
            </Button>
          </div>
        )}
        <p className="border-t border-crease py-3 text-[12.5px] text-ink-3">
          Everything in your household is visible only to its members. Private notes are visible only to the person who wrote them. Created by {memberById(snap.household.owner_id)?.display_name ?? "a former member"}.
        </p>
      </Section>

      <Sheet
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm === "delete" ? "Delete your account?" : confirm === "leave" ? "Leave this household?" : confirm === "remove" ? `Remove ${partner?.display_name}?` : `Hand over to ${partner?.display_name}?`}
        footer={
          <div className="flex justify-end gap-2">
            <Button tone="quiet" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button tone={confirm === "transfer" ? "ink" : "danger"} busy={busy} onClick={() => confirm && runDanger(confirm)}>
              {confirm === "delete" ? "Delete account" : confirm === "leave" ? "Leave" : confirm === "remove" ? "Remove" : "Hand over"}
            </Button>
          </div>
        }
      >
        <p className="text-[15px] text-ink-2">
          {confirm === "delete"
            ? `Your account and private notes are deleted for good. ${partner ? `Shared tasks, lists and plans stay with ${partner.display_name}.` : "Since you're the only member, the household and everything in it is deleted too."}`
            : confirm === "leave"
              ? partner
                ? `You'll lose access to this household. ${partner.display_name} keeps everything${isOwner ? " and becomes the owner" : ""}.`
                : "You're the only member, so the household and everything in it will be deleted."
              : confirm === "remove"
                ? `${partner?.display_name} loses access right away. Their private notes are deleted; shared items stay.`
                : `${partner?.display_name} becomes the owner and can manage members. You stay in the household.`}
        </p>
      </Sheet>
    </div>
  );
}
