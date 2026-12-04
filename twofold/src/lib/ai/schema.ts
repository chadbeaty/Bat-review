import { z } from "zod";

/*
  What the Brain extracts from one capture. The same shape comes back from every provider (OpenAI or the on-device
  parser), is validated here, and only then turned into proposals. Destinations and risk are decided by app code
  (route.ts), never by the model.
*/

export const ITEM_TYPES = [
  "task",
  "shopping_item",
  "reminder",
  "appointment",
  "calendar_event",
  "household_project",
  "maintenance",
  "bill",
  "birthday",
  "anniversary",
  "date_idea",
  "shared_goal",
  "family_activity",
  "note",
  "reference",
] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

export const TASK_CATEGORIES = ["kids", "cleaning", "shopping", "errands", "household", "financial", "administrative", "personal", "other"] as const;
export type TaskCategory = (typeof TASK_CATEGORIES)[number];

export const AISLES = ["produce", "dairy", "bakery", "meat", "pantry", "frozen", "drinks", "baby", "household", "personal", "pets", "other"] as const;
export type Aisle = (typeof AISLES)[number];

export const LIST_KINDS = ["groceries", "household", "kids", "other"] as const;
export type ListKind = (typeof LIST_KINDS)[number];

export const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export const Recurrence = z.object({
  freq: z.enum(["daily", "weekly", "monthly", "yearly"]),
  interval: z.number().int().min(1).max(24).default(1),
  weekdays: z.array(z.enum(WEEKDAYS)).max(7).optional(),
  /** Monthly by weekday: 1–4 = first…fourth, -1 = last (with one weekday: "the first Monday"). */
  setpos: z.number().int().min(-1).max(4).refine((n) => n !== 0).optional(),
  /** Last date it can happen on. */
  until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});
export type Recurrence = z.infer<typeof Recurrence>;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const hhmm = z.string().regex(/^\d{2}:\d{2}$/);

export const CaptureItem = z.object({
  type: z.enum(ITEM_TYPES),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(1000).nullish(),
  category: z.enum(TASK_CATEGORIES).nullish(),
  aisle: z.enum(AISLES).nullish(),
  list: z.enum(LIST_KINDS).nullish(),
  quantity: z.string().trim().max(40).nullish(),
  /** "me" = whoever typed it, "partner" = the other partner, a first name, or null for unassigned. */
  owner: z.string().trim().max(40).nullish(),
  due_date: isoDate.nullish(),
  due_time: hhmm.nullish(),
  end_time: hhmm.nullish(),
  location: z.string().trim().max(200).nullish(),
  priority: z.enum(["low", "normal", "high"]).default("normal"),
  estimated_cost: z.number().min(0).max(1_000_000).nullish(),
  related_person: z.string().trim().max(40).nullish(),
  recurrence: Recurrence.nullish(),
  /** A short question when something important is missing (usually the date). */
  question: z.string().trim().max(200).nullish(),
  needs: z.array(z.enum(["date", "owner", "time"])).max(3).default([]),
  confidence: z.number().min(0).max(1).default(0.7),
});
export type CaptureItem = z.infer<typeof CaptureItem>;

export const CaptureResult = z.object({
  items: z.array(CaptureItem).max(40),
  /** One calm sentence describing what TwoFold understood. */
  summary: z.string().trim().max(300).default(""),
});
export type CaptureResult = z.infer<typeof CaptureResult>;

/** Context the parser may use. Only first names and ages, never emails or ids. */
export type CaptureContext = {
  today: string; // YYYY-MM-DD in the household's time zone
  now: string; // HH:MM
  weekday: Weekday;
  me?: string | null;
  partner?: string | null;
  people?: { name: string; kind: "child" | "adult" | "pet"; age?: number | null }[];
};

/** JSON Schema for providers with strict structured output (all keys required, nulls allowed). */
export const CAPTURE_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["items", "summary"],
  properties: {
    summary: { type: "string" },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "type", "title", "description", "category", "aisle", "list", "quantity", "owner", "due_date", "due_time",
          "end_time", "location", "priority", "estimated_cost", "related_person", "recurrence", "question", "needs", "confidence",
        ],
        properties: {
          type: { type: "string", enum: [...ITEM_TYPES] },
          title: { type: "string" },
          description: { type: ["string", "null"] },
          category: { type: ["string", "null"], enum: [...TASK_CATEGORIES, null] },
          aisle: { type: ["string", "null"], enum: [...AISLES, null] },
          list: { type: ["string", "null"], enum: [...LIST_KINDS, null] },
          quantity: { type: ["string", "null"] },
          owner: { type: ["string", "null"] },
          due_date: { type: ["string", "null"], description: "YYYY-MM-DD" },
          due_time: { type: ["string", "null"], description: "HH:MM, 24-hour" },
          end_time: { type: ["string", "null"], description: "HH:MM, 24-hour, only if an end was stated" },
          location: { type: ["string", "null"], description: "Only if a place was stated" },
          priority: { type: "string", enum: ["low", "normal", "high"] },
          estimated_cost: { type: ["number", "null"] },
          related_person: { type: ["string", "null"] },
          recurrence: {
            anyOf: [
              { type: "null" },
              {
                type: "object",
                additionalProperties: false,
                required: ["freq", "interval", "weekdays", "setpos", "until"],
                properties: {
                  freq: { type: "string", enum: ["daily", "weekly", "monthly", "yearly"] },
                  interval: { type: "integer" },
                  weekdays: { type: ["array", "null"], items: { type: "string", enum: [...WEEKDAYS] } },
                  setpos: { type: ["integer", "null"], description: "Monthly by weekday: 1-4 for first-fourth, -1 for last" },
                  until: { type: ["string", "null"], description: "YYYY-MM-DD, last possible date, only if stated" },
                },
              },
            ],
          },
          question: { type: ["string", "null"] },
          needs: { type: "array", items: { type: "string", enum: ["date", "owner", "time"] } },
          confidence: { type: "number" },
        },
      },
    },
  },
} as const;

/** Normalizes provider output (nulls in recurrence.weekdays etc.) before validation. */
export function parseCaptureResult(raw: unknown): CaptureResult {
  const value = raw as { items?: { recurrence?: Record<string, unknown> | null }[] };
  for (const item of value?.items ?? []) {
    const r = item?.recurrence;
    if (!r) continue;
    for (const k of ["weekdays", "setpos", "until"]) if (r[k] == null) delete r[k];
    if (r.setpos === 0) delete r.setpos;
  }
  return CaptureResult.parse(raw);
}
