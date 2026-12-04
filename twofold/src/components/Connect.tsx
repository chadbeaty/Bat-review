"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase/client";
import { dayInSentence } from "@/lib/dates";
import { useHousehold } from "./household";
import { Icon } from "./Icon";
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

type CalApp = "apple" | "google";

/** iPhone, iPad and Mac open webcal: links straight in Apple Calendar; everything else gets Google Calendar first. */
function deviceCalendar(): CalApp {
  if (typeof navigator === "undefined") return "google";
  return /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) ? "apple" : "google";
}

const noSubscribe = () => () => {};

const CAL_NAME: Record<CalApp, string> = { apple: "iPhone Calendar", google: "Google Calendar" };

/** Google Calendar's own "add this calendar" page for a subscription link. */
function googleAddUrl(feed: string): string {
  return `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(feed.replace(/^https?:/, "webcal:"))}`;
}

/*
  One button: "Connect my calendar". Each partner taps it on their own phone and Our Time shows up in their own
  calendar app. Under the hood it's the same private read-only link as before (one per person, so connecting yours
  never touches your partner's), made fresh on each tap and handed straight to the calendar app.
*/
export function CalendarLink() {
  const { mode, store, today } = useHousehold();
  const toast = useToast();
  const [active, setActive] = useState<{ created_at: string } | null | undefined>(undefined);
  const [link, setLink] = useState<string | null>(null);
  const [opened, setOpened] = useState<CalApp | null>(null);
  const [busy, setBusy] = useState(false);
  const device = useSyncExternalStore(noSubscribe, deviceCalendar, () => "google" as CalApp);

  useEffect(() => {
    if (mode !== "cloud") return;
    supabase()
      ?.from("calendar_feeds")
      .select("created_at")
      .eq("household_id", store.householdId)
      .is("revoked_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setActive(data ?? null));
  }, [mode, store.householdId]);

  if (mode === "demo") return <p className="py-3 text-[14px] text-ink-3">With an account, one tap puts Our Time in your iPhone or Google calendar.</p>;

  const other: CalApp = device === "apple" ? "google" : "apple";

  function send(app: CalApp, feed: string, tab: Window | null) {
    if (app === "apple") {
      tab?.close();
      window.location.href = feed.replace(/^https?:/, "webcal:");
    } else if (tab) {
      tab.location.href = googleAddUrl(feed);
    } else {
      window.location.href = googleAddUrl(feed);
    }
    setOpened(app);
  }

  async function connect(app: CalApp) {
    // Google opens in a new tab; open it now, while the tap still counts, so the browser doesn't block it.
    const tab = app === "google" ? window.open("", "_blank") : null;
    setBusy(true);
    try {
      const token = await store.rpc<string>("create_calendar_feed", { hid: store.householdId });
      const feed = `${window.location.origin}/api/calendar/${token}.ics`;
      setLink(feed);
      setActive({ created_at: new Date().toISOString() });
      send(app, feed, tab);
    } catch {
      tab?.close();
      toast({ text: "Couldn't connect your calendar right now. Try again in a minute.", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    try {
      await store.rpc("revoke_calendar_feed", { hid: store.householdId });
      setLink(null);
      setOpened(null);
      setActive(null);
      toast({ text: "Disconnected. TwoFold stops sending events to your calendar.", tone: "ok" });
    } finally {
      setBusy(false);
    }
  }

  const connected = Boolean(active);

  return (
    <div className="space-y-3 py-3 text-[14px]">
      {connected ? (
        <p className="flex items-start gap-2 text-[15px] text-ink" data-testid="calendar-connected">
          <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-fern text-paper" aria-hidden>
            <Icon name="check" size={13} strokeWidth={3} />
          </span>
          <span>
            Your calendar is connected
            {active ? <span className="text-ink-3"> since {dayInSentence(active.created_at.slice(0, 10), today)}</span> : null}.
          </span>
        </p>
      ) : (
        <p className="text-ink-2">Put Our Time in the calendar on your phone. Do this on each of your phones; it only connects the person signed in.</p>
      )}

      {opened ? (
        <p className="rounded-lg bg-fern-wash px-3 py-2 text-ink" role="status">
          {opened === "apple" ? (
            <>Tap <strong>Subscribe</strong> on the box that pops up. Nothing popped up? <a className="underline" href={link?.replace(/^https?:/, "webcal:")}>Tap here</a>.</>
          ) : (
            <>In the Google tab, tap <strong>Add</strong>. Events can take a few hours to show up in Google.</>
          )}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {connected ? (
          <>
            <Button size="sm" tone="line" busy={busy} onClick={() => connect(device)}>Connect again</Button>
            <Button size="sm" tone="quiet" busy={busy} onClick={disconnect}>Disconnect</Button>
          </>
        ) : (
          <Button size="lg" tone="fern" icon="calendar" busy={busy} onClick={() => connect(device)}>Connect my calendar</Button>
        )}
      </div>

      <p className="text-ink-3">
        {connected ? "Connect again if it stopped showing up. " : `Connects to ${CAL_NAME[device]}. `}
        <button type="button" className="underline" onClick={() => connect(other)} disabled={busy}>Use {CAL_NAME[other]} instead</button>
      </p>

      {link ? (
        <details className="text-ink-3">
          <summary className="cursor-pointer">Another calendar app?</summary>
          <div className="mt-2 space-y-2">
            <input readOnly className="field font-[inherit] text-[13px]" value={link} aria-label="Your private calendar link" onFocus={(e) => e.currentTarget.select()} data-testid="calendar-link" />
            <Button size="sm" tone="line" onClick={() => navigator.clipboard?.writeText(link).then(() => toast({ text: "Copied.", tone: "ok" }))}>Copy link</Button>
            <p>Paste it wherever your calendar app says “subscribe” or “add by URL”. Keep it private: anyone with it can see Our Time.</p>
          </div>
        </details>
      ) : null}
    </div>
  );
}
