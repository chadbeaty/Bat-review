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
   `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Do **not** use the service role key anywhere.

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
