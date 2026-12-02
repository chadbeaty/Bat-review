import { expect, test, type Page } from "@playwright/test";

/*
  Two real accounts against a real Supabase project: Maya signs up and sets up the household, invites Theo with a
  link, Theo signs up from the link and joins, and then each sees the other's changes arrive live.
  Needs E2E_CLOUD=1 and a build pointed at Supabase (locally: npm run db:start).
*/
test.skip(process.env.E2E_CLOUD !== "1", "set E2E_CLOUD=1 with Supabase running");

const stamp = Date.now();
const password = "correct-horse-battery";

async function signUp(page: Page, name: string, email: string) {
  await page.getByLabel("Your first name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
}

test("sign up, set up, invite, join, and sync live", async ({ browser }) => {
  const a = await browser.newContext();
  const maya = await a.newPage();
  await maya.goto("/signin?mode=signup");
  await signUp(maya, "Maya", `maya.${stamp}@example.test`);
  await maya.waitForURL("**/onboarding");

  await maya.getByLabel("Household name").fill("The Test home");
  await maya.getByRole("button", { name: "Create household" }).click();
  await maya.getByRole("button", { name: "Create invitation" }).click();
  const link = (await maya.getByTestId("invite-link").innerText()).trim();
  expect(link).toMatch(/\/invite\/[0-9a-f]{48}$/);
  await maya.getByRole("button", { name: "Next" }).click();
  await maya.getByLabel("Child 1 name").fill("Iris");
  await maya.getByLabel("Child 1 birthday (optional)").fill("2020-04-09");
  await maya.getByRole("button", { name: "Save and continue" }).click();
  await maya.getByRole("button", { name: "Skip" }).click();
  await maya.getByRole("button", { name: "Continue" }).click();
  await maya.getByRole("button", { name: "Open our household" }).click();
  await maya.waitForURL("**/home");
  await expect(maya.getByTestId("briefing")).toBeVisible();

  // Theo, on another device.
  const b = await browser.newContext();
  const theo = await b.newPage();
  await theo.goto(new URL(link).pathname);
  await expect(theo.getByText("The Test home")).toBeVisible();
  await expect(theo.getByText(/Maya wants to share/)).toBeVisible();
  await theo.getByRole("link", { name: "Create my account" }).click();
  await signUp(theo, "Theo", `theo.${stamp}@example.test`);
  await theo.waitForURL("**/invite/**");
  await theo.getByRole("button", { name: /Join The Test home/ }).click();
  await theo.waitForURL("**/home");
  await expect(theo.getByTestId("briefing")).toBeVisible();

  // The link is single-use.
  const c = await browser.newContext();
  const stranger = await c.newPage();
  await stranger.goto(new URL(link).pathname);
  await expect(stranger.getByText(/already been used/)).toBeVisible();

  // Live sync, both ways.
  await maya.goto("/our-home?tab=shopping");
  await theo.goto("/our-home?tab=shopping");
  await maya.getByLabel("Add to the list").fill("coffee filters");
  await maya.getByRole("button", { name: "Add", exact: true }).click();
  await expect(theo.getByTestId("shopping-row").filter({ hasText: "Coffee filters" })).toBeVisible();

  await maya.goto("/our-home");
  await theo.goto("/our-home");
  await theo.getByLabel("Add a task").fill("Fix the squeaky hinge");
  await theo.getByLabel("Add a task").press("Enter");
  await expect(maya.getByTestId("task-row").filter({ hasText: "Fix the squeaky hinge" })).toBeVisible();

  // Iris's birthday from onboarding is on the shared calendar for both.
  await theo.goto("/us");
  await expect(theo.getByText("Iris's birthday")).toBeVisible();

  // Nothing crossed into the brain from the outsider's context.
  await a.close();
  await b.close();
  await c.close();
});
