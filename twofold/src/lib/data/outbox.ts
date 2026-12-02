import type { TableName } from "./types";

/*
  Every change is written here first and removed only once the server has it. If the phone is offline, the tab is
  closed mid-save, or the server hiccups, the change waits and is retried, so nothing is silently lost.
*/

export type Op =
  | { opId: string; kind: "insert"; table: TableName; row: Record<string, unknown>; at: number }
  | { opId: string; kind: "update"; table: TableName; match: Record<string, string>; patch: Record<string, unknown>; at: number; base?: Record<string, unknown> };

export class Outbox {
  private ops: Op[];
  constructor(private key: string) {
    this.ops = this.read();
  }

  private read(): Op[] {
    try {
      const raw = localStorage.getItem(this.key);
      return raw ? (JSON.parse(raw) as Op[]) : [];
    } catch {
      return [];
    }
  }

  private write() {
    try {
      if (this.ops.length) localStorage.setItem(this.key, JSON.stringify(this.ops));
      else localStorage.removeItem(this.key);
    } catch {
      /* storage blocked: the queue still lives in memory for this session */
    }
  }

  get size() {
    return this.ops.length;
  }

  all(): Op[] {
    return this.ops.slice();
  }

  push(op: Op) {
    this.ops.push(op);
    this.write();
  }

  peek(): Op | undefined {
    return this.ops[0];
  }

  drop(opId: string) {
    this.ops = this.ops.filter((o) => o.opId !== opId);
    this.write();
  }
}
