"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { PageTitle } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { useHousehold } from "@/components/household";
import { ShoppingRow, TaskRow, TaskSheet } from "@/components/items";
import { Button, Empty, InkMark, Segmented, useToast } from "@/components/ui";
import { Bills } from "@/components/bills";
import { Info } from "@/components/info";
import { Projects } from "@/components/projects";
import { Upkeep } from "@/components/upkeep";
import { aisleFor, listForAisle } from "@/lib/ai/lexicon";
import { responsibilities } from "@/lib/briefing";
import { addDays } from "@/lib/dates";
import type { Aisle } from "@/lib/ai/schema";
import type { Task } from "@/lib/data/types";

const AISLE_ORDER: Aisle[] = ["produce", "bakery", "dairy", "meat", "pantry", "frozen", "drinks", "baby", "household", "personal", "pets", "other"];
const AISLE_LABEL: Record<Aisle, string> = { produce: "Produce", bakery: "Bakery", dairy: "Dairy & eggs", meat: "Meat & fish", pantry: "Pantry", frozen: "Frozen", drinks: "Drinks", baby: "Baby", household: "Household", personal: "Personal care", pets: "Pets", other: "Everything else" };

function Tasks() {
  const { snap, me, partner, today } = useHousehold();
  const [filter, setFilter] = useState<"all" | "mine" | "partner" | "shared" | "done">("all");
  const [adding, setAdding] = useState(false);
  const [quick, setQuick] = useState("");
  const { insert } = useHousehold();
  const r = responsibilities(snap);

  const shown = snap.tasks.filter((t) => {
    if (filter === "done") return t.status === "done";
    if (t.status !== "open") return false;
    if (filter === "mine") return t.assignee_id === me.user_id;
    if (filter === "partner") return partner && t.assignee_id === partner.user_id;
    if (filter === "shared") return !t.assignee_id;
    return true;
  });

  const groups = useMemo(() => {
    const week = addDays(today, 7);
    const g: { label: string; tasks: Task[] }[] = [
      { label: "Past due", tasks: [] },
      { label: "Today", tasks: [] },
      { label: "This week", tasks: [] },
      { label: "Later", tasks: [] },
      { label: "Whenever", tasks: [] },
    ];
    const sorted = [...shown].sort((a, b) => (a.due_date ?? "9").localeCompare(b.due_date ?? "9") || (b.priority === "high" ? 1 : 0) - (a.priority === "high" ? 1 : 0));
    if (filter === "done") return [{ label: "Finished recently", tasks: sorted.sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? "")) }];
    for (const t of sorted) {
      if (!t.due_date) g[4].tasks.push(t);
      else if (t.due_date < today) g[0].tasks.push(t);
      else if (t.due_date === today) g[1].tasks.push(t);
      else if (t.due_date <= week) g[2].tasks.push(t);
      else g[3].tasks.push(t);
    }
    return g.filter((x) => x.tasks.length);
  }, [shown, today, filter]);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div>
        <form
          className="sheet mb-4 flex items-center gap-2 px-3 py-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!quick.trim()) return;
            insert("tasks", { title: quick.trim(), assignee_id: filter === "mine" ? me.user_id : filter === "partner" ? (partner?.user_id ?? null) : null });
            setQuick("");
          }}
        >
          <Icon name="plus" className="text-ink-3" />
          <input value={quick} onChange={(e) => setQuick(e.target.value)} maxLength={200} placeholder="Add a task" aria-label="Add a task" className="h-10 flex-1 bg-transparent text-[16px] focus:outline-none" />
          <Button type="button" size="sm" tone="quiet" onClick={() => setAdding(true)}>
            Details
          </Button>
        </form>
        <div className="mb-4 overflow-x-auto no-scrollbar">
          <Segmented
            label="Show"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "Open" },
              { value: "mine", label: me.display_name },
              ...(partner ? [{ value: "partner" as const, label: partner.display_name }] : []),
              { value: "shared", label: "Either of us" },
              { value: "done", label: "Done" },
            ]}
          />
        </div>
        {groups.length ? (
          groups.map((g) => (
            <section key={g.label} className="mb-5">
              <h3 className={`eyebrow mb-1 ${g.label === "Past due" ? "!text-ochre" : ""}`}>{g.label}</h3>
              <ul className="sheet divide-y divide-crease px-4">
                {g.tasks.map((t) => (
                  <TaskRow key={t.id} task={t} />
                ))}
              </ul>
            </section>
          ))
        ) : (
          <Empty title={filter === "done" ? "Nothing finished yet" : "All clear"}>{filter === "done" ? "Finished tasks stay here for two weeks." : "Add a task above, or tell the Brain."}</Empty>
        )}
      </div>

      <aside aria-labelledby="share-h" className="lg:pt-1">
        <h3 id="share-h" className="display mb-1 text-[19px]">
          Who&apos;s holding what
        </h3>
        <p className="mb-3 text-[13px] text-ink-3">A view, not a scoreboard. One task can be ten minutes or ten hours.</p>
        <ul className="sheet divide-y divide-crease px-4 text-[14.5px]">
          {r.byMember.map(({ member, count }) => (
            <li key={member.user_id} className="flex items-center gap-3 py-2.5">
              <InkMark member={member} size={24} />
              <span className="flex-1">{member.display_name}</span>
              <span className="tabular text-ink-2">{count} open</span>
            </li>
          ))}
          <li className="flex items-center gap-3 py-2.5">
            <InkMark member={null} size={24} />
            <span className="flex-1">Either of us</span>
            <span className="tabular text-ink-2">{r.shared} open</span>
          </li>
          <li className="flex items-center gap-3 py-2.5 text-ink-3">
            <Icon name="repeat" size={18} className="mx-[3px]" />
            <span className="flex-1">Recurring</span>
            <span className="tabular">{r.recurring}</span>
          </li>
        </ul>
        {r.shared > 2 ? <p className="mt-2 text-[13px] text-ink-3">{r.shared} things don&apos;t have an owner yet. Tap one to pick it up or hand it over.</p> : null}
      </aside>
      {adding ? <TaskSheet onClose={() => setAdding(false)} initial={{ title: quick }} /> : null}
    </div>
  );
}

