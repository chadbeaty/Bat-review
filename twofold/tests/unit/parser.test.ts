import { describe, expect, it } from "vitest";
import { parseLocally } from "@/lib/ai/local";
import type { CaptureContext } from "@/lib/ai/schema";

// Wednesday, December 2, 2026, 9:00 am.
const ctx: CaptureContext = {
  today: "2026-12-02",
  now: "09:00",
  weekday: "WE",
  me: "Maya",
  partner: "Theo",
  people: [
    { name: "Iris", kind: "child", age: 6 },
    { name: "Sol", kind: "child", age: 3 },
  ],
};
const parse = (s: string) => parseLocally(s, ctx).items;

describe("on-device Brain: the examples from the brief", () => {
  it("'We need diapers and laundry detergent.' → two shopping items", () => {
    const items = parse("We need diapers and laundry detergent.");
    expect(items.map((i) => [i.type, i.title, i.aisle])).toEqual([
      ["shopping_item", "Diapers", "baby"],
      ["shopping_item", "Laundry detergent", "household"],
    ]);
    expect(items[1].list).toBe("household");
  });

  it("'We're almost out of diapers and detergent.' → two shopping items", () => {
    expect(parse("We're almost out of diapers and detergent.").map((i) => i.title)).toEqual(["Diapers", "Detergent"]);
  });

  it("'Add milk, eggs, bananas, and diapers.' → four items, categorized", () => {
    const items = parse("Add milk, eggs, bananas, and diapers.");
    expect(items.map((i) => [i.title, i.aisle])).toEqual([
      ["Milk", "dairy"],
      ["Eggs", "dairy"],
      ["Bananas", "produce"],
      ["Diapers", "baby"],
    ]);
  });

  it("'Schedule the kids' dentist appointments.' → a kids task", () => {
    const [t] = parse("Schedule the kids' dentist appointments.");
    expect(t).toMatchObject({ type: "task", title: "Schedule the kids' dentist appointments", category: "kids" });
  });

  it("'Mom's birthday is next month. We need a present.' → birthday needing a date + gift task", () => {
    const items = parse("Mom's birthday is next month. We need a present.");
    expect(items[0]).toMatchObject({ type: "birthday", title: "Mom's birthday", due_date: null, needs: ["date"] });
    expect(items[0].question).toMatch(/What day/);
    expect(items[0].recurrence).toEqual({ freq: "yearly", interval: 1 });
    expect(items[1]).toMatchObject({ type: "task", title: "Get a present for Mom" });
  });

  it("'The furnace filter needs changing.' → maintenance every 3 months, due now", () => {
    const [m] = parse("The furnace filter needs changing.");
    expect(m).toMatchObject({ type: "maintenance", title: "Change the furnace filter", due_date: "2026-12-02", recurrence: { freq: "monthly", interval: 3 } });
  });

  it("'I want to plan a date night next weekend.' → date idea with a date, owned by me", () => {
    const [d] = parse("I want to plan a date night next weekend.");
    expect(d).toMatchObject({ type: "date_idea", title: "Plan a date night", owner: "me" });
    expect(d.due_date).toBe("2026-12-12");
  });

  it("'We need to renew the car registration.' → an administrative deadline asking when it's due", () => {
    const [b] = parse("We need to renew the car registration.");
    expect(b).toMatchObject({ type: "bill", title: "Renew the car registration", category: "administrative", needs: ["date"] });
  });

  it("'I promised to pick up the groceries Friday.' → my task, due Friday", () => {
    const [t] = parse("I promised to pick up the groceries Friday.");
    expect(t).toMatchObject({ type: "task", title: "Pick up the groceries", owner: "me", due_date: "2026-12-04" });
  });

  it("'Let's take the kids somewhere this weekend.' → family activity on Saturday", () => {
    const [f] = parse("Let's take the kids somewhere this weekend.");
    expect(f).toMatchObject({ type: "family_activity", title: "Take the kids somewhere", due_date: "2026-12-05" });
  });

  it("'We should do something for our anniversary.' → relationship planning, not a chore", () => {
    const [a] = parse("We should do something for our anniversary.");
    expect(a).toMatchObject({ type: "anniversary", title: "Plan something for our anniversary" });
  });

  it("'Soccer practice every Tuesday at 5:30.' → weekly event at 5:30 pm", () => {
    const [e] = parse("Soccer practice every Tuesday at 5:30.");
    expect(e).toMatchObject({ type: "calendar_event", title: "Soccer practice", due_date: "2026-12-08", due_time: "17:30", recurrence: { freq: "weekly", interval: 1, weekdays: ["TU"] } });
  });
});

