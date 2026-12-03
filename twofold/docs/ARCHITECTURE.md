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
- The service role key is used by one server job only: the notification job (`/api/cron/notify`), which needs to
  see due reminders across households. It runs only with the `CRON_SECRET` header, never reaches the browser, and
  writes nothing but notification rows and its own delivery log. Everything a person does goes through RLS.
  Account deletion is the `delete_my_account()` function.
- Files (project photos, receipts, manuals) live in the private `household-files` bucket. Paths start with the
  household id; storage policies check membership, and a private item's files are hidden from the partner too.
  Images are shrunk on the phone before upload. Links to files expire after 10 minutes.
- The calendar link (`/api/calendar/<token>`) is read-only, made by a member, stored only as a hash, and can be
  turned off in Settings. Anyone with the link can read the shared calendar (not private items), which is why it's
  shown once and revocable.

## Tests

- `tests/unit/parser.test.ts`: every example from the brief plus everyday captures.
- `tests/db/rls.test.ts`: real Postgres with the real migration; sign-up, invitations, sharing, cross-household
  attacks, privilege escalation, private notes, AI allowance, ownership, deletion.
- `tests/e2e/`: public pages (phone and desktop), the demo household on a phone (capture → review → filed, tasks,
  shopping, two tabs syncing), and two real accounts against a local Supabase (sign up, onboarding, invite, join,
  single-use link, live sync both ways).
- `tests/unit/calendar.test.ts`, `tests/unit/outside.test.ts`: repeats, clashes, alerts, daylight-saving, quiet
  hours, upkeep, the calendar file format, who gets which notification, and the briefing fact sheet.
- `tests/e2e/household.spec.ts`: calendar views and clash warning, upkeep, projects, private information across
  two partners, paying a bill, Plan the week, the Brain filing upkeep.
- CI: `.github/workflows/twofold-ci.yml` runs all of it on every change under `twofold/`.

## Household intelligence (Milestone 2)

- **One calendar** (`src/lib/calendar.ts`): reminders, dated tasks and upkeep expand into dated items for any range,
  including repeats ("every other Monday", "the first Monday of the month", "until June"). Overlaps between timed
  events are found in code and shown as you add something, on the calendar, in the briefing and in Plan the week.
- **Upkeep** (`maintenance`, `maintenance_log`): each job has an interval; marking it done sets the next date from the
  day it was actually done and keeps a history with cost.
- **Projects, saved information, bills**: projects own their tasks and files; information items keep key/value
  details, an optional expiry and a "just for me" switch; bills are reminders with an amount that roll forward when
  marked paid. TwoFold never pays or connects to a bank.
- **Briefings** (`src/lib/briefFacts.ts`, `/api/brief`): code builds a small fact sheet from the household's own data;
  the AI only rewrites those facts into a few sentences, so it can't invent plans. The on-device version shows
  instantly; the AI one replaces it when it arrives, is cached until the facts change, is rate-limited and counts
  against the monthly AI allowance. With "use household context" off, nobody is named.
- **Notifications with the app closed** (`src/lib/notify.ts`, `/api/cron/notify`): a scheduler calls the job every
  10 minutes; it works out what's due in that window, sends each message once (a delivery log keyed by person, item
  and alert), by web push and optionally email, and respects each person's switches and quiet hours.
- **Calendar apps**: an `.ics` link Apple Calendar, Google Calendar and Outlook can subscribe to.

## Milestones

The brief's Section 23 lists four phases; they're Milestones 1–4. Milestone 5 is the brief's testing, deployment and
documentation sections done as a dedicated hardening pass.

1. **Foundation** (done): landing page, accounts, household, partner invitations, shared dashboard, Brain
   with AI categorization, shared tasks, shopping lists, basic reminders, real-time sync, installable PWA.
2. **Household intelligence** (done): shared calendar with day/week/month views and clash warnings, upkeep,
   projects, saved information, bills, daily and weekly AI briefings, Plan the week, notifications with the app
   closed (push and email), calendar subscription link, file attachments.
3. Date Night Autopilot and the relationship features.
4. Billing (Stripe), admin, usage dashboards.
5. Full test pass, accessibility audit, deployment, documentation.

### Known limits after Milestone 2

- Calendar apps get a **read-only** subscription link. Events added in Google or Apple Calendar don't come back into
  TwoFold (two-way sync needs Google and Apple sign-in approval; not in scope yet). Calendar apps refresh it on their
  own schedule, typically every few hours.
- Notifications with the app closed need four things set up by the owner: VAPID keys, `CRON_SECRET`, the service role
  key and an outside scheduler (see SETUP.md). Without them, reminders still show in the app and as browser
  notifications while TwoFold is open.
- During quiet hours a push is skipped, not held until morning. The in-app notification is still there.
- On iPhone, web push works only after "Add to Home Screen" (iOS 16.4+). That's Apple's rule.
- Opening the cloud app with no connection at all shows a "can't reach your household" message; changes made while
  briefly offline are kept and sent later. A fully offline cached household is Milestone 5.
- Household size is fixed at two adults plus the people you list (kids etc.).
