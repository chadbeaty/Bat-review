import { expect, test } from "@playwright/test";

// The beta success criteria, end to end: a new parent opens the app, sets up their crew, gets three quests in
// under five seconds, starts one, finishes it, rates it, and sees it on their jacket. No instructions needed.
test("new family: onboarding → BORED → start → complete → rate → jacket", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/welcome/);
  await page.getByRole("button", { name: "Set up my crew" }).click();
  await page.getByLabel(/What should I call you/).fill("Sam");
  await page.getByRole("button", { name: "Add a kid" }).click();
  await page.getByLabel("Kid 1 name").fill("Maya");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Art & drawing" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Skip" }).click(); // no hard nos
  await page.getByRole("button", { name: "Skip" }).click(); // budget defaults
  await page.getByRole("button", { name: "Skip for now" }).click(); // no location
  await page.getByRole("button", { name: "Take me to the button" }).click();
  await expect(page).toHaveURL(/localhost:\d+\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Sam");

  const started = Date.now();
  await page.getByRole("button", { name: /BORED/ }).click();
  await expect(page.getByTestId("quest-card")).toHaveCount(3);
  expect(Date.now() - started).toBeLessThan(5000);
  const titles = await page.locator("[data-testid=quest-card] h3").allTextContents();
  expect(new Set(titles).size).toBe(3);

  // Deal again gives three different ones.
  await page.getByRole("button", { name: "Deal again" }).click();
  await expect(page.getByTestId("quest-card")).toHaveCount(3);
  const again = await page.locator("[data-testid=quest-card] h3").allTextContents();
  expect(again.filter((t) => titles.includes(t))).toHaveLength(0);

  // Save the second one, start the first.
  await page.getByTestId("quest-card").nth(1).getByRole("button", { name: "Save for later" }).click();
  await page.getByTestId("quest-card").first().getByRole("button", { name: /Start quest/ }).click();
  await expect(page).toHaveURL(/\/mission/);
  await page.getByRole("button", { name: /Let.s go/ }).click();
  for (let i = 0; i < 20; i++) {
    const done = page.getByRole("button", { name: /We did it/ });
    if (await done.count()) {
      await done.click();
      break;
    }
    await page.getByRole("button", { name: /Done, next/ }).click();
  }
  await expect(page.getByRole("heading", { name: "Quest complete." })).toBeVisible();
  await page.getByRole("button", { name: /Rate it/ }).click();
  await page.getByRole("button", { name: "5 of 5" }).click();
  await page.getByRole("button", { name: "Just right" }).click();
  await page.getByRole("button", { name: "About right" }).click();
  await page.getByRole("button", { name: "Yes, again" }).click();
  await page.getByRole("button", { name: /Save rating/ }).click();
  await expect(page).toHaveURL(/\/jacket/);
  await expect(page.getByRole("img", { name: /^Patch:/ })).toHaveCount(1);
  await expect(page.getByText("What I’ve learned about you")).toBeVisible();

  await page.getByRole("link", { name: "Saved" }).click();
  await expect(page.getByTestId("quest-card")).toHaveCount(1);

  // Data survives a reload (stored on the device).
  await page.reload();
  await expect(page.getByTestId("quest-card")).toHaveCount(1);
});

test("surprise me, swap a card, hunt builder and weekend plan", async ({ page }) => {
  await page.goto("/welcome");
  await page.getByRole("button", { name: "Set up my crew" }).click();
  await page.getByRole("button", { name: "Add a kid" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Skip", exact: true }).click();
  await page.getByRole("button", { name: "Take me to the button" }).click();
  await expect(page).toHaveURL(/localhost:\d+\/$/);

  await page.getByRole("button", { name: "Surprise me" }).click();
  await expect(page.getByTestId("quest-card")).toHaveCount(1);

  await page.getByRole("button", { name: /BORED/ }).click();
  await expect(page.getByTestId("quest-card")).toHaveCount(3);
  const first = await page.locator("[data-testid=quest-card] h3").first().textContent();
  await page.getByTestId("quest-card").first().getByRole("button", { name: "Not this one" }).click();
  await page.getByRole("button", { name: /Not for us/ }).click();
  await expect(page.getByTestId("quest-card")).toHaveCount(3);
  await expect(page.locator("[data-testid=quest-card] h3", { hasText: first! })).toHaveCount(0);

  await page.goto("/hunt");
  await page.getByRole("button", { name: "Backyard" }).click();
  await page.getByRole("button", { name: "Build my hunt" }).click();
  await expect(page.getByRole("checkbox")).toHaveCount(10);

  await page.goto("/weekend");
  await expect(page.getByRole("heading", { name: "Your weekend" })).toBeVisible();
  await expect(page.getByText("Morning adventure").first()).toBeVisible();
});
