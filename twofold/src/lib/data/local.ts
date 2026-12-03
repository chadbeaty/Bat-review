"use client";
import { buildDemo, DEMO_HOUSEHOLD, DEMO_MAYA, type DemoDb } from "./demo";
import { StoreError, type LiveStatus, type Store } from "./store";
import { FIELD, KEYS, type ChangeEvent, type Snapshot, type TableName, type Tables } from "./types";

/*
  Demo store: the whole household in localStorage, shared by every tab on this device. Each tab can "be" a different
  partner (sessionStorage), and changes reach the other tabs instantly over BroadcastChannel, which is how the demo
  shows real-time sync without an account. It mirrors the database's triggers: activity history, assignment
  notifications and private notes.
*/

const KEY = "twofold:demo:v1";
const AS_KEY = "twofold:demo:as";
const CHANNEL = "twofold-demo";

export function demoUserId(): string {
  try {
    return sessionStorage.getItem(AS_KEY) ?? DEMO_MAYA;
  } catch {
    return DEMO_MAYA;
  }
}

export function setDemoUser(id: string) {
  try {
    sessionStorage.setItem(AS_KEY, id);
  } catch {
    /* private mode: stays as Maya */
  }
}

function read(): DemoDb {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as DemoDb;
  } catch {
    /* fall through */
  }
  const db = buildDemo();
  write(db);
  return db;
}

function write(db: DemoDb) {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    /* storage full or blocked: the demo keeps working in memory for this tab */
  }
}

export function resetDemo() {
  try {
    localStorage.removeItem(KEY);
    for (const k of Object.keys(localStorage)) if (k.startsWith(`${KEY}:file:`)) localStorage.removeItem(k);
  } catch {
    /* ignore */
  }
}

