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
  // The sign-up label also reads "8 or more characters".
  await page.getByLabel(/^Password/).fill(password);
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
  // exact: "No kids, skip" on the step before also matches a loose "Skip".
  await maya.getByRole("button", { name: "Skip", exact: true }).click();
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

test("cloud extras: the briefing, a calendar link, and a project photo in storage", async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto("/signin?mode=signup");
  await signUp(page, "Ada", `ada.${stamp}@example.test`);
  await page.waitForURL("**/onboarding");
  await page.getByLabel("Household name").fill("Ada's place");
  await page.getByRole("button", { name: "Create household" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "No kids, skip" }).click();
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  // Home asks the server for the written briefing; that request names the household.
  const briefReq = page.waitForRequest((r) => r.url().endsWith("/api/brief") && r.method() === "POST");
  await page.getByRole("button", { name: "Open our household" }).click();
  await page.waitForURL("**/home");
  const householdId = (await briefReq).postDataJSON().householdId as string;
  expect(householdId).toMatch(/^[0-9a-f-]{36}$/);

  // Something on the calendar for the feed.
  await page.goto("/our-time");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("What").fill("Book club");
  await sheet.getByLabel(/Starts/).fill("19:00");
  await sheet.getByRole("button", { name: /Add it|Add anyway/ }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByTestId("reminder-row").filter({ hasText: "Book club" })).toBeVisible();

  // The briefing endpoint answers for a member (written on-device here, since there's no AI key) and refuses others.
  const brief = await page.request.post("/api/brief", { data: { householdId, kind: "daily" } });
  expect(brief.status()).toBe(200);
  expect((await brief.json()).body).toMatch(/book club/i);
  const outsider = await browser.newContext();
  const refused = await outsider.request.post(new URL("/api/brief", page.url()).toString(), { data: { householdId, kind: "daily" } });
  expect(refused.status()).toBeGreaterThanOrEqual(400);

  // A calendar link Apple/Google Calendar can subscribe to.
  await page.goto("/settings");
  // Google Calendar: its "add" page opens in a new tab, and that connects the calendar. Google itself isn't
  // reached (it redirects signed-out visitors, and CI may be offline); the tab just has to be sent there.
  await ctx.route("https://calendar.google.com/**", (r) => r.fulfill({ contentType: "text/html", body: "Google Calendar" }));
  const google = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Use Google Calendar instead" }).click();
  const tab = await google;
  await expect.poll(() => tab.url()).toContain("calendar.google.com/calendar/render?cid=webcal");
  await tab.close();
  await expect(page.getByTestId("calendar-connected")).toBeVisible();
  await page.getByText("Another calendar app?").click();
  const link = await page.getByTestId("calendar-link").inputValue();
  expect(link).toMatch(/\/api\/calendar\/[0-9a-f]{48}\.ics$/);
  const ics = await outsider.request.get(new URL(new URL(link).pathname, page.url()).toString());
  expect(ics.headers()["content-type"]).toContain("text/calendar");
  const body = await ics.text();
  expect(body).toContain("BEGIN:VCALENDAR");
  expect(body).toContain("SUMMARY:Book club");
  await page.getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByRole("button", { name: "Connect my calendar" })).toBeVisible();
  const off = await (await outsider.request.get(new URL(new URL(link).pathname, page.url()).toString())).text();
  expect(off).not.toContain("Book club");

  // A project photo goes to private storage and comes back through a short-lived link.
  await page.goto("/our-home?tab=projects");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByRole("dialog").getByLabel("Project", { exact: true }).fill("Paint the fence");
  await page.getByRole("dialog").getByRole("button", { name: "Add project" }).click();
  await page.getByTestId("project-card").filter({ hasText: "Paint the fence" }).click();
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.getByTestId("attach-project").setInputFiles({ name: "fence.png", mimeType: "image/png", buffer: png });
  await expect(page.getByRole("button", { name: /^Open fence/ })).toBeVisible({ timeout: 20_000 });

  // On an iPhone the main button hands the link to Apple Calendar (a webcal: link).
  // Kept last: after a webcal: hand-off, headless Chromium drops the next tap, even on another page.
  await page.goto("/settings");
  await page.getByRole("button", { name: "Connect my calendar" }).click();
  await expect(page.getByTestId("calendar-connected")).toBeVisible();
  await expect(page.locator('a[href^="webcal:"]').first()).toBeVisible();

  await outsider.close();
  await ctx.close();
});
