# TwoFold

**Less mental load. More life together.** A shared brain for two people running one home. Say what's going on the way
you'd tell each other; TwoFold sorts it into tasks, shopping lists, reminders and plans you both see, live.

- Five places: **Home** (daily brief), **The Brain** (capture), **Our Home** (tasks, shopping), **Our Time** (one
  shared calendar line), **Us** (date ideas, goals, someday, private surprise notes), plus **Settings**.
- Works with no setup at all as a **demo household** saved on the device (`/demo`). Open a second tab as the other
  partner to see live sync.
- With Supabase connected: real accounts, a household of two, partner invitations, real-time sync, Row Level Security
  on every table.
- With an OpenAI key: the Brain uses AI. Without one (or over the monthly allowance, or offline) it uses the built-in
  sorter, which handles every example in the brief.

## Where things are

| | |
|---|---|
| `src/app/` | Pages. `(app)/` is the signed-in app; `/`, `/signin`, `/onboarding`, `/invite/[token]`, `/demo`, `/privacy` are public. |
| `src/app/api/brain/parse` | Turns a capture into structured items (AI or built-in sorter). Quota-checked, logged. |
| `src/app/api/invite` | Creates a partner invitation (token hashed in the database) and optionally emails it. |
| `src/lib/ai/` | The Brain: schema, AI provider, built-in sorter (`local.ts`), routing and risk rules (`route.ts`). |
| `src/lib/data/` | One `Store` interface, two backends: `cloud.ts` (Supabase) and `local.ts` (demo). Outbox, merge, ops. |
| `src/components/` | The shell, the Brain capture and review sheet, item rows and sheets, UI kit, custom icons. |
| `supabase/migrations/` | The whole database: tables, triggers, functions, RLS policies, realtime. |
| `tests/unit`, `tests/db`, `tests/e2e` | Brain parser, database security (RLS), and browser tests (phone-first). |

More: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/SETUP.md](docs/SETUP.md).

## Commands

```bash
npm install
npm run dev            # http://localhost:3000 (demo mode unless .env.local has Supabase keys)
npm run lint && npm run typecheck
npm test               # Brain parser + database RLS tests (RLS tests need TEST_DATABASE_URL, see docs/SETUP.md)
npm run build && npm run test:e2e   # browser tests against the production build
npm run db:start       # local Supabase in Docker, migrations applied
```

## Status

Milestone 1 (foundation) of five. See the "Milestones" section of [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
