# Slow-pitch marketplace and Barrel Talk

This repository holds five projects:

- **`swingiq/`**: Gapper (formerly SwingIQ Live), swing analytics built for adult slow-pitch softball, from a phone on a tripod (Next.js, MediaPipe on device, Supabase). Start with `swingiq/README.md` and `swingiq/docs/ARCHITECTURE.md`.
- **`agedtakes/`**: AGED TAKES, an evidence-backed public accountability archive of what influential people said, what they did, and how their claims held up (Next.js, Supabase, Claude API, Resend). Self-contained; start with `agedtakes/README.md`.
- **`sidequest/`**: Sidequest, a mobile-first family activity app: press "I'M BORED. FIX IT.", get three personalized quests (Next.js, on-device recommendation engine, Supabase, optional Claude). Start with `sidequest/README.md`.
- **`twofold/`**: TwoFold, a shared household brain for couples: say what's going on and it becomes tasks, lists, reminders and plans you both see live (Next.js, Supabase with RLS and Realtime, optional OpenAI, PWA). Start with `twofold/README.md`.
- **`web/`**: the nationwide used slow-pitch equipment marketplace (Next.js, Supabase, and Stripe Connect and Shippo to come). Start with `web/README.md`.
- **The root folder**: Barrel Talk, the static bat research site described below. Its researched catalog (`data/bats.json`) seeds the marketplace's product database.

---

# Barrel Talk

A simple site for buying a slowpitch softball bat. It lists every current USSSA, USA (ASA), NSA, ISA and senior (SSUSA) bat and gathers what players say about them on Reddit, forums, YouTube and Facebook groups.

## What's in it

- **Bats**: 121 bats from 13 brands (Easton, DeMarini, Miken, Worth, Louisville Slugger, Monsta, Suncoast, Victus, Axe, Marucci, Combat, Anarchy, Anderson). Bats from the newest model year are marked New. You can filter by stamp, brand, end-load or balanced, one-piece or two-piece, material, barrel length, year and price.
- **Reviews from around the web**: tested reviews (Bat Digest), review sites, retailer write-ups, customer ratings (JustBats, Dick's) and review videos, linked to the exact bat or to its line. Filter to bats that have reviews, or sort by most reviewed.
- **Bat pages**: specs, a plain-English "who it fits", published reviews, what players say (tone, topics, quotes with links to the original posts), links to compare prices, other versions and similar bats.
- **Bat Finder**: five questions (league, hitter type, feel, budget, priority) that return a ranked short list, with the reason each bat fits.
- **Compare**: up to four bats side by side, with the differences highlighted.
- **Saved**: a shortlist that stays on your device.
- **Buying guide**: stamps, load, one-piece vs two-piece, materials, weight, break-in and care.
- **Player reviews**: anyone can post a star rating and a review. These are saved on the device until you connect Supabase (below).

No build step and no dependencies. It's plain HTML, CSS and JavaScript modules.

## Run it locally

```sh
npm start          # http://localhost:8080
npm test           # catalog checks, matcher, scoring, finder
```

Use a local server like the one above. Opening `index.html` directly won't load the data files.

## Published reviews

`data/reviews.json` lists reviews published elsewhere. Each entry links to the original and is attached to specific bats (`bats`) or to a whole line (`families`). Summaries only describe what the source says.

The weekly run adds new entries automatically:

- **YouTube review videos** for every bat line (needs `YOUTUBE_API_KEY`). A video is matched to an exact bat when its title is specific enough ("2026 Miken KP23 2-Piece Maxload USA/ASA Review"). Otherwise it goes to the whole line.
- **Review sites** listed under `reviewFeeds` in `scripts/sources.json` (Bat Digest by default). Only articles that look like slowpitch reviews are kept.

Entries you add by hand are never changed by the collector.

## How player talk is collected

`scripts/aggregate.mjs` collects posts, matches each one to a bat line ("Freak", "Ronin", "Bedlam"…), scores its tone and topics, and writes `data/community.json`, which the site reads. It also keeps `data/mentions.json` so data builds up week over week.

| Source | How | Setup |
| --- | --- | --- |
| Reddit | r/Softball, r/slowpitch, r/SlowPitchSoftball: new posts, a search for every bat line, and comments on those threads | Add `REDDIT_CLIENT_ID` and `REDDIT_CLIENT_SECRET` (see below) |
| Forums | RSS feeds listed in `scripts/sources.json` (SoftballFans by default) | None. Add more feeds to the file |
| YouTube | Comments on review and hitting videos for each bat line | Add `YOUTUBE_API_KEY` (free from Google Cloud, YouTube Data API v3) |
| Facebook groups | Paste posts into `data/imports/` (Facebook has no API for groups) | See `data/imports/README.md` |

Run it yourself with `npm run aggregate`. To run only some sources, use `node scripts/aggregate.mjs --only=imports,rss`. The GitHub Action in `.github/workflows/aggregate.yml` runs it every Monday and commits the new data.

### Reddit keys

1. Sign in to Reddit and go to https://www.reddit.com/prefs/apps, then create a **script** app.
2. Copy the client ID (under the app name) and the secret.
3. In GitHub, go to **Settings → Secrets and variables → Actions** and add `REDDIT_CLIENT_ID` and `REDDIT_CLIENT_SECRET`.

Reddit now reviews new API access requests. If yours is pending, the aggregator falls back to Reddit's public JSON, which is slow and often blocked from cloud servers.

### How scoring works

- Names that are also everyday words ("mercy", "torch", "freak") only count when the post is clearly about bats. "Mercy rule" and "freak athlete" are excluded.
- Tone comes from a word list tuned for softball talk (`scripts/lib/sentiment.mjs`). "Hot", "mashing" and "pop" count as positive. "Dead", "cracked" and "sting" count as negative. "Broken in" is not counted as broken.
- The 0–100 community score only shows after 5 posts and is pulled toward 50 until there's more data.
- Quotes link to the original post. Usernames are not stored.

Until the first run, each bat line shows a few **starter notes**. They're labeled on the site as AI-written summaries, not player quotes, and posts replace them as they come in.

## Put it online (GitHub Pages)

1. Merge this branch into `main`.
2. In GitHub, go to **Settings → Pages** and set **Source** to **GitHub Actions**.
3. The `Publish site` workflow deploys on every push to `main` and after every review collection run.

Any static host works too (Netlify, Vercel, Cloudflare Pages). Serve the repo root.

## Shared player reviews (optional)

Without a database, reviews stay on the reviewer's device. To share them with everyone:

1. Create a free project at https://supabase.com.
2. Open the SQL editor and run `supabase/reviews.sql`. It creates the table and lets the public key read and add reviews, but not edit or delete them.
3. Put the project URL and the **anon** public key in `assets/js/config.js`.

## Updating the bat catalog

Bats live in `data/bats.json`. Bat lines and the names used to match posts live in `data/families.json`. Each bat needs a `family` that exists in `families.json`, and `npm test` checks this. Specs come from manufacturer and retailer listings, and each bat links to the listing used. Prices marked `priceApprox` are typical retail prices.
