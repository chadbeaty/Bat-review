import * as chrono from "chrono-node";
import { addDays, addMonths, diffDays, nthWeekdayOfMonth } from "../dates";
import {
  ADMIN_WORDS, APPOINTMENT_WORDS, BILL_WORDS, CLEANING_WORDS, ERRAND_WORDS, EVENT_WORDS, FINANCIAL_WORDS, KID_WORDS,
  MAINTENANCE, aisleFor, listForAisle, splitAtAnd,
} from "./lexicon";
import { listHeader, pastedLines } from "./pastedList";
import { WEEKDAYS, type CaptureContext, type CaptureItem, type CaptureResult, type Recurrence, type TaskCategory, type Weekday } from "./schema";

/*
  The on-device Brain: a rule-based parser that handles the everyday captures (shopping, chores, birthdays,
  appointments, bills, maintenance, date nights, recurring events) with no AI call and no cost. It's the fallback
  when no AI key is set or the provider fails, and the reference the AI output is tested against.
*/

type When = { date: string | null; time: string | null; end: string | null; vague: boolean; text: string[]; recurrence: Recurrence | null };
const ORDINALS: Record<string, number> = { first: 1, "1st": 1, second: 2, "2nd": 2, third: 3, "3rd": 3, fourth: 4, "4th": 4, last: -1 };

const VAGUE = /\b(next month|this month|later this (?:month|year)|soon|sometime|some time|at some point|in a few weeks|in the spring|in the summer|in the fall|this year)\b/i;
const WEEKDAY_WORDS: Record<string, Weekday> = {
  sunday: "SU", monday: "MO", tuesday: "TU", wednesday: "WE", thursday: "TH", friday: "FR", saturday: "SA",
  sundays: "SU", mondays: "MO", tuesdays: "TU", wednesdays: "WE", thursdays: "TH", fridays: "FR", saturdays: "SA",
};

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function findRecurrence(s: string): { rec: Recurrence | null; text: string | null } {
  let m: RegExpMatchArray | null;
  // "the first Monday of every month", "every last Friday of the month"
  if ((m = s.match(/\b(?:on\s+)?(?:every\s+|each\s+)?(?:the\s+)?(first|1st|second|2nd|third|3rd|fourth|4th|last)\s+(mon|tues|wednes|thurs|fri|satur|sun)day\s+(?:of\s+)?(?:every|each|the|a)\s+month\b/i))) {
    return { rec: { freq: "monthly", interval: 1, weekdays: [WEEKDAY_WORDS[`${m[2].toLowerCase()}day`]], setpos: ORDINALS[m[1].toLowerCase()] }, text: m[0] };
  }
  if ((m = s.match(/\b(every\s+other|every|each)\s+((?:(?:mon|tues|wednes|thurs|fri|satur|sun)days?(?:\s*(?:,|and|&)\s*)?)+)/i))) {
    const days = [...m[2].matchAll(/(mon|tues|wednes|thurs|fri|satur|sun)day/gi)].map((d) => WEEKDAY_WORDS[`${d[1].toLowerCase()}day`]);
    return { rec: { freq: "weekly", interval: /other/i.test(m[1]) ? 2 : 1, weekdays: [...new Set(days)] }, text: m[0] };
  }
  if ((m = s.match(/\b(?:on\s+)?((?:mon|tues|wednes|thurs|fri|satur|sun)days)\b/i))) {
    return { rec: { freq: "weekly", interval: 1, weekdays: [WEEKDAY_WORDS[m[1].toLowerCase()]] }, text: m[0] };
  }
  if ((m = s.match(/\b(every\s+day|daily|each\s+day|every\s+morning|every\s+night|every\s+evening)\b/i))) return { rec: { freq: "daily", interval: 1 }, text: m[0] };
  if ((m = s.match(/\b(every\s+other\s+week|biweekly|every\s+two\s+weeks|every\s+2\s+weeks)\b/i))) return { rec: { freq: "weekly", interval: 2 }, text: m[0] };
  if ((m = s.match(/\b(every\s+week|weekly|each\s+week)\b/i))) return { rec: { freq: "weekly", interval: 1 }, text: m[0] };
  if ((m = s.match(/\bevery\s+(\d+|two|three|four|six)\s+months\b/i))) {
    const n = ({ two: 2, three: 3, four: 4, six: 6 } as Record<string, number>)[m[1].toLowerCase()] ?? Number(m[1]);
    return { rec: { freq: "monthly", interval: n }, text: m[0] };
  }
  if ((m = s.match(/\b(every\s+month|monthly|each\s+month)\b/i))) return { rec: { freq: "monthly", interval: 1 }, text: m[0] };
  if ((m = s.match(/\b(every\s+year|yearly|annually|each\s+year)\b/i))) return { rec: { freq: "yearly", interval: 1 }, text: m[0] };
  return { rec: null, text: null };
}

