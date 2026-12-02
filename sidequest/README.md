# Sidequest

**I'M BORED. FIX IT.** One tap, three great things to do with your kids right now: matched to their ages, your time,
your budget, today's weather and real places nearby. Every quest a family finishes becomes a patch on their Quest
Jacket, and every finish, save, skip and rating makes the next deal better.

Launch market: families with kids 2–10. Built to extend to couples, friends, solo, road trips and vacations.

- Design concept and system: [`docs/DESIGN.md`](docs/DESIGN.md)
- Beta milestone and metrics (20–50 families): [`docs/BETA.md`](docs/BETA.md)
- Running costs and the cheap-first decisions: [`docs/COSTS.md`](docs/COSTS.md)

## How it works

| Piece | Where | Notes |
| --- | --- | --- |
| Quest library | `src/lib/quests/library.ts` | ~55 hand-written family quests. Safety lines on anything with water, heat, streets, small parts. Place quests name only a *kind* of place. |
| Recommendation engine | `src/lib/engine/engine.ts` | Runs on the phone in milliseconds (BORED → cards under 1 s). Hard filters (ages, time, budget, weather, time of day, dislikes, real places in range, anti-repetition) → scoring (quality + stated interests + learned taste + fit + novelty) → three cards that differ from each other, each with a plain "why this". |
| Learning | `src/lib/history.ts` | Learns tag and category affinity from completed / saved / shared / started (+) and skipped / dismissed (−) quests and 4-question ratings, with a 30-day half-life. Shown to the family on the Jacket ("What I've learned about you"). |
| Anti-repetition | engine | No repeat of a quest finished in the last 14 days (5 if they said "do it again"), dismissed in 30, skipped in 2; recently dealt quests and over-dealt categories pushed down; "Deal again" never repeats the hand. |
| Weather Brain | `src/lib/weather/` | Open-Meteo, cached 30 min. Rain/storm/heat/cold change what's dealt and say why. |
| Real places | `src/lib/places/` | OpenStreetMap data via Geoapify (free key, recommended) or the public Overpass servers (no key, but they often refuse or time out from Vercel); Google Places optional. Named places only, only the fields the map has (hours shown only if listed, labeled "check before you go"). No data → the quest is labeled an idea. Nothing is ever invented. |
| AI quests | `src/lib/ai/`, `POST /api/quests/generate` | Optional. Provider abstraction, structured JSON output, strict schema check, safety rules, monthly allowance, cache, token + cost logging, library fallback on any failure. Sends ages, budget, time and likes; never names or location. |
| Mission Mode | `src/app/mission/[key]` | Full-screen step-by-step, gear check, safety note, clock, resumable. Finish → patch → rating. |
| Scavenger Hunt Builder | `src/lib/quests/hunt.ts`, `/hunt` | Instant, on-device. Read-aloud clues under 6, riddles 8+. Printable. Custom AI theme is a Plus feature. |
| Weekend Mode | `src/lib/engine/weekend.ts`, `/weekend` | Two-day plan per forecast; morning outing, afternoon quest, wind-down; no repeats. |
| Share | `/q/[slug]` + share card image | Public page for non-users with a "try it" call to action. Library quests have permanent links; AI quests are stored as a name-free copy. |
| Storage & sync | `src/lib/store/`, `src/lib/sync.ts` | Device-first (works with no account). With Supabase: silent anonymous sign-in on first open, write-through sync, email link to keep the family across phones. |
| Analytics | `src/lib/analytics.ts` → `analytics_events` | Our own table, no paid service. Onboarding, BORED presses, deals, starts, completions, saves, shares, ratings, upgrade views, checkouts. |
| Admin | `/admin` | Admins-only (decided in the database). Users, actives, repeat usage, onboarding completion, funnel, weekly retention cohorts, Plus revenue, AI cost and error rate, low-rated quests, report queue with "hide for everyone". |
| Plus (freemium) | `/upgrade`, `/api/billing/*` | $4.99/month or yearly. Stripe Checkout + billing portal + signed webhook, switched on only when keys are set. During the beta everything is unlocked (`NEXT_PUBLIC_BETA_ALL_ACCESS=1`). |

Stack: Next.js 16 (App Router) + TypeScript, Tailwind CSS 4 with a small in-house component set (no UI kit needed),
Zod everywhere data crosses a boundary, Supabase (Auth, Postgres, RLS), Anthropic Claude for optional AI, Vercel.

## Database

Migration: `supabase/migrations/20261202000000_sidequest_schema.sql`. Tables: `profiles`, `admins`, `households`,
`household_members`, `preferences`, `quests`, `quest_steps`, `quest_events` (history: served, viewed, started,
completed, skipped, dismissed, saved, shared), `saved_quests`, `completed_quests`, `quest_ratings`, `shared_quests`,
`hidden_quests`, `quest_reports`, `ai_generation_logs`, `subscriptions`, `usage_limits`, `analytics_events`,
`feedback`, `referrals`. Row Level Security on every table: a family reads and writes only its own rows; users can't
change their plan or usage; AI logs are write-through-function only. Functions: `consume_ai_generation`,
`log_ai_generation`, `claim_referral`, `delete_my_account`, `admin_metrics`, `admin_reports`, `admin_resolve_report`.
`tests/db/rls.test.ts` proves the rules against a real Postgres.

## Run it

```sh
cd sidequest
npm install
npm run dev            # http://localhost:3000 — works with no .env at all
```

Copy `.env.example` to `.env.local` and fill in only what you want to switch on.

## Tests

```sh
npm run lint && npm run typecheck
npm test               # engine, learning, anti-repetition, places parsing, AI safety, Stripe signatures,
                       # and (if Postgres is reachable at TEST_DATABASE_URL) the database + RLS tests
npm run build && npm run test:e2e   # iPhone-sized browser: onboarding → BORED → mission → rating → jacket, etc.
```

GitHub runs all of it on every change to `sidequest/` (`.github/workflows/sidequest-ci.yml`).

## Deploy (Vercel)

1. Vercel → Add New → Project → import this repo → **Root Directory: `sidequest`** → Deploy. It works immediately
   with the library, weather and map places; no keys needed.
2. Database (optional but needed for the beta metrics): create a Supabase project, run the migration (SQL editor, or
   `supabase db push`), turn on **Authentication → Sign In / Providers → Allow anonymous sign-ins**, set the Site URL
   to your Vercel URL and add `<your url>/auth/callback` to Redirect URLs. Add `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel and redeploy. Make yourself admin:
   `insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';`
3. AI (optional): add `ANTHROPIC_API_KEY` (and `AI_MODEL` if you want the cheaper model).
4. Payments (optional, later): create the Plus product with a monthly and a yearly price in Stripe, add the four
   `STRIPE_*` variables plus `SUPABASE_SERVICE_ROLE_KEY`, and point a Stripe webhook at `/api/billing/webhook`
   (events: `checkout.session.completed`, `customer.subscription.created|updated|deleted`).

## Credentials, by phase

| Needed for | Credential | Cost |
| --- | --- | --- |
| Beta with metrics | Supabase URL + anon key | Free plan (or Pro $25/mo) |
| Real places, reliably | Geoapify API key (`GEOAPIFY_API_KEY`) | Free plan, 3,000 lookups/day |
| AI quests | Anthropic API key | Per use only |
| Better place hours (optional) | Google Places API key | Per use only |
| Charging money | Stripe keys + Supabase service role key | Per transaction only |
