import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { calculatePortfolioAccounting } from "@/lib/portfolio/accounting";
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
      .select("id,portfolio_id,transaction_type,ticker,quantity,price_per_share,gross_amount,fees,transaction_date,created_at")
      .eq("user_id", user.id).eq("portfolio_id", portfolio.id)
      .in("transaction_type", ["buy", "sell"])
      .order("transaction_date", { ascending: false })
    : { data: [], error: null };
  if (transactionError) throw new Error("Unable to load AG real tracking fills.");

  const tickers = [...new Set((transactions ?? []).map(t => t.ticker).filter((s): s is string => !!s))];
  const prices: Record<string, number> = {};
  const priceDates: Record<string, string> = {};
  if (tickers.length > 0) {
    // Quote cache has no user SELECT policy. Server-side service role reads
    // market data ONLY, never user-owned portfolios or transactions.
    const { data: cached, error: quoteError } = await createAdminClient()
      .from("market_quote_cache").select("ticker,price,fetched_at").in("ticker", tickers);
    if (quoteError) console.error("AG real market quote cache lookup failed:", quoteError);
    for (const quote of cached ?? []) {
      if (Number(quote.price) > 0) {
        prices[quote.ticker.toUpperCase()] = Number(quote.price);
        priceDates[quote.ticker.toUpperCase()] = quote.fetched_at;
      }
    }
  }
  const accounting = portfolio && ledgerActive
    ? calculatePortfolioAccounting(portfolio, [], transactions ?? [], prices)
    : null;
  const unpriced = (accounting?.holdings ?? []).filter(h => h.marketPrice == null);
  const staleQuotes = (accounting?.holdings ?? []).filter(h =>
    h.marketPrice != null && (!priceDates[h.ticker] ||
      Date.now() - new Date(priceDates[h.ticker]).getTime() > 86400_000));
  const performanceVerified = !!accounting && unpriced.length === 0 && staleQuotes.length === 0;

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
            <div className="rounded-xl bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">Unallocated tracking cash</p><p className="mt-1 text-xl font-bold">{money(accounting?.cash ?? 0)}</p></div>
            <div className="rounded-xl bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">Active tracked tickers</p><p className="mt-1 text-xl font-bold">{accounting?.holdings.length ?? 0}</p></div>
          </section>
          <section className="rounded-xl bg-white p-4 shadow-sm">
            <h2 className="font-semibold">Real AG tracking performance</h2>
            <p className="mt-2 text-sm">Holdings at cost: {money(accounting?.holdingsAtCost ?? 0)} · Estimated holdings value: {money(accounting?.marketValue ?? 0)}</p>
            {performanceVerified
              ? <p className="mt-1 text-sm font-medium">Estimated gain/loss: {money(accounting?.investmentGrowth ?? 0)} · Estimated total equity: {money(accounting?.permanentCapital ?? 0)}</p>
              : <p className="mt-2 text-sm text-amber-800">Performance pending verified quote coverage. {unpriced.length ? "Missing quotes for: " + unpriced.map(h => h.ticker).join(", ") + ". " : ""}{staleQuotes.length ? "Cached quotes older than 24 hours: " + staleQuotes.map(h => h.ticker).join(", ") + "." : ""} No live market-data requests are triggered by viewing this page.</p>}
            <p className="mt-2 text-xs text-slate-600">Tracking cash is not a verified brokerage balance. Values are estimates based on stored market quotes, not execution prices or tax lots. This ledger does not execute trades.</p>
            {(accounting?.holdings ?? []).map(h => <p key={h.ticker} className="mt-2 text-sm">{h.ticker}: {h.quantity.toLocaleString("en-US", { maximumFractionDigits: 3 })} shares · average cost {money(h.averageCost)} · {h.marketPrice == null ? "awaiting market quote" : "cached price " + money(h.marketPrice)}</p>)}
          </section>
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