export function extractWhen(sentence: string, ctx: CaptureContext): When {
  const out: When = { date: null, time: null, end: null, vague: false, text: [], recurrence: null };
  const { rec, text: recText } = findRecurrence(sentence);
  if (rec) {
    out.recurrence = rec;
    if (recText) out.text.push(recText);
  }
  // "until June 5", "through the end of May": when a series stops.
  let untilText: string | null = null;
  const untilMatch = rec ? sentence.match(/\b(?:until|till|til|through|thru)\s+(?:the\s+end\s+of\s+)?([^,.;]+)/i) : null;
  if (untilMatch && rec) {
    const [uy, um, ud] = ctx.today.split("-").map(Number);
    const u = chrono.parse(untilMatch[1], { instant: new Date(Date.UTC(uy, um - 1, ud, 12)), timezone: 0 }, { forwardDate: true })[0];
    if (u) {
      let until = `${u.start.get("year")}-${pad(u.start.get("month") ?? 1)}-${pad(u.start.get("day") ?? 1)}`;
      // "until June" / "through the end of May" mean the whole month.
      if (!u.start.isCertain("day") || /end\s+of/i.test(untilMatch[0])) until = addDays(addMonths(`${until.slice(0, 7)}-01`, 1), -1);
      if (until >= ctx.today) {
        rec.until = until;
        untilText = untilMatch[0];
        out.text.push(untilText);
      }
    }
  }
  const vague = sentence.match(VAGUE);
  if (vague) {
    out.vague = true;
    out.text.push(vague[0]);
  }
  const [y, mo, d] = ctx.today.split("-").map(Number);
  const [hh, mm] = ctx.now.split(":").map(Number);
  const ref = new Date(Date.UTC(y, mo - 1, d, hh, mm));
  // Strip the recurrence words, but keep a weekday so "every Tuesday" lands on the next Tuesday.
  let forChrono = recText ? sentence.replace(recText, rec?.weekdays?.length && !rec.setpos ? ` ${dayName(rec.weekdays[0])} ` : " ") : sentence;
  if (untilText) forChrono = forChrono.replace(untilText, " ");
  if (vague) forChrono = forChrono.replace(vague[0], " ");
  forChrono = forChrono.replace(/\b(date[- ]night|night out|game night|movie night)\b/gi, " ");
  const results = chrono.parse(forChrono, { instant: ref, timezone: 0 }, { forwardDate: true });
  const r = results.find((x) => !/^(now|today's)$/i.test(x.text));
  if (r) {
    const date = `${r.start.get("year")}-${pad(r.start.get("month") ?? 1)}-${pad(r.start.get("day") ?? 1)}`;
    out.date = diffDays(date, ctx.today) < 0 ? null : date;
    if (r.start.isCertain("hour")) {
      let hour = r.start.get("hour") ?? 0;
      // "at 5" around the house means 5 pm.
      if (!r.start.isCertain("meridiem") && hour >= 1 && hour <= 6) hour += 12;
      out.time = `${pad(hour)}:${pad(r.start.get("minute") ?? 0)}`;
      // "from 3 to 4", "3-4:30pm": an end time, on the same side of noon as the start unless stated.
      if (r.end?.isCertain("hour")) {
        let endHour = r.end.get("hour") ?? 0;
        if (!r.end.isCertain("meridiem") && endHour < 12 && hour >= 12) endHour += 12;
        if (endHour < hour && endHour + 12 < 24) endHour += 12;
        const end = `${pad(endHour)}:${pad(r.end.get("minute") ?? 0)}`;
        if (end > out.time) out.end = end;
      }
    }
    if (!recText || !r.text.toLowerCase().includes(dayName(rec?.weekdays?.[0] ?? "MO").toLowerCase())) out.text.push(r.text);
    else out.text.push(r.text.replace(new RegExp(dayName(rec!.weekdays![0]), "i"), "").trim());
  }
  // "on the 15th": the next 15th.
  const nth = !r ? sentence.match(/\b(?:on\s+|by\s+)?the\s+(\d{1,2})(?:st|nd|rd|th)\b/i) : null;
  if (nth && Number(nth[1]) >= 1 && Number(nth[1]) <= 31) {
    const day = Number(nth[1]);
    const [ty, tm, td] = ctx.today.split("-").map(Number);
    const month = day >= td ? tm : tm + 1;
    const dt = new Date(Date.UTC(ty, month - 1, day));
    out.date = dt.toISOString().slice(0, 10);
    out.text.push(nth[0]);
  }
  if (out.recurrence?.setpos && out.recurrence.weekdays?.length && !r?.start.isCertain("day")) {
    const wd = out.recurrence.weekdays[0];
    const here = nthWeekdayOfMonth(ctx.today, wd, out.recurrence.setpos);
    out.date = here >= ctx.today ? here : nthWeekdayOfMonth(addMonths(`${ctx.today.slice(0, 7)}-01`, 1), wd, out.recurrence.setpos);
  }
  if (out.recurrence && !out.date && out.recurrence.weekdays?.length) {
    for (let i = 0; i < 7; i++) {
      const day = addDays(ctx.today, i);
      if (WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()] === out.recurrence.weekdays[0]) {
        out.date = day;
        break;
      }
    }
  }
  if (out.vague && out.date && !r?.start.isCertain("day")) out.date = null;
  return out;
}

function dayName(w: Weekday): string {
  return Object.entries(WEEKDAY_WORDS).find(([k, v]) => v === w && !k.endsWith("s"))?.[0] ?? "monday";
}

const LEAD_INS = [
  /^(?:so|ok|okay|also|and|oh|hey|um|alright|note|reminder|fyi)[:,]?\s+/i,
  /^(?:i|we)\s+(?:really\s+|still\s+|also\s+|definitely\s+)?(?:need|have|got|gotta|should|must|ought|want|wanna|would like)\s+to\s+/i,
  /^(?:i|we)\s+promised\s+(?:to\s+)?/i,
  /^(?:i|we)(?:'ll|\s+will|\s+am going to|'m going to|\s+are going to|'re going to|\s+can)\s+/i,
  /^(?:please\s+)?remind\s+(?:me|us)\s+(?:to\s+|about\s+|that\s+)?/i,
  /^(?:don't|dont|do not)\s+forget\s+(?:to\s+|about\s+)?/i,
  /^remember\s+(?:to\s+)?/i,
  /^(?:can|could|would|will)\s+you\s+(?:please\s+)?/i,
  /^please\s+/i,
  /^let's\s+|^lets\s+|^let us\s+/i,
  /^(?:we|i)\s+should\s+/i,
  /^need\s+to\s+/i,
  /^gotta\s+/i,
];

function clean(sentence: string, remove: string[], names: string[]): string {
  let t = sentence.trim();
  for (const r of remove) if (r) t = t.replace(r, " ");
  for (const name of names) {
    if (!name) continue;
    t = t.replace(new RegExp(`^${escape(name)}\\s+(?:will|needs to|should|can|has to|is going to|'ll|could)\\s+`, "i"), "");
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const re of LEAD_INS) {
      const next = t.replace(re, "");
      if (next !== t) {
        t = next;
        changed = true;
      }
    }
  }
  t = t
    .replace(/\s+(?:on|at|by|for|this|next|before|around|in|from)\s*$/i, "")
    .replace(/\s+(?:please|too|as well|also)\s*$/i, "")
    .replace(/[\s,;:.!?-]+$/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return capitalize(t);
}

function billTitle(sentence: string, fallback: string): string {
  const m = sentence.match(/^(?:the|our|my)\s+(.+?)\s+(?:is|are)\s+(?:due|coming up)/i);
  return m ? capitalize(m[1]) : fallback.replace(/\s*,?\s*\$\s?\d[\d,.]*/g, "").trim();
}

function capitalize(s: string) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function ownerOf(s: string, ctx: CaptureContext): { owner: string | null; ask: boolean } {
  const t = s.trim();
  if (/^(?:i|i'll|i will|i'm|i am|i promised|i need|i have|i should|i've got|let me|i can|i gotta)\b/i.test(t)) return { owner: "me", ask: false };
  for (const name of [ctx.partner, ctx.me]) {
    if (name && new RegExp(`^${escape(name)}\\b\\s+(?:will|needs|should|can|has|is|'ll|could|promised)`, "i").test(t)) {
      return { owner: name === ctx.me ? "me" : "partner", ask: false };
    }
  }
  if (/^(?:can|could|would|will)\s+you\b|\byou need to\b|^please\b/i.test(t)) return { owner: "partner", ask: false };
  if (/\b(someone|somebody|one of us|who can|who's going to|whoever)\b/i.test(t)) return { owner: null, ask: true };
  return { owner: null, ask: false };
}

function categoryOf(s: string, kidNames: string[]): TaskCategory {
  if (KID_WORDS.test(s) || kidNames.some((n) => new RegExp(`\\b${escape(n)}\\b`, "i").test(s))) return "kids";
  if (CLEANING_WORDS.test(s)) return "cleaning";
  if (/\b(renew|registration|passport|license|dmv|paperwork|form|forms|enroll|permit)\b/i.test(s)) return "administrative";
  if (FINANCIAL_WORDS.test(s)) return "financial";
  if (ERRAND_WORDS.test(s)) return "errands";
  if (/\b(buy|shop|shopping|order|amazon)\b/i.test(s)) return "shopping";
  if (ADMIN_WORDS.test(s)) return "administrative";
  return "household";
}

function priorityOf(s: string): "low" | "normal" | "high" {
  if (/\b(urgent|asap|right away|immediately|important|today|tonight|overdue|before it's too late)\b/i.test(s)) return "high";
  if (/\b(someday|eventually|when we have time|no rush|at some point|whenever)\b/i.test(s)) return "low";
  return "normal";
}

function costOf(s: string): number | null {
  const m = s.match(/\$\s?(\d{1,6}(?:,\d{3})*(?:\.\d{1,2})?)/);
  return m ? Number(m[1].replace(/,/g, "")) : null;
}

const NUMBER_WORDS: Record<string, string> = { a: "1", an: "1", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", dozen: "12", "a dozen": "12" };
const GENERIC = /^(groceries|the groceries|stuff|things|some things|supplies|food|the kids|kids|it|them|that|this|a few things|more)$/i;

function splitItems(text: string): { name: string; quantity: string | null }[] {
  return text
    .replace(/\b(?:to|on|for)\s+the\s+(?:shopping|grocery|groceries|costco|target)?\s*list\b.*$/i, "")
    .replace(/\s+(?:to|on|in|for)\s+(?:the\s+|our\s+|my\s+)?(?:groceries|grocery|shopping)(?:\s+list)?\s*$/i, "")
    .split(/\s*,\s*(?:and\s+|&\s+)?/i)
    // "Mac and cheese" is one thing; "milk and eggs" is two.
    .flatMap(splitAtAnd)
    .map((raw) => {
      let name = raw.trim().replace(/^(?:some|more|extra|a few|a couple of|another|new)\s+/i, "");
      let quantity: string | null = null;
      const q = name.match(/^((?:\d+(?:\.\d+)?|a dozen|dozen|one|two|three|four|five|six)\s*(?:x\s+)?(?:(?:gallons?|lbs?|pounds?|bags?|boxes?|packs?|cans?|bottles?|jars?|loaves|loaf|dozen|cartons?|bunch(?:es)?|rolls?)\s+(?:of\s+)?)?)(.+)$/i);
      if (q && q[2]) {
        quantity = q[1].trim().replace(/\s+of$/i, "");
        const n = NUMBER_WORDS[quantity.toLowerCase()];
        if (n) quantity = n === "1" ? null : n;
        name = q[2];
      }
      name = name.replace(/^(?:a|an|the)\s+/i, "").replace(/\s+(?:too|also|please|again)$/i, "").replace(/[.!?]+$/, "").trim();
      return { name, quantity };
    })
    .filter((i) => i.name.length > 0 && i.name.length <= 60 && !GENERIC.test(i.name));
}

/** Which list was named: "the grocery list" and "groceries" mean Groceries; "shopping", Costco or Target name no particular list. */
function namedList(word: string | undefined): "groceries" | null {
  return word && /^grocer/i.test(word.trim()) ? "groceries" : null;
}

function shoppingItems(sentence: string): { items: { name: string; quantity: string | null }[]; explicit: boolean; list?: "groceries" | null } | null {
  // "Hey, can you please add …" is the same request as "add …".
  const s = sentence
    .trim()
    .replace(/[.!?]+$/, "")
    .replace(/^(?:(?:hey|hi|ok|okay)\b[\s,]*)?(?:twofold\b[\s,]*)?(?:(?:please|can you|could you|would you|will you|can we|let's|i need you to)\s+)*/i, "");
  let m: RegExpMatchArray | null;
  if ((m = s.match(/\b(?:add|put)\s+(.+?)\s+(?:to|on)\s+(?:the|our|my)\s+(shopping\s+|grocery\s+|groceries\s+|costco\s+|target\s+)?list\b/i))) return { items: splitItems(m[1]), explicit: true, list: namedList(m[2]) };
  if ((m = s.match(/\b(?:add|put)\s+(.+?)\s+(?:to|on|in)\s+(?:the\s+|our\s+|my\s+)?(groceries|grocery|shopping)\b/i))) return { items: splitItems(m[1]), explicit: true, list: namedList(m[2]) };
  if ((m = s.match(/^(?:please\s+)?add\s+(.+)$/i))) return { items: splitItems(m[1]), explicit: true };
  if ((m = s.match(/\b(?:(?:almost|nearly|completely|all)\s+)?(?:out of|low on|running low on|running out of|ran out of|need more)\s+(.+)$/i))) return { items: splitItems(m[1]), explicit: true };
  if ((m = s.match(/\bwe(?:'re| are)?\s+(?:need|could use|should get|gotta get|have to get|need to get|need to buy|should buy|have to buy)\s+(?!to\b)(.+)$/i))) return { items: splitItems(m[1]), explicit: false };
  if ((m = s.match(/^(?:buy|get|grab|pick up|need)\s+(.+)$/i))) return { items: splitItems(m[1]), explicit: false };
  return null;
}

function item(partial: Partial<CaptureItem> & Pick<CaptureItem, "type" | "title">, askOwner = false): CaptureItem {
  const needs = [...new Set([...(partial.needs ?? []), ...(askOwner ? (["owner"] as const) : [])])];
  return { priority: "normal", confidence: 0.7, ...partial, needs, question: partial.question ?? (askOwner ? "Who's taking this one?" : null) };
}

/*
  People run thoughts together: "we need milk and eggs, the water bill is due on the 15th, and remind me to call the
  dentist". Split a sentence at a comma or "and" only where a new statement starts (a reminder, a "we"/"I", a bill,
  a verb like call/book/pay, or a name doing something), so lists like "milk, eggs and bread" stay in one piece.
*/
const CLAUSE_START =
  /^(?:remind|remember|don'?t forget|we\b|i\b|i'm|we're|someone|somebody|can you|could you|need to|have to|the\s+\w+(?:\s+\w+)?\s+(?:bill|is|are|needs?|has)\b|(?:call|book|schedule|pay|pick up|order|make|plan|cancel|renew|email|text|return|fix|clean|change|replace|sign up)\b|[A-Za-z]+\s+(?:has|is|needs|wants|will|should|'s|’s)\b)/i;

function splitClauses(sentence: string): string[] {
  const tokens = sentence.split(/(\s*,\s*(?:and\s+|then\s+|also\s+|plus\s+)?|\s+and\s+(?:then\s+|also\s+)?)/i);
  const out: string[] = [];
  for (let i = 0; i < tokens.length; i += 2) {
    const part = tokens[i];
    if (out.length && !CLAUSE_START.test(part.trim())) out[out.length - 1] += tokens[i - 1] + part;
    else out.push(part);
  }
  return out.map((s) => s.trim().replace(/[,;]+$/, "")).filter(Boolean);
}

/*
  A pasted list, one thing per line ("Milk / Hummus / Premade chili (whole foods) / Saltines ..."), is a shopping list:
  each short line is one item, in its own words. It counts as one when its first line names a shop or list ("Grocery
  list:", "Costco", "Add these to the shopping list"), or when most lines are short things and at least one is
  something TwoFold knows. Anything else in it ("Call the dentist Friday") is read as usual.
*/
const NOT_SHOPPING_HEADER = /\b(?:to-?dos?|tasks?|chores?|reminders?|things to do|this week|today|tomorrow|ideas?|notes?)\b/i;
const SHOPPING_HEADER = /\b(?:grocer\w*|shopping|store|costco|target|trader joe'?s|whole foods|aldi|walmart|kroger|publix|safeway|h-?e-?b|meijer|wegmans|buy|get|grab|pick up)\b/i;

function isItemLine(line: string, ctx: CaptureContext): boolean {
  if (line.split(" ").length > 8) return false;
  if (CLAUSE_START.test(line) && !/^(?:pick up|get|grab|buy)\s+\S/i.test(line)) return false;
  if (/\b(remind|appointment|meeting|practice|birthday|bill|due|pay|call|email|text|schedule|book)\b/i.test(line)) return false;
  const when = extractWhen(line, ctx);
  return !when.date && !when.time;
}

function pastedShoppingList(input: string, ctx: CaptureContext): CaptureResult | null {
  const lines = pastedLines(input);
  if (lines.length < 2) return null;
  const { header, rest } = listHeader(lines);
  if (header && NOT_SHOPPING_HEADER.test(header) && !SHOPPING_HEADER.test(header)) return null;
  const itemLines = rest.filter((l) => isItemLine(l, ctx));
  const shoppingHeader = Boolean(header && SHOPPING_HEADER.test(header));
  const looksLikeList = rest.length >= 3 && itemLines.length >= Math.ceil(rest.length * 0.6) && itemLines.some((l) => aisleFor(l));
  if (!(shoppingHeader && itemLines.length) && !looksLikeList) return null;

  const named = header ? namedList(header.match(/\bgrocer\w*/i)?.[0]) : null;
  const items: CaptureItem[] = [];
  for (const line of rest) {
    if (!itemLines.includes(line)) {
      items.push(...parseLocally(line, ctx).items);
      continue;
    }
    const name = line.replace(/^(?:please\s+)?(?:pick up|get|grab|buy)\s+/i, "").replace(/^(?:some|more)\s+/i, "");
    const title = name.toLowerCase() === name ? capitalize(name) : name[0].toUpperCase() + name.slice(1);
    const aisle = aisleFor(name) ?? "other";
    const kidsThing = /\b(school supplies|crayons|markers|backpack|lunchbox|shoes for|clothes for|toys?)\b/i.test(name);
    const list = kidsThing ? "kids" : aisle === "other" ? (named ?? "groceries") : listForAisle(aisle);
    items.push(item({ type: "shopping_item", title: title.slice(0, 120), quantity: null, aisle, list, confidence: aisle === "other" ? 0.75 : 0.9 }));
  }
  return { items: items.slice(0, 40), summary: summarize(items) };
}

export function parseLocally(input: string, ctx: CaptureContext): CaptureResult {
  const pasted = pastedShoppingList(input, ctx);
  if (pasted) return pasted;
  const sentences = input
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?;])\s+|\n+|(?<=[a-z])\.\s*$/i)
    .flatMap(splitClauses)
    .map((s) => s.trim().replace(/^[-•*]\s*/, ""))
    .filter((s) => s.replace(/[^a-z0-9]/gi, "").length > 1);
  const kidNames = (ctx.people ?? []).filter((p) => p.kind === "child").map((p) => p.name);
  const names = [ctx.me ?? "", ctx.partner ?? ""];
  const items: CaptureItem[] = [];
  let lastPerson: string | null = null;
  let lastDate: string | null = null;

  for (const sentence of sentences) {
    const s = sentence.toLowerCase();
    const when = extractWhen(sentence, ctx);
    const { owner, ask } = ownerOf(sentence, ctx);
    const titleOf = () => clean(sentence, when.text, names);
    const related = [...kidNames, ...(ctx.people ?? []).filter((p) => p.kind !== "child").map((p) => p.name)].find((n) => new RegExp(`\\b${escape(n)}\\b`, "i").test(sentence)) ?? null;
    const base = { owner, related_person: related };
    const mk = (partial: Parameters<typeof item>[0]) => item(partial.due_time && when.end && !partial.end_time ? { ...partial, end_time: when.end } : partial, ask);

    // Birthdays.
    const bday = sentence.match(/((?:my |our |the )?(?:[A-Za-z]+\s)?[A-Za-z]+)(?:'s|’s|s')\s+(?:\d+(?:st|nd|rd|th)\s+)?(?:birthday|bday|b-day)/i) ?? sentence.match(/(?:birthday|bday)\s+(?:for|of)\s+([A-Za-z]+(?:\s[A-Za-z]+)?)/i);
    if (/\b(birthday|bday|b-day)\b/i.test(s) && bday) {
      const person = capitalize(bday[1].replace(/^(?:is|it's|its)\s+/i, "").trim());
      const plain = person.replace(/^(My|Our|The)\s+/i, "");
      lastPerson = plain;
      lastDate = when.date && !when.vague ? when.date : null;
      items.push(
        mk({ ...base,
          type: "birthday",
          title: `${person}'s birthday`,
          related_person: plain,
          due_date: lastDate,
          recurrence: { freq: "yearly", interval: 1 },
          needs: lastDate ? [] : ["date"],
          question: lastDate ? null : `What day is ${person.replace(/^My /, "your ").replace(/^Our /, "your ")}'s birthday?`,
          description: when.vague ? `Mentioned as "${when.text.join(" ")}".` : null,
          confidence: 0.9,
        }),
      );
      if (/\b(present|gift|card|cake|party)\b/i.test(s)) {
        const thing = s.match(/\b(present|gift|card|cake|party)\b/i)![1].toLowerCase();
        items.push(mk({ type: "task", title: thing === "party" ? `Plan ${plain}'s party` : `Get a ${thing} for ${plain}`, category: "personal", related_person: plain, due_date: lastDate ? addDays(lastDate, -3) : null, confidence: 0.8 }));
      }
      continue;
    }

    // A gift or card for someone mentioned earlier ("We need a present.").
    if (/\b(present|gift|birthday card)\b/i.test(s) && !/\blist\b/i.test(s)) {
      const forWho = sentence.match(/\bfor\s+([A-Z][a-z]+|mom|dad|grandma|grandpa)\b/i)?.[1];
      const person = forWho ? capitalize(forWho) : lastPerson;
      const thing = s.includes("card") ? "card" : s.includes("gift") ? "gift" : "present";
      items.push(mk({ ...base, type: "task", title: person ? `Get a ${thing} for ${person}` : capitalize(`get a ${thing}`), category: "personal", related_person: person, due_date: when.date ?? (lastDate ? addDays(lastDate, -3) : null), priority: priorityOf(s), confidence: 0.8 }));
      continue;
    }

    // Anniversaries.
    if (/\banniversary\b/i.test(s)) {
      const isDate = /\banniversary\s+is\b/i.test(s) && when.date;
      items.push(
        mk({ ...base,
          type: "anniversary",
          title: isDate ? "Our anniversary" : /\b(do something|plan|celebrate|something special|surprise|dinner|trip)\b/i.test(s) ? "Plan something for our anniversary" : titleOf(),
          due_date: when.date,
          recurrence: isDate ? { freq: "yearly", interval: 1 } : null,
          needs: when.date ? [] : ["date"],
          question: when.date ? null : "When is your anniversary?",
          confidence: 0.85,
        }),
      );
      continue;
    }

    // Date nights.
    if (/\b(date night|date-night|go on a date|night out|date with (?:my|our) (?:wife|husband|partner)|romantic dinner)\b/i.test(s)) {
      items.push(mk({ ...base, type: "date_idea", title: "Plan a date night", due_date: when.date, due_time: when.time, description: when.text.length ? `When: ${when.text.join(" ")}` : null, estimated_cost: costOf(sentence), confidence: 0.85 }));
      continue;
    }

    // Family outings.
    if (/\b(take the kids|with the kids somewhere|kids somewhere|family (?:day|outing|trip|night|activity|hike|walk)|day trip|go to the (?:zoo|park|museum|aquarium|beach|pool|farm|lake))\b/i.test(s) && !APPOINTMENT_WORDS.test(s)) {
      items.push(mk({ ...base, type: "family_activity", title: titleOf(), due_date: when.date, due_time: when.time, related_person: related, confidence: 0.8 }));
      continue;
    }

    // Home and car maintenance, with the usual schedule.
    const maint = MAINTENANCE.find((m) => m.pattern.test(sentence));
    // "Call about the water heater" or "the dryer vent is broken" is a one-off job, not the routine schedule.
    const oneOff = /\b(call|phone|email|text|ask|book|schedule|quote|plumber|electrician|repair|fix|broken|leak|leaking|noise|not working|stopped working|warranty)\b/i.test(s);
    if (maint && !oneOff && /\b(need|needs|change|changing|replace|replacing|clean|cleaning|service|servicing|test|check|due|flush|sweep|rotate|swap|overdue)\b/i.test(s)) {
      items.push(
        mk({ ...base,
          type: "maintenance",
          title: maint.title,
          category: "household",
          due_date: when.date ?? (/\b(needs|need|overdue|due)\b/i.test(s) ? ctx.today : null),
          recurrence: when.recurrence ?? (maint.months % 12 === 0 ? { freq: "yearly", interval: maint.months / 12 } : { freq: "monthly", interval: maint.months }),
          description: `Usually every ${maint.months === 12 ? "year" : `${maint.months} month${maint.months > 1 ? "s" : ""}`}.`,
          confidence: 0.85,
        }),
      );
      continue;
    }

    // Recurring events ("Soccer practice every Tuesday at 5:30").
    if (when.recurrence && (EVENT_WORDS.test(s) || when.time) && !/^(?:i|we)\s+(?:need|have|should)\s+to\b/i.test(s) && !BILL_WORDS.test(s)) {
      items.push(mk({ ...base, type: "calendar_event", title: titleOf(), due_date: when.date, due_time: when.time, recurrence: when.recurrence, related_person: related, category: categoryOf(s, kidNames), confidence: 0.85 }));
      continue;
    }

    // Appointments.
    if (APPOINTMENT_WORDS.test(s)) {
      const toSchedule = /\b(schedule|book|make|set up|call|reschedule|cancel)\b/i.test(s) && !(when.date && when.time);
      if (toSchedule) {
        items.push(mk({ ...base, type: "task", title: titleOf(), category: categoryOf(s, kidNames), due_date: when.date, priority: priorityOf(s), confidence: 0.8 }));
      } else {
        items.push(
          mk({ ...base,
            type: "appointment",
            title: titleOf(),
            due_date: when.date,
            due_time: when.time,
            category: categoryOf(s, kidNames),
            needs: when.date ? (when.time ? [] : ["time"]) : ["date"],
            question: when.date ? null : "When is the appointment?",
            confidence: 0.8,
          }),
        );
      }
      continue;
    }

    // Bills, renewals and deadlines.
    if (BILL_WORDS.test(s) && /\b(pay|due|renew|renewal|registration|bill|insurance|premium|subscription|rent|mortgage|tuition|tax|taxes)\b/i.test(s)) {
      items.push(
        mk({ ...base,
          type: "bill",
          title: billTitle(sentence, titleOf()),
          category: categoryOf(s, kidNames) === "administrative" || /\b(renew|registration|license|passport)\b/i.test(s) ? "administrative" : "financial",
          due_date: when.date,
          estimated_cost: costOf(sentence),
          recurrence: when.recurrence,
          needs: when.date ? [] : ["date"],
          question: when.date ? null : "When is it due?",
          confidence: 0.8,
        }),
      );
      continue;
    }

    // Explicit reminders.
    if (/\b(remind (?:me|us)|don't forget|dont forget|do not forget|remember to)\b/i.test(s)) {
      items.push(mk({ ...base, type: "reminder", title: titleOf(), due_date: when.date, due_time: when.time, recurrence: when.recurrence, needs: when.date ? [] : ["date"], question: when.date ? null : "When should TwoFold remind you?", confidence: 0.85 }));
      continue;
    }

    // Shopping.
    const shop = shoppingItems(sentence);
    if (shop && shop.items.length) {
      const known = shop.items.filter((i) => aisleFor(i.name));
      if (shop.explicit || known.length > 0) {
        for (const i of shop.items) {
          const aisle = aisleFor(i.name) ?? "other";
          const kidsThing = /\b(school supplies|crayons|markers|backpack|lunchbox|shoes for|clothes for|toys?)\b/i.test(i.name);
          // Known things go where they belong (detergent to Household). Something TwoFold doesn't recognise goes on the
          // list you named, or Groceries: most of what people add is food ("spicy hummus" once landed on Other).
          const list = kidsThing ? "kids" : aisle === "other" ? (shop.list ?? "groceries") : listForAisle(aisle);
          items.push(mk({ type: "shopping_item", title: i.name.toLowerCase() === i.name ? capitalize(i.name) : i.name, quantity: i.quantity, aisle, list, owner, related_person: related, confidence: aisleFor(i.name) ? 0.9 : 0.7 }));
        }
        continue;
      }
    }

    // Shared goals.
    if (/\b(goal|save (?:up )?for|saving for|we want to (?:start|get better|exercise|travel)|work out together|exercise together)\b/i.test(s)) {
      items.push(mk({ ...base, type: "shared_goal", title: titleOf(), due_date: when.date, estimated_cost: costOf(sentence), confidence: 0.7 }));
      continue;
    }

    // Bucket-list style ideas and projects.
    if (/\b(remodel|renovate|redo|finish the basement|landscap|build a|organize the garage|paint the)\b/i.test(s)) {
      items.push(mk({ ...base, type: "household_project", title: titleOf(), due_date: when.date, estimated_cost: costOf(sentence), confidence: 0.7 }));
      continue;
    }

    // Reference information ("The wifi password is...", "Furnace model is...").
    if (/\b(model|serial|account|policy|wifi|wi-fi|code|number|warranty)\b.*\b(is|:|#)/i.test(s)) {
      items.push(mk({ type: "reference", title: capitalize(sentence.replace(/[.]+$/, "")), confidence: 0.6 }));
      continue;
    }

    // Anything with a task shape.
    const taskShape =
      /^(?:i|we|you|let's|lets|please|can you|could you|remember|need|gotta|[A-Z][a-z]+ (?:will|needs|should|can))\b/i.test(sentence) ||
      /\b(need to|needs to|have to|has to|should|must|promised|gotta|got to)\b/i.test(s) ||
      /^(call|email|text|book|schedule|fix|clean|buy|pick|drop|return|order|pay|sign|fill|send|mail|check|take|bring|make|wash|cancel|renew|finish|find|plan|set up|organize|replace|change|vacuum|mow|water)\b/i.test(sentence);
    if (taskShape || when.date) {
      if (when.date && when.time && !/\b(need to|have to|should|must|promised)\b/i.test(s)) {
        items.push(mk({ ...base, type: "calendar_event", title: titleOf(), due_date: when.date, due_time: when.time, recurrence: when.recurrence, confidence: 0.6 }));
      } else {
        items.push(mk({ ...base, type: "task", title: titleOf(), category: categoryOf(s, kidNames), due_date: when.date, due_time: when.time, recurrence: when.recurrence, priority: priorityOf(s), estimated_cost: costOf(sentence), confidence: 0.75 }));
      }
      continue;
    }

    items.push(mk({ type: "note", title: capitalize(sentence.replace(/[.]+$/, "")), confidence: 0.4 }));
  }

  return { items: items.filter((i) => i.title.length > 0).slice(0, 25), summary: summarize(items) };
}

const NOUNS: Record<CaptureItem["type"], [string, string]> = {
  task: ["task", "tasks"],
  shopping_item: ["thing for the list", "things for the list"],
  reminder: ["reminder", "reminders"],
  appointment: ["appointment", "appointments"],
  calendar_event: ["event", "events"],
  household_project: ["project", "projects"],
  maintenance: ["maintenance item", "maintenance items"],
  bill: ["bill or deadline", "bills and deadlines"],
  birthday: ["birthday", "birthdays"],
  anniversary: ["anniversary plan", "anniversary plans"],
  date_idea: ["date idea", "date ideas"],
  shared_goal: ["shared goal", "shared goals"],
  family_activity: ["family plan", "family plans"],
  note: ["note", "notes"],
  reference: ["thing to keep", "things to keep"],
};

export function summarize(items: CaptureItem[]): string {
  if (!items.length) return "Nothing to organize there. Try saying it another way.";
  const counts = new Map<CaptureItem["type"], number>();
  for (const i of items) counts.set(i.type, (counts.get(i.type) ?? 0) + 1);
  const parts = [...counts].map(([t, n]) => `${n === 1 ? (/^[aeiou]/i.test(NOUNS[t][0]) ? "an" : "a") : n} ${NOUNS[t][n === 1 ? 0 : 1]}`);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
  return capitalize(`${list}.`);
}
