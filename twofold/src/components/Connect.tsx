"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { dayInSentence } from "@/lib/dates";
import { useHousehold } from "./household";
import { Button, useToast } from "./ui";

/*
  Settings pieces that connect TwoFold to the outside: push notifications for this device, and a private calendar
  link for Apple or Google Calendar. Both need a signed-in household; the demo explains instead of pretending.
*/

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function keyBytes(base64: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function PushSetup() {
  const { mode } = useHousehold();
  const toast = useToast();
  const [state, setState] = useState<"checking" | "unsupported" | "off" | "on" | "blocked">("checking");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || typeof Notification === "undefined") return live && setState("unsupported");
      if (Notification.permission === "denied") return live && setState("blocked");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (live) setState(sub ? "on" : "off");
    })().catch(() => live && setState("unsupported"));
    return () => {
      live = false;
    };
  }, []);

  if (mode === "demo") return <p className="py-3 text-[14px] text-ink-3">In the demo, reminders show while TwoFold is open. With an account, they can reach your phone even when it&apos;s closed.</p>;
  if (!VAPID) return <p className="py-3 text-[14px] text-ink-3">Phone notifications with the app closed aren&apos;t switched on for this site yet.</p>;

  async function turnOn() {
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setState(perm === "denied" ? "blocked" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID) }));
      const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      const sb = supabase();
      if (!sb) throw new Error("Not connected");
      await sb.from("push_subscriptions").delete().eq("endpoint", json.endpoint);
      const { error } = await sb.from("push_subscriptions").insert({ endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth, device: navigator.userAgent.slice(0, 120) });
      if (error) throw error;
      setState("on");
      toast({ text: "This device will get your reminders, even with TwoFold closed.", tone: "ok" });
    } catch {
      toast({ text: "Couldn't turn on notifications on this device.", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await supabase()?.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3 text-[14px]">
      <div>
        <p className="text-[15px] text-ink">Notifications with TwoFold closed</p>
        <p className="text-ink-3">
          {state === "on"
            ? "On for this device. Quiet hours hold them back."
            : state === "blocked"
              ? "Blocked in this browser's settings. Allow notifications for this site, then come back."
              : state === "unsupported"
                ? "This browser can't receive them. On iPhone, add TwoFold to your Home Screen and open it from there."
                : "Reminders, bills and upkeep reach this device even when the app is closed."}
        </p>
      </div>
      {state === "on" ? (
        <Button size="sm" tone="line" busy={busy} onClick={turnOff}>Turn off here</Button>
      ) : state === "off" ? (
        <Button size="sm" tone="ink" icon="bell" busy={busy} onClick={turnOn}>Turn on</Button>
      ) : null}
    </div>
  );
}

export function CalendarLink() {
  const { mode, store, today } = useHousehold();
  const toast = useToast();
  const [active, setActive] = useState<{ created_at: string } | null | undefined>(undefined);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (mode !== "cloud") return;
    supabase()
      ?.from("calendar_feeds")
      .select("created_at")
      .eq("household_id", store.householdId)
      .is("revoked_at", null)
      .maybeSingle()
      .then(({ data }) => setActive(data ?? null));
  }, [mode, store.householdId]);

  if (mode === "demo") return <p className="py-3 text-[14px] text-ink-3">With an account you can see Our Time in Apple Calendar or Google Calendar through a private link.</p>;

  async function create() {
    setBusy(true);
    try {
      const token = await store.rpc<string>("create_calendar_feed", { hid: store.householdId });
      setLink(`${window.location.origin}/api/calendar/${token}.ics`);
      setActive({ created_at: new Date().toISOString() });
    } catch {
      toast({ text: "Couldn't make a calendar link right now.", tone: "error" });
    } finally {
      setBusy(false);
    }
  }
  async function revoke() {
    setBusy(true);
    try {
      await store.rpc("revoke_calendar_feed", { hid: store.householdId });
      setLink(null);
      setActive(null);
      toast({ text: "The calendar link no longer works.", tone: "ok" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 py-3 text-[14px]">
      <p className="text-ink-2">
        See Our Time in Apple Calendar or Google Calendar. It&apos;s read-only and updates on its own (Google can take a few hours). Anyone with the link can read it, so keep it to yourself.
      </p>
      {link ? (
        <div className="space-y-2">
          <input readOnly className="field font-[inherit] text-[13px]" value={link} aria-label="Your private calendar link" onFocus={(e) => e.currentTarget.select()} data-testid="calendar-link" />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" tone="ink" onClick={() => navigator.clipboard?.writeText(link).then(() => toast({ text: "Copied.", tone: "ok" }))}>Copy link</Button>
            <a className="inline-flex h-9 items-center rounded-md border border-crease-2 px-3 text-[13px] font-medium" href={link.replace(/^https?:/, "webcal:")}>Open in Apple Calendar</a>
          </div>
          <p className="text-ink-3">Google Calendar: Other calendars → + → From URL, then paste the link. This is the only time the full link is shown.</p>
        </div>
      ) : active ? (
        <p className="text-ink-3">A link is active, made {dayInSentence(active.created_at.slice(0, 10), today)}. Make a new one if you&apos;ve lost it; the old one stops working.</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" tone="line" busy={busy} onClick={create}>{active ? "Make a new link" : "Make a calendar link"}</Button>
        {active ? <Button size="sm" tone="quiet" busy={busy} onClick={revoke}>Turn the link off</Button> : null}
      </div>
    </div>
  );
}
