import type { evaluateAcceleratedGrowthCandidate } from "./evaluate";

type AgEvaluatedCandidate = Awaited<ReturnType<typeof evaluateAcceleratedGrowthCandidate>>;

export type AgEvidenceRow = {
  symbol: string;
  cohort: "INCUMBENT" | "OMITTED_SHADOW";
  quantitativeStatus: AgEvaluatedCandidate["score"]["status"];
  quantitativeScore: number;
  fundamentalAcceleration: number;
  businessQuality: number;
  valuationReward: number;
  earningsConfirmation: number;
  fundamentalsScorable: boolean;
  qualificationPath: AgEvaluatedCandidate["score"]["qualificationPath"];
};

/**
 * Pair two five-name research cohorts under the SAME quantitative scoring.
 * Omitted candidates must come from the frozen Discovery audit manifest.
 * "ADVANCE" only qualifies a stock for more research; it is NEVER BUY.
 * This helper makes no provider requests or database writes.
 */
export function compareAgPairedFundamentals(input: {
  incumbentCandidates: readonly AgEvaluatedCandidate[];
  omittedSymbols: readonly string[];
  evaluatedOmitted: readonly AgEvaluatedCandidate[];
}) {
  const names = input.omittedSymbols.map(symbol => symbol.toUpperCase());
  if (names.length !== 5 || new Set(names).size !== 5 ||
    names.some(symbol => !/^[A-Z][A-Z0-9.-]{0,9}$/.test(symbol))) {
    throw new Error("AG_SHADOW_MANIFEST_INVALID");
  }
  if (input.evaluatedOmitted.length !== 5 ||
    new Set(input.evaluatedOmitted.map(c => c.symbol.toUpperCase())).size !== 5 ||
    input.evaluatedOmitted.some((c, i) => c.symbol.toUpperCase() !== names[i])) {
    throw new Error("AG_SHADOW_EVIDENCE_INCOMPLETE");
  }
  const incumbent = input.incumbentCandidates
    .filter(candidate => candidate.score.status === "ADVANCE")
    .sort((a, b) => b.score.total - a.score.total || a.symbol.localeCompare(b.symbol))
    .slice(0, 5);
  if (incumbent.length !== 5 || new Set(incumbent.map(c => c.symbol)).size !== 5 ||
    incumbent.some(c => names.includes(c.symbol.toUpperCase()))) {
    throw new Error("AG_INCUMBENT_COHORT_INCOMPLETE");
  }
  const row = (candidate: AgEvaluatedCandidate, cohort: AgEvidenceRow["cohort"]): AgEvidenceRow => ({
    symbol: candidate.symbol,
    cohort,
    quantitativeStatus: candidate.score.status,
    quantitativeScore: candidate.score.total,
    fundamentalAcceleration: candidate.score.components.fundamentalAcceleration,
    businessQuality: candidate.score.components.businessQuality,
    valuationReward: candidate.score.components.valuationReward,
    earningsConfirmation: candidate.score.components.earningsConfirmation,
    fundamentalsScorable: candidate.acceleration.dataQuality.eligibleForScoring,
    qualificationPath: candidate.score.qualificationPath,
  });
  const incumbentRows = incumbent.map(candidate => row(candidate, "INCUMBENT"));
  const omittedRows = input.evaluatedOmitted.map(candidate => row(candidate, "OMITTED_SHADOW"));
  return {
    method: "PAIRED_EXISTING_QUANTITATIVE_EVALUATOR_V1",
    incumbent: incumbentRows,
    omittedShadow: omittedRows,
    omittedAdvanceCount: omittedRows.filter(item => item.quantitativeStatus === "ADVANCE").length,
    omittedInsufficientDataCount: omittedRows.filter(item => item.quantitativeStatus === "INSUFFICIENT_DATA").length,
    researchComplete: false,
    committeeDecisionsIssued: 0,
    buyRecommendationsIssued: 0,
    executionEnabled: false,
    caveat: "Cohorts have selection bias: shadow names were chosen by the same liquidity/price proxy, not by independent financial screening. ADVANCE is not BUY. Quotes and financial reporting periods must be verified before any ownership decision.",
  };
}
