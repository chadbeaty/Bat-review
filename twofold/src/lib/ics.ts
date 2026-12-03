import type { Recurrence } from "./ai/schema";
import { addDays } from "./dates";

/*
  iCalendar (RFC 5545) for the read-only feed people subscribe to from Apple Calendar or Google Calendar. Times are
  wall-clock in the household's time zone (TZID), so repeating events stay at 5:30 across daylight saving.
*/

export type FeedRow = {
  uid: string;
  title: string;
  kind: string;
  on_date: string;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  notes: string | null;
  recurrence: Recurrence | null;
  updated_at: string;
  household_name: string;
  household_tz: string;
};

function esc(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/[,;]/g, (c) => `\\${c}`);
}

/** Lines longer than 75 octets are folded with CRLF + space. */
function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (new TextEncoder().encode(rest).length > 75) {
    let cut = 75;
    while (new TextEncoder().encode(rest.slice(0, cut)).length > 75) cut--;
    out.push(rest.slice(0, cut));
    rest = ` ${rest.slice(cut)}`;
  }
  out.push(rest);
  return out.join("\r\n");
}

const d8 = (iso: string) => iso.replace(/-/g, "");
const t6 = (t: string) => `${t.slice(0, 2)}${t.slice(3, 5)}00`;
const stamp = (ts: string) => new Date(ts).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export function rrule(r: Recurrence | null): string | null {
  if (!r) return null;
  const parts = [`FREQ=${r.freq.toUpperCase()}`];
  if ((r.interval ?? 1) > 1) parts.push(`INTERVAL=${r.interval}`);
  if (r.freq === "monthly" && r.setpos && r.weekdays?.length) parts.push(`BYDAY=${r.setpos}${r.weekdays[0]}`);
  else if (r.freq === "weekly" && r.weekdays?.length) parts.push(`BYDAY=${r.weekdays.join(",")}`);
  if (r.until) parts.push(`UNTIL=${d8(r.until)}T235959Z`);
  return parts.join(";");
}

const LABEL: Record<string, string> = { bill: "Bill", deadline: "Deadline", renewal: "Renewal", task: "To do", maintenance: "Upkeep", birthday: "Birthday", anniversary: "Anniversary" };

export function buildIcs(rows: FeedRow[], opts: { name: string; tz: string; host: string }): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//TwoFold//Our Time//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${esc(opts.name)}`, `X-WR-TIMEZONE:${opts.tz}`, "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H"];
  for (const r of rows) {
    const label = LABEL[r.kind];
    const title = label && (r.kind === "task" || r.kind === "maintenance" || ["bill", "deadline", "renewal"].includes(r.kind)) ? `${r.title} (${label.toLowerCase()})` : r.title;
    lines.push("BEGIN:VEVENT", `UID:${r.uid}@${opts.host}`, `DTSTAMP:${stamp(r.updated_at)}`, `LAST-MODIFIED:${stamp(r.updated_at)}`, `SUMMARY:${esc(title)}`);
    if (r.start_time) {
      lines.push(`DTSTART;TZID=${opts.tz}:${d8(r.on_date)}T${t6(r.start_time)}`);
      const end = r.end_time && r.end_time > r.start_time ? r.end_time : null;
      if (end) lines.push(`DTEND;TZID=${opts.tz}:${d8(r.on_date)}T${t6(end)}`);
      else lines.push("DURATION:PT1H");
    } else {
      lines.push(`DTSTART;VALUE=DATE:${d8(r.on_date)}`, `DTEND;VALUE=DATE:${d8(addDays(r.on_date, 1))}`, "TRANSP:TRANSPARENT");
    }
    const rule = rrule(r.recurrence);
    if (rule) lines.push(`RRULE:${rule}`);
    if (r.location) lines.push(`LOCATION:${esc(r.location)}`);
    if (r.notes) lines.push(`DESCRIPTION:${esc(r.notes.slice(0, 1000))}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
