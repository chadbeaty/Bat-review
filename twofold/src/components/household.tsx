"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { nowIn } from "@/lib/dates";
import { CloudStore } from "@/lib/data/cloud";
import { withDefaults } from "@/lib/data/defaults";
import { LocalStore, demoUserId } from "@/lib/data/local";
import { merge } from "@/lib/data/merge";
import { Outbox, type Op } from "@/lib/data/outbox";
import { StoreError, type LiveStatus, type Store } from "@/lib/data/store";
import { KEYS, type Member, type Snapshot, type TableName, type Tables } from "@/lib/data/types";
import { cloudEnabled, supabase } from "@/lib/supabase/client";
import { Skeleton, useToast } from "./ui";

/*
  The household in memory. Every change is applied on screen immediately (optimistic), queued in the outbox, and sent
  to the store in order. Realtime brings the partner's changes in. If the connection drops, changes wait and retry;
  on reconnect the snapshot is reloaded so nothing missed while offline stays missing. A change the server refuses is
  rolled back and the person is told — never silently dropped.
*/

export type Sync = "live" | "saving" | "offline" | "error";
export const MODE_KEY = "twofold:mode";

type Ctx = {
  snap: Snapshot;
  store: Store;
  mode: "demo" | "cloud";
  me: Member;
  partner: Member | null;
  memberById: (id: string | null | undefined) => Member | null;
  today: string;
  hour: number;
  sync: Sync;
  pending: number;
  insert: <T extends TableName>(table: T, row: Partial<Tables[T]>) => Tables[T];
  update: <T extends TableName>(table: T, row: Tables[T], patch: Partial<Tables[T]>) => void;
  reload: () => Promise<void>;
};

const HouseholdCtx = createContext<Ctx | null>(null);

export function useHousehold(): Ctx {
  const c = useContext(HouseholdCtx);
  if (!c) throw new Error("useHousehold outside HouseholdProvider");
  return c;
}

export function getMode(): "demo" | "cloud" | null {
  try {
    const m = localStorage.getItem(MODE_KEY);
    return m === "demo" || m === "cloud" ? m : null;
  } catch {
    return null;
  }
}

export function setMode(m: "demo" | "cloud" | null) {
  try {
    if (m) localStorage.setItem(MODE_KEY, m);
    else localStorage.removeItem(MODE_KEY);
  } catch {
    /* ignore */
  }
}

/** Works out who's here and which household to open, then renders the app (or sends them to sign in / set up). */
export function HouseholdBoot({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [store, setStore] = useState<Store | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const mode = getMode();
      if (mode === "demo" || !cloudEnabled) {
        if (mode !== "demo") {
          router.replace("/demo");
          return;
        }
        setStore(new LocalStore(demoUserId()));
        return;
      }
      const sb = supabase()!;
      const { data } = await sb.auth.getSession();
      const user = data.session?.user;
      if (!user) {
        router.replace("/signin");
        return;
      }
      const { data: m, error } = await sb.from("household_members").select("household_id").eq("user_id", user.id).limit(1);
      if (cancelled) return;
      if (error) {
        setProblem("TwoFold can't reach your household right now. Check your connection and try again.");
        return;
      }
      if (!m?.length) {
        router.replace("/onboarding");
        return;
      }
      setStore(new CloudStore(sb, user.id, m[0].household_id));
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  if (problem) return <BootMessage text={problem} retry />;
  if (!store) return <BootShell />;
  return <HouseholdProvider store={store}>{children}</HouseholdProvider>;
}

/**
  While the household opens: the outline of the app itself (top bar, a slip, two cards, the tab bar) rather than a
  blank page, so it feels like TwoFold is arriving, not missing. Same sizes as the real thing, so nothing jumps.
*/
function BootShell() {
  return (
    <div className="min-h-dvh fadein" aria-busy="true">
      <p className="sr-only" role="status">
        Opening your household…
      </p>
      <div className="mx-auto max-w-2xl px-4">
        <div className="flex h-[calc(var(--head-h)+var(--safe-t))] items-center justify-between pt-[var(--safe-t)]">
          <div className="skeleton h-7 w-7 rounded-md" />
          <div className="skeleton h-9 w-16 rounded-full" />
        </div>
        <div className="skeleton mb-5 mt-1 h-[88px] rounded-[22px_22px_22px_8px]" />
        <Skeleton lines={4} className="mb-5" />
        <Skeleton lines={2} />
      </div>
      <div className="fixed inset-x-0 bottom-0 h-[calc(var(--nav-h)+var(--safe-b))] border-t border-crease bg-paper lg:hidden" />
    </div>
  );
}

export function BootMessage({ text, retry = false }: { text: string; retry?: boolean }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-8 text-center">
      <svg width="40" height="40" viewBox="0 0 32 32" aria-hidden className={retry ? "" : "pulse-dot"}>
        <path d="M4 4h24L4 28z" fill="var(--color-ink)" />
        <path d="M28 7.6V28H7.6z" fill="var(--color-fern)" />
      </svg>
      <p className="text-ink-2">{text}</p>
      {retry ? (
        <button className="text-fern underline underline-offset-4" onClick={() => location.reload()}>
          Try again
        </button>
      ) : null}
    </div>
  );
}

