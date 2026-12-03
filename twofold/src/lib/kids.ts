import type { CalItem } from "./calendar";
import type { Person, Reminder, Task } from "./data/types";

/*
  What belongs on the Kids tab. Items remember their child by name (`related_person`), the way the Brain writes it.
  An item counts when it names a child there or in its title, or is filed as a kids to-do, a school event or a kids'
  activity (the Brain files only kids' classes, lessons and practices as "activity").
*/

export function kidsOf(people: Person[]): Person[] {
  return people.filter((p) => p.kind === "child" && !p.deleted_at);
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Which child an item is about (by its link, then its title), or null when it's for "the kids" in general. */
export function kidFor(item: { title: string; related_person?: string | null; person?: string | null }, kids: Person[]): string | null {
  const linked = (item.related_person ?? item.person ?? "").trim().toLowerCase();
  if (linked) {
    const hit = kids.find((k) => k.name.toLowerCase() === linked);
    if (hit) return hit.name;
  }
  return kids.find((k) => new RegExp(`\\b${escape(k.name)}(?:'s)?\\b`, "i").test(item.title))?.name ?? null;
}

export function isKidsTask(t: Task, kids: Person[]): boolean {
  return t.category === "kids" || kidFor(t, kids) != null;
}

export function isKidsReminder(r: Pick<Reminder, "title" | "kind" | "related_person">, kids: Person[]): boolean {
  return r.kind === "school" || r.kind === "activity" || kidFor(r, kids) != null;
}

/** Calendar occurrences that belong to the kids (events and reminders; to-dos are listed on their own). */
export function kidsCalendar(items: CalItem[], reminders: Reminder[], kids: Person[]): CalItem[] {
  const byId = new Map(reminders.map((r) => [r.id, r]));
  return items.filter((i) => {
    if (i.source !== "reminder") return false;
    const r = byId.get(i.id);
    return r ? isKidsReminder(r, kids) : false;
  });
}

/** "4" from a birthdate, as of `today`; null without a birthdate. */
export function ageOn(birthdate: string | null, today: string): number | null {
  if (!birthdate) return null;
  const [y, m, d] = birthdate.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  let age = ty - y;
  if (tm < m || (tm === m && td < d)) age--;
  return age >= 0 ? age : null;
}
