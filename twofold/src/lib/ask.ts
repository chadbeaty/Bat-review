import { calendarBetween, freeEvenings, type CalItem } from "./calendar";
import { addDays, dayInSentence, upcomingOccurrence, weekdayOf, type IsoDate } from "./dates";
import { artFor, pickIdeas, pickMeals, type ArtKind, type Meal } from "./ideas";
import type { Reminder, Snapshot, Task } from "./data/types";

/*
  Questions TwoFold can answer straight from your own household, on the phone, with no AI call:
  "What's coming up this week?", "What should we do this weekend?", "Help me organize our errands",
  "Find us a date night idea", "What's on the shopping list?", "What bills are due?".
  Anything that isn't one of these questions is something to file, and goes to the Brain as before.
*/

export type AskIdea = { title: string; art: ArtKind; saved: boolean; id?: string };
export type AskDay = { date: IsoDate; items: CalItem[] };

export type AskAnswer = {
  intent: "week" | "weekend" | "today" | "tomorrow" | "errands" | "idea" | "shopping" | "bills" | "dinner" | "organize" | "makelist";
  lead: string;
  days?: AskDay[];
  free?: IsoDate[];
  ideas?: AskIdea[];
  tasks?: Task[];
  shopping?: { count: number; names: string[] };
  bills?: { reminder: Reminder; on: IsoDate }[];
  /** Dinner ideas, each with what's still needed from the store. */
  meals?: { meal: Meal; missing: string[] }[];
  /** Usual items that were checked off and can go back on the list. */
  restock?: string[];
  /** Offer the Plan the week screen. */
  plan?: boolean;
};

const MONEY = new Set(["bill", "deadline", "renewal"]);

function groupByDay(items: CalItem[], from: IsoDate, days: number, keepEmpty = false): AskDay[] {
  const out: AskDay[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    const its = items.filter((x) => x.date === date);
    if (its.length || keepEmpty) out.push({ date, items: its });
  }
  return out;
}

/** The coming Saturday and Sunday (today counts if it's the weekend). */
export function weekendOf(today: IsoDate): [IsoDate, IsoDate] {
  const wd = weekdayOf(today);
  if (wd === "SU") return [addDays(today, -1), today];
  const toSat = { MO: 5, TU: 4, WE: 3, TH: 2, FR: 1, SA: 0 }[wd];
  const sat = addDays(today, toSat);
  return [sat, addDays(sat, 1)];
}

function count(n: number, one: string, many = `${one}s`) {
  return `${n === 0 ? "No" : n} ${n === 1 ? one : many}`;
}

