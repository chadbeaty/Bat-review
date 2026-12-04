# Setting up TwoFold

TwoFold runs in three levels. Each one works on its own.

1. **Nothing set** → demo household only, saved in the browser. Free.
2. **Supabase set** → real accounts, partner invitations, shared household, live sync. Free plan is enough to start.
3. **OpenAI set** → the Brain uses AI. Roughly a tenth of a cent per capture with `gpt-5-mini`; each household gets
   `AI_FREE_MONTHLY_CAPTURES` (default 60) a month, then falls back to the built-in sorter. Resend (email invites) is
   optional; without it, invitations are a link to share.

All settings are listed in [`.env.example`](../.env.example). Never paste keys into chat, GitHub issues or code.

## 1. Supabase

1. supabase.com → **New project**. Region near your users. Save the database password somewhere safe.
2. Apply the database: from this folder, `npx supabase link --project-ref <your-ref>` then `npx supabase db push`.
   (This creates every table, rule and function in `supabase/migrations/`.)
3. **Authentication → URL Configuration**: Site URL = your site (e.g. `https://twofold.example.com`); add
   `https://twofold.example.com/auth/callback` under Redirect URLs.
4. **Authentication → Providers → Email**: leave on. For real users, set up custom SMTP (Resend works) so
   confirmation emails don't hit Supabase's low default limit.
5. **Project Settings → API**: copy the Project URL and the **anon / publishable** key into Vercel as
   `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. The service role key is only for the notification
   job in step 5; never put it in a `NEXT_PUBLIC_` variable.

## 2. Vercel

1. vercel.com → **Add New → Project** → import this repository. **Root Directory: `twofold`**.
2. **Settings → Environment Variables**: add the values from `.env.example` you have. Set `NEXT_PUBLIC_SITE_URL` to
   the live address.
3. Deploy. Pushes to the production branch redeploy automatically.

## 3. OpenAI (optional)

platform.openai.com → **API keys** → create a key → add as `OPENAI_API_KEY` in Vercel. Set a monthly budget limit
in OpenAI's billing settings as a backstop.

## 4. Resend (optional)

resend.com → add and verify your domain → create an API key → `RESEND_API_KEY` and `EMAIL_FROM`
(e.g. `TwoFold <hello@yourdomain.com>`).

## 5. Notifications with the app closed (optional)

Without this, reminders show in the app and as browser notifications while TwoFold is open. With it, phones get them
even when the app is closed, and anyone who switches on "Email me as well" gets an email.

1. **Push keys.** On any computer with Node: `npx web-push generate-vapid-keys`. In Vercel add
   `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (the public one), `VAPID_PRIVATE_KEY` (the private one) and `VAPID_SUBJECT`
   (`mailto:` plus an address you read).
2. **Job password.** Make a long random string (a password manager can generate one) and add it as `CRON_SECRET`.
3. **Service key.** Supabase → **Project Settings → API** → copy the `service_role` key → add it in Vercel as
   `SUPABASE_SERVICE_ROLE_KEY`. Only the notification job uses it.
4. Redeploy so the new settings take effect.
5. **Scheduler.** Vercel's free plan only runs jobs once a day, so use a free outside scheduler such as
   cron-job.org: new job → URL `https://<your site>/api/cron/notify` → every 10 minutes → method GET → add a header
   `Authorization` with the value `Bearer <your CRON_SECRET>`. (Supabase's `pg_cron` + `pg_net` can do the same.)
6. Each person turns on notifications in **Settings → Notifications** on each phone. On iPhone, add TwoFold to the
   Home Screen first (Share → Add to Home Screen) and open it from there.

## 6. Calendar apps

Nothing to set up. Each person can make a subscription link in **Settings → Calendar apps** and add it to Apple
Calendar, Google Calendar or Outlook. Turning the link off stops it working immediately.

## Local development

```bash
npm install
cp .env.example .env.local     # leave Supabase blank for demo mode
npm run dev
```

Real accounts locally: install Docker, run `npm run db:start`, and put the printed API URL and anon key in
`.env.local`. Email confirmation is off locally.

Database security tests run against any empty Postgres you can create databases in:
`TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres npm test`.

Browser tests: `npm run build && npm run test:e2e`. The two-account test also needs the local Supabase running and
`E2E_CLOUD=1`, with the Supabase variables set for both the build and the test run. If your machine already has a
Chromium, set `CHROMIUM_PATH` to it.
