import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TestDb, canConnect } from "./harness";

/* Milestone 2 tables: upkeep, projects, important information, files and storage, briefings, push, calendar feed. */

const reachable = await canConnect();
const d = reachable ? describe : describe.skip;
type Id = { id: string };

d("Household intelligence: tables, privacy and storage", () => {
  const db = new TestDb();
  let maya: Id, theo: Id, other: Id;
  let home: string, otherHome: string;
  const one = async <T,>(p: Promise<T[]>) => (await p)[0];

  beforeAll(async () => {
    await db.setup();
    maya = await db.createUser({ display_name: "Maya" });
    theo = await db.createUser();
    other = await db.createUser();
    home = (await one(db.as<{ create_household: string }>(maya, "select create_household('Home', 'Maya')"))).create_household;
    const token = (await one(db.as<{ token: string }>(maya, "select * from create_invitation($1)", [home]))).token;
    await db.as(theo, "select accept_invitation($1, 'Theo')", [token]);
    otherHome = (await one(db.as<{ create_household: string }>(other, "select create_household('Other', 'Pat')"))).create_household;
  });
  afterAll(async () => {
    await db.teardown();
  });

  it("upkeep items are shared, logged, assignable only to members, and invisible to other households", async () => {
    const m = await one(db.as<{ id: string }>(maya, "insert into maintenance (household_id, title, area, every_n, every_unit, next_due, assignee_id) values ($1, 'Change the furnace filter', 'hvac', 3, 'months', '2026-12-10', $2) returning id", [home, theo.id]));
    await db.as(theo, "insert into maintenance_log (household_id, maintenance_id, done_on, done_by) values ($1, $2, '2026-12-03', $3)", [home, m.id, theo.id]);
    expect(await db.as(maya, "select * from maintenance_log where maintenance_id = $1", [m.id])).toHaveLength(1);
    expect(await db.as(other, "select * from maintenance where id = $1", [m.id])).toHaveLength(0);
    await expect(db.as(maya, "update maintenance set assignee_id = $1 where id = $2", [other.id, m.id])).rejects.toThrow(/not a member/);
    // A log entry can't point at another household's item.
    await expect(db.as(other, "insert into maintenance_log (household_id, maintenance_id, done_on) values ($1, $2, '2026-12-03')", [otherHome, m.id])).rejects.toThrow();
    const verbs = await db.as<{ verb: string; summary: string }>(maya, "select verb, summary from activity_log where entity = 'maintenance'");
    expect(verbs).toEqual([{ verb: "added", summary: "Change the furnace filter" }]);
  });

  it("marking upkeep done reads as completed in history, and the Brain can file into the new rooms", async () => {
    const m = await one(db.as<{ id: string }>(theo, "insert into maintenance (household_id, title) values ($1, 'Test smoke alarms') returning id", [home]));
    await db.as(theo, "update maintenance set last_done = '2026-12-03', next_due = '2027-01-03' where id = $1", [m.id]);
    const v = await db.as<{ verb: string }>(maya, "select verb from activity_log where entity_id = $1 order by created_at", [m.id]);
    expect(v.map((r) => r.verb)).toEqual(["added", "completed"]);
    const e = await one(db.as<{ id: string }>(maya, "insert into brain_entries (household_id, input) values ($1, 'x') returning id", [home]));
    for (const dest of ["maintenance", "projects", "info_items"]) {
      await db.as(maya, "insert into ai_actions (household_id, entry_id, item_type, destination, proposal) values ($1, $2, 'note', $3, '{}')", [home, e.id, dest]);
    }
    await expect(db.as(maya, "insert into ai_actions (household_id, entry_id, item_type, destination, proposal) values ($1, $2, 'note', 'households', '{}')", [home, e.id])).rejects.toThrow();
  });

  it("projects link tasks from the same household only", async () => {
    const p = await one(db.as<{ id: string }>(maya, "insert into projects (household_id, title, budget) values ($1, 'Organize the garage', 400) returning id", [home]));
    await db.as(theo, "insert into tasks (household_id, title, project_id) values ($1, 'Buy shelving', $2)", [home, p.id]);
    expect(await db.as(maya, "select title from tasks where project_id = $1", [p.id])).toEqual([{ title: "Buy shelving" }]);
    await expect(db.as(other, "insert into tasks (household_id, title, project_id) values ($1, 'Sneaky', $2)", [otherHome, p.id])).rejects.toThrow();
    await expect(db.as(maya, "delete from projects where id = $1", [p.id])).rejects.toThrow();
  });

  it("private information and its files are visible only to their author, in the table and in storage", async () => {
    const shared = await one(db.as<{ id: string }>(maya, "insert into info_items (household_id, kind, title, details) values ($1, 'appliance', 'Furnace', '{\"Model\": \"G96\"}') returning id", [home]));
    const secret = await one(db.as<{ id: string }>(maya, "insert into info_items (household_id, kind, title, is_private) values ($1, 'other', 'Ring receipt', true) returning id", [home]));
    expect((await db.as<{ title: string }>(theo, "select title from info_items where household_id = $1", [home])).map((r) => r.title)).toEqual(["Furnace"]);

    // Files take their privacy from the item, whatever the client claims.
    const sharedPath = `${home}/a-manual.pdf`;
    const secretPath = `${home}/b-receipt.jpg`;
    await db.as(maya, "insert into storage.objects (bucket_id, name) values ('household-files', $1), ('household-files', $2)", [sharedPath, secretPath]);
    await db.as(maya, "insert into files (household_id, entity, entity_id, path, name, mime, size) values ($1, 'info', $2, $3, 'manual.pdf', 'application/pdf', 1000)", [home, shared.id, sharedPath]);
    await db.as(maya, "insert into files (household_id, entity, entity_id, path, name, mime, size, is_private) values ($1, 'info', $2, $3, 'receipt.jpg', 'image/jpeg', 1000, false)", [home, secret.id, secretPath]);
    expect(await db.as<{ is_private: boolean }>(maya, "select is_private from files where path = $1", [secretPath])).toEqual([{ is_private: true }]);

    expect((await db.as<{ name: string }>(theo, "select name from storage.objects where bucket_id = 'household-files'")).map((r) => r.name)).toEqual([sharedPath]);
    expect(await db.as(maya, "select name from storage.objects where bucket_id = 'household-files'")).toHaveLength(2);
    expect(await db.as(other, "select name from storage.objects where bucket_id = 'household-files'")).toHaveLength(0);

    // Nobody uploads into someone else's household folder, or outside a household folder.
    await expect(db.as(other, "insert into storage.objects (bucket_id, name) values ('household-files', $1)", [`${home}/x.jpg`])).rejects.toThrow();
    await expect(db.as(other, "insert into storage.objects (bucket_id, name) values ('household-files', 'loose.jpg')")).rejects.toThrow();
    // A file record must sit in its own household's folder and point at its own household's item.
    await expect(db.as(other, "insert into files (household_id, entity, entity_id, path, name, mime, size) values ($1, 'info', $2, $3, 'x', 'image/jpeg', 1)", [otherHome, shared.id, `${otherHome}/x.jpg`])).rejects.toThrow(/unknown item/);
    await expect(db.as(maya, "insert into files (household_id, entity, entity_id, path, name, mime, size) values ($1, 'info', $2, $3, 'x', 'image/jpeg', 1)", [home, shared.id, `${otherHome}/x.jpg`])).rejects.toThrow();
    // Only images and PDFs, at most 10 MB.
    await expect(db.as(maya, "insert into files (household_id, entity, entity_id, path, name, mime, size) values ($1, 'info', $2, $3, 'x.exe', 'application/x-msdownload', 1)", [home, shared.id, `${home}/x.exe`])).rejects.toThrow();

    // Making an item private hides its files too.
    await db.as(maya, "update info_items set is_private = true where id = $1", [shared.id]);
    expect(await db.as(theo, "select name from storage.objects where bucket_id = 'household-files'")).toHaveLength(0);
    // And the partner can't flip it back.
    await db.as(theo, "update info_items set is_private = false where id = $1", [shared.id]);
    expect(await db.as<{ is_private: boolean }>(maya, "select is_private from info_items where id = $1", [shared.id])).toEqual([{ is_private: true }]);
    // Private items leave no trace in shared history.
    const logged = await db.as<{ summary: string }>(theo, "select summary from activity_log where entity = 'info_items'");
    expect(logged.map((r) => r.summary)).toEqual(["Furnace"]);
  });

  it("briefings are one per household per day and kind, readable by both partners only", async () => {
    await db.as(maya, "insert into briefings (household_id, kind, for_date, body, facts_hash) values ($1, 'daily', '2026-12-03', 'A quiet day.', 'h1')", [home]);
    await expect(db.as(theo, "insert into briefings (household_id, kind, for_date, body, facts_hash) values ($1, 'daily', '2026-12-03', 'Again', 'h2')", [home])).rejects.toThrow();
    expect(await db.as(theo, "select body from briefings where household_id = $1", [home])).toEqual([{ body: "A quiet day." }]);
    expect(await db.as(other, "select body from briefings where household_id = $1", [home])).toHaveLength(0);
  });

  it("push subscriptions belong to one person; delivery records are server-only", async () => {
    await db.as(maya, "insert into push_subscriptions (endpoint, p256dh, auth) values ('https://push.example/abc', 'k', 'a')");
    expect(await db.as(theo, "select * from push_subscriptions")).toHaveLength(0);
    await expect(db.as(theo, "insert into push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, 'https://push.example/x', 'k', 'a')", [maya.id])).rejects.toThrow();
    await expect(db.as(maya, "insert into push_subscriptions (endpoint, p256dh, auth) values ('http://insecure.example', 'k', 'a')")).rejects.toThrow();
    await expect(db.as(maya, "select * from notification_deliveries")).rejects.toThrow();
    await expect(db.as(maya, "insert into notification_deliveries (user_id, key, channel) values ($1, 'x', 'push')", [maya.id])).rejects.toThrow();
  });

  it("calendar feed: token shown once, hashed, read-only, revocable, and dies when its owner leaves", async () => {
    await db.as(maya, "insert into reminders (household_id, title, kind, remind_on, remind_time, end_time, location) values ($1, 'Dentist', 'appointment', '2026-12-10', '15:00', '16:00', 'Main St')", [home]);
    const raw = (await one(db.as<{ create_calendar_feed: string }>(theo, "select create_calendar_feed($1)", [home]))).create_calendar_feed;
    expect(raw).toMatch(/^[0-9a-f]{48}$/);
    expect((await db.owner<{ token_hash: string }>("select token_hash from calendar_feeds"))[0].token_hash).not.toBe(raw);
    const rows = await db.as<{ title: string; location: string; household_name: string }>("anon", "select * from calendar_feed($1)", [raw]);
    expect(rows.map((r) => r.title)).toEqual(expect.arrayContaining(["Dentist", "Change the furnace filter"]));
    expect(await db.as("anon", "select * from calendar_feed($1)", ["0".repeat(48)])).toHaveLength(0);
    // A new link replaces the old one.
    const fresh = (await one(db.as<{ create_calendar_feed: string }>(theo, "select create_calendar_feed($1)", [home]))).create_calendar_feed;
    expect(await db.as("anon", "select * from calendar_feed($1)", [raw])).toHaveLength(0);
    expect((await db.as("anon", "select * from calendar_feed($1)", [fresh])).length).toBeGreaterThan(0);
    await expect(db.as(other, "select create_calendar_feed($1)", [home])).rejects.toThrow(/not a member/);
    await db.as(theo, "select leave_household($1)", [home]);
    expect(await db.as("anon", "select * from calendar_feed($1)", [fresh])).toHaveLength(0);
  });
});
