"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { recordBuyTransaction } from "@/lib/portfolio/record-buy";
import type { ActionState } from "@/lib/forms/action-state";

export const AG_REAL_TRACKING_NAME = "Accelerated Growth (Real Tracking)";
export const AG_REAL_TRACKING_VERSION = "ag-real-discretionary-tracking-v1";

const failure = (message: string): ActionState => ({ success: false, message });

/**
 * This is a discretionary, real-money fill ledger. It does NOT create an
 * AI Committee decision, size a trade, or authorize brokerage execution.
 * All paper AG portfolios and Permanent Capital remain separate.
 */
export async function initializeAgRealTracking(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const db = await createClient();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError || !user) return failure("You must be signed in.");

  const raw = String(formData.get("starting_capital") ?? "").trim();
  const amount = Number(raw);
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw) || !Number.isFinite(amount) || amount < 5 || amount > 100000) {
    return failure("Enter the real cash allocation you want to track ($5 to $100,000, to the cent). This is not a brokerage deposit.");
  }

  const { data: existing, error: existingError } = await db.from("portfolios")
    .select("id").eq("user_id", user.id).eq("name", AG_REAL_TRACKING_NAME).maybeSingle();
  if (existingError) return failure("Could not check for an existing AG real tracking portfolio.");
  if (existing) return failure("AG Real Tracking already exists. Refresh this page to record your fill.");

  const { data: portfolio, error: createError } = await db.from("portfolios")
    .insert({ user_id: user.id, name: AG_REAL_TRACKING_NAME,
      type: "real", is_real_money: true, is_active: true, starting_capital: amount })
    .select("id").single();
  if (createError || !portfolio) {
    return failure("Unable to initialize AG Real Tracking. Check whether it already exists before retrying.");
  }

  const { error: eraError } = await db.from("portfolio_strategy_eras").insert({
    user_id: user.id, portfolio_id: portfolio.id, strategy_key: "accelerated_growth",
    strategy_version: AG_REAL_TRACKING_VERSION, display_name: "AG Real Tracking",
    inception_at: new Date().toISOString(), reference_total_capital: amount,
    execution_mode: "real",
  });
  if (eraError) {
    // Avoid leaving a portfolio that looks like a valid tracking ledger with
    // no strategy identity. Ownership is enforced by RLS.
    const { error: cleanupError } = await db.from("portfolios")
      .delete().eq("id", portfolio.id).eq("user_id", user.id);
    return failure(cleanupError
      ? "AG tracking setup was incomplete and cleanup could not be confirmed. Do not retry or record purchases until the portfolio is inspected."
      : "AG tracking setup failed. No purchase was recorded.");
  }

  revalidatePath("/"); revalidatePath("/accelerated-growth/real-tracking");
  return { success: true, message: "AG Real Tracking initialized. No brokerage order or investment decision was made. You can now record an actual fill." };
}

