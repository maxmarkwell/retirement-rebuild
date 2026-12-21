/**
 * Deterministic, read-only comparison of live AG Committee research outcomes.
 * This is diagnostic only. Even identical repeated BUY labels never authorize
 * entry, position sizing, or a portfolio decision.
 */
export const AG_DECISION_STABILITY_VERSION = "ag-decision-stability-v1";

export type AgStabilityRun = {
  symbol: string;
  verdict: "BUY" | "WATCH" | "REJECT";
  generatedAt: string;
  sourceMethod: string;
  sourceRunId: string | null;
  model: string | null;
  promptVersion: string | null;
  economicFactsHash: string | null;
  fullValuationHash: string | null;
  quantitativeHash: string | null;
  catalystHash: string | null;
  deepResearchHash: string | null;
};

export type AgStabilityAssessment = {
  version: typeof AG_DECISION_STABILITY_VERSION;
  status:
    | "SINGLE_RUN_UNCONFIRMED"
    | "REPEATED_VERDICT_IDENTICAL_INPUTS"
    | "REPEATED_VERDICT_CHANGED_INPUTS"
    | "REPEATED_VERDICT_UNVERIFIABLE_INPUTS"
    | "CONFLICT_IDENTICAL_INPUTS"
    | "CONFLICT_CHANGED_INPUTS"
    | "CONFLICT_UNVERIFIABLE_INPUTS";
  priorVerdict: AgStabilityRun["verdict"] | null;
  currentVerdict: AgStabilityRun["verdict"];
  comparableRuns: number;
  inputsIdentical: boolean | null;
  economicFactsIdentical: boolean | null;
  decisionStable: false;
  portfolioEligible: false;
  executionEnabled: false;
  explanation: string;
};

const hashIsValid = (value: string | null) =>
  typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
const hashFields = [
  "economicFactsHash", "fullValuationHash", "quantitativeHash",
  "catalystHash", "deepResearchHash",
] as const;

/**
 * Compare only within the same ticker and Discovery provenance. Fixed pilot
 * and independent-shadow evidence must not be silently combined.
 */
export function assessAgDecisionStability(
  previous: readonly AgStabilityRun[],
  current: AgStabilityRun,
): AgStabilityAssessment {
  const comparable = previous.filter(p => p.symbol === current.symbol &&
    p.sourceMethod === current.sourceMethod &&
    p.sourceRunId === current.sourceRunId);
  const prior = comparable[comparable.length - 1];
  const base = {
    version: AG_DECISION_STABILITY_VERSION as typeof AG_DECISION_STABILITY_VERSION,
    priorVerdict: prior?.verdict ?? null,
    currentVerdict: current.verdict,
    comparableRuns: comparable.length + 1,
    decisionStable: false as const,
    portfolioEligible: false as const,
    executionEnabled: false as const,
  };
  if (!prior) return {
    ...base, status: "SINGLE_RUN_UNCONFIRMED",
    inputsIdentical: null, economicFactsIdentical: null,
    explanation: "Only one comparable Committee run is available in this page session. A hypothetical verdict is not a stable investment decision.",
  };

  const verified = hashFields.every(field =>
    hashIsValid(prior[field]) && hashIsValid(current[field])) &&
    Boolean(prior.model && current.model && prior.promptVersion && current.promptVersion);
  const economicFactsIdentical = hashIsValid(prior.economicFactsHash) &&
    hashIsValid(current.economicFactsHash)
    ? prior.economicFactsHash === current.economicFactsHash : null;
  const inputsIdentical = verified
    ? hashFields.every(field => prior[field] === current[field]) &&
      prior.model === current.model && prior.promptVersion === current.promptVersion
    : null;
  const agreement = prior.verdict === current.verdict;
  if (!verified) return {
    ...base, inputsIdentical, economicFactsIdentical,
    status: agreement ? "REPEATED_VERDICT_UNVERIFIABLE_INPUTS" :
      "CONFLICT_UNVERIFIABLE_INPUTS",
    explanation: "Repeated verdicts cannot be classified by cause because one or more source fingerprints or model/prompt identifiers are absent.",
  };
  if (inputsIdentical) return {
    ...base, inputsIdentical, economicFactsIdentical,
    status: agreement ? "REPEATED_VERDICT_IDENTICAL_INPUTS" :
      "CONFLICT_IDENTICAL_INPUTS",
    explanation: agreement
      ? "Committee labels agree with matching research fingerprints and model/prompt versions. Repeat agreement is not independent source validation or entry-price clearance."
      : "Committee labels disagree despite matching research fingerprints and model/prompt versions. Investigate model variability. Treat the research verdict as unresolved.",
  };
  return {
    ...base, inputsIdentical, economicFactsIdentical,
    status: agreement ? "REPEATED_VERDICT_CHANGED_INPUTS" :
      "CONFLICT_CHANGED_INPUTS",
    explanation: agreement
      ? "Committee labels agree, but inputs or model/prompt changed. This is not a controlled same-input repeat."
      : "Committee labels disagree and research inputs or model/prompt changed. Investigate dossier drift before attributing the reversal to model variability.",
  };
}