function Shopping() {
  const { snap, insert, update } = useHousehold();
  const toast = useToast();
  const [listId, setListId] = useState(snap.lists[0]?.id ?? "");
  const [text, setText] = useState("");
  const [showCart, setShowCart] = useState(false);
  const list = snap.lists.find((l) => l.id === listId) ?? snap.lists[0];
  const items = snap.items.filter((i) => i.list_id === list?.id);
  const open = items.filter((i) => !i.purchased);
  const cart = items.filter((i) => i.purchased);
  const restock = snap.items.filter((i) => i.recurring && i.purchased);

  const byAisle = AISLE_ORDER.map((a) => ({ aisle: a, items: open.filter((i) => i.aisle === a) })).filter((g) => g.items.length);

  function add() {
    const names = text
      .split(/\s*,\s*(?:and\s+)?|\s+and\s+|\n+/i)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!names.length || !list) return;
    let added = 0;
    const already: string[] = [];
    for (const raw of names.slice(0, 30)) {
      const name = (raw[0].toUpperCase() + raw.slice(1)).slice(0, 120);
      const aisle = aisleFor(raw) ?? "other";
      // If this list is the general one, send things to where they belong (detergent to Household).
      const target = list.kind === "groceries" && listForAisle(aisle) === "household" ? (snap.lists.find((l) => l.kind === "household") ?? list) : list;
      // No duplicates: something already on the list stays one line; something in the cart goes back on the list.
      const same = snap.items.find((i) => i.list_id === target.id && i.name.trim().toLowerCase() === name.toLowerCase());
      if (same && !same.purchased) {
        already.push(same.name);
        continue;
      }
      if (same) update("shopping_items", same, { purchased: false, purchased_at: null, purchased_by: null });
      else insert("shopping_items", { list_id: target.id, name, aisle });
      added++;
    }
    setText("");
    if (already.length) toast({ text: `${already.join(", ")} ${already.length > 1 ? "are" : "is"} already on the list.`, tone: "ok" });
    else if (added > 1) toast({ text: `Added ${added} things.`, tone: "ok" });
  }

  return (
    <div>
      <div className="mb-4 flex gap-2 overflow-x-auto no-scrollbar" role="tablist" aria-label="Lists">
        {snap.lists.map((l) => {
          const n = snap.items.filter((i) => i.list_id === l.id && !i.purchased).length;
          const on = l.id === list?.id;
          return (
            <button key={l.id} role="tab" aria-selected={on} onClick={() => setListId(l.id)} className={`shrink-0 rounded-full px-4 py-2 text-[14px] transition-colors ${on ? "bg-sky text-paper" : "bg-paper text-ink-2 border border-crease hover:border-crease-2"}`}>
              {l.name}
              {n ? <span className={`ml-1.5 tabular ${on ? "text-paper/75" : "text-ink-4"}`}>{n}</span> : null}
            </button>
          );
        })}
      </div>

      <form
        className="sheet mb-5 flex items-center gap-2 px-3 py-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <Icon name="plus" className="text-ink-3" />
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={600} placeholder={`Add to ${list?.name ?? "the list"}: milk, eggs, bananas…`} aria-label="Add to the list" className="h-10 flex-1 bg-transparent text-[16px] focus:outline-none" />
        <Button size="sm" tone="ink" type="submit" disabled={!text.trim()}>
          Add
        </Button>
      </form>

      {restock.length ? (
        <button
          onClick={() => {
            for (const i of restock) update("shopping_items", i, { purchased: false, purchased_at: null, purchased_by: null });
            toast({ text: `Added back ${restock.length} usual${restock.length > 1 ? "s" : ""}.`, tone: "ok" });
          }}
          className="mb-4 inline-flex items-center gap-2 rounded-md border border-dashed border-walnut/40 px-3 py-2 text-[14px] text-walnut hover:bg-walnut-wash"
        >
          <Icon name="repeat" size={16} /> Restock our usuals ({restock.length})
        </button>
      ) : null}

      {byAisle.length ? (
        <div className="grid gap-x-8 sm:grid-cols-2">
          {byAisle.map((g) => (
            <section key={g.aisle} className="mb-4 break-inside-avoid">
              <h3 className="eyebrow mb-0.5">{AISLE_LABEL[g.aisle]}</h3>
              <ul className="divide-y divide-crease border-y border-crease">
                {g.items.map((i) => (
                  <ShoppingRow key={i.id} item={i} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <Empty title={`${list?.name ?? "This list"} is empty`}>Add things above, or say “we&apos;re out of coffee” to the Brain.</Empty>
      )}

      {cart.length ? (
        <section className="mt-6">
          <div className="flex items-center justify-between">
            <button onClick={() => setShowCart(!showCart)} className="inline-flex items-center gap-1.5 text-[14px] text-ink-3" aria-expanded={showCart}>
              <Icon name={showCart ? "down" : "chevron"} size={16} /> In the cart · {cart.length}
            </button>
            <Button
              size="sm"
              tone="quiet"
              onClick={() => {
                const gone = cart.filter((i) => !i.recurring);
                const now = new Date().toISOString();
                for (const i of gone) update("shopping_items", i, { deleted_at: now });
                toast({ text: "Cleared the cart. Usuals are kept for restocking.", tone: "ok", action: { label: "Undo", run: () => gone.forEach((i) => update("shopping_items", { ...i, deleted_at: now }, { deleted_at: null })) } });
              }}
            >
              Clear
            </Button>
          </div>
          {showCart ? (
            <ul className="mt-1 divide-y divide-crease">
              {cart.map((i) => (
                <ShoppingRow key={i.id} item={i} />
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

const TABS = [
  { key: "tasks", label: "Tasks", title: "What needs doing" },
  { key: "shopping", label: "Shopping", title: "What we need" },
  { key: "upkeep", label: "Upkeep", title: "Keeping the house running" },
  { key: "projects", label: "Projects", title: "Bigger jobs" },
  { key: "bills", label: "Bills", title: "Bills and deadlines" },
  { key: "info", label: "Info", title: "Things worth keeping" },
] as const;
type Tab = (typeof TABS)[number]["key"];

function OurHome() {
  const params = useSearchParams();
  const router = useRouter();
  const tab: Tab = TABS.find((t) => t.key === params.get("tab"))?.key ?? "tasks";
  const { snap, today } = useHousehold();
  const counts: Record<Tab, number> = {
    tasks: snap.tasks.filter((t) => t.status === "open").length,
    shopping: snap.items.filter((i) => !i.purchased).length,
    upkeep: snap.maintenance.filter((m) => m.next_due && m.next_due <= addDays(today, 14)).length,
    projects: snap.projects.filter((p) => p.status === "active" || p.status === "planning").length,
    bills: snap.reminders.filter((r) => ["bill", "deadline", "renewal"].includes(r.kind) && !r.done && r.remind_on <= addDays(today, 30)).length,
    info: snap.info.length,
  };
  const current = TABS.find((t) => t.key === tab)!;
  return (
    <div className="mx-auto max-w-5xl">
      <PageTitle eyebrow="Our Home" title={current.title} tone="var(--color-walnut)" />
      <div className="no-scrollbar -mx-4 mb-6 overflow-x-auto px-4">
        <div className="flex min-w-max gap-6 border-b border-crease" role="tablist">
          {TABS.map(({ key, label }) => (
            <button
              key={key}
              role="tab"
              aria-selected={tab === key}
              onClick={() => router.replace(key === "tasks" ? "/our-home" : `/our-home?tab=${key}`, { scroll: false })}
              className={`-mb-px whitespace-nowrap border-b-2 pb-2.5 text-[15px] transition-colors ${tab === key ? "border-sky font-semibold text-ink" : "border-transparent text-ink-3 hover:text-ink-2"}`}
            >
              {label} {counts[key] ? <span className="tabular text-ink-4">{counts[key]}</span> : null}
            </button>
          ))}
        </div>
      </div>
      {tab === "shopping" ? <Shopping /> : tab === "upkeep" ? <Upkeep /> : tab === "projects" ? <Projects /> : tab === "bills" ? <Bills /> : tab === "info" ? <Info /> : <Tasks />}
    </div>
  );
}

export default function OurHomePage() {
  return (
    <Suspense>
      <OurHome />
    </Suspense>
  );
}
