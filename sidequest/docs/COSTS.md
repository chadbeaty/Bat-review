# Running costs (target: under $50/month fixed during validation)

| Service | Plan | Fixed cost | Why this one |
| --- | --- | --- | --- |
| Vercel hosting | Existing team | $0 extra | Already used for the other apps here. |
| Supabase (auth, Postgres, analytics) | Free, or Pro if needed | $0 (or $25) | The org's free plan allows 2 active projects and both are in use (Aged Takes, Gapper). Options: pause one, or move the org to Pro ($25/mo). |
| Weather | Open-Meteo free API | $0 | No key. Their free tier is non-commercial; budget their paid plan (~€29/mo) once Plus is charging, or swap providers behind `src/lib/weather/`. |
| Places | Geoapify free plan (OpenStreetMap data), Overpass fallback | $0 | 3,000 lookups/day free; each family uses about one per day (cached per ~1 km). The keyless public Overpass servers refused or timed out from Vercel in testing. Google Places is wired in as an option. |
| Geocoding | Open-Meteo search + Nominatim reverse | $0 | Low volume, cached a week. |
| Analytics | Our own table | $0 | No PostHog/Amplitude needed for 50 families. |
| Payments | Stripe | $0 fixed | Per-transaction fees only. |
| **Total fixed** | | **$0–25** | |

## Variable: AI
The BORED button never calls AI: the on-device library engine answers in under a second for free. AI runs only when a
family taps "Dream up new ones" or makes a custom-theme hunt, and is capped per account per month (15 free, 100 Plus).

Per call (about 1.5k tokens in, 2.5k out):

| Model (`AI_MODEL`) | Approx. cost per call | 15 calls | 100 calls |
| --- | --- | --- | --- |
| `claude-opus-5-5` (default) | ~$0.056 | ~$0.84 | ~$5.60 |
| `claude-haiku-5-5` | ~$0.0014 | ~$0.02 | ~$0.14 |

Recommendation: compare the two on ~20 real requests during the beta. If Haiku's quests read as well, switch with one
environment variable; it makes AI essentially free at this scale. Every call's tokens and cost are logged in
`ai_generation_logs` and summed on `/admin`.
