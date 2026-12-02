import { PLACE_LABEL, type Quest } from "./types";

export function costLabel(q: Pick<Quest, "cost">): string {
  const { min, max } = q.cost;
  if (max === 0) return "Free";
  if (min === max) return `About $${min}`;
  if (min === 0) return `Free–$${max}`;
  return `$${min}–$${max}`;
}

export function durationLabel(q: Pick<Quest, "minutes">): string {
  const f = (m: number) => (m >= 60 ? `${+(m / 60).toFixed(1)} hr` : `${m} min`);
  const { min, max } = q.minutes;
  if (min === max) return f(min);
  if (min < 60 && max < 60) return `${min}–${max} min`;
  return `${f(min)}–${f(max)}`;
}

export function agesLabel(q: Pick<Quest, "ages">): string {
  return q.ages.max >= 17 ? `Ages ${q.ages.min}+` : `Ages ${q.ages.min}–${q.ages.max}`;
}

/** What to say about where a quest happens. Never claims a venue we haven't verified. */
export function whereLabel(q: Quest): { text: string; verified: boolean } | null {
  if (q.kind !== "place") return null;
  if (q.place) return { text: `${q.place.distanceMiles.toFixed(1)} mi · ${q.place.name}`, verified: true };
  return { text: `Idea: any ${PLACE_LABEL[q.placeKind!]} near you`, verified: false };
}