const COMMAND = /^(?:(?:hey|hi|ok|okay)\b[\s,]*)?(?:twofold\b[\s,]*)?(?:please\s+|can you\s+|could you\s+|would you\s+|will you\s+|can we\s+|let's\s+|i need you to\s+)*(?:please\s+)?(?:add|put|remind|schedule|book|buy|get|grab|pick up|note|save|write down)\b/;

export function detectIntent(text: string): AskAnswer["intent"] | null {
  const t = text.trim().toLowerCase().replace(/[’']/g, "'");
  if (!t) return null;
  // Asked as plain requests rather than questions (these are the suggested prompts on the Ask screen).
  if (/^(?:let's |help me |help us |can you |please )?plan (?:our|the|this) weekend\b/.test(t)) return "weekend";
  if (/\bmake (?:a|the|our|me a|us a) (?:shopping|grocery) list\b/.test(t)) return "makelist";
  if (/\borgani[sz]e (?:the|our|this|my) week\b|\bplan (?:the|our|this) week\b/.test(t)) return "organize";
  // "Can you add chicken to the shopping list?" is a job to do, not a question about the list.
  if (COMMAND.test(t)) return null;
  const question = /\?$/.test(t) || /^(what|what's|whats|when|where|how|any|anything|do we|is there|are there|show|find|suggest|help|give|recommend|tell me|ideas?)\b/.test(t);
  // "Plan a date night next Friday" is something to put on the calendar, not a question.
  if (/\b(date|night out|evening)\b/.test(t) && /\b(idea|ideas|find|suggest|recommend|what should|something to do)\b/.test(t)) return "idea";
  if (!question) return null;
  if ((/\b(dinner|supper)\b/.test(t) && /\b(what|ideas?|suggest|should we|make|cook|eat|have)\b/.test(t)) || /\bwhat (?:should|can) we (?:eat|cook|make) tonight\b/.test(t)) return "dinner";
  if (/\berrand/.test(t)) return "errands";
  if (/\bweekend\b/.test(t)) return "weekend";
  if (/\b(shopping|grocer|the list|buy)\b/.test(t)) return "shopping";
  if (/\b(bill|bills|pay|owe|due)\b/.test(t) && !/\bweek\b/.test(t)) return "bills";
  if (/\btomorrow\b/.test(t)) return "tomorrow";
  if (/\btoday\b|\btonight\b/.test(t)) return "today";
  if (/\b(week|coming up|what's up|whats up|what do we have|what's on|whats on|schedule|busy|plans)\b/.test(t)) return "week";
  return null;
}

export function answer(snap: Snapshot, text: string, today: IsoDate): AskAnswer | null {
  const intent = detectIntent(text);
  if (!intent) return null;

  if (intent === "week" || intent === "today" || intent === "tomorrow") {
    const from = intent === "tomorrow" ? addDays(today, 1) : today;
    const days = intent === "week" ? 7 : 1;
    const items = calendarBetween(snap, from, addDays(from, days - 1));
    const grouped = groupByDay(items, from, days);
    const lead =
      intent === "week"
        ? items.length
          ? `${count(items.length, "thing")} in the next seven days.`
          : "Nothing on the calendar this week. A quiet one."
        : items.length
          ? `${count(items.length, "thing")} ${intent}.`
          : `Nothing on the calendar ${intent}.`;
    return { intent, lead, days: grouped };
  }

  if (intent === "weekend") {
    const [sat, sun] = weekendOf(today);
    const items = calendarBetween(snap, sat, sun);
    const free = freeEvenings(items, sat, 2);
    const saved = savedIdeas(snap);
    const ideas = [...saved.slice(0, 1), ...pickIdeas(snap.people.some((p) => p.kind === "child" && !p.deleted_at) ? "family" : "date", today, 3, saved.map((s) => s.title)).map((i) => ({ title: i.title, art: i.art, saved: false }))].slice(0, 3);
    const lead = items.length ? `${count(items.length, "thing")} on this weekend. Here's what's planned and a few ideas.` : "The weekend is wide open. A few ideas:";
    return { intent, lead, days: groupByDay(items, sat, 2, true), free, ideas };
  }

  if (intent === "idea") {
    const saved = savedIdeas(snap);
    const fresh = pickIdeas("date", today, 3, saved.map((s) => s.title)).map((i) => ({ title: i.title, art: i.art, saved: false }));
    const ideas = [...saved.slice(0, 2), ...fresh].slice(0, 4);
    const free = freeEvenings(calendarBetween(snap, today, addDays(today, 13)), today, 14).slice(0, 3);
    const lead = free.length ? `Here are a few ideas. You're both free ${dayInSentence(free[0], today)} evening.` : "Here are a few ideas.";
    return { intent, lead, ideas, free };
  }

  if (intent === "dinner") {
    // A busy evening (something on after 5) gets the quick ones first.
    const tonight = calendarBetween(snap, today, today, { tasks: false, upkeep: false }).filter((i) => i.start && i.start >= "16:30");
    const kids = snap.people.some((p) => p.kind === "child" && !p.deleted_at);
    const onList = new Set(snap.items.filter((i) => !i.deleted_at && !i.purchased).map((i) => i.name.trim().toLowerCase()));
    const meals = pickMeals(today, { busy: tonight.length > 0, kids }).map((meal) => ({ meal, missing: meal.ingredients.filter((x) => !onList.has(x.toLowerCase())) }));
    const lead = tonight.length ? `You've got ${tonight[0].title} tonight, so here are quick ones first.` : "A few easy ideas. Tap one to put what you need on the shopping list.";
    return { intent, lead, meals };
  }

  if (intent === "organize") {
    const items = calendarBetween(snap, today, addDays(today, 6), { tasks: false, upkeep: false });
    const open = snap.tasks.filter((t) => !t.deleted_at && t.status === "open");
    const overdue = open.filter((t) => t.due_date && t.due_date < today);
    const unowned = open.filter((t) => !t.assignee_id && t.due_date && t.due_date >= today && t.due_date <= addDays(today, 6));
    const tasks = [...overdue, ...unowned].slice(0, 6);
    const bits = [`${count(items.length, "thing")} on the calendar this week`];
    if (overdue.length) bits.push(`${count(overdue.length, "to-do")} past due`);
    if (unowned.length) bits.push(`${count(unowned.length, "to-do")} with no owner yet`);
    const lead = `${bits.join(", ")}.${tasks.length ? " Tap one to give it an owner or a date." : " Nothing needs sorting out."}`;
    return { intent, lead, days: groupByDay(items, today, 7), tasks, plan: true };
  }

  if (intent === "makelist") {
    const shop = openShopping(snap);
    const onList = new Set(snap.items.filter((i) => !i.deleted_at && !i.purchased).map((i) => i.name.trim().toLowerCase()));
    const restock = [...new Set(snap.items.filter((i) => !i.deleted_at && i.recurring && i.purchased && !onList.has(i.name.trim().toLowerCase())).map((i) => i.name))].slice(0, 12);
    const lead = restock.length ? `${count(shop.count, "thing")} on the list now. You usually get ${restock.length === 1 ? "one more thing" : `${restock.length} more`} too:` : shop.count ? `${count(shop.count, "thing")} on the list. Tell me what else to add, like "milk, eggs and bread".` : `The list is empty. Tell me what you need, like "milk, eggs and bread".`;
    return { intent, lead, shopping: shop, restock };
  }

  if (intent === "errands") {
    const tasks = snap.tasks
      .filter((t) => !t.deleted_at && t.status === "open")
      .filter((t) => t.category === "errands" || t.category === "shopping" || /\b(pick up|drop off|return|pharmacy|store|post office|bank|dry clean|grab)\b/i.test(t.title))
      .sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));
    const shop = openShopping(snap);
    const lead = tasks.length || shop.count ? `${count(tasks.length, "errand")} to run${shop.count ? `, plus ${shop.count} on the shopping list` : ""}.` : "No errands right now.";
    return { intent, lead, tasks, shopping: shop };
  }

  if (intent === "shopping") {
    const shop = openShopping(snap);
    return { intent, lead: shop.count ? `${count(shop.count, "thing")} on the list.` : "The shopping list is empty.", shopping: shop };
  }

  const bills = snap.reminders
    .filter((r) => !r.deleted_at && !r.done && MONEY.has(r.kind))
    .map((r) => ({ reminder: r, on: upcomingOccurrence(r.remind_on, r.recurrence, today) }))
    .filter((b) => b.on <= addDays(today, 30))
    .sort((a, b) => a.on.localeCompare(b.on));
  const total = bills.reduce((s, b) => s + (b.reminder.amount ?? 0), 0);
  return {
    intent: "bills",
    lead: bills.length ? `${count(bills.length, "bill")} in the next 30 days${total ? `, about $${Math.round(total).toLocaleString()}` : ""}.` : "No bills due in the next 30 days.",
    bills,
  };
}

function savedIdeas(snap: Snapshot): AskIdea[] {
  return snap.notes
    .filter((n) => !n.deleted_at && n.kind === "date_idea" && n.status === "open")
    .map((n) => ({ title: n.title, art: artFor(n.title), saved: true, id: n.id }));
}

function openShopping(snap: Snapshot) {
  const items = snap.items.filter((i) => !i.deleted_at && !i.purchased);
  return { count: items.length, names: items.slice(0, 6).map((i) => i.name) };
}
