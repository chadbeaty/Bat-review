import { expect, test, type Page } from "@playwright/test";

/*
  Milestone 2 in the demo household, on a phone: the calendar views and clash warnings, upkeep, projects, saved
  information (including "just for me"), bills that roll forward when paid, planning the week, and the Brain filing
  into the new rooms.
*/

async function enterAs(page: Page, name: "Maya" | "Theo") {
  await page.goto("/demo");
  await page.getByRole("button", { name: new RegExp(`Open the household as ${name}`) }).click();
  await page.waitForURL("**/home");
  await expect(page.getByTestId("briefing")).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/demo");
  await page.evaluate(() => localStorage.clear());
});

test("the calendar has agenda, day, week and month views, and warns about clashes", async ({ page }) => {
  await enterAs(page, "Maya");
  await page.goto("/our-time");
  await expect(page.getByTestId("reminder-row").first()).toBeVisible();
  // The demo has a parent-teacher conference overlapping Theo's team dinner.
  await expect(page.getByTestId("clash-banner")).toContainText("Parent-teacher conference");

  await page.getByRole("radio", { name: "Day", exact: true }).click();
  await expect(page.getByTestId("day-grid")).toBeVisible();
  await page.getByRole("radio", { name: "Week", exact: true }).click();
  await expect(page.getByTestId("week-day")).toHaveCount(7);
  await page.getByRole("radio", { name: "Month", exact: true }).click();
  await expect(page.getByTestId("month-grid")).toBeVisible();

  // Adding something that overlaps warns before saving, but still lets you add it.
  await page.getByRole("button", { name: "Add", exact: true }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("What").fill("Haircut");
  await sheet.getByRole("button", { name: "More options" }).click();
  await sheet.getByLabel("Kind").selectOption("appointment");
  await sheet.getByLabel(/Starts/).fill("10:00");
  await sheet.getByLabel(/Ends/).fill("11:00");
  await sheet.getByLabel(/Where/).fill("Main Street");
  await sheet.getByRole("button", { name: "Add it" }).click();
  await expect(sheet).toBeHidden();

  await page.getByRole("button", { name: "Add", exact: true }).click();
  await sheet.getByLabel("What").fill("Call with the bank");
  await sheet.getByLabel(/Starts/).fill("10:30");
  await expect(sheet.getByTestId("clash-warning")).toContainText("Haircut");
  await sheet.getByLabel(/Ends/).fill("10:15");
  await expect(sheet.getByText("The end time is before the start.")).toBeVisible();
  await sheet.getByLabel(/Ends/).fill("11:15");
  await sheet.getByRole("button", { name: "Add anyway" }).click();
  await expect(sheet).toBeHidden();

  await page.getByRole("radio", { name: "Day", exact: true }).click();
  await expect(page.getByTestId("day-event").filter({ hasText: "Haircut" })).toBeVisible();
  await expect(page.getByTestId("day-event").filter({ hasText: "Call with the bank" })).toBeVisible();
});

test("upkeep: marking a job done logs it and sets the next date", async ({ page }) => {
  await enterAs(page, "Maya");
  await page.goto("/our-home?tab=upkeep");
  const row = page.getByTestId("upkeep-row").filter({ hasText: "Change the furnace filter" });
  await expect(row).toContainText("Due");
  await row.getByRole("button", { name: "Mark done: Change the furnace filter" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel(/Note/).fill("Pleated, 16x25x1");
  await sheet.getByLabel(/Cost/).fill("18");
  await sheet.getByRole("button", { name: "Log it" }).click();
  await expect(page.getByText(/Logged\. Next one/)).toBeVisible();
  await expect(row).toContainText("Last done today");
  await expect(row).not.toContainText("Due");

  // The history keeps who did it and what it cost.
  await row.getByText("Change the furnace filter").click();
  await expect(page.getByRole("dialog")).toContainText("Pleated, 16x25x1");
  await expect(page.getByRole("dialog")).toContainText("$18");
});

test("projects hold their own tasks; saved information can be just for me", async ({ page: maya }) => {
  await enterAs(maya, "Maya");
  await maya.goto("/our-home?tab=projects");
  await maya.getByRole("button", { name: "New project" }).click();
  let sheet = maya.getByRole("dialog");
  await sheet.getByLabel("Project", { exact: true }).fill("Repaint the porch");
  await sheet.getByLabel(/Budget/).fill("350");
  await sheet.getByRole("button", { name: "Add project" }).click();
  const card = maya.getByTestId("project-card").filter({ hasText: "Repaint the porch" });
  await expect(card).toBeVisible();
  await card.click();
  sheet = maya.getByRole("dialog");
  await sheet.getByLabel("Add a task to this project").fill("Buy primer");
  await sheet.getByRole("button", { name: "Add", exact: true }).click();
  await expect(sheet.getByTestId("task-row").filter({ hasText: "Buy primer" })).toBeVisible();
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(card).toContainText("0 of 1");

  // Saved information: one shared, one private.
  await maya.goto("/our-home?tab=info");
  for (const [title, priv] of [["Garage door opener", false], ["My passport", true]] as const) {
    await maya.getByRole("button", { name: "Save something" }).click();
    sheet = maya.getByRole("dialog");
    await sheet.getByLabel("Name", { exact: true }).fill(title);
    if (priv) await sheet.getByRole("switch", { name: "Just for me" }).click();
    await sheet.getByRole("button", { name: "Save" }).click();
    await expect(maya.getByText(priv ? "Saved, just for you." : "Saved for both of you.")).toBeVisible();
  }
  await maya.getByLabel("Search saved information").fill("passport");
  await expect(maya.getByTestId("info-row")).toHaveCount(1);

  // Theo, in another tab of the same demo household, sees the shared one only.
  const theo = await maya.context().newPage();
  await enterAs(theo, "Theo");
  await theo.goto("/our-home?tab=info");
  await expect(theo.getByTestId("info-row").filter({ hasText: "Garage door opener" })).toBeVisible();
  await expect(theo.getByTestId("info-row").filter({ hasText: "My passport" })).toHaveCount(0);
  await theo.goto("/our-home?tab=projects");
  await expect(theo.getByTestId("project-card").filter({ hasText: "Repaint the porch" })).toBeVisible();
});

test("bills: paying one moves it to next month, with undo", async ({ page }) => {
  await enterAs(page, "Maya");
  await page.goto("/our-home?tab=bills");
  await expect(page.getByTestId("bills-total")).toBeVisible();
  const row = page.getByTestId("reminder-row").filter({ hasText: "Water bill" });
  const before = (await row.textContent())!;
  await row.getByRole("checkbox", { name: "Mark paid: Water bill" }).click();
  await expect(page.getByText(/Marked paid\. Next on/)).toBeVisible();
  await expect.poll(() => row.textContent()).not.toBe(before);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => row.textContent()).toBe(before);
});

test("planning the week: give a job an owner and put a date night on a free evening", async ({ page }) => {
  await enterAs(page, "Maya");
  await page.goto("/our-time/plan");
  await expect(page.getByTestId("weekly-brief")).toBeVisible();
  const give = page.getByRole("button", { name: /^Give .+ to Maya$/ }).first();
  const label = (await give.getAttribute("aria-label"))!;
  const job = label.replace(/^Give /, "").replace(/ to Maya$/, "");
  await give.click();
  await expect(page.getByRole("button", { name: label })).toHaveCount(0);
  await page.goto("/our-home");
  await expect(page.getByTestId("task-row").filter({ hasText: job })).toBeVisible();

  await page.goto("/our-time/plan");
  const free = page.getByTestId("free-evenings").getByRole("button").first();
  await free.click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByLabel("What")).toHaveValue("Date night");
  await sheet.getByRole("button", { name: /Add it|Add anyway/ }).click();
  await expect(page.getByText(/On the calendar for/)).toBeVisible();
});

test("the Brain files upkeep into Our Home", async ({ page }) => {
  await enterAs(page, "Maya");
  await page.getByLabel("Anything on your mind?").fill("The dryer vent needs cleaning");
  await page.getByRole("button", { name: "Send" }).click();
  const confirm = page.getByTestId("confirm-capture");
  await expect(confirm).toBeVisible();
  await expect(page.getByRole("dialog")).toContainText("Upkeep");
  await confirm.click();
  await expect(confirm).toBeHidden();
  await page.goto("/our-home?tab=upkeep");
  await expect(page.getByTestId("upkeep-row").filter({ hasText: "Clean the dryer vent" })).toBeVisible();
});
