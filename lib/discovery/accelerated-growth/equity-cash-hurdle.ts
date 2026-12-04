/**
 * Additive, zero-new-vendor-call AG research attention diagnostic.
 *
 * What annual shareholder cash flow would a stock need to justify a
 * hypothetical price return over three years at a stated P/FCF multiple?
 *
 * Not a normalized FCF estimate, fair value, BUY, screening exclusion,
 * valuation of non-equity instruments, or change to selection/Committee.
 * Input market capitalization can be current-ish FMP profile data while FCF
 * is latest annual; the dates do NOT automatically align.
 */
export const AG_CASH_HURDLE_VERSION = "ag-equity-cash-hurdle-v1";
export type CashHurdleStatus = "ILLUSTRATIVE_PRICE_HURDLE" | "MARKET_VALUE_UNAVAILABLE";
export type CashHurdleInput = {
  symbol: string;
  marketCapUsd: number | null;
  latestAnnualReportedFreeCashFlowUsd: number | null;
  fiscalYear: string | null;
};
export type CashHurdleRow = {
  priceReturnAnnualizedPct: number;
  hypotheticalExitEquityPriceToFcf: number;
  requiredTerminalAnnualLeveredFcfUsd: number;
  multipleOfReportedAnnualFcf: number | null;
  impliedAnnualFcfGrowthPct: number | null;
};
export type CashHurdleResult = {
  version: typeof AG_CASH_HURDLE_VERSION;
  symbol: string;
  status: CashHurdleStatus;
  historicalAnnualFcfUsd: number | null;
  historicalFiscalYear: string | null;
  vendorMarketCapUsd: number | null;
  baselineHistoricalFcfPositive: boolean;
  returnHorizonYears: 3;
  rows: CashHurdleRow[];
  rankedByEconomics: false;
  thesisPathQualified: false;
  recommendation: null;
  executionEnabled: false;
  limitations: string[];
};
const returns = [0, 10, 15] as const;
const multiples = [20, 25, 30] as const;
const finite = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

export function assessAgEquityCashHurdles(input: CashHurdleInput): CashHurdleResult {
  if (!input || !/^[A-Z][A-Z0-9.-]{0,14}$/.test(input.symbol) ||
    (input.marketCapUsd !== null && (!finite(input.marketCapUsd) || input.marketCapUsd < 0)) ||
    (input.latestAnnualReportedFreeCashFlowUsd !== null && !finite(input.latestAnnualReportedFreeCashFlowUsd)) ||
    (input.fiscalYear !== null && !/^\d{4}$/.test(input.fiscalYear)))
    throw Error("AG_CASH_HURDLE_INVALID_INPUT");
  const marketCap = input.marketCapUsd;
  const observedFcf = input.latestAnnualReportedFreeCashFlowUsd;
  const validCap = finite(marketCap) && marketCap > 0;
  const positiveFcf = finite(observedFcf) && observedFcf > 0;
  const rows: CashHurdleRow[] = [];
  if (validCap) {
    for (const annualizedReturnPct of returns) {
      for (const hypotheticalMultiple of multiples) {
        const required = marketCap * Math.pow(1 + annualizedReturnPct / 100, 3) / hypotheticalMultiple;
        if (!finite(required) || required <= 0) throw Error("AG_CASH_HURDLE_OVERFLOW");
        const relative = positiveFcf ? required / observedFcf : null;
        const compounded = relative !== null ? (Math.pow(relative, 1 / 3) - 1) * 100 : null;
        rows.push({
          priceReturnAnnualizedPct: annualizedReturnPct,
          hypotheticalExitEquityPriceToFcf: hypotheticalMultiple,
          requiredTerminalAnnualLeveredFcfUsd: required,
          multipleOfReportedAnnualFcf: relative !== null && finite(relative) ? relative : null,
          impliedAnnualFcfGrowthPct: compounded !== null && finite(compounded) ? compounded : null,
        });
      }
    }
  }
  return {
    version: AG_CASH_HURDLE_VERSION,
    symbol: input.symbol,
    status: validCap ? "ILLUSTRATIVE_PRICE_HURDLE" : "MARKET_VALUE_UNAVAILABLE",
    historicalAnnualFcfUsd: observedFcf,
    historicalFiscalYear: input.fiscalYear,
    vendorMarketCapUsd: validCap ? marketCap : null,
    baselineHistoricalFcfPositive: positiveFcf,
    returnHorizonYears: 3,
    rows,
    rankedByEconomics: false,
    thesisPathQualified: false,
    recommendation: null,
    executionEnabled: false,
    limitations: [
      "Historical free cash flow is the vendor's most recently reported ANNUAL levered equity cash-flow measure, not sustainable normalized unlevered FCF.",
      "Market capitalization comes from a separate vendor profile observation without an authoritative quote timestamp; the share count, price and annual FCF period may differ.",
      "Multiples of 20x, 25x and 30x and returns of 0%, 10%, 15% are fixed ILLUSTRATIVE sensitivity assumptions, not fair-value multiples or return forecasts.",
      "Constant shares, no dividends, no new financing, buybacks, dilution or interim distributions; hypothetical price-only returns are not risk-adjusted.",
      "When historical annual FCF is zero, negative or missing, a positive growth rate and ratio to historical FCF cannot be calculated: null is not a rejection.",
      "The diagnostic does NOT qualify any of the five charter investment-thesis paths, compare competing businesses or size/authorize any trade.",
    ],
  };
}