export function hasDemo(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

function matches(row: Record<string, unknown>, match: Record<string, string>) {
  return Object.entries(match).every(([k, v]) => String(row[k]) === v);
}

export class LocalStore implements Store {
  mode = "demo" as const;
  householdId = DEMO_HOUSEHOLD;
  private channel: BroadcastChannel | null = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(CHANNEL) : null;

  constructor(public userId: string) {}

  private visible<T extends TableName>(table: T, rows: Tables[T][]): Tables[T][] {
    if (table === "notes" || table === "info_items" || table === "files") {
      return rows.filter((r) => !(r as { is_private: boolean }).is_private || (r as { created_by: string }).created_by === this.userId);
    }
    if (table === "notifications") return rows.filter((r) => (r as Tables["notifications"]).user_id === this.userId);
    return rows;
  }

  async load(): Promise<Snapshot> {
    const db = this.ensure(read());
    const live = <T extends TableName>(t: T) => this.visible(t, db[t]).filter((r) => !("deleted_at" in r) || !(r as { deleted_at: string | null }).deleted_at);
    return {
      household: db.households[0],
      members: db.household_members,
      people: live("household_people"),
      prefs: db.household_preferences[0],
      memberPrefs: db.household_member_preferences.find((p) => p.user_id === this.userId) ?? null,
      lists: live("shopping_lists"),
      items: live("shopping_items"),
      tasks: live("tasks"),
      comments: live("task_comments"),
      reminders: live("reminders"),
      notes: live("notes"),
      entries: live("brain_entries").sort((a, b) => b.created_at.localeCompare(a.created_at)),
      actions: db.ai_actions,
      activity: [...db.activity_log].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 80),
      notifications: live("notifications").sort((a, b) => b.created_at.localeCompare(a.created_at)),
      projects: live("projects"),
      info: live("info_items").sort((a, b) => a.title.localeCompare(b.title)),
      maintenance: live("maintenance"),
      maintenanceLog: live("maintenance_log").sort((a, b) => b.done_on.localeCompare(a.done_on)),
      files: live("files"),
      briefings: live("briefings"),
    };
  }

  private emit(events: ChangeEvent[]) {
    this.channel?.postMessage(events);
  }

  /** Demo households saved by an older version gain the newer tables (and keep everything else). */
  private ensure(db: DemoDb) {
    db.task_comments ??= [];
    if (!db.maintenance) {
      const fresh = buildDemo();
      for (const t of ["projects", "info_items", "maintenance", "maintenance_log", "files", "briefings"] as const) (db as Record<string, unknown>)[t] = fresh[t];
      // The furnace filter moved from tasks to upkeep.
      db.tasks = db.tasks.filter((t) => t.title !== "Change the furnace filter");
      db.notes = db.notes.filter((n) => n.kind !== "project" && n.kind !== "reference");
      for (const t of fresh.tasks.filter((t) => t.project_id)) db.tasks.push(t);
    }
    return db;
  }

  private sideEffects(db: DemoDb, table: TableName, before: Record<string, unknown> | null, after: Record<string, unknown>): ChangeEvent[] {
    const out: ChangeEvent[] = [];
    if (["tasks", "shopping_items", "reminders", "notes", "projects", "maintenance", "info_items"].includes(table) && !after.is_private) {
      const done = (r: Record<string, unknown> | null) => Boolean(r && (r.status === "done" || r.purchased === true || r.done === true));
      let verb: string | null = "added";
      if (before) {
        if (!before.deleted_at && after.deleted_at) verb = "removed";
        else if (before.deleted_at && !after.deleted_at) verb = "restored";
        else if (!done(before) && done(after)) verb = "completed";
        else if (table === "maintenance" && after.last_done && after.last_done !== before.last_done) verb = "completed";
        else if (done(before) && !done(after)) verb = "reopened";
        else verb = "updated";
      }
      const row = { id: crypto.randomUUID(), household_id: this.householdId, actor_id: this.userId, verb, entity: table, entity_id: String(after.id), summary: String(after.title ?? after.name ?? ""), created_at: new Date().toISOString() };
      db.activity_log.push(row);
      out.push({ table: "activity_log", type: "INSERT", row });
    }
    if (table === "tasks" && after.assignee_id && after.assignee_id !== this.userId && (!before || before.assignee_id !== after.assignee_id)) {
      const me = db.household_members.find((m) => m.user_id === this.userId)?.display_name ?? "Your partner";
      const row = { id: crypto.randomUUID(), household_id: this.householdId, user_id: String(after.assignee_id), kind: "assigned", title: `${me} handed you: ${after.title}`, body: null, link: "/our-home", read_at: null, created_at: new Date().toISOString() };
      db.notifications.push(row);
      out.push({ table: "notifications", type: "INSERT", row });
    }
    return out;
  }

  async insert<T extends TableName>(table: T, row: Tables[T]): Promise<void> {
    const db = this.ensure(read());
    const rows = db[table] as Tables[T][];
    const key = KEYS[table];
    if (rows.some((r) => key.every((k) => (r as Record<string, unknown>)[k] === (row as Record<string, unknown>)[k]))) return;
    if (table === "files") {
      // Like the database: a file takes its privacy from the item it's attached to.
      const f = row as Tables["files"];
      const parent = f.entity === "info" ? db.info_items.find((i) => i.id === f.entity_id) : db.projects.find((p) => p.id === f.entity_id);
      if (!parent) throw new StoreError("That item no longer exists.", false);
      f.is_private = f.entity === "info" ? (parent as Tables["info_items"]).is_private : false;
    }
    rows.push(row);
    const extra = this.sideEffects(db, table, null, row as Record<string, unknown>);
    write(db);
    this.emit([{ table, type: "INSERT", row: row as Record<string, unknown> }, ...extra]);
  }

  async update<T extends TableName>(table: T, match: Record<string, string>, patch: Partial<Tables[T]>): Promise<void> {
    const db = this.ensure(read());
    const rows = db[table] as Record<string, unknown>[];
    const i = rows.findIndex((r) => matches(r, match));
    if (i < 0) throw new StoreError("That item no longer exists.", false);
    const before = rows[i];
    if ((table === "notes" || table === "info_items" || table === "files") && before.is_private && before.created_by !== this.userId) throw new StoreError("You don't have access to that.", false);
    const after = { ...before, ...patch, ...("updated_at" in before ? { updated_at: new Date().toISOString() } : {}) };
    rows[i] = after;
    const extra = this.sideEffects(db, table, before, after);
    if (table === "info_items" && before.is_private !== after.is_private) {
      for (const f of db.files.filter((f) => f.entity === "info" && f.entity_id === after.id)) {
        f.is_private = Boolean(after.is_private);
        extra.push({ table: "files", type: "UPDATE", row: f as unknown as Record<string, unknown> });
      }
    }
    write(db);
    this.emit([{ table, type: "UPDATE", row: after }, ...extra]);
  }

  /** Demo files live in this browser only, as small data URLs. */
  async putFile(path: string, file: Blob): Promise<void> {
    const url = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(new StoreError("That file couldn't be read.", false));
      r.readAsDataURL(file);
    });
    try {
      localStorage.setItem(`${KEY}:file:${path}`, url);
    } catch {
      throw new StoreError("The demo can only hold a few small files. Sign up to keep real documents.", false);
    }
  }

  async fileUrl(path: string): Promise<string> {
    const url = localStorage.getItem(`${KEY}:file:${path}`);
    if (!url) throw new StoreError("That file isn't on this device.", false);
    return url;
  }

  async removeFile(path: string): Promise<void> {
    localStorage.removeItem(`${KEY}:file:${path}`);
  }

  async rpc<R = unknown>(fn: string): Promise<R> {
    throw new StoreError(fn === "create_invitation" ? "In the demo, Theo is already part of the household." : "Not available in the demo.", false);
  }

  subscribe(onChange: (e: ChangeEvent) => void, onStatus: (s: LiveStatus) => void): () => void {
    onStatus("live");
    const handler = (ev: MessageEvent<ChangeEvent[]>) => {
      for (const e of ev.data) {
        if (!(e.table in FIELD) && e.table !== "households" && e.table !== "household_preferences") continue;
        if (e.table === "notifications" && e.row.user_id !== this.userId) continue;
        if ((e.table === "notes" || e.table === "info_items" || e.table === "files") && e.row.is_private && e.row.created_by !== this.userId) {
          // Something that just became private disappears for the partner.
          if (e.type === "UPDATE") onChange({ ...e, row: { ...e.row, deleted_at: e.row.deleted_at ?? new Date().toISOString() } });
          continue;
        }
        onChange(e);
      }
    };
    this.channel?.addEventListener("message", handler);
    return () => this.channel?.removeEventListener("message", handler);
  }
}
