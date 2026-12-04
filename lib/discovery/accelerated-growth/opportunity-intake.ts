/**
 * Five-path, evidence-first research intake for AG Opportunity Hunter.
 *
 * The broad FMP screener only supplies price, market cap, liquidity, sector and
 * industry. Those fields alone cannot substantiate the charter's five theses.
 * This module inspects hypotheses and explicit dated evidence ALREADY gathered
 * elsewhere, without fetching data, making a synthetic score, reserving slots
 * for a path, changing the live selector, or issuing investment decisions.
 *
 * "READY_FOR_ECONOMICS" means an analyst can investigate the price-reward
 * hypothesis; it does NOT mean that a stock offers attractive upside.
 */
import type { OpportunityPath } from "./economics-kernel";

export const AG_OPPORTUNITY_INTAKE_VERSION = "ag-opportunity-intake-v1";
const PATHS: readonly OpportunityPath[] = [
  "accelerating_fundamentals", "emerging_opportunity", "turnaround",
  "catalyst_driven", "valuation_dislocation",
] as const;

export type OpportunityEvidence = {
  observedAt: string;
  sourceUrl: string;
  observation: string;
  role: "supporting" | "counter";
};
export type OpportunityHypothesis = {
  symbol: string;
  path: OpportunityPath;
  asOf: string;
  thesis: string;
  economicMechanism: string;
  counterEvidence: string;
  invalidation: string;
  realizationHorizon: string;
  evidence: OpportunityEvidence[];
  quote: { priceUsd: number; observedAt: string; sourceUrl: string } | null;
  // Must state what the observed market price appears to require. A cheap
  // historical P/FCF proxy alone is not evidence of a fair-value gap.
  priceImpliedExpectation: string | null;
  potentialDownsideMechanism: string | null;
};
export type OpportunityIntakeEntry = {
  symbol: string;
  path: OpportunityPath;
  asOf: string;
  state: "READY_FOR_ECONOMICS" | "EVIDENCE_REQUIRED";
  missing: string[];
  evidenceCount: number;
  quotePriceUsd: number | null;
  // Not a Recommendation or Investment Committee status.
  recommendation: null;
};
export type OpportunityIntakeReport = {
  version: typeof AG_OPPORTUNITY_INTAKE_VERSION;
  count: number;
  readinessCount: number;
  missingEvidenceCount: number;
  coverageByPath: Record<OpportunityPath, number>;
  entries: OpportunityIntakeEntry[];
  rankedByInvestmentAttractiveness: false;
  committeeDecisionsIssued: 0;
  executionEnabled: false;
};
const validDate = (x: unknown): x is string =>
  typeof x === "string" && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(x) &&
  !Number.isNaN(Date.parse(x + "T00:00:00Z"));
const meaningful = (x: unknown): x is string =>
  typeof x === "string" && x.trim().length >= 12 && x.trim().length <= 2000;
const validUrl = (x: unknown): x is string =>
  typeof x === "string" && /^https:\/\/[^\s/]+\//.test(x) && x.length <= 2048;
const finitePositive = (x: unknown): x is number =>
  typeof x === "number" && Number.isFinite(x) && x > 0;

/** Work solely on provided as-of evidence. No symbol can be removed just for
 * lacking acceleration or having negative FCF. No BUY is manufactured. */
export function inspectAgOpportunityIntake(
  hypotheses: readonly OpportunityHypothesis[],
): OpportunityIntakeReport {
  if (!Array.isArray(hypotheses) || hypotheses.length < 1 || hypotheses.length > 500)
    throw Error("AG_OPPORTUNITY_INVALID_BATCH");
  const keys = new Set<string>();
  const coverageByPath = Object.fromEntries(PATHS.map(p => [p, 0])) as Record<OpportunityPath, number>;
  const entries: OpportunityIntakeEntry[] = [];

  for (const h of hypotheses) {
    if (!h || !/^[A-Z][A-Z0-9.-]{0,14}$/.test(h.symbol) ||
        !PATHS.includes(h.path) || !validDate(h.asOf) ||
        keys.has(h.symbol + "|" + h.path) || !Array.isArray(h.evidence) ||
        h.evidence.length > 25) throw Error("AG_OPPORTUNITY_INVALID_HYPOTHESIS");
    keys.add(h.symbol + "|" + h.path);
    coverageByPath[h.path as OpportunityPath]++;

    const missing: string[] = [];
    if (!meaningful(h.thesis)) missing.push("THESIS");
    if (!meaningful(h.economicMechanism)) missing.push("ECONOMIC_MECHANISM");
    if (!meaningful(h.counterEvidence)) missing.push("COUNTER_EVIDENCE");
    if (!meaningful(h.invalidation)) missing.push("INVALIDATION");
    if (!meaningful(h.realizationHorizon)) missing.push("REALIZATION_HORIZON");

    let support = 0;
    let counter = 0;
    for (const e of h.evidence) {
      if (!e || !validDate(e.observedAt) || e.observedAt > h.asOf ||
          !validUrl(e.sourceUrl) || !meaningful(e.observation) ||
          (e.role !== "supporting" && e.role !== "counter"))
        throw Error("AG_OPPORTUNITY_INVALID_OR_FUTURE_EVIDENCE");
      if (e.role === "supporting") support++;
      else counter++;
    }
    if (!support) missing.push("DATED_SUPPORTING_EVIDENCE");
    if (!counter) missing.push("DATED_COUNTER_EVIDENCE");

    if (!h.quote || !finitePositive(h.quote.priceUsd) ||
        !validDate(h.quote.observedAt) || h.quote.observedAt > h.asOf ||
        !validUrl(h.quote.sourceUrl))
      missing.push("DATED_PRICE_SOURCE");
    if (!meaningful(h.priceImpliedExpectation))
      missing.push("PRICE_IMPLIED_EXPECTATION");
    if (!meaningful(h.potentialDownsideMechanism))
      missing.push("DOWNSIDE_ECONOMICS");

    // These are evidence sufficiency checks, not route quotas or filters.
    // The field-specific content still requires independent adversarial review.
    entries.push({
      symbol: h.symbol, path: h.path, asOf: h.asOf,
      state: missing.length ? "EVIDENCE_REQUIRED" : "READY_FOR_ECONOMICS",
      missing, evidenceCount: h.evidence.length,
      quotePriceUsd: missing.includes("DATED_PRICE_SOURCE") ? null : h.quote!.priceUsd,
      recommendation: null,
    });
  }
  return {
    version: AG_OPPORTUNITY_INTAKE_VERSION,
    count: entries.length,
    readinessCount: entries.filter(e => e.state === "READY_FOR_ECONOMICS").length,
    missingEvidenceCount: entries.filter(e => e.state === "EVIDENCE_REQUIRED").length,
    coverageByPath, entries,
    rankedByInvestmentAttractiveness: false,
    committeeDecisionsIssued: 0,
    executionEnabled: false,
  };
}
