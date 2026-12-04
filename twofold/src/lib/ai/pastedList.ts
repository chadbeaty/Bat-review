/*
  A list pasted from a note or a text ("Milk / Hummus / Premade chili (whole foods) / ...", one per line) is one item
  per line. Lines keep their own words: "Mac and cheese" stays one thing, and "Shredded chz if none" stays as written.
  Bullets, numbers and checkboxes from Notes, Reminders or a text message are taken off the front.
*/
import { splitAtAnd } from "./lexicon";

const BULLET = /^(?:[-–—*•·▪◦‣○●□■☐☑☒✓✔✗✘>]+\s*|\[[ xX✓]?\]\s*|\(?\d{1,2}[.)]\s+)+/;

/** The non-empty lines of a paste, bullets and numbering removed. */
export function pastedLines(text: string): string[] {
  return text
    .split(/\r\n|\r|\n|\u2028|\u2029/)
    .map((l) => l.replace(BULLET, "").replace(/\s+/g, " ").replace(/[.,;]+$/, "").trim())
    .filter((l) => /[\p{L}\p{N}]/u.test(l));
}

/** "Grocery list:", "Add these to the shopping list", "Costco" — a first line that names the list instead of being on it. */
const HEADER =
  /^(?:(?:please\s+)?(?:can you\s+)?(?:add|get|grab|buy|pick up|put)\b.*\b(?:these|this|following|list|groceries|grocery|shopping|store)\b.*|(?:the\s+|our\s+|my\s+)?(?:grocery|groceries|shopping|store|costco|target|trader joe'?s|whole foods|aldi|walmart|kroger|publix|safeway|h-?e-?b|meijer|wegmans)(?:\s+(?:list|run|trip))?)$/i;

/** Splits a header line off a pasted list, when the first line is one. */
export function listHeader(lines: string[]): { header: string | null; rest: string[] } {
  if (lines.length > 1 && (/:$/.test(lines[0]) || HEADER.test(lines[0]))) return { header: lines[0].replace(/:$/, ""), rest: lines.slice(1) };
  return { header: null, rest: lines };
}

/** Splits typed text into things: at commas and new lines, and at "and" unless the words are one thing ("mac and cheese"). */
export function splitTyped(text: string): string[] {
  return text
    .split(/\s*[,;\n]\s*(?:and\s+|&\s+)?/i)
    .flatMap(splitAtAnd)
    .map((s) => s.trim().replace(/[.]+$/, ""))
    .filter(Boolean);
}
