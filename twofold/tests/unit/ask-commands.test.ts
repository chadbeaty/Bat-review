import { describe, expect, test } from "vitest";
import { parseLocally } from "@/lib/ai/local";
import { detectIntent } from "@/lib/ask";

/* Owner's report (2026-12-03): "add chicken and beef to the grocery list" did nothing. Requests phrased politely, or
   dictated with a question mark, must be filed as shopping items, not answered as a question about the list. */

const ctx = { today: "2026-12-03", now: "12:00", weekday: "Thursday", me: "Chad", partner: "Jenessa", people: [] } as never;
const shopping = (text: string) =>
  parseLocally(text, ctx)
    .items.filter((i) => i.type === "shopping_item")
    .map((i) => i.title);

describe("asking TwoFold to add to the list", () => {
  test.each([
    "add chicken and beef to the grocery list",
    "Add chicken and beef to the grocery list.",
    "Can you add chicken and beef to the grocery list?",
    "Can you add chicken and beef to the shopping list?",
    "Please add chicken and beef to the shopping list",
    "Hey TwoFold, could you put chicken and beef on the shopping list?",
    "Add chicken and beef to groceries",
    "add chicken and beef to the groceries",
    "We need chicken and beef",
  ])("%s", (text) => {
    expect(detectIntent(text)).toBeNull();
    expect(shopping(text)).toEqual(["Chicken", "Beef"]);
  });

  test("real questions about the list are still answered", () => {
    expect(detectIntent("What's on the shopping list?")).toBe("shopping");
    expect(detectIntent("What do we need to buy?")).toBe("shopping");
    expect(detectIntent("What's coming up this week?")).toBe("week");
  });
});

/* Milestone 2 (2026-12-03): the suggested prompts on Ask each get a real answer, and filing still wins for commands. */
describe("suggested prompts", () => {
  test.each([
    ["Plan our weekend", "weekend"],
    ["What should we have for dinner?", "dinner"],
    ["Any dinner ideas?", "dinner"],
    ["Help me organize the week", "organize"],
    ["Make a shopping list", "makelist"],
  ])("%s", (text, intent) => {
    expect(detectIntent(text)).toBe(intent);
  });

  test("things to file are not mistaken for questions", () => {
    expect(detectIntent("Dinner at Mom's Sunday at 6")).toBeNull();
    expect(detectIntent("Add something to our calendar")).toBeNull();
    expect(detectIntent("Plan a date night next Friday")).toBeNull();
    expect(detectIntent("Help me organize our errands")).toBe("errands");
  });
});
