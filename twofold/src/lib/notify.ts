import { alertText, dueAlerts, inQuietHours } from "./calendar";
import { formatTime, nowIn } from "./dates";
import type { MemberPrefs, Snapshot } from "./data/types";
import { dailyFacts, writeLocally } from "./briefFacts";

/*
  Who gets told what, and when, with the app closed. Pure: the notification job feeds it a household and a time
  window and gets back a list of messages; delivery and de-duplication happen in the job.
*/

export type Outgoing = {
  userId: string;
  key: string; // unique per user and message, used to send each one once
  kind: "reminder" | "deadline" | "maintenance" | "briefing";
  title: string;
  body: string;
  url: string;
  /** Inside the person's quiet hours: kept in the app, not pushed to the phone. */
  quiet: boolean;
};

const MONEY = new Set(["bill", "deadline", "renewal"]);
export const BRIEFING_HOUR = 7;

export function planNotifications(snap: Snapshot, memberPrefs: MemberPrefs[], since: Date, until: Date): Outgoing[] {
  const tz = snap.household.timezone;
  const out: Outgoing[] = [];
  const prefsFor = (uid: string) => memberPrefs.find((p) => p.user_id === uid);
  const ids = snap.members.map((m) => m.user_id);

  for (const a of dueAlerts(snap, tz, since, until)) {
    const kind = a.item.source === "maintenance" ? "maintenance" : MONEY.has(a.item.kind) ? "deadline" : "reminder";
    const text = alertText(a, (t) => formatTime(t));
    const local = nowIn(tz, a.at).time;
    for (const uid of a.item.who ? [a.item.who] : ids) {
      const p = prefsFor(uid);
      const on = kind === "deadline" ? (p?.notify.deadlines ?? p?.notify.reminders ?? true) : (p?.notify.reminders ?? true);
      if (!on) continue;
      out.push({
        userId: uid,
        key: `alert:${a.key}`,
        kind,
        title: text.title,
        body: text.body,
        url: kind === "maintenance" ? "/our-home?tab=upkeep" : kind === "deadline" ? "/our-home?tab=bills" : "/our-time",
        quiet: inQuietHours(local, p?.quiet_start, p?.quiet_end),
      });
    }
  }

  // The morning briefing, once a day at 7 in the household's time zone.
  const pref = snap.prefs?.briefing ?? "daily";
  if (pref === "daily" || pref === "daily_weekly") {
    const local = nowIn(tz, until);
    const at = nowIn(tz, since);
    const crossed = local.hour >= BRIEFING_HOUR && (at.date !== local.date || at.hour < BRIEFING_HOUR);
    if (crossed) {
      for (const uid of ids) {
        const p = prefsFor(uid);
        if (p && !p.notify.briefing) continue;
        const share = snap.prefs?.ai_uses_household_context !== false;
        out.push({ userId: uid, key: `brief:${local.date}`, kind: "briefing", title: "Today at home", body: writeLocally(dailyFacts(snap, local.date, uid, share)).slice(0, 240), url: "/home", quiet: inQuietHours(local.time, p?.quiet_start, p?.quiet_end) });
      }
    }
  }
  return out;
}
