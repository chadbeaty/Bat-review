"use client";
import { aisleFor, listForAisle } from "@/lib/ai/lexicon";
import { useHousehold } from "./household";
import { useToast } from "./ui";

/*
  Adding to the shopping list, the same way everywhere: "milk, eggs and bananas" becomes three lines, each goes to
  the right aisle (and detergent to the Household list), and nothing is ever added twice.
*/
export function useAddShopping() {
  const { snap, insert, update } = useHousehold();
  const toast = useToast();
  return function add(text: string, listId?: string): number {
    const list = snap.lists.find((l) => l.id === listId) ?? snap.lists.find((l) => l.kind === "groceries") ?? snap.lists[0];
    const names = text
      .split(/\s*,\s*(?:and\s+)?|\s+and\s+|\n+/i)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!names.length || !list) return 0;
    let added = 0;
    const already: string[] = [];
    for (const raw of names.slice(0, 30)) {
      const name = (raw[0].toUpperCase() + raw.slice(1)).slice(0, 120);
      const aisle = aisleFor(raw) ?? "other";
      const target = list.kind === "groceries" && listForAisle(aisle) === "household" ? (snap.lists.find((l) => l.kind === "household") ?? list) : list;
      const same = snap.items.find((i) => !i.deleted_at && i.list_id === target.id && i.name.trim().toLowerCase() === name.toLowerCase());
      if (same && !same.purchased) {
        already.push(same.name);
        continue;
      }
      if (same) update("shopping_items", same, { purchased: false, purchased_at: null, purchased_by: null });
      else insert("shopping_items", { list_id: target.id, name, aisle });
      added++;
    }
    if (already.length) toast({ text: `${already.join(", ")} ${already.length > 1 ? "are" : "is"} already on the list.`, tone: "ok" });
    else if (added) toast({ text: added > 1 ? `Added ${added} things.` : `Added ${names[0][0].toUpperCase() + names[0].slice(1)}.`, tone: "ok" });
    return added;
  };
}
