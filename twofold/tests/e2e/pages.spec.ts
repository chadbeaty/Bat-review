import { expect, test } from "@playwright/test";

test("landing page shows real sorter output and both ways in", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Less mental load.");
  const hero = page.locator("figure ul");
  await expect(hero.getByText("Milk", { exact: true })).toBeVisible();
  await expect(hero.getByText(/Iris has a dentist appointment/)).toBeVisible();
  await expect(hero.getByText(/water heater/i)).toBeVisible();
  await expect(page.getByRole("link", { name: "Start your household" }).first()).toHaveAttribute("href", "/signin?mode=signup");
  await expect(page.getByRole("link", { name: /demo/i }).first()).toBeVisible();
  // No horizontal scroll at any width this project runs.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("privacy, sign-in, manifest and icons respond", async ({ page, request }) => {
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { name: /kept between you/ })).toBeVisible();
  await page.goto("/signin");
  // With database keys it's the sign-in form; without them (CI's demo build) it says accounts aren't on yet.
  await expect(page.getByRole("heading", { name: /Welcome back|Accounts aren.t switched on yet/ })).toBeVisible();
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ name: "TwoFold", start_url: "/home", display: "standalone" });
  expect((await request.get("/icon")).headers()["content-type"]).toContain("image/png");
  expect((await request.get("/sw.js")).ok()).toBe(true);
});

test("security headers are set, and invitation pages send no referrer", async ({ request }) => {
  const res = await request.get("/");
  expect(res.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(res.headers()["x-content-type-options"]).toBe("nosniff");
  const inv = await request.get("/invite/not-a-real-token");
  expect(inv.headers()["referrer-policy"]).toBe("no-referrer");
});

test("unknown pages get the misplaced page", async ({ page }) => {
  const res = await page.goto("/nowhere-at-all");
  expect(res?.status()).toBe(404);
  await expect(page.getByText(/misplaced/)).toBeVisible();
});
