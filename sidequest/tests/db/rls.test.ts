import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TestDb, canConnect } from "./harness";

const reachable = await canConnect();
const d = reachable ? describe : describe.skip;

d("Sidequest schema and Row Level Security", () => {
  const db = new TestDb();
  let a: { id: string };
  let b: { id: string };
  let admin: { id: string };
  let householdA: string;

  beforeAll(async () => {
    await db.setup();
    a = await db.createUser();
    b = await db.createUser();
    admin = await db.createUser();
    await db.owner("insert into public.admins (user_id) values ($1)", [admin.id]);
    const [h] = await db.as<{ id: string }>(a, "insert into households (client_id, name) values ('hh-a', 'The As') returning id");
    householdA = h.id;
    await db.as(a, "insert into household_members (household_id, client_id, kind, display_name, age, interests) values ($1, 'k1', 'child', 'Maya', 4, '{art}')", [householdA]);
    await db.as(a, "insert into preferences (household_id, budget, radius_miles, location_lat, location_lon) values ($1, 'free', 5, 41.88, -87.63)", [householdA]);
    await db.as(a, "insert into quest_events (id, quest_key, type, category, tags, title, occurred_at) values ($1, 'lib:box-city', 'completed', 'creative', '{building}', 'Cardboard Box City', now())", [randomUUID()]);
    await db.as(a, "insert into quest_ratings (quest_key, fun, difficulty, cost_accuracy, again) values ('lib:box-city', 5, 3, 'right', true)");
    await db.as(a, "insert into saved_quests (quest_key, snapshot) values ('lib:bubble-lab', '{}'::jsonb)");
    await db.as(a, "insert into analytics_events (name, props) values ('onboarding_completed', '{}'::jsonb)");
  });

  afterAll(async () => {
    await db.teardown();
  });

  it("signup creates a profile with a referral code and a free subscription", async () => {
    const [p] = await db.as<{ referral_code: string }>(a, "select referral_code from profiles where id = $1", [a.id]);
    expect(p.referral_code).toMatch(/^[0-9a-f]{8}$/);
    const [s] = await db.as<{ plan: string }>(a, "select plan from subscriptions where user_id = $1", [a.id]);
    expect(s.plan).toBe("free");
  });

  it("a family's household, kids, preferences and history are invisible to everyone else", async () => {
    for (const table of ["households", "household_members", "preferences", "quest_events", "quest_ratings", "saved_quests"]) {
      expect(await db.as(b, `select * from ${table}`)).toHaveLength(0);
      expect(await db.as("anon", `select * from ${table}`)).toHaveLength(0);
      expect((await db.as(a, `select * from ${table}`)).length).toBeGreaterThan(0);
    }
  });

  it("nobody can write into another family's household", async () => {
    await expect(
      db.as(b, "insert into household_members (household_id, client_id, kind, display_name) values ($1, 'x', 'adult', 'Intruder')", [householdA]),
    ).rejects.toThrow();
    await expect(db.as(b, "insert into quest_events (id, user_id, quest_key, type, category, title, occurred_at) values ($1, $2, 'k', 'served', 'indoor', 't', now())", [randomUUID(), a.id])).rejects.toThrow();
    const updated = await db.as(b, "update households set name = 'hacked' where id = $1 returning id", [householdA]);
    expect(updated).toHaveLength(0);
  });

  it("users can't grant themselves premium or reset their AI usage", async () => {
    await expect(db.as(a, "update subscriptions set plan = 'premium' where user_id = $1", [a.id])).rejects.toThrow();
    await expect(db.as(a, "insert into usage_limits (user_id, period) values ($1, '2099-01')", [a.id])).rejects.toThrow();
  });

  it("the AI allowance counts up and stops at the free limit", async () => {
    let last: { allowed: boolean; used: number; quota: number } | undefined;
    for (let i = 0; i < 16; i++) [last] = await db.as(b, "select * from consume_ai_generation(1, false)");
    expect(last).toMatchObject({ allowed: false, used: 15, quota: 15 });
    const [beta] = await db.as<{ allowed: boolean; quota: number }>(b, "select * from consume_ai_generation(1, true)");
    expect(beta).toMatchObject({ allowed: true, quota: 100 });
    await expect(db.as("anon", "select * from consume_ai_generation(1, false)")).rejects.toThrow();
  });

  it("AI cost logs are write-through-function only and never readable by users", async () => {
    await db.as(a, "select log_ai_generation('anthropic', 'm', 'family', 100, 200, 0.001, 900, false, 'ok')");
    expect(await db.as(a, "select * from ai_generation_logs")).toHaveLength(0);
    const [{ n }] = await db.owner<{ n: string }>("select count(*) n from ai_generation_logs where user_id = $1", [a.id]);
    expect(Number(n)).toBe(1);
  });

  it("shared quest pages are public; the hidden list is public; reports are private", async () => {
    await db.as(a, "insert into shared_quests (slug, quest_key, content) values ('abc-123-xyz', 'lib:box-city', '{\"title\":\"Box City\"}')");
    expect(await db.as("anon", "select slug from shared_quests where slug = 'abc-123-xyz'")).toHaveLength(1);
    await expect(db.as(b, "insert into shared_quests (slug, quest_key, content, created_by) values ('stolen-slug', 'k', '{}', $1)", [a.id])).rejects.toThrow();
    await db.as(a, "insert into quest_reports (quest_key, reason) values ('lib:box-city', 'not-fun')");
    expect(await db.as(b, "select * from quest_reports")).toHaveLength(0);
    expect(await db.as("anon", "select * from hidden_quests")).toHaveLength(0);
  });

  it("admin metrics and report review are admins-only and aggregate", async () => {
    await expect(db.as(a, "select admin_metrics(30)")).rejects.toThrow(/admins only/);
    const [{ admin_metrics: m }] = await db.as<{ admin_metrics: Record<string, unknown> }>(admin, "select admin_metrics(30)");
    expect(m.total_users).toBe(3);
    expect(m.quest_completions).toBe(1);
    expect(m.onboarding_completed).toBe(1);
    expect(Array.isArray(m.weekly_retention)).toBe(true);
    const reports = await db.as<{ id: string }>(admin, "select * from admin_reports()");
    expect(reports).toHaveLength(1);
    await db.as(admin, "select admin_resolve_report($1, true)", [reports[0].id]);
    expect(await db.as("anon", "select quest_key from hidden_quests")).toEqual([{ quest_key: "lib:box-city" }]);
  });

  it("referrals: a real code links once, your own code doesn't", async () => {
    const [{ referral_code: code }] = await db.as<{ referral_code: string }>(a, "select referral_code from profiles where id = $1", [a.id]);
    const [{ claim_referral: own }] = await db.as<{ claim_referral: boolean }>(a, "select claim_referral($1)", [code]);
    expect(own).toBe(false);
    const [{ claim_referral: ok }] = await db.as<{ claim_referral: boolean }>(b, "select claim_referral($1)", [code]);
    expect(ok).toBe(true);
  });

  it("deleting an account removes all of that family's data", async () => {
    await db.as(a, "select delete_my_account()");
    for (const table of ["households", "household_members", "preferences", "quest_events", "quest_ratings", "saved_quests", "analytics_events"]) {
      const [{ n }] = await db.owner<{ n: string }>(`select count(*) n from ${table}`);
      expect(Number(n)).toBe(0);
    }
  });
});