export async function recordDiscretionaryAgRealBuy(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const db = await createClient();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError || !user) return failure("You must be signed in.");

  const portfolioId = String(formData.get("portfolio_id") ?? "");
  const ticker = String(formData.get("ticker") ?? "").trim().toUpperCase();
  const quantityRaw = String(formData.get("quantity") ?? "").trim();
  const priceRaw = String(formData.get("price_per_share") ?? "").trim();
  const feesRaw = String(formData.get("fees") ?? "0").trim();
  const transactionDateRaw = String(formData.get("transaction_date") ?? "").trim();
  const brokerageReference = String(formData.get("brokerage_reference") ?? "").trim();

  if (!/^[a-f0-9-]{36}$/i.test(portfolioId) || !/^[A-Z][A-Z0-9.-]{0,9}$/.test(ticker)) {
    return failure("Choose the AG real portfolio and enter a valid ticker.");
  }
  const quantity = Number(quantityRaw), price = Number(priceRaw), fees = Number(feesRaw);
  if (!/^\d+(?:\.\d{1,3})?$/.test(quantityRaw) || !(quantity > 0) ||
      !/^\d+(?:\.\d{1,6})?$/.test(priceRaw) || !(price > 0) ||
      !/^\d+(?:\.\d{1,2})?$/.test(feesRaw) || fees < 0 ||
      !Number.isFinite(quantity * price + fees) || quantity * price < 5) {
    return failure("Enter positive shares (up to 3 decimals), execution price (up to 6 decimals), fees (cents), and a purchase value of at least $5.");
  }
  // Server checks that this is a past, actually completed brokerage fill.
  const transactionDate = new Date(transactionDateRaw);
  if (!transactionDateRaw || Number.isNaN(transactionDate.getTime()) ||
      transactionDate.getTime() > Date.now() + 60_000) {
    return failure("Enter the actual brokerage execution date/time, not a future order.");
  }
  if (brokerageReference.length > 100 || (brokerageReference && !/^[a-zA-Z0-9_.:/# -]+$/.test(brokerageReference))) {
    return failure("Brokerage fill reference must be 100 characters or fewer with no special formatting.");
  }
  const { data: portfolio, error: portfolioError } = await db.from("portfolios")
    .select("id, name, type, is_real_money, is_active")
    .eq("id", portfolioId).eq("user_id", user.id).maybeSingle();
  if (portfolioError || !portfolio || portfolio.name !== AG_REAL_TRACKING_NAME ||
      portfolio.type !== "real" || !portfolio.is_real_money || !portfolio.is_active) {
    return failure("Only an active, separate AG Real Tracking portfolio can record this fill.");
  }
  const { data: era, error: eraError } = await db.from("portfolio_strategy_eras")
    .select("strategy_key, strategy_version, execution_mode, ended_at")
    .eq("portfolio_id", portfolioId).eq("user_id", user.id).eq("strategy_key", "accelerated_growth")
    .eq("execution_mode", "real").is("ended_at", null).maybeSingle();
  if (eraError || !era || era.strategy_version !== AG_REAL_TRACKING_VERSION) {
    return failure("AG Real Tracking strategy verification failed. No fill was recorded.");
  }

  // Deterministic duplicate guard for the same entered fill; a different-price
  // fill of the same stock on the same day remains possible.
  const { data: existing, error: duplicateError } = await db.from("transactions")
    .select("id, quantity, price_per_share, fees, transaction_date, notes")
    .eq("user_id", user.id).eq("portfolio_id", portfolioId)
    .eq("transaction_type", "buy").eq("ticker", ticker);
  if (duplicateError) return failure("Could not verify earlier purchases. No fill was recorded.");
  if ((existing ?? []).some(t =>
    Number(t.quantity) === quantity && Number(t.price_per_share) === price &&
    Number(t.fees) === fees &&
    new Date(t.transaction_date).getTime() === transactionDate.getTime()
  )) return failure("This fill already appears in AG Real Tracking. No duplicate transaction was created.");
  if (brokerageReference && (existing ?? []).some(t =>
    (t.notes ?? "").includes(`Brokerage reference: ${brokerageReference}.`)
  )) return failure("That brokerage reference has already been recorded for this ticker.");

  try {
    await recordBuyTransaction({
      portfolioId, ticker, quantity, pricePerShare: price, fees,
      transactionDate: transactionDate.toISOString(),
      notes: `DISCRETIONARY_AG_REAL_TRACKING; brokerage fill recorded manually; no authorized AG sizing or persisted Committee BUY. ${brokerageReference ? `Brokerage reference: ${brokerageReference}.` : ""}`,
    });
  } catch (error) {
    return failure(`Unable to record AG real fill: ${error instanceof Error ? error.message : "Transaction failed."}`);
  }
  revalidatePath("/"); revalidatePath("/accelerated-growth/real-tracking");
  return { success: true, message: `Recorded discretionary AG real purchase: ${quantity} ${ticker} at $${price.toFixed(4)}. This did not place a brokerage order or create a Committee decision.` };
}
