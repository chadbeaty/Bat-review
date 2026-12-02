import { expect, test } from "@playwright/test";

test("public share page works for people without the app", async ({ page }) => {
  await page.goto("/q/floor-is-lava");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("The Floor Is Lava: Expedition");
  await expect(page.getByRole("link", { name: /bored\. Fix it/i })).toBeVisible();
});

test("unknown pages and quests fail gently", async ({ page }) => {
  await page.goto("/q/not-a-real-quest");
  await expect(page.getByText("Wrong turn.")).toBeVisible();
  await page.goto("/quest/lib%3Anope");
  await expect(page.getByText("That quest wandered off.")).toBeVisible();
});

test("admin is closed without a database or an admin account", async ({ page }) => {
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Admin" })).toBeVisible();
  await expect(page.getByText(/Connect Supabase|Admins only/)).toBeVisible();
});

test("APIs validate input and degrade gracefully", async ({ request }) => {
  expect((await request.get("/api/weather?lat=abc&lon=1")).status()).toBe(400);
  expect((await request.get("/api/places?lat=1&lon=1&radius=5&kinds=")).status()).toBe(400);
  const ai = await request.post("/api/quests/generate", { data: { minutes: 60, budget: "free", setting: "indoor", energy: "any", kidAges: [4], adults: 1, likes: [], dislikes: [] } });
  expect(ai.ok()).toBe(true);
  const body = await ai.json();
  expect(body.quests.length).toBeGreaterThan(0); // library fallback when no AI key is set
  expect((await request.post("/api/quests/generate", { data: { minutes: "lots" } })).status()).toBe(400);
  expect((await request.post("/api/billing/webhook", { data: "{}" })).status()).toBe(503);
});
