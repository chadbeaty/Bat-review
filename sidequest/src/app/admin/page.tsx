import Link from "next/link";
import { serverSupabase } from "@/lib/supabase/server";
import { ReportActions } from "./ReportActions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin", robots: { index: false } };

type Metrics = Record<string, number | string | null> & {
  weekly_retention: { cohort: string; users: number; w1: number; w2: number; w4: number }[];
  top_quests: { quest_key: string; title: string; completions: number }[];
  low_rated: { quest_key: string; avg_fun: number; n: number }[];
};
type Report = { id: string; quest_key: string; reason: string; note: string | null; status: string; created_at: string; quest_title: string };

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

/*
  Protected admin area. Access is decided in the database: admin_metrics() and admin_reports() raise unless the
  signed-in user is in public.admins. Everything shown is aggregate; no names, locations or individual histories.
*/
export default async function Admin({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const days = Math.min(365, Math.max(1, Number((await searchParams).days) || 30));
  const sb = await serverSupabase();
  if (!sb) return <Shell>Connect Supabase to see the dashboard.</Shell>;
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user || auth.user.is_anonymous) return <Shell>Admins only. Sign in with your admin email first.</Shell>;
  const [{ data: m, error }, { data: reports }] = await Promise.all([sb.rpc("admin_metrics", { days }), sb.rpc("admin_reports")]);
  if (error || !m) return <Shell>Admins only.</Shell>;
  const x = m as Metrics;
  const n = (k: string) => Number(x[k] ?? 0);

  const rows: [string, string, string?][] = [
    ["Total accounts", String(n("total_users"))],
    ["Active, last 7 days", String(n("active_users_7d"))],
    [`Active, last ${days} days`, String(n("active_users_period"))],
    ["Came back on 2+ days", String(n("repeat_users_period")), pct(n("repeat_users_period"), n("active_users_period"))],
    ["Onboarding completion", `${n("onboarding_completed")} of ${n("onboarding_started")}`, pct(n("onboarding_completed"), n("onboarding_started"))],
    ["BORED presses", String(n("bored_presses"))],
    ["Quest deals", String(n("quest_generations"))],
    ["Quest starts", String(n("quest_starts")), `${pct(n("quest_starts"), n("quest_generations"))} of deals`],
    ["Quest completions", String(n("quest_completions")), `${pct(n("quest_completions"), n("quest_starts"))} of starts`],
    ["Saves / shares / ratings", `${n("saves")} / ${n("shares")} / ${n("ratings")}`, x.avg_fun ? `avg fun ${x.avg_fun}` : undefined],
    ["Plus subscribers", `${n("premium_active")} (${n("premium_monthly")} monthly, ${n("premium_yearly")} yearly)`, `≈ $${(n("premium_monthly") * 4.99 + (n("premium_yearly") * 39.99) / 12).toFixed(2)}/mo`],
    ["Checkouts started", String(n("checkout_started"))],
    ["AI requests", String(n("ai_requests")), `${n("ai_cache_hits")} cached`],
    ["AI errors / fallbacks", String(n("ai_errors")), pct(n("ai_errors"), n("ai_requests"))],
    ["AI cost", `$${n("ai_cost_usd").toFixed(4)}`],
    ["Open reports", String(n("open_reports"))],
  ];

  return (
    <main className="mx-auto max-w-[860px] px-5 py-8">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="font-display text-[38px]">Sidequest admin</h1>
        <nav className="flex gap-2 text-[14px] font-bold">
          {[7, 30, 90].map((d) => (
            <Link key={d} href={`/admin?days=${d}`} className={`chip rounded-full px-3 py-1.5 ${d === days ? "!bg-pine !text-cream" : ""}`}>
              {d} days
            </Link>
          ))}
        </nav>
      </div>

      <table className="mt-6 w-full border-collapse text-[15px]">
        <tbody>
          {rows.map(([label, value, note]) => (
            <tr key={label} className="border-b border-dashed border-pine/20">
              <th scope="row" className="py-2.5 pr-4 text-left font-semibold text-pine-2">
                {label}
              </th>
              <td className="py-2.5 text-right font-display text-[20px]">{value}</td>
              <td className="w-40 py-2.5 pl-4 text-right text-[13px] text-pine-3">{note ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className="font-display mt-10 text-[26px]">Weekly retention</h2>
      <p className="text-[13px] text-pine-3">Families by the week they first opened the app, and how many came back in week 1, 2 and 4. Beta goal: W1 ≥ 35%, W4 ≥ 20%.</p>
      <table className="mt-3 w-full text-[14px]">
        <thead>
          <tr className="text-left text-pine-3">
            <th className="py-1.5">Week of</th>
            <th>Families</th>
            <th>W1</th>
            <th>W2</th>
            <th>W4</th>
          </tr>
        </thead>
        <tbody>
          {x.weekly_retention.map((r) => (
            <tr key={r.cohort} className="border-t border-pine/10">
              <td className="py-1.5">{new Date(r.cohort).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</td>
              <td>{r.users}</td>
              <td>{pct(r.w1, r.users)}</td>
              <td>{pct(r.w2, r.users)}</td>
              <td>{pct(r.w4, r.users)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-10 grid gap-8 md:grid-cols-2">
        <section>
          <h2 className="font-display text-[24px]">Most completed</h2>
          <ol className="mt-2 space-y-1 text-[14px]">
            {x.top_quests.map((q) => (
              <li key={q.quest_key}>
                {q.title} <span className="text-pine-3">· {q.completions}</span>
              </li>
            ))}
          </ol>
        </section>
        <section>
          <h2 className="font-display text-[24px]">Low-rated (3+ ratings)</h2>
          <ol className="mt-2 space-y-1 text-[14px]">
            {x.low_rated.length ? x.low_rated.map((q) => (
              <li key={q.quest_key}>
                {q.quest_key} <span className="text-pine-3">· fun {q.avg_fun} from {q.n}</span>
              </li>
            )) : <li className="text-pine-3">None yet.</li>}
          </ol>
        </section>
      </div>

      <h2 className="font-display mt-10 text-[26px]">Reported quests</h2>
      <ul className="mt-3 divide-y divide-pine/10 rounded-[20px] border-[1.5px] border-pine bg-cream">
        {((reports ?? []) as Report[]).map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div>
              <p className="font-semibold">{r.quest_title}</p>
              <p className="text-[13px] text-pine-3">
                {r.reason}
                {r.note ? ` · “${r.note}”` : ""} · {new Date(r.created_at).toLocaleDateString()} · {r.status}
              </p>
            </div>
            {r.status === "open" ? <ReportActions id={r.id} /> : null}
          </li>
        ))}
        {!(reports ?? []).length ? <li className="px-4 py-4 text-pine-3">No reports.</li> : null}
      </ul>
    </main>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-[520px] px-6 pt-24 text-center">
      <h1 className="font-display text-[34px]">Admin</h1>
      <p className="mt-3 text-pine-2">{children}</p>
    </main>
  );
}
