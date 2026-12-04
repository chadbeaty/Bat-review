import { describe, expect, it } from "vitest";
import { dailyFacts, factsHash, weeklyFacts, writeLocally } from "@/lib/briefFacts";
import { withDefaults } from "@/lib/data/defaults";
import type { Maintenance, Member, MemberPrefs, Reminder, Snapshot, Task } from "@/lib/data/types";
import { buildIcs, rrule, type FeedRow } from "@/lib/ics";
import { planNotifications } from "@/lib/notify";

/* Things that leave the app: the calendar feed, notifications and the briefing fact sheet. */

const H = "00000000-0000-4000-8000-000000000001";
const MAYA = "00000000-0000-4000-8000-00000000000a";
const THEO = "00000000-0000-4000-8000-00000000000b";
const member = (user_id: string, display_name: string) => ({ household_id: H, user_id, display_name, role: "owner", ink: "fern", joined_at: "" }) as Member;
const rem = (title: string, remind_on: string, extra: Partial<Reminder> = {}) => withDefaults("reminders", { household_id: H, title, remind_on, ...extra }, MAYA) as Reminder;
const task = (title: string, extra: Partial<Task> = {}) => withDefaults("tasks", { household_id: H, title, ...extra }, MAYA) as Task;

function snapWith(p: Partial<Snapshot>): Snapshot {
  return {
    household: { id: H, name: "Home", owner_id: MAYA, max_members: 2, timezone: "America/Chicago", created_at: "", updated_at: "" },
    members: [member(MAYA, "Maya"), member(THEO, "Theo")],
    people: [withDefaults("household_people", { household_id: H, name: "Iris", kind: "child" }, MAYA)],
    prefs: { household_id: H, auto_organize_low_risk: false, ai_uses_household_context: true, briefing: "daily_weekly", updated_at: "" },
    memberPrefs: null,
    lists: [],
    items: [],
    tasks: [],
    comments: [],
    reminders: [],
    notes: [],
    entries: [],
    actions: [],
    activity: [],
    notifications: [],
    projects: [],
    info: [],
    maintenance: [],
    maintenanceLog: [],
    files: [],
    briefings: [],
    ...p,
  } as Snapshot;
}
const prefs = (user_id: string, extra: Partial<MemberPrefs> = {}) => withDefaults("household_member_preferences", { household_id: H, user_id, ...extra }, user_id) as MemberPrefs;

