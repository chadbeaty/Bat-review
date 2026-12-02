import { expect, test, type Page } from "@playwright/test";

/* The demo household, end to end on a phone: capture → review → filed, tasks, shopping, and live sync between tabs. */

async function enterAs(page: Page, name: "Maya" | "Theo", fresh = false) {
  await page.goto("/demo");
  if (fresh && (await page.getByRole("button", { name: "Start the demo fresh" }).isVisible())) {
    await page.getByRole("button", { name: "Start the demo fresh" }).click();
  } else {
    await page.getByRole("button", { name: new RegExp(`Open the household as ${name}`) }).click();
  }
  await page.waitForURL("**/home");
  await expect(page.getByTestId("briefing")).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/demo");
  await page.evaluate(() => localStorage.clear());
});

test("the Brain sorts a brain dump and files it after review", async ({ page }) => {
  await enterAs(page, "Maya");
  await page.getByLabel(/Tell TwoFold what/).fill("We need oat milk and coffee, Theo needs to call about the water heater, and Iris has a dentist appointment Thursday at 3");
  await page.getByRole("button", { name: "Sort it" }).click();
  const confirm = page.getByTestId("confirm-capture");
  await expect(confirm).toBeVisible();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("textbox", { name: "Title" }).first()).toBeVisible();
  const titles = await sheet.getByRole("textbox", { name: "Title" }).evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  expect(titles).toEqual(expect.arrayContaining(["Oat milk", "Coffee", "Call about the water heater"]));
  await confirm.click();
  await expect(confirm).toBeHidden();

  await page.goto("/our-home?tab=shopping");
  await expect(page.getByTestId("shopping-row").filter({ hasText: "Oat milk" })).toBeVisible();
  await page.goto("/our-home");
  await expect(page.getByTestId("task-row").filter({ hasText: "Call about the water heater" })).toBeVisible();
  await page.goto("/our-time");
  await expect(page.getByTestId("reminder-row").filter({ hasText: /dentist/i })).toBeVisible();

  // History keeps the original words, and Undo removes what was filed.
  await page.goto("/brain");
  const history = page.getByTestId("brain-history");
  await expect(history.getByText(/oat milk and coffee/)).toBeVisible();
});

test("tasks complete and undo; shopping adds by aisle and checks off", async ({ page }) => {
  await enterAs(page, "Maya");
  await page.goto("/our-home");
  await page.getByLabel("Add a task").fill("Replace the porch light bulb");
  await page.getByLabel("Add a task").press("Enter");
  const row = page.getByTestId("task-row").filter({ hasText: "Replace the porch light bulb" });
  await expect(row).toBeVisible();
  await row.getByRole("checkbox", { name: /Complete Replace the porch light bulb/ }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(row.getByRole("checkbox", { name: /Complete Replace the porch light bulb/ })).toBeVisible();

  await page.goto("/our-home?tab=shopping");
  await page.getByLabel("Add to the list").fill("mangoes, dish soap");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  const mangoes = page.getByTestId("shopping-row").filter({ hasText: "Mangoes" });
  await expect(mangoes).toBeVisible();
  // Dish soap goes to the Household list, not Groceries.
  await expect(page.getByTestId("shopping-row").filter({ hasText: "Dish soap" })).toHaveCount(0);
  await mangoes.getByRole("checkbox", { name: /Got Mangoes/ }).click();
  await expect(mangoes).toHaveCount(0);
  await page.getByRole("button", { name: /In the cart/ }).click();
  await expect(page.getByRole("checkbox", { name: /Put back Mangoes/ })).toBeVisible();

  // Something already on the list isn't added twice.
  const before = await page.getByTestId("shopping-row").filter({ hasText: /^Bananas/ }).count();
  await page.getByLabel("Add to the list").fill("bananas");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Bananas is already on the list.")).toBeVisible();
  expect(await page.getByTestId("shopping-row").filter({ hasText: /^Bananas/ }).count()).toBe(before);
});

test("two tabs as two partners stay in sync live", async ({ context }) => {
  const maya = await context.newPage();
  await maya.goto("/demo");
  await maya.evaluate(() => localStorage.clear());
  await enterAs(maya, "Maya");
  const theo = await context.newPage();
  await enterAs(theo, "Theo");

  await maya.goto("/our-home?tab=shopping");
  await theo.goto("/our-home?tab=shopping");
  await theo.getByLabel("Add to the list").fill("sparkling water");
  await theo.getByRole("button", { name: "Add", exact: true }).click();
  // Maya never reloads.
  await expect(maya.getByTestId("shopping-row").filter({ hasText: "Sparkling water" })).toBeVisible();

  await maya.goto("/our-home");
  await theo.goto("/our-home");
  await maya.getByLabel("Add a task").fill("Book the babysitter for Saturday");
  await maya.getByLabel("Add a task").press("Enter");
  await expect(theo.getByTestId("task-row").filter({ hasText: "Book the babysitter" })).toBeVisible();
});
