# Beta milestone: 20–50 families

**Who:** parents of kids 2–10, on their own phones, recruited by personal invite (school groups, neighbors, friends).
**How long:** 4 weeks minimum, so week-4 retention means something.
**Plus features:** all unlocked (`NEXT_PUBLIC_BETA_ALL_ACCESS=1`). Turn off when pricing is tested.

## Before inviting anyone
- [ ] Supabase connected and anonymous sign-ins on (otherwise no metrics are collected).
- [ ] You're in `public.admins` and can open `/admin`.
- [ ] Opened on an iPhone and an Android phone; "Add to Home Screen" works.
- [ ] Optional: Anthropic key added for "Dream up new ones" and custom hunts.

Invite link: the app URL. A referral link is `<url>/?ref=<code>` (codes are in `profiles.referral_code`); no rewards yet.

## What we measure (all on /admin)
| Metric | Where it comes from | Target to call the beta a win |
| --- | --- | --- |
| Onboarding completion | `onboarding_completed` ÷ `onboarding_started` | ≥ 80% |
| First-session BORED press | `bored_pressed` | ≥ 70% of new families |
| Quest starts | `quest_events` type `started` ÷ deals | ≥ 30% of deals |
| Quest completions | `completed` ÷ `started` | ≥ 50% |
| Repeat usage | families active on 2+ days in the period | ≥ 50% |
| Weekly retention | cohort table: W1, W2, W4 | W1 ≥ 35%, W4 ≥ 20% |
| Quest quality | average fun rating; low-rated list | avg ≥ 4.0; prune anything < 2.75 |
| Willingness to pay (later) | `upgrade_viewed` → `checkout_started` | measured when Plus switches on |

Also read every message in the `feedback` table weekly, and every report in the `/admin` queue.

## What to change based on results
- Low starts → better first cards: tune `quality` values in the library, add quests in the categories families finish.
- Low completions → quests too long or too much prep: shorten steps, cut supplies.
- Low W1 → add a reminder channel (email digest or push) before adding features.
- Families asking for venues → turn on Google Places for better hours coverage.
