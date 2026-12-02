# TwoFold architecture

## Shape

- **Next.js (App Router) on Vercel.** Public pages render on the server; the app (`src/app/(app)/`) is a client shell
  that loads the household once and keeps it in memory.
- **Supabase** for accounts (email + password), Postgres with Row Level Security on every table, and Realtime.
- **The Brain** runs on the server (`/api/brain/parse`) so the AI key never reaches the browser.
- **PWA**: manifest, icons, and a small service worker that keeps the app shell available offline. Data never goes
  through the service worker.

Fixed monthly cost at launch: $0 on free plans (Vercel Hobby, Supabase Free). AI is per use and capped per household.

## Data flow

One `Store` interface (`src/lib/data/store.ts`) with two backends:

- `CloudStore`: Supabase queries, one Realtime channel per household (`postgres_changes`, filtered by household).
- `LocalStore`: the demo. The whole household in `localStorage`; other tabs act as the partner's phone via
  `BroadcastChannel`. It mimics the database triggers (history, assignment notifications, private notes).

`HouseholdProvider` (`src/components/household.tsx`) applies every change on screen immediately, writes it to a
persistent **outbox**, and sends it in order. Network errors retry with backoff; a change the server refuses is rolled
back with a message. Partner changes arrive through Realtime and are merged idempotently (`merge.ts`). On reconnect
the household reloads and pending changes are re-applied on top.

## The Brain

1. `parseCapture` asks the provider for structured JSON (OpenAI Responses API, strict JSON schema validated again
   with Zod). No key, an error, or an exhausted monthly allowance falls back to the built-in sorter
   (`src/lib/ai/local.ts`). With no connection at all, the browser runs the same sorter.
2. App code, not the model, decides where each item goes (`destinationFor`) and whether it needs a yes (`riskFor`:
   money, the shared calendar, the partner's plate, or missing details).
3. The original words are stored in `brain_entries`; every proposal in `ai_actions` with its outcome. The review sheet
   lets you edit, drop or answer each item. Low-risk captures can file themselves (Settings) with Undo. Undo soft-
   deletes what was filed. Something already on the shopping list isn't added twice.
4. Usage: `consume_ai_request` checks the household's monthly allowance; `record_ai_usage` logs provider, model,
   tokens, estimated cost, latency and outcome (not readable by clients).

## Security

- RLS on every table through `is_household_member()`. Members are only created by `create_household` and
  `accept_invitation`; nobody can insert themselves into a household.
- Invitations: 24 random bytes, stored only as a SHA-256 hash, 7-day expiry, single use, one open at a time,
  optionally bound to an email. Invitation pages send no referrer.
- Column-level grants stop privilege escalation (members can rename themselves, not change roles).
- Private notes are visible only to their author and never logged in shared history.
- Strict security headers and CSP (`next.config.ts`); the browser only talks to this site and Supabase.
- The service role key is never used. Account deletion is the `delete_my_account()` function.

## Tests

- `tests/unit/parser.test.ts`: every example from the brief plus everyday captures.
- `tests/db/rls.test.ts`: real Postgres with the real migration; sign-up, invitations, sharing, cross-household
  attacks, privilege escalation, private notes, AI allowance, ownership, deletion.
- `tests/e2e/`: public pages (phone and desktop), the demo household on a phone (capture → review → filed, tasks,
  shopping, two tabs syncing), and two real accounts against a local Supabase (sign up, onboarding, invite, join,
  single-use link, live sync both ways).
- CI: `.github/workflows/twofold-ci.yml` runs all of it on every change under `twofold/`.

## Milestones

The brief's Section 23 lists four phases; they're Milestones 1–4. Milestone 5 is the brief's testing, deployment and
documentation sections done as a dedicated hardening pass.

1. **Foundation** (this milestone): landing page, accounts, household, partner invitations, shared dashboard, Brain
   with AI categorization, shared tasks, shopping lists, basic reminders, real-time sync, installable PWA.
2. Calendar, maintenance, projects, daily/weekly AI briefing, notifications beyond in-app.
3. Date Night Autopilot and the relationship features.
4. Billing (Stripe), admin, usage dashboards.
5. Full test pass, accessibility audit, deployment, documentation.

### Known limits after Milestone 1

- Reminders notify **in the app and through the browser while TwoFold is open**. Background push (app closed) and
  email reminders are Milestone 2.
- Opening the cloud app with no connection at all shows a "can't reach your household" message; changes made while
  briefly offline are kept and sent later. A fully offline cached household is Milestone 5.
- The daily brief is assembled from your data by rules (`src/lib/briefing.ts`), not written by AI yet (Milestone 2).
- Household size is fixed at two adults plus the people you list (kids etc.).
