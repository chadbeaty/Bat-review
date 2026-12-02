import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TestDb, canConnect } from "./harness";

const reachable = await canConnect();
const d = reachable ? describe : describe.skip;

type Id = { id: string };

d("TwoFold schema, households and Row Level Security", () => {
  const db = new TestDb();
  let maya: Id, theo: Id, stranger: Id, other: Id;
  let home: string, otherHome: string, groceries: string, token: string;

  const one = async <T,>(p: Promise<T[]>) => (await p)[0];

  beforeAll(async () => {
    await db.setup();
    maya = await db.createUser({ display_name: "Maya" });
    theo = await db.createUser();
    stranger = await db.createUser();
    other = await db.createUser();
    home = (await one(db.as<{ create_household: string }>(maya, "select create_household('The Okafor-Reyes home', 'Maya')"))).create_household;
    otherHome = (await one(db.as<{ create_household: string }>(other, "select create_household('Other home', 'Pat')"))).create_household;
    groceries = (await one(db.as<{ id: string }>(maya, "select id from shopping_lists where household_id = $1 and kind = 'groceries'", [home]))).id;
  });

  afterAll(async () => {
    await db.teardown();
  });

  it("signup creates a profile; creating a household makes you its owner with four starter lists", async () => {
    const p = await one(db.as<{ display_name: string }>(maya, "select display_name from profiles where id = $1", [maya.id]));
    expect(p.display_name).toBe("Maya");
    const m = await db.as<{ role: string }>(maya, "select role from household_members where household_id = $1", [home]);
    expect(m).toEqual([{ role: "owner" }]);
    expect(await db.as(maya, "select * from shopping_lists where household_id = $1", [home])).toHaveLength(4);
    await expect(db.as(maya, "select create_household('Second', 'Maya')")).rejects.toThrow(/already belong/);
  });

  it("nobody can join a household by inserting a membership or guessing its id", async () => {
    await expect(db.as(stranger, "insert into household_members (household_id, user_id, display_name) values ($1, $2, 'Me')", [home, stranger.id])).rejects.toThrow();
    await expect(db.as(stranger, "insert into households (name, owner_id) values ('x', $1)", [stranger.id])).rejects.toThrow();
    expect(await db.as(stranger, "select * from households where id = $1", [home])).toHaveLength(0);
    await expect(db.as(stranger, "select create_invitation($1)", [home])).rejects.toThrow(/not a member/);
  });

  it("invitations: random token shown once, only its hash stored, preview shows only names", async () => {
    const inv = await one(db.as<{ token: string; expires_at: Date }>(maya, "select * from create_invitation($1)", [home]));
    token = inv.token;
    expect(token).toMatch(/^[0-9a-f]{48}$/);
    const stored = await db.owner<{ token_hash: string }>("select token_hash from household_invitations where household_id = $1 and revoked_at is null", [home]);
    expect(stored).toHaveLength(1);
    expect(stored[0].token_hash).not.toContain(token);
    expect(new Date(inv.expires_at).getTime() - Date.now()).toBeGreaterThan(6.9 * 86400_000);
    const preview = await one(db.as<{ household_name: string; invited_by_name: string; status: string }>("anon", "select * from invitation_preview($1)", [token]));
    expect(preview).toMatchObject({ household_name: "The Okafor-Reyes home", invited_by_name: "Maya", status: "open" });
    const bogus = await one(db.as<{ status: string }>("anon", "select * from invitation_preview($1)", ["0".repeat(48)]));
    expect(bogus.status).toBe("invalid");
    await expect(db.as("anon", "select accept_invitation($1, 'Anon')", [token])).rejects.toThrow();
  });

  it("a newer invitation replaces the old one; the partner accepts once and gets the second ink", async () => {
    const old = token;
    token = (await one(db.as<{ token: string }>(maya, "select * from create_invitation($1)", [home]))).token;
    await expect(db.as(theo, "select accept_invitation($1, 'Theo')", [old])).rejects.toThrow(/no longer valid/);
    const joined = await one(db.as<{ accept_invitation: string }>(theo, "select accept_invitation($1, 'Theo')", [token]));
    expect(joined.accept_invitation).toBe(home);
    const members = await db.as<{ display_name: string; ink: string; role: string }>(theo, "select display_name, ink, role from household_members where household_id = $1 order by joined_at", [home]);
    expect(members).toEqual([
      { display_name: "Maya", ink: "fern", role: "owner" },
      { display_name: "Theo", ink: "walnut", role: "partner" },
    ]);
    await expect(db.as(stranger, "select accept_invitation($1, 'Late')", [token])).rejects.toThrow(/no longer valid/);
    const note = await db.as<{ title: string }>(maya, "select title from notifications where user_id = $1", [maya.id]);
    expect(note[0].title).toBe("Theo joined your household");
  });

  it("the household is full at two partners; email-bound invitations only work for that email", async () => {
    await expect(db.as(maya, "select create_invitation($1)", [home])).rejects.toThrow(/full/);
    const t = (await one(db.as<{ token: string }>(other, "select * from create_invitation($1, 'someone@example.test')", [otherHome]))).token;
    await expect(db.as(stranger, "select accept_invitation($1, 'Wrong')", [t])).rejects.toThrow(/different email/);
  });

  it("partners share tasks, shopping, reminders and history; outsiders see none of it", async () => {
    const task = randomUUID();
    await db.as(maya, "insert into tasks (id, household_id, title, category, assignee_id) values ($1, $2, 'Call the dentist', 'kids', $3)", [task, home, theo.id]);
    await db.as(theo, "insert into shopping_items (household_id, list_id, name, aisle) values ($1, $2, 'Diapers', 'baby')", [home, groceries]);
    await db.as(theo, "insert into reminders (household_id, title, remind_on) values ($1, 'Car registration', current_date + 10)", [home]);
    await db.as(theo, "update tasks set status = 'done' where id = $1", [task]);
    for (const table of ["tasks", "shopping_items", "reminders", "activity_log", "household_members", "shopping_lists", "households"]) {
      expect((await db.as(maya, `select * from ${table}`)).length).toBeGreaterThan(0);
      expect((await db.as(theo, `select * from ${table}`)).length).toBeGreaterThan(0);
      expect(await db.as(stranger, `select * from ${table}`)).toHaveLength(0);
      expect(await db.as(other, `select * from ${table} where household_id = $1`, [home]).catch(() => [])).toHaveLength(0);
      await expect(db.as("anon", `select * from ${table}`)).rejects.toThrow();
    }
    const log = await db.as<{ verb: string; summary: string; actor_id: string }>(maya, "select verb, summary, actor_id from activity_log where household_id = $1 order by id", [home]);
    expect(log.map((l) => l.verb)).toEqual(["joined", "added", "added", "added", "completed"]);
    expect(log.at(-1)).toMatchObject({ summary: "Call the dentist", actor_id: theo.id });
    const assigned = await db.as<{ title: string }>(theo, "select title from notifications where kind = 'assigned'");
    expect(assigned).toEqual([{ title: "Maya handed you: Call the dentist" }]);
  });

  it("outsiders can't write into a household, move rows, or plant items in its lists", async () => {
    await expect(db.as(stranger, "insert into tasks (household_id, title) values ($1, 'x')", [home])).rejects.toThrow();
    await expect(db.as(other, "insert into shopping_items (household_id, list_id, name) values ($1, $2, 'x')", [otherHome, groceries])).rejects.toThrow();
    expect(await db.as(stranger, "update tasks set title = 'hacked' where household_id = $1 returning id", [home])).toHaveLength(0);
    // A member can't forge authorship or hand a row to another household.
    await expect(db.as(theo, "insert into tasks (household_id, title, created_by) values ($1, 'forged', $2)", [home, maya.id])).rejects.toThrow();
    await db.as(theo, "update tasks set household_id = $1, created_by = $2 where household_id = $3", [otherHome, other.id, home]).catch(() => undefined);
    const still = await db.owner<{ n: string }>("select count(*) n from tasks where household_id = $1", [home]);
    expect(Number(still[0].n)).toBe(1);
    await expect(db.as(maya, "insert into tasks (household_id, title, assignee_id) values ($1, 'x', $2)", [home, stranger.id])).rejects.toThrow(/not a member/);
  });

  it("members can't promote themselves, change the owner, or raise the household size", async () => {
    await expect(db.as(theo, "update household_members set role = 'owner' where user_id = $1", [theo.id])).rejects.toThrow();
    await expect(db.as(theo, "update households set owner_id = $1 where id = $2", [theo.id, home])).rejects.toThrow();
    await expect(db.as(theo, "update households set max_members = 12 where id = $1", [home])).rejects.toThrow();
    await db.as(theo, "update household_members set display_name = 'Theodore' where user_id = $1", [theo.id]);
    await expect(db.as(theo, "select remove_member($1, $2)", [home, maya.id])).rejects.toThrow(/only the owner/);
  });

  it("private notes are invisible to the partner and leave no shared history", async () => {
    await db.as(maya, "insert into notes (household_id, kind, title, is_private) values ($1, 'note', 'Anniversary surprise: cabin', true)", [home]);
    await db.as(maya, "insert into notes (household_id, kind, title) values ($1, 'date_idea', 'Try the new ramen place')", [home]);
    expect(await db.as(theo, "select title from notes")).toEqual([{ title: "Try the new ramen place" }]);
    expect(await db.as(maya, "select title from notes")).toHaveLength(2);
    expect(await db.as(theo, "select * from activity_log where summary like '%cabin%'")).toHaveLength(0);
    expect(await db.as(theo, "update notes set title = 'peek' where is_private returning id")).toHaveLength(0);
  });

  it("AI allowance is counted per household and logs are never readable by clients", async () => {
    let last: { allowed: boolean; used: number } | undefined;
    for (let i = 0; i < 4; i++) last = await one(db.as(maya, "select * from consume_ai_request($1, 3)", [home]));
    expect(last).toMatchObject({ allowed: false, used: 3 });
    await db.as(maya, "select record_ai_usage($1, 'capture', 'openai', 'm', 120, 80, 0.0004, 900, 'ok')", [home]);
    expect(await db.as(maya, "select * from ai_request_log")).toHaveLength(0);
    await expect(db.as(maya, "update usage_tracking set ai_requests = 0")).rejects.toThrow();
    await expect(db.as(stranger, "select * from consume_ai_request($1, 100)", [home])).rejects.toThrow(/not a member/);
    const u = await db.as<{ ai_requests: number }>(theo, "select ai_requests from usage_tracking where household_id = $1", [home]);
    expect(u[0].ai_requests).toBe(3);
  });

  it("ownership can be transferred; the owner can remove a partner; deleting an account keeps shared records", async () => {
    await db.as(maya, "select transfer_ownership($1, $2)", [home, theo.id]);
    const h = await one(db.as<{ owner_id: string }>(theo, "select owner_id from households where id = $1", [home]));
    expect(h.owner_id).toBe(theo.id);
    await db.as(maya, "select delete_my_account()");
    const left = await db.owner<{ n: string }>("select count(*) n from household_members where household_id = $1", [home]);
    expect(Number(left[0].n)).toBe(1);
    expect(await db.owner("select * from notes where is_private")).toHaveLength(0);
    expect((await db.as(theo, "select * from tasks")).length).toBe(1);
    expect(await db.owner("select * from auth.users where id = $1", [maya.id])).toHaveLength(0);
  });

  it("the last member leaving deletes the household and everything in it", async () => {
    await db.as(theo, "select leave_household($1)", [home]);
    for (const table of ["households", "tasks", "shopping_items", "reminders", "notes", "activity_log"]) {
      const [{ n }] = await db.owner<{ n: string }>(`select count(*) n from ${table} where ${table === "households" ? "id" : "household_id"} = $1`, [home]);
      expect(Number(n)).toBe(0);
    }
  });
});