describe("on-device Brain: everyday captures", () => {
  it("assigns to the partner by name, and to the partner on 'can you'", () => {
    expect(parse("Theo will call the plumber tomorrow")[0]).toMatchObject({ type: "task", title: "Call the plumber", owner: "partner", due_date: "2026-12-03" });
    expect(parse("Can you take out the recycling tonight?")[0]).toMatchObject({ owner: "partner", title: "Take out the recycling", due_date: "2026-12-02" });
  });

  it("asks who when it's 'someone'", () => {
    const [t] = parse("Someone needs to call the insurance company");
    expect(t.needs).toContain("owner");
  });

  it("knows a child's name makes it a kids task", () => {
    expect(parse("Sign Iris's field trip form by Thursday")[0]).toMatchObject({ category: "kids", due_date: "2026-12-03", related_person: "Iris" });
  });

  it("appointments with a date and time are appointments", () => {
    expect(parse("Sol has the pediatrician Dec 10 at 9:30am")[0]).toMatchObject({ type: "appointment", due_date: "2026-12-10", due_time: "09:30" });
  });

  it("explicit reminders without a date ask for one", () => {
    const [r] = parse("Remind me to call grandma");
    expect(r).toMatchObject({ type: "reminder", title: "Call grandma", needs: ["date"] });
  });

  it("bills pick up the amount and the due date", () => {
    expect(parse("The water bill is due on the 15th, $84")[0]).toMatchObject({ type: "bill", estimated_cost: 84, due_date: "2026-12-15" });
  });

  it("quantities come off the item name", () => {
    expect(parse("Add 2 gallons of milk and a dozen eggs to the list").map((i) => [i.title, i.quantity])).toEqual([
      ["Milk", "2 gallons"],
      ["Eggs", "12"],
    ]);
  });

  it("unknown items on an explicit list request still go on the list", () => {
    expect(parse("Add birthday candles and streamers to the shopping list").map((i) => i.type)).toEqual(["shopping_item", "shopping_item"]);
  });

  it("'we need a plumber' is not a shopping item", () => {
    expect(parse("We need a plumber")[0].type).not.toBe("shopping_item");
  });

  it("keeps reference information as a note to keep", () => {
    expect(parse("The furnace model number is TUH1B080A9421")[0].type).toBe("reference");
  });

  it("splits a brain dump into separate items", () => {
    const items = parse("We're out of milk. Theo needs to mow the lawn Saturday. Iris has swim lessons every Monday at 4.");
    expect(items.map((i) => i.type)).toEqual(["shopping_item", "task", "calendar_event"]);
    expect(items[2]).toMatchObject({ due_time: "16:00", recurrence: { weekdays: ["MO"] } });
  });

  it("splits thoughts run together with commas, but keeps lists whole", () => {
    const items = parse("We need milk and eggs, the water bill is due on the 15th, and remind me to call the dentist tomorrow");
    expect(items.map((i) => [i.type, i.title])).toEqual([
      ["shopping_item", "Milk"],
      ["shopping_item", "Eggs"],
      ["bill", "Water bill"],
      ["task", "Call the dentist"],
    ]);
    expect(items[2].due_date).toBe("2026-12-15");
    expect(items[3].due_date).toBe("2026-12-03");
    expect(parse("Buy bread, butter and jam").map((i) => i.title)).toEqual(["Bread", "Butter", "Jam"]);
    expect(parse("Iris has soccer Tuesday and Thursday at 5")).toHaveLength(1);
  });

  it("a call or repair about something on the maintenance list stays a one-off task", () => {
    const [call] = parse("Theo needs to call about the water heater.");
    expect(call).toMatchObject({ type: "task", title: "Call about the water heater", owner: "partner", recurrence: null });
    expect(parse("The dryer vent is broken, we need a repair guy")[0].type).not.toBe("maintenance");
    expect(parse("The water heater needs flushing")[0]).toMatchObject({ type: "maintenance", title: "Flush the water heater" });
  });

  it("never returns an empty title, and handles noise", () => {
    expect(parse("   ")).toEqual([]);
    for (const i of parse("hmm. ok. we need to sort out the garage at some point")) expect(i.title.length).toBeGreaterThan(0);
  });

  it("summarizes what it understood", () => {
    expect(parseLocally("Add milk and eggs. Mom's birthday is June 3.", ctx).summary).toBe("2 things for the list and a birthday.");
  });
});

