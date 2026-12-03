import type { ChangeEvent, Snapshot, TableName, Tables } from "./types";

/*
  One interface, two backends: the cloud store (Supabase, Row Level Security, Realtime) and the demo store (this
  device only, with other open tabs acting as the partner's phone). Screens never know which one they're on.
*/

export type LiveStatus = "connecting" | "live" | "offline";

export class StoreError extends Error {
  constructor(
    message: string,
    /** Network or server hiccup: safe to retry later. Otherwise the change was refused and won't succeed. */
    public transient: boolean,
  ) {
    super(message);
  }
}

export interface Store {
  mode: "demo" | "cloud";
  userId: string;
  householdId: string;
  load(): Promise<Snapshot>;
  insert<T extends TableName>(table: T, row: Tables[T]): Promise<void>;
  update<T extends TableName>(table: T, match: Record<string, string>, patch: Partial<Tables[T]>): Promise<void>;
  rpc<R = unknown>(fn: string, args: Record<string, unknown>): Promise<R>;
  subscribe(onChange: (e: ChangeEvent) => void, onStatus: (s: LiveStatus) => void): () => void;
  /** Photos and documents: private storage, readable only through short-lived links. */
  putFile(path: string, file: Blob): Promise<void>;
  fileUrl(path: string): Promise<string>;
  removeFile(path: string): Promise<void>;
}

export const FILE_BUCKET = "household-files";

/** Tables whose rows stream between partners. */
export const LIVE_TABLES: TableName[] = [
  "households",
  "household_members",
  "household_people",
  "household_preferences",
  "tasks",
  "task_comments",
  "shopping_lists",
  "shopping_items",
  "reminders",
  "notes",
  "brain_entries",
  "ai_actions",
  "activity_log",
  "notifications",
  "projects",
  "info_items",
  "maintenance",
  "maintenance_log",
  "files",
  "briefings",
];