function HouseholdProvider({ store, children }: { store: Store; children: React.ReactNode }) {
  const toast = useToast();
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [live, setLive] = useState<LiveStatus>("connecting");
  const [pending, setPending] = useState(0);
  const [failed, setFailed] = useState(false);
  const [clock, setClock] = useState(() => Date.now());
  const outbox = useRef<Outbox | null>(null);
  const flushing = useRef(false);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const backoff = useRef(2000);

  const reload = useCallback(async () => {
    try {
      let s = await store.load();
      // Re-apply anything still waiting to be sent, so a reload never hides unsent changes.
      for (const op of outbox.current?.all() ?? []) s = applyOp(s, op);
      setSnap(s);
      setLoadError(null);
    } catch (e) {
      if (!snap) setLoadError(e instanceof StoreError ? e.message : "Couldn't open your household.");
    }
  }, [store, snap]);

  const flush = useCallback(async () => {
    const box = outbox.current;
    if (!box || flushing.current) return;
    flushing.current = true;
    try {
      while (box.peek()) {
        const op = box.peek()!;
        try {
          if (op.kind === "insert") await store.insert(op.table, op.row as never);
          else await store.update(op.table, op.match, op.patch as never);
          box.drop(op.opId);
          setPending(box.size);
          backoff.current = 2000;
          setFailed(false);
        } catch (e) {
          const err = e instanceof StoreError ? e : new StoreError("That couldn't be saved.", true);
          if (err.transient) {
            setFailed(true);
            if (retryTimer.current) clearTimeout(retryTimer.current);
            retryTimer.current = setTimeout(() => void flush(), backoff.current);
            backoff.current = Math.min(backoff.current * 2, 30_000);
            return;
          }
          box.drop(op.opId);
          setPending(box.size);
          toast({ text: err.message, tone: "error" });
          await reload(); // roll back to what the server actually has
        }
      }
    } finally {
      flushing.current = false;
    }
  }, [store, toast, reload]);

  // First load, the outbox, Realtime, and reconnect handling.
  useEffect(() => {
    outbox.current = new Outbox(`twofold:outbox:${store.mode}:${store.householdId}:${store.userId}`);
    setPending(outbox.current.size);
    let first = true;
    void reload().then(() => void flush());
    const unsubscribe = store.subscribe(
      (e) => setSnap((s) => (s ? merge(s, e) : s)),
      (status) => {
        setLive(status);
        if (status === "live" && !first) void reload().then(() => void flush());
        first = false;
      },
    );
    const online = () => {
      backoff.current = 2000;
      void flush();
      void reload();
    };
    const visible = () => {
      if (document.visibilityState === "visible") {
        setClock(Date.now());
        void flush();
      }
    };
    window.addEventListener("online", online);
    document.addEventListener("visibilitychange", visible);
    const tick = setInterval(() => setClock(Date.now()), 60_000);
    return () => {
      unsubscribe();
      window.removeEventListener("online", online);
      document.removeEventListener("visibilitychange", visible);
      clearInterval(tick);
      if (retryTimer.current) clearTimeout(retryTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store]);

  const enqueue = useCallback(
    (op: Op) => {
      outbox.current?.push(op);
      setPending(outbox.current?.size ?? 0);
      setSnap((s) => (s ? applyOp(s, op) : s));
      void flush();
    },
    [flush],
  );

  const insert = useCallback<Ctx["insert"]>(
    (table, row) => {
      const full = withDefaults(table, { household_id: store.householdId, ...row } as never, store.userId);
      enqueue({ opId: crypto.randomUUID(), kind: "insert", table, row: full as Record<string, unknown>, at: Date.now() });
      return full;
    },
    [store, enqueue],
  );

  const update = useCallback<Ctx["update"]>(
    (table, row, patch) => {
      const match = Object.fromEntries(KEYS[table].map((k) => [k, String((row as Record<string, unknown>)[k])]));
      // The full row rides along so a restore (e.g. Undo after Remove) can put it back on screen right away.
      enqueue({ opId: crypto.randomUUID(), kind: "update", table, match, patch: patch as Record<string, unknown>, at: Date.now(), base: { ...(row as Record<string, unknown>), ...(patch as Record<string, unknown>) } });
    },
    [enqueue],
  );

  const value = useMemo<Ctx | null>(() => {
    if (!snap) return null;
    const me = snap.members.find((m) => m.user_id === store.userId) ?? snap.members[0];
    const partner = snap.members.find((m) => m.user_id !== store.userId) ?? null;
    const now = nowIn(snap.household.timezone, new Date(clock));
    return {
      snap,
      store,
      mode: store.mode,
      me,
      partner,
      memberById: (id) => (id ? (snap.members.find((m) => m.user_id === id) ?? null) : null),
      today: now.date,
      hour: now.hour,
      sync: failed ? "offline" : pending > 0 ? "saving" : live === "offline" ? "offline" : "live",
      pending,
      insert,
      update,
      reload,
    };
  }, [snap, store, live, pending, failed, clock, insert, update, reload]);

  if (loadError) return <BootMessage text={loadError} retry />;
  if (!snap) return <BootShell />;
  return <HouseholdCtx.Provider value={value}>{children}</HouseholdCtx.Provider>;
}

function applyOp(s: Snapshot, op: Op): Snapshot {
  if (op.kind === "insert") return merge(s, { table: op.table, type: "INSERT", row: op.row });
  return merge(s, { table: op.table, type: "UPDATE", row: { ...(op.base ?? {}), ...op.match, ...op.patch, updated_at: new Date().toISOString() } });
}
