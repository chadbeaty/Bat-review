import { describe, expect, it } from "vitest";
import { listHeader, pastedLines, splitTyped } from "@/lib/ai/pastedList";
import { parseLocally } from "@/lib/ai/local";
import type { CaptureContext } from "@/lib/ai/schema";

const ctx: CaptureContext = { today: "2026-12-02", now: "09:00", weekday: "WE", me: "Maya", partner: "Theo", people: [{ name: "Iris", kind: "child", age: 6 }] };

// The list Chad's wife sent, pasted as-is (2026-12-04).
const WIFE = "Milk\nHummus\nPremade chili (whole foods)\nSaltines\nShredded chz if none\nLettuce\nCucumber\nGreen paper\nCroutons\nEggs\nAssuming we have some Mac and cheese?";

describe("pasted lists", () => {
  it("one thing per line, in its own words", () => {
    expect(pastedLines(WIFE)).toEqual(["Milk", "Hummus", "Premade chili (whole foods)", "Saltines", "Shredded chz if none", "Lettuce", "Cucumber", "Green paper", "Croutons", "Eggs", "Assuming we have some Mac and cheese?"]);
  });

  it("takes bullets, numbers and checkboxes off the front", () => {
    expect(pastedLines("• Milk\n- Eggs\n1. Bread\n2) Butter\n[ ] Apples\n☐ Pears\n\n  \n* Rice.")).toEqual(["Milk", "Eggs", "Bread", "Butter", "Apples", "Pears", "Rice"]);
    expect(pastedLines("Milk\r\nEggs\rBread")).toEqual(["Milk", "Eggs", "Bread"]);
  });

  it("a first line naming the list is not an item", () => {
    expect(listHeader(["Grocery list:", "Milk", "Eggs"])).toEqual({ header: "Grocery list", rest: ["Milk", "Eggs"] });
    expect(listHeader(["Costco", "Paper towels", "Eggs"]).header).toBe("Costco");
    expect(listHeader(["Add these to the shopping list", "Milk", "Eggs"]).rest).toEqual(["Milk", "Eggs"]);
    expect(listHeader(["Milk", "Eggs"]).header).toBeNull();
  });

  it("typed text splits at commas and 'and', but 'mac and cheese' stays one thing", () => {
    expect(splitTyped("milk, eggs and bread")).toEqual(["milk", "eggs", "bread"]);
    expect(splitTyped("mac and cheese, milk")).toEqual(["mac and cheese", "milk"]);
    expect(splitTyped("Mac & cheese")).toEqual(["Mac & cheese"]);
  });
});

describe("pasted lists in Ask", () => {
  const parse = (s: string) => parseLocally(s, ctx).items;

  it("the wife's list becomes eleven grocery items", () => {
    const items = parse(WIFE);
    expect(items).toHaveLength(11);
    expect(items.every((i) => i.type === "shopping_item")).toBe(true);
    expect(items.map((i) => i.title)).toContain("Premade chili (whole foods)");
    expect(items.map((i) => i.title)).toContain("Assuming we have some Mac and cheese?");
    expect(items.every((i) => i.list === "groceries")).toBe(true);
    expect(items.find((i) => i.title === "Milk")?.aisle).toBe("dairy");
  });

  it("with a header line, the header isn't an item and household things go to Household", () => {
    const items = parse("Add these to the grocery list:\nPaper towels\nBananas\nSomething odd");
    expect(items.map((i) => [i.title, i.list])).toEqual([["Paper towels", "household"], ["Bananas", "groceries"], ["Something odd", "groceries"]]);
  });

  it("a pasted to-do list is not a shopping list", () => {
    const items = parse("To do:\nCall the dentist\nPay the water bill on the 15th\nLaundry");
    expect(items.some((i) => i.type === "shopping_item")).toBe(false);
  });

  it("other lines in a pasted list are read as usual", () => {
    const items = parse("Milk\nEggs\nBread\nCall the dentist tomorrow");
    expect(items.filter((i) => i.type === "shopping_item")).toHaveLength(3);
    expect(items.some((i) => i.type !== "shopping_item" && /dentist/i.test(i.title))).toBe(true);
  });

  it("'add mac and cheese' is one item", () => {
    expect(parse("Add mac and cheese and milk").map((i) => i.title)).toEqual(["Mac and cheese", "Milk"]);
  });
});
