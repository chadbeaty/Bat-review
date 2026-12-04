import { describe, expect, it } from "vitest";
import { destinationFor } from "@/lib/ai/route";
import type { CaptureItem } from "@/lib/ai/schema";
import { calendarBetween, clashesWith, dueAlerts, findConflicts, freeEvenings, inQuietHours } from "@/lib/calendar";
import { withDefaults } from "@/lib/data/defaults";
import { buildFromProposal, completeMaintenance, completeReminder, everyFrom, snoozeReminder } from "@/lib/data/ops";
import type { Maintenance, Member, Reminder, Snapshot } from "@/lib/data/types";
import { describeRecurrence, monthGrid, nextOccurrence, nthWeekdayOfMonth, occurrencesBetween, upcomingOccurrence, zonedInstant } from "@/lib/dates";

const H = "00000000-0000-4000-8000-000000000001";
const U = "00000000-0000-4000-8000-000000000002";
const rem = (title: string, remind_on: string, extra: Partial<Reminder> = {}) => withDefaults("reminders", { household_id: H, title, remind_on, ...extra }, U) as Reminder;
const snapOf = (reminders: Reminder[], maintenance: Maintenance[] = []) => ({ reminders, tasks: [], maintenance }) as Pick<Snapshot, "reminders" | "tasks" | "maintenance">;

describe("smart recurrence", () => {
  it("finds the nth and last weekday of a month", () => {
    expect(nthWeekdayOfMonth("2026-12-15", "MO", 1)).toBe("2026-12-07");
    expect(nthWeekdayOfMonth("2026-12-15", "FR", -1)).toBe("2026-12-25");
    expect(nthWeekdayOfMonth("2027-02-01", "SU", 4)).toBe("2027-02-28");
  });

  it("repeats 'the first Monday' month to month", () => {
    const r = { freq: "monthly" as const, interval: 1, weekdays: ["MO" as const], setpos: 1 };
    expect(nextOccurrence("2026-12-07", r)).toBe("2027-01-04");
    expect(occurrencesBetween("2026-12-07", r, "2026-12-01", "2027-03-31")).toEqual(["2026-12-07", "2027-01-04", "2027-02-01", "2027-03-01"]);
    expect(describeRecurrence(r)).toBe("The first Monday of every month");
  });

  it("stops at 'until'", () => {
    const r = { freq: "weekly" as const, interval: 1, weekdays: ["MO" as const], until: "2026-12-21" };
    expect(occurrencesBetween("2026-12-07", r, "2026-12-01", "2027-01-31")).toEqual(["2026-12-07", "2026-12-14", "2026-12-21"]);
    expect(upcomingOccurrence("2026-12-07", r, "2027-01-10")).toBe("2026-12-21");
    expect(describeRecurrence(r)).toBe("Every Monday, until Dec 21");
  });

  it("marking a missed monthly bill paid moves it forward once, with no pile-up", () => {
    const bill = rem("Water bill", "2026-09-15", { kind: "bill", amount: 84, recurrence: { freq: "monthly", interval: 1 }, snoozed_until: "2026-12-01T10:00:00Z" });
    expect(completeReminder(bill, "2026-12-03")).toEqual({ remind_on: "2026-12-15", snoozed_until: null });
  });

  it("a finished series is done instead of rolling forward", () => {
    const r = rem("Swim", "2026-12-21", { recurrence: { freq: "weekly", interval: 1, weekdays: ["MO"], until: "2026-12-21" } });
    expect(completeReminder(r, "2026-12-21")).toMatchObject({ done: true });
  });

  it("upkeep schedules the next one from the day it was actually done", () => {
    const m = withDefaults("maintenance", { household_id: H, title: "Change the furnace filter", every_n: 3, every_unit: "months", next_due: "2026-11-01" }, U) as Maintenance;
    const { patch, log } = completeMaintenance(m, U, "2026-12-03", { cost: 18 });
    expect(patch).toEqual({ last_done: "2026-12-03", next_due: "2027-03-03" });
    expect(log).toMatchObject({ maintenance_id: m.id, done_on: "2026-12-03", done_by: U, cost: 18 });
    expect(everyFrom({ freq: "yearly", interval: 1 })).toEqual({ every_n: 1, every_unit: "years" });
  });

  it("month grids start on Monday and end on Sunday", () => {
    const g = monthGrid("2026-12-10");
    expect(g[0]).toBe("2026-11-30");
    expect(g.at(-1)).toBe("2027-01-03");
    expect(g.length % 7).toBe(0);
  });
});