describe("calendar feed", () => {
  const row = (p: Partial<FeedRow>): FeedRow => ({ uid: "r-1", title: "Soccer", kind: "activity", on_date: "2026-12-08", start_time: "17:30:00", end_time: null, location: null, notes: null, recurrence: null, updated_at: "2026-12-01T10:00:00Z", household_name: "Home", household_tz: "America/Chicago", ...p });

  it("writes repeat rules, including 'the first Monday' and an end date", () => {
    expect(rrule({ freq: "weekly", interval: 1, weekdays: ["TU"] })).toBe("FREQ=WEEKLY;BYDAY=TU");
    expect(rrule({ freq: "monthly", interval: 1, weekdays: ["MO"], setpos: 1 })).toBe("FREQ=MONTHLY;BYDAY=1MO");
    expect(rrule({ freq: "weekly", interval: 2, weekdays: ["MO"], until: "2027-02-22" })).toBe("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO;UNTIL=20270222T235959Z");
  });

  it("produces a valid calendar with local times, all-day items and escaped text", () => {
    const ics = buildIcs(
      [
        row({ recurrence: { freq: "weekly", interval: 1, weekdays: ["TU"] }, end_time: "18:30:00", location: "Field 3, North Park" }),
        row({ uid: "m-2", title: "Change the furnace filter", kind: "maintenance", start_time: null }),
      ],
      { name: "Home · TwoFold", tz: "America/Chicago", host: "twofold.example" },
    );
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART;TZID=America/Chicago:20261208T173000");
    expect(ics).toContain("DTEND;TZID=America/Chicago:20261208T183000");
    expect(ics).toContain("RRULE:FREQ=WEEKLY;BYDAY=TU");
    expect(ics).toContain("LOCATION:Field 3\\, North Park");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261208\r\nDTEND;VALUE=DATE:20261209");
    expect(ics).toContain("SUMMARY:Change the furnace filter (upkeep)");
    expect(ics).toContain("UID:m-2@twofold.example");
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
});

describe("notifications", () => {
  const appt = rem("Dentist", "2026-12-10", { kind: "appointment", remind_time: "15:00", for_user_id: THEO });
  const bill = rem("Water bill", "2026-12-10", { kind: "bill", amount: 84 });

  it("goes to the person it's for, or to both, once per alert", () => {
    const s = snapWith({ reminders: [appt, bill] });
    const out = planNotifications(s, [prefs(MAYA), prefs(THEO)], new Date("2026-12-10T14:00:00Z"), new Date("2026-12-10T21:00:00Z"));
    const sent = out.filter((o) => o.kind !== "briefing").map((o) => `${o.title}:${o.userId === THEO ? "Theo" : "Maya"}:${o.kind}`);
    expect(sent.sort()).toEqual(["Dentist:Theo:reminder", "Water bill:Maya:deadline", "Water bill:Theo:deadline"]);
    expect(out.find((o) => o.title === "Water bill")?.body).toBe("Today · $84");
    expect(out.find((o) => o.title === "Dentist")?.body).toBe("In 1 hour at 3 pm");
  });

  it("respects switches and quiet hours", () => {
    const s = snapWith({ reminders: [bill] });
    const quiet = planNotifications(s, [prefs(MAYA, { quiet_start: "08:00", quiet_end: "10:00" }), prefs(THEO, { notify: { reminders: true, assigned: true, partner_activity: false, briefing: true, deadlines: false } })], new Date("2026-12-10T14:30:00Z"), new Date("2026-12-10T15:30:00Z"));
    const bills = quiet.filter((o) => o.kind === "deadline");
    expect(bills.map((o) => [o.userId, o.quiet])).toEqual([[MAYA, true]]);
  });

  it("sends the morning briefing once, at 7 in the household's time zone", () => {
    const s = snapWith({ reminders: [bill] });
    const at = (from: string, to: string) => planNotifications(s, [prefs(MAYA), prefs(THEO)], new Date(from), new Date(to)).filter((o) => o.kind === "briefing");
    expect(at("2026-12-10T12:30:00Z", "2026-12-10T13:05:00Z")).toHaveLength(2); // 6:30 → 7:05 in Chicago
    expect(at("2026-12-10T13:05:00Z", "2026-12-10T13:40:00Z")).toHaveLength(0);
    expect(at("2026-12-10T12:30:00Z", "2026-12-10T13:05:00Z")[0].key).toBe("brief:2026-12-10");
    const off = snapWith({ prefs: { ...s.prefs, briefing: "weekly" } });
    expect(planNotifications(off, [], new Date("2026-12-10T12:30:00Z"), new Date("2026-12-10T13:05:00Z")).filter((o) => o.kind === "briefing")).toHaveLength(0);
  });

  it("upkeep due today is announced to whoever does it", () => {
    const m = withDefaults("maintenance", { household_id: H, title: "Test smoke alarms", next_due: "2026-12-10", assignee_id: THEO }, MAYA) as Maintenance;
    const out = planNotifications(snapWith({ maintenance: [m] }), [], new Date("2026-12-10T14:30:00Z"), new Date("2026-12-10T15:30:00Z"));
    expect(out.map((o) => [o.kind, o.userId, o.url])).toEqual([["maintenance", THEO, "/our-home?tab=upkeep"]]);
  });
});

describe("briefing facts", () => {
  const s = snapWith({
    reminders: [
      rem("Iris's recital", "2026-12-10", { kind: "school", remind_time: "17:00", end_time: "18:00" }),
      rem("Theo's team dinner", "2026-12-10", { kind: "event", remind_time: "17:30", end_time: "19:00", for_user_id: THEO }),
      rem("Water bill", "2026-12-08", { kind: "bill", amount: 84 }),
    ],
    tasks: [task("Call the plumber", { due_date: "2026-12-07" }), task("Book a sitter", { due_date: "2026-12-11" })],
  });

  it("only uses what's on the calendar and lists, and writes plainly without AI", () => {
    const f = dailyFacts(s, "2026-12-10", MAYA);
    expect(f.today.map((t) => t.title)).toEqual(["Iris's recital", "Theo's team dinner"]);
    expect(f.clashes).toEqual(["Iris's recital and Theo's team dinner"]);
    const text = writeLocally(f);
    expect(text).toContain("Two things on today: Iris's recital at 5 pm and Theo's team dinner at 5:30 pm.");
    expect(text).toContain("overlap");
    expect(text).toContain("Water bill is past due.");
    expect(text).toContain("One task has slipped past its date.");
  });

  it("names nobody when the household turned names off", () => {
    const f = dailyFacts(s, "2026-12-10", MAYA, false);
    const json = JSON.stringify(f);
    expect(json).not.toMatch(/Iris|Theo|Maya/);
    expect(f.today[1].who).toBe("your partner");
  });

  it("the weekly sheet finds clashes, owners needed and free evenings", () => {
    const f = weeklyFacts(s, "2026-12-07", MAYA);
    expect(f.clashes).toEqual(["Thursday: Iris's recital and Theo's team dinner"]);
    expect(f.unassigned).toEqual(["Call the plumber", "Book a sitter"]);
    expect(f.freeEvenings).not.toContain("Thursday");
    expect(writeLocally(f)).toMatch(/free .* evening/);
    expect(factsHash(f)).toBe(factsHash(weeklyFacts(s, "2026-12-07", MAYA)));
    expect(factsHash(f)).not.toBe(factsHash(weeklyFacts(s, "2026-12-14", MAYA)));
  });
});
