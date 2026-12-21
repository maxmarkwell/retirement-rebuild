import type { AgValuationSnapshot } from "./valuation-snapshot";

/**
 * Independent of Committee ownership merit. Computes reverse *earnings-growth*
 * hurdles, not price targets, fair values, or permission to purchase.
 * Terminal P/E values and required return are explicit illustrative assumptions.
 */
export const AG_PRICE_DISCIPLINE_VERSION = "ag-price-discipline-v1";
const horizonYears = 3;
const annualReturnHurdle = 0.10;
const terminalMultiples = [18, 24, 30] as const;
type Readiness = "NOT_READY" | "READY_FOR_FILING_RECONCILED_SCENARIOS";

export type AgPriceDisciplineResult = {
  version: typeof AG_PRICE_DISCIPLINE_VERSION;
  status: Readiness;
  priceAtQuoteUsd: number | null;
  quoteTimestamp: string | null;
  quoteAgeHours: number | null;
  trailingPriceToEarnings: number | null;
  trailingFcfYieldPct: number | null;
  cashConversionPct: number | null;
  reverseEarningsHurdle: Array<{
    terminalPriceToEarnings: number;
    annualEarningsGrowthRequiredPct: number;
  }>;
  horizonYears: number;
  illustrativeAnnualReturnHurdlePct: number;
  entryValueUsd: null;
  marginOfSafetyPct: null;
  missingEvidence: string[];
  conclusion: "ENTRY_PRICE_NOT_ESTABLISHED";
  authorization: false;
  explanation: string;
};

const finitePositive = (v: number | null): v is number =>
  v != null && Number.isFinite(v) && v > 0;

export function assessAgPriceDiscipline(
  valuation: AgValuationSnapshot,
  nowMs: number,
): AgPriceDisciplineResult {
  const price = valuation.reconciliation.quotePrice;
  const timestamp = valuation.reconciliation.quoteTimestamp;
  const parsed = timestamp ? Date.parse(timestamp) : NaN;
  const quoteAgeHours = Number.isFinite(parsed) && Number.isFinite(nowMs)
    ? (nowMs - parsed) / 3_600_000 : null;
  const marketCap = valuation.marketCap;
  const netIncome = valuation.ttmNetIncome;
  const fcf = valuation.ttmFreeCashFlow;
  const pe = finitePositive(marketCap) && finitePositive(netIncome)
    ? marketCap / netIncome : null;
  const fcfYield = finitePositive(marketCap) && fcf != null && Number.isFinite(fcf)
    ? fcf / marketCap * 100 : null;
  const cashConversion = finitePositive(netIncome) && fcf != null && Number.isFinite(fcf)
    ? fcf / netIncome * 100 : null;

  const missingEvidence: string[] = [];
  if (!finitePositive(price) || quoteAgeHours == null || quoteAgeHours < -5/60 ||
      quoteAgeHours > 72)
    missingEvidence.push("DATED_QUOTE_NOT_CURRENT");
  if (valuation.secReconciliation.status !== "CONSISTENT")
    missingEvidence.push("SEC_SHARES_UNVERIFIED_OR_MISMATCH");
  if (valuation.reconciliation.marketCapStatus !== "MATCH" ||
      valuation.reconciliation.enterpriseValueStatus !== "MATCH")
    missingEvidence.push("MARKET_CAP_OR_ENTERPRISE_VALUE_NOT_RECONCILED");
  if (!finitePositive(netIncome) || !finitePositive(valuation.ttmRevenue) ||
      !finitePositive(marketCap))
    missingEvidence.push("POSITIVE_TTM_EARNINGS_OR_MARKET_CAP_MISSING");
  if (fcf == null || !Number.isFinite(fcf))
    missingEvidence.push("TTM_FREE_CASH_FLOW_MISSING");
  else if (fcf <= 0) missingEvidence.push("NON_POSITIVE_TTM_FREE_CASH_FLOW");
  if (valuation.cashConversionDiagnostic.workingCapitalComponentCoverage !== "COMPLETE")
    missingEvidence.push("WORKING_CAPITAL_COMPONENTS_NOT_RECONCILED");
  // FMP quarters and historical SEC share-count diagnostics are not an SEC
  // reconciliation of four TTM income/cash-flow statements. No inference.
  missingEvidence.push("SEC_TTM_FINANCIALS_NOT_RECONCILED");
  missingEvidence.push("FORWARD_CASH_FLOW_AND_DILUTION_ASSUMPTIONS_NOT_VERIFIED");

  const reverseEarningsHurdle = pe == null ? [] :
    terminalMultiples.map(terminalPriceToEarnings => ({
      terminalPriceToEarnings,
      annualEarningsGrowthRequiredPct:
        (Math.pow(Math.pow(1+annualReturnHurdle,horizonYears) *
          pe / terminalPriceToEarnings, 1/horizonYears)-1)*100,
    }));

  return {
    version: AG_PRICE_DISCIPLINE_VERSION,
    status: "NOT_READY",
    priceAtQuoteUsd: finitePositive(price) ? price : null,
    quoteTimestamp: timestamp,
    quoteAgeHours,
    trailingPriceToEarnings: pe,
    trailingFcfYieldPct: fcfYield,
    cashConversionPct: cashConversion,
    reverseEarningsHurdle,
    horizonYears,
    illustrativeAnnualReturnHurdlePct: annualReturnHurdle*100,
    entryValueUsd: null,
    marginOfSafetyPct: null,
    missingEvidence,
    conclusion: "ENTRY_PRICE_NOT_ESTABLISHED",
    authorization: false,
    explanation: "Reverse hurdles are conditional illustrations using unchanged terminal P/E assumptions (18x, 24x, 30x), a three-year horizon and a 10% hypothetical annual return hurdle, excluding dividends, taxes and interim cash flows. They are not forecasts, intrinsic values or buy prices. Current inputs include vendor-derived TTM figures and dated SEC-share diagnostics. A defensible margin of safety requires filing-reconciled cash economics, diluted share assumptions, and separately supported adverse/base/favorable scenarios through the existing AG economics kernel. Committee BUY alone does not clear this price gate.",
  };
}