describe("calendar", () => {
  const soccer = rem("Soccer", "2026-12-08", { kind: "activity", remind_time: "17:30", recurrence: { freq: "weekly", interval: 1, weekdays: ["TU"] } });
  const dinner = rem("Team dinner", "2026-12-08", { kind: "event", remind_time: "17:00", end_time: "19:00" });
  const dentist = rem("Dentist", "2026-12-08", { kind: "appointment", remind_time: "19:00" });
  const bday = rem("Iris's birthday", "2026-12-08", { kind: "birthday", recurrence: { freq: "yearly", interval: 1 } });

  it("expands repeats into the range and sorts all-day first", () => {
    const items = calendarBetween(snapOf([soccer, dinner, bday]), "2026-12-07", "2026-12-16");
    expect(items.map((i) => `${i.date} ${i.title}`)).toEqual(["2026-12-08 Iris's birthday", "2026-12-08 Team dinner", "2026-12-08 Soccer", "2026-12-15 Soccer"]);
  });

  it("finds overlaps, not back-to-back events or all-day items", () => {
    const c = findConflicts(calendarBetween(snapOf([soccer, dinner, dentist, bday]), "2026-12-08", "2026-12-08"));
    expect(c.map((x) => [x.a.title, x.b.title].sort())).toEqual([["Soccer", "Team dinner"]]);
  });

  it("warns before saving something that clashes", () => {
    expect(clashesWith(snapOf([soccer]), { date: "2026-12-15", start: "18:00" }).map((i) => i.title)).toEqual(["Soccer"]);
    expect(clashesWith(snapOf([soccer]), { date: "2026-12-15", start: "18:30" })).toEqual([]);
    expect(clashesWith(snapOf([soccer]), { date: "2026-12-16", start: "18:00" })).toEqual([]);
  });

  it("free evenings skip nights that are already taken", () => {
    const items = calendarBetween(snapOf([soccer, dinner]), "2026-12-07", "2026-12-13");
    expect(freeEvenings(items, "2026-12-07", 7)).toEqual(["2026-12-07", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
  });
});

describe("alerts", () => {
  const tz = "America/Chicago";

  it("turns wall-clock times into the right instant, across daylight saving", () => {
    expect(zonedInstant("2026-12-08", "17:30", tz).toISOString()).toBe("2026-12-08T23:30:00.000Z");
    expect(zonedInstant("2026-07-08", "17:30", tz).toISOString()).toBe("2026-07-08T22:30:00.000Z");
  });

  it("fires the default lead times for each kind", () => {
    const appt = rem("Dentist", "2026-12-10", { kind: "appointment", remind_time: "15:00" });
    const bill = rem("Water bill", "2026-12-10", { kind: "bill", amount: 84 });
    const day = (d: string) => [new Date(`${d}T06:00:00Z`), new Date(`${d}T06:00:00Z`)] as const;
    const fired = (from: string, to: string) => dueAlerts(snapOf([appt, bill]), tz, new Date(from), new Date(to)).map((a) => `${a.item.title}:${a.minutesBefore}`);
    // Bills: three days ahead at 9 am, then on the day. Appointments: a day ahead, then an hour ahead.
    expect(fired("2026-12-07T14:00:00Z", "2026-12-07T16:00:00Z")).toEqual(["Water bill:4320"]);
    expect(fired("2026-12-09T20:00:00Z", "2026-12-09T22:00:00Z")).toEqual(["Dentist:1440"]);
    expect(fired("2026-12-10T14:30:00Z", "2026-12-10T15:30:00Z")).toEqual(["Water bill:0"]);
    expect(fired("2026-12-10T19:30:00Z", "2026-12-10T20:30:00Z")).toEqual(["Dentist:60"]);
    void day;
  });

  it("custom alerts replace the defaults, and a snooze holds them until it fires", () => {
    const r = rem("Call grandma", "2026-12-10", { remind_time: "18:00", alerts: [15] });
    expect(dueAlerts(snapOf([r]), tz, new Date("2026-12-10T23:30:00Z"), new Date("2026-12-11T00:00:00Z")).map((a) => a.minutesBefore)).toEqual([15]);
    const snoozed = { ...r, ...snoozeReminder(30, new Date("2026-12-10T23:45:00Z")) } as Reminder;
    const due = dueAlerts(snapOf([snoozed]), tz, new Date("2026-12-10T23:30:00Z"), new Date("2026-12-11T00:30:00Z"));
    expect(due.map((a) => a.at.toISOString())).toEqual(["2026-12-11T00:15:00.000Z"]);
  });

  it("upkeep is due at 9 am on its day", () => {
    const m = withDefaults("maintenance", { household_id: H, title: "Test smoke alarms", next_due: "2026-12-10" }, U) as Maintenance;
    const due = dueAlerts(snapOf([], [m]), tz, new Date("2026-12-10T14:00:00Z"), new Date("2026-12-10T16:00:00Z"));
    expect(due.map((a) => a.item.title)).toEqual(["Test smoke alarms"]);
  });

  it("quiet hours can wrap past midnight", () => {
    expect(inQuietHours("23:30", "22:00", "07:00")).toBe(true);
    expect(inQuietHours("06:59", "22:00", "07:00")).toBe(true);
    expect(inQuietHours("07:00", "22:00", "07:00")).toBe(false);
    expect(inQuietHours("13:00", "12:00", "14:00")).toBe(true);
    expect(inQuietHours("13:00", null, null)).toBe(false);
  });
});

describe("the Brain files into the new rooms", () => {
  const me = { household_id: H, user_id: U, role: "owner", display_name: "Maya", ink: "fern", joined_at: "" } as Member;
  const ctx = { householdId: H, me, partner: null, lists: [], entryId: "e" };
  const item = (p: Partial<CaptureItem> & Pick<CaptureItem, "type" | "title">) => ({ priority: "normal", needs: [], confidence: 0.8, ...p }) as CaptureItem;

  it("maintenance goes to Upkeep with its interval", () => {
    const i = item({ type: "maintenance", title: "Change the furnace filter", due_date: "2026-12-02", recurrence: { freq: "monthly", interval: 3 } });
    expect(destinationFor(i)).toBe("maintenance");
    expect(buildFromProposal(i, ctx)).toMatchObject({ table: "maintenance", row: { title: "Change the furnace filter", every_n: 3, every_unit: "months", next_due: "2026-12-02" } });
  });

  it("projects and reference information get their own homes", () => {
    expect(buildFromProposal(item({ type: "household_project", title: "Organize the garage" }), ctx).table).toBe("projects");
    expect(buildFromProposal(item({ type: "reference", title: "Furnace model TUH1B080" }), ctx).table).toBe("info_items");
  });

  it("dated bills keep their amount; renewals are labeled", () => {
    expect(buildFromProposal(item({ type: "bill", title: "Water bill", due_date: "2026-12-15", estimated_cost: 84 }), ctx)).toMatchObject({ table: "reminders", row: { kind: "bill", amount: 84 } });
    expect(buildFromProposal(item({ type: "bill", title: "Renew the car registration", due_date: "2027-01-15", category: "administrative" }), ctx).row).toMatchObject({ kind: "renewal" });
  });

  it("events keep an end time and a place", () => {
    const built = buildFromProposal(item({ type: "appointment", title: "Dentist", due_date: "2026-12-10", due_time: "15:00", end_time: "16:00", location: "Main St" }), ctx);
    expect(built.row).toMatchObject({ remind_time: "15:00", end_time: "16:00", location: "Main St" });
  });
});
