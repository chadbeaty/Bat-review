import { FIELD, keyOf, type ChangeEvent, type Snapshot } from "./types";

/** Applies one change (local, optimistic, or from the partner over Realtime) to the snapshot. Idempotent. */
export function merge(snap: Snapshot, e: ChangeEvent): Snapshot {
  if (e.table === "households") {
    return e.type === "DELETE" || e.row.id !== snap.household.id ? snap : { ...snap, household: { ...snap.household, ...e.row } };
  }
  if (e.table === "household_preferences") return e.type === "DELETE" ? snap : { ...snap, prefs: { ...snap.prefs, ...e.row } };
  if (e.table === "household_member_preferences") return e.type === "DELETE" ? snap : { ...snap, memberPrefs: { ...(snap.memberPrefs ?? {}), ...e.row } as Snapshot["memberPrefs"] };
  const field = FIELD[e.table];
  if (!field) return snap;
  const list = snap[field] as unknown as Record<string, unknown>[];
  const key = keyOf(e.table, e.row);
  const i = list.findIndex((r) => keyOf(e.table, r) === key);
  const gone = e.type === "DELETE" || Boolean(e.row.deleted_at);
  let next: Record<string, unknown>[];
  if (gone) {
    if (i < 0) return snap;
    next = list.filter((_, j) => j !== i);
  } else if (i >= 0) {
    // Partial rows (a DELETE's old record, a patch) merge over what we have.
    next = list.slice();
    next[i] = { ...list[i], ...e.row };
  } else if (e.type === "UPDATE" && !("created_at" in e.row)) {
    return snap; // a patch for a row we don't hold
  } else {
    next = e.table === "activity_log" || e.table === "notifications" || e.table === "brain_entries" ? [e.row, ...list] : [...list, e.row];
    if (e.table === "activity_log") next = next.slice(0, 80);
  }
  return { ...snap, [field]: next };
}