describe("on-device Brain: smarter schedules", () => {
  it("'the first Monday of every month' is a monthly repeat by weekday", () => {
    const [e] = parse("Book club the first Monday of every month at 7pm");
    expect(e).toMatchObject({ type: "calendar_event", title: "Book club", due_date: "2026-12-07", due_time: "19:00", recurrence: { freq: "monthly", interval: 1, weekdays: ["MO"], setpos: 1 } });
    expect(parse("Pay the sitter the last Friday of the month")[0].recurrence).toMatchObject({ freq: "monthly", weekdays: ["FR"], setpos: -1 });
  });

  it("'until' ends a series", () => {
    const [e] = parse("Iris has swim lessons every Monday at 4 until February 22");
    expect(e.recurrence).toMatchObject({ freq: "weekly", weekdays: ["MO"], until: "2027-02-22" });
    expect(e.due_date).toBe("2026-12-07");
    expect(parse("Soccer every Saturday at 9 through March")[0].recurrence?.until).toBe("2027-03-31");
  });

  it("picks up an end time", () => {
    expect(parse("Dentist Thursday from 3 to 4")[0]).toMatchObject({ due_date: "2026-12-03", due_time: "15:00", end_time: "16:00" });
    expect(parse("Parent-teacher conference Friday 5:00-5:30pm")[0]).toMatchObject({ due_time: "17:00", end_time: "17:30" });
  });
});

describe("shopping lands on the right list (owner: 'spicy hummus' went to Other)", () => {
  const one = (s: string) => {
    const i = parse(s)[0];
    return [i.type, i.title, i.aisle, i.list];
  };
  it("'add spicy hummus to the grocery list' → Groceries, dairy & deli", () => {
    expect(one("Add spicy hummus to the grocery list")).toEqual(["shopping_item", "Spicy hummus", "dairy", "groceries"]);
    expect(one("add spicy hummus to my grocery list")).toEqual(["shopping_item", "Spicy hummus", "dairy", "groceries"]);
  });
  it("something TwoFold doesn't recognise goes to Groceries, not Other", () => {
    expect(one("Add everything bagel seasoning to the grocery list")[3]).toBe("groceries");
    expect(one("Add zaatar to the shopping list")[3]).toBe("groceries");
    expect(one("Put pomegranate molasses on the list")[3]).toBe("groceries");
  });
  it("known household things still go to Household", () => {
    expect(one("Add dish soap to the grocery list")[3]).toBe("household");
  });
  it("common groceries are recognised, singular or plural", () => {
    const aisle = (s: string) => parse(`Add ${s} to the grocery list`)[0].aisle;
    expect(aisle("tortilla chip")).toBe("pantry");
    expect(aisle("avocado")).toBe("produce");
    expect(aisle("jalapeños")).toBe("produce");
    expect(aisle("guacamole")).toBe("dairy");
    expect(aisle("frozen fries")).toBe("frozen");
    expect(aisle("ranch dressing")).toBe("pantry");
    expect(aisle("ground turkey")).toBe("meat");
    expect(aisle("la croix")).toBe("drinks");
  });
});
