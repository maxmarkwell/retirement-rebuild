import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AG_REAL_TRACKING_NAME, AG_REAL_TRACKING_VERSION } from "@/lib/ag-real-tracking/constants";
import { AgRealTrackingSetup, AgRealFillForm } from "@/components/ag-real-tracking-form";

export const dynamic = "force-dynamic";
const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });

export default async function AgRealTrackingPage() {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/login");
  const { data: portfolio, error: portfolioError } = await db.from("portfolios")
    .select("id,name,type,is_real_money,starting_capital")
    .eq("user_id", user.id).eq("name", AG_REAL_TRACKING_NAME).maybeSingle();
  if (portfolioError) throw new Error("Unable to load the real AG tracking portfolio.");

  let ledgerActive = false;
  if (portfolio) {
    const { data: era, error: eraError } = await db.from("portfolio_strategy_eras")
      .select("strategy_version").eq("user_id", user.id).eq("portfolio_id", portfolio.id)
      .eq("strategy_key", "accelerated_growth").eq("execution_mode", "real")
      .is("ended_at", null).maybeSingle();
    if (eraError) throw new Error("Unable to verify the real AG tracking strategy.");
    ledgerActive = !!era && era.strategy_version === AG_REAL_TRACKING_VERSION &&
      portfolio.type === "real" && portfolio.is_real_money;
  }

  const { data: transactions, error: transactionError } = portfolio && ledgerActive
    ? await db.from("transactions")
      .select("id,transaction_type,ticker,quantity,price_per_share,gross_amount,fees,transaction_date")
      .eq("user_id", user.id).eq("portfolio_id", portfolio.id)
      .in("transaction_type", ["buy", "sell"])
      .order("transaction_date", { ascending: false })
    : { data: [], error: null };
  if (transactionError) throw new Error("Unable to load AG real tracking fills.");

  const cash = Number(portfolio?.starting_capital ?? 0) + (transactions ?? []).reduce((n, t) =>
    n + (t.transaction_type === "sell" ? 1 : -1) * Number(t.gross_amount ?? 0) - Number(t.fees ?? 0), 0);
  const positions = new Map<string, number>();
  for (const t of transactions ?? []) if (t.ticker) {
    const symbol = t.ticker.toUpperCase();
    positions.set(symbol, (positions.get(symbol) ?? 0) +
      (t.transaction_type === "buy" ? 1 : -1) * Number(t.quantity ?? 0));
  }
  const holdings = [...positions.entries()].filter(([, shares]) => shares > 0.0000001);

  return <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-8">
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Retirement Rebuild / Accelerated Growth</p>
        <h1 className="mt-2 text-3xl font-bold text-slate-900">Real-Money AG Tracking</h1>
        <p className="mt-2 text-sm text-slate-600">Track your discretionary real-money AG brokerage fills separately from Permanent Capital and the AG paper-strategy control.</p>
        <Link className="mt-3 inline-block text-sm font-semibold text-cyan-800 underline" href="/">Return to Mission Control</Link>
      </header>
      {!portfolio ? <AgRealTrackingSetup /> : !ledgerActive
        ? <p role="alert" className="rounded border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">The named AG real tracking portfolio exists but its strategy identity is missing or invalid. Recording is disabled. Inspect the portfolio before proceeding.</p>
        : <>
          <section className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">Initial tracking allocation</p><p className="mt-1 text-xl font-bold">{money(Number(portfolio.starting_capital))}</p></div>
            <div className="rounded-xl bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">Unallocated tracking cash</p><p className="mt-1 text-xl font-bold">{money(cash)}</p></div>
            <div className="rounded-xl bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">Active tracked tickers</p><p className="mt-1 text-xl font-bold">{holdings.length}</p></div>
          </section>
          <p className="text-xs text-slate-600">Cash here is a tracking allocation, not verified brokerage cash. Market value and unrealized return are not shown without verified quotes. This view does not execute trades.</p>
          <AgRealFillForm portfolioId={portfolio.id} />
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold">Recorded real fills</h2>
            {(transactions ?? []).length === 0
              ? <p className="mt-3 text-sm text-slate-500">No completed purchases recorded yet.</p>
              : <div className="mt-4 space-y-3">{(transactions ?? []).map(t =>
                  <div key={t.id} className="rounded border border-slate-100 p-3 text-sm">
                    <p className="font-semibold">{t.ticker} · {t.transaction_type.toUpperCase()} · {Number(t.quantity).toLocaleString("en-US", { maximumFractionDigits: 3 })} shares</p>
                    <p className="mt-1 text-slate-600">{money(Number(t.gross_amount))} gross at {money(Number(t.price_per_share))}/share; fees {money(Number(t.fees))}</p>
                    <p className="mt-1 text-xs text-slate-500">{new Date(t.transaction_date).toLocaleString("en-US", {timeZone:"America/Denver",dateStyle:"medium",timeStyle:"short"})} MT</p>
                  </div>)}</div>}
          </section>
        </>}
    </div>
  </main>;
}
