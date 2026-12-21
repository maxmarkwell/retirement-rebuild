const assert=require("node:assert/strict");
const fs=require("node:fs");
const screen=fs.readFileSync("components/ag-buy-decision-test.tsx","utf8");
const page=fs.readFileSync("app/accelerated-growth/buy-test/page.tsx","utf8");
const landing=fs.readFileSync("app/accelerated-growth/page.tsx","utf8");
const api=fs.readFileSync("app/api/accelerated-growth/committee-pilot/route.ts","utf8");
assert.match(page,/db\.auth\.getUser\(\)/);
assert.match(page,/if\(!user\)redirect\("\/login"\)/);
assert.match(screen,/\["AMAT","ADI","ALAB"\]/);
assert.match(screen,/fetch\("\/api\/accelerated-growth\/committee-pilot"\+query/);
assert.match(screen,/\?run=1&symbol="\+symbol/);
assert.match(screen,/setHttpStatus\(response.status\)/);
assert.match(screen,/NO BUY DECISION REACHED/);
assert.match(screen,/BUY \(HYPOTHETICAL\)|\{verdict\} \(HYPOTHETICAL\)/);
assert.match(screen,/can consume paid FMP and AI requests/);
assert.match(screen,/No position sizing, order submission or portfolio writes/);
assert.match(landing,/href="\/accelerated-growth\/buy-test"/);
assert.match(api,/decisionStatus: "HYPOTHETICAL_RESEARCH_ONLY"/);
assert.match(api,/portfolioEligible: false, executionEnabled: false, persisted: false/);
assert.match(api,/new Set\(\["AMAT", "ADI", "ALAB"\]\)/);
assert.doesNotMatch(screen,/\/api\/.*(?:execute|buy|trade|order|portfolio)/i);
assert.doesNotMatch(screen,/\.from\(|\.insert\(|\.update\(|\.upsert\(/);

assert.match(screen,/Enterprise-value reconciliation details/);
assert.match(screen,/vendorEnterpriseValueUsd/);
assert.match(screen,/reconstructedEnterpriseValueUsd/);
assert.match(screen,/differencePct\.toFixed\(2\)/);
assert.match(screen,/balanceSheetDate/);
assert.match(screen,/balanceSheetDebtUsd/);
assert.match(screen,/balanceSheetCashUsd/);
assert.match(api,/enterpriseValueDiagnostic:/);
assert.match(api,/vendorEnterpriseValueUsd: valuation\.enterpriseValue/);
assert.match(api,/reconstructedEnterpriseValueUsd: valuation\.reconciliation\.computedEnterpriseValue/);
assert.match(api,/differencePct: valuation\.reconciliation\.enterpriseValueDifferencePct/);
assert.match(api,/ENTERPRISE_VALUE_UNVERIFIED_OR_MISMATCH/);
assert.match(api,/snapshot\.reconciliation\.enterpriseValueStatus !== "MATCH"/);
assert.doesNotMatch(api,/if\s*\(.*enterpriseValueStatus\s*===\s*"MISMATCH"\).*continue/);


assert.match(api,/quantitativeDiagnostic:/);
assert.match(api,/candidate\.acceleration\.dataQuality/);
assert.match(api,/FEWER_THAN_8_INCOME_QUARTERS/);
assert.match(api,/FEWER_THAN_4_YOY_REVENUE_GROWTH_POINTS/);
assert.match(api,/LATEST_FOUR_QUARTERS_DATE_MATCHED_FCF_INCOMPLETE/);
assert.match(api,/hasDateMatchedFcf:q\.freeCashFlowMargin!==null/);
assert.match(screen,/Quantitative Discovery evidence check/);
assert.match(screen,/latestFourQuarterFcf\.map/);
assert.match(screen,/Missing checks/);

assert.match(api,/requestedSymbol === "AUTO"/);
assert.match(api,/run\.status !== "complete"/);
assert.match(api,/run\.method !== "AG_SECTOR_DIVERSIFIED_FUNDAMENTAL_SAMPLE_V1"/);
assert.match(api,/\.eq\("user_id",user\.id\)/);
assert.match(api,/rows\.length !== 44/);
assert.match(api,/rows\.some\(row=>row\.status!=="complete"\)/);
assert.match(api,/row\.cohort==="shadow"/);
assert.match(api,/\(row\.score as \{status\?:unknown\}\)\.status==="ADVANCE"/);
assert.match(api,/NO_INDEPENDENT_SHADOW_ADVANCE/);
assert.match(api,/const selected=qualified\[rank-1\]/);
assert.match(api,/SHADOW_RANK_OUT_OF_RANGE/);
assert.match(api,/SHADOW_ADVANCE_RANK_UNAVAILABLE/);
assert.match(api,/\^\[1-5\]\$/);
assert.match(screen,/Discovery rank/);
assert.match(screen,/eligibleShadow\.slice\(0,5\)/);
assert.match(screen,/&rank="\+shadowRank/);
assert.match(api,/evaluateAcceleratedGrowthCandidate\(symbol\)/);
assert.match(api,/runAgCommittee\(deepResearch, valuation\)/);
assert.match(screen,/symbol=AUTO&runId=/);
assert.match(screen,/Independent Discovery candidate/);
assert.match(screen,/Test one discovered candidate \(paid research\)/);
assert.match(screen,/discovery\.comparisonComplete/);
assert.match(screen,/No candidate will be forced through/);
assert.match(screen,/INDEPENDENT_SHADOW_ADVANCE/);
assert.doesNotMatch(api,/executeTransactions|placeOrder|sizeAgBuy|executeAgPaperBuy/);

const price=fs.readFileSync("lib/discovery/accelerated-growth/price-discipline.ts","utf8");
assert.match(api,/assessAgPriceDiscipline\(valuation, Date\.now\(\)\)/);
assert.match(api,/committee\.decision === "BUY"/);
assert.match(api,/valuation, committee, priceDiscipline/);
assert.match(screen,/Price &amp; margin-of-safety preflight/);
assert.match(screen,/ENTRY PRICE NOT ESTABLISHED/);
assert.match(screen,/reverseEarningsHurdle\.map/);
assert.match(screen,/Why entry economics are not verified/);
assert.match(price,/SEC_TTM_FINANCIALS_NOT_RECONCILED/);
assert.match(price,/WORKING_CAPITAL_COMPONENTS_NOT_RECONCILED/);
assert.match(price,/FORWARD_CASH_FLOW_AND_DILUTION_ASSUMPTIONS_NOT_VERIFIED/);
assert.match(price,/status: "NOT_READY"/);
assert.match(price,/entryValueUsd: null/);
assert.match(price,/marginOfSafetyPct: null/);
assert.match(price,/authorization: false/);
assert.doesNotMatch(price,/executeTransactions|placeOrder|sizeAgBuy|executeAgPaperBuy/);

const hashes=fs.readFileSync("lib/discovery/accelerated-growth/research-fingerprint.ts","utf8");
assert.match(hashes,/createHash\("sha256"\)/);
assert.match(hashes,/\.sort\(\(\[a\], \[b\]\) => a\.localeCompare\(b\)\)/);
assert.match(api,/valuationEconomicFactsSha256: fingerprintAgInput/);
assert.match(api,/fullValuationSha256: fingerprintAgInput\(valuation\)/);
assert.match(api,/quantitativeSha256: fingerprintAgInput\(candidate\)/);
assert.match(api,/catalystSha256: fingerprintAgInput\(catalyst\)/);
assert.match(api,/deepResearchSha256: fingerprintAgInput\(deepResearch\)/);
assert.match(api,/valuation, committee, priceDiscipline, researchFingerprints/);
assert.match(screen,/Research reproducibility fingerprints/);
assert.match(screen,/outcome\.committee\?\.promptVersion/);
assert.match(screen,/outcome\.researchFingerprints\.valuationEconomicFactsSha256/);
assert.doesNotMatch(hashes,/\.from\(|\.insert\(|\.upsert\(|fetch\(/);


// Behavioral regressions: the policy compares trusted run summaries, never
// transforms WATCH/REJECT into BUY or authorizes an investment action.
const {assessAgDecisionStability}=require("../../lib/discovery/accelerated-growth/decision-stability.ts");
const h=v=>v.repeat(64);
const run=(verdict,overrides={})=>({
  symbol:"LRCX",verdict,generatedAt:"2026-12-21T16:25:44Z",
  sourceMethod:"INDEPENDENT_SHADOW_ADVANCE",sourceRunId:"saved-run-1",
  model:"committee-model",promptVersion:"committee-prompt-v1",
  economicFactsHash:h("a"),fullValuationHash:h("b"),
  quantitativeHash:h("c"),catalystHash:h("d"),deepResearchHash:h("e"),
  ...overrides,
});
const first=assessAgDecisionStability([],run("BUY"));
assert.equal(first.status,"SINGLE_RUN_UNCONFIRMED");
const same=assessAgDecisionStability([run("BUY")],run("BUY"));
assert.equal(same.status,"REPEATED_VERDICT_IDENTICAL_INPUTS");
const sameConflict=assessAgDecisionStability([run("BUY")],run("WATCH"));
assert.equal(sameConflict.status,"CONFLICT_IDENTICAL_INPUTS");
const evidenceConflict=assessAgDecisionStability([run("BUY")],
  run("WATCH",{deepResearchHash:h("f")}));
assert.equal(evidenceConflict.status,"CONFLICT_CHANGED_INPUTS");
assert.equal(evidenceConflict.economicFactsIdentical,true);
const economicConflict=assessAgDecisionStability([run("BUY")],
  run("WATCH",{economicFactsHash:h("f")}));
assert.equal(economicConflict.economicFactsIdentical,false);
const unverified=assessAgDecisionStability([run("BUY")],
  run("WATCH",{deepResearchHash:null}));
assert.equal(unverified.status,"CONFLICT_UNVERIFIABLE_INPUTS");
const otherCohort=assessAgDecisionStability([run("BUY")],
  run("WATCH",{sourceRunId:"saved-run-2"}));
assert.equal(otherCohort.status,"SINGLE_RUN_UNCONFIRMED");
const otherSymbol=assessAgDecisionStability([run("BUY")],
  run("WATCH",{symbol:"FTK"}));
assert.equal(otherSymbol.status,"SINGLE_RUN_UNCONFIRMED");
for(const result of [first,same,sameConflict,evidenceConflict,economicConflict,unverified,otherCohort,otherSymbol]){
  assert.equal(result.decisionStable,false);
  assert.equal(result.portfolioEligible,false);
  assert.equal(result.executionEnabled,false);
}
assert.match(screen,/Decision stability:/);
assert.match(screen,/assessAgDecisionStability\(researchHistory,record\)/);
assert.match(screen,/setResearchHistory\(prev=>/);
assert.match(screen,/This comparison is held only while this page is open/);
assert.doesNotMatch(screen,/localStorage|sessionStorage|\.insert\(|\.upsert\(/);


const historyRoute=fs.readFileSync("app/api/accelerated-growth/research-history/route.ts","utf8");
const migration=fs.readFileSync("supabase/migrations/20261221174430_ag_user_scoped_research_pilot_history.sql","utf8");
assert.match(migration,/enable row level security/i);
assert.match(migration,/auth\.uid\(\)/);
assert.match(migration,/for select to authenticated/);
assert.match(migration,/for insert to authenticated/);
assert.doesNotMatch(migration,/for update|for delete/i);
assert.match(migration,/unique\(user_id,attempt_id\)/);
assert.doesNotMatch(migration,/jsonb|raw_dossier|position_size|portfolio_id/i);
assert.match(api,/export async function POST\(request: NextRequest\)/);
assert.match(api,/input\.action!=="run_and_save"/);
assert.match(api,/attempt_id:saveAttemptId/);
assert.match(api,/verdict:committee\.decision/);
assert.match(api,/researchFingerprints\.deepResearchSha256/);
assert.match(api,/status:"NOT_REQUESTED"/);
assert.match(api,/status:"FAILED"/);
assert.match(api,/export async function GET\(request: NextRequest\)/);
assert.match(api,/return runPilot\(request, request\.nextUrl\.searchParams\)/);
assert.match(historyRoute,/db\.auth\.getUser\(\)/);
assert.match(historyRoute,/\.eq\("user_id",user\.id\)/);
assert.match(historyRoute,/\.limit\(50\)/);
assert.match(historyRoute,/assessAgDecisionStability\(prior,run\)/);
assert.match(historyRoute,/authorization:false,portfolioEligible:false,executionEnabled:false/);
assert.doesNotMatch(historyRoute,/\.insert\(|\.upsert\(|\.update\(|\.delete\(|researchAgDeepCandidate|runAgCommittee/);
assert.match(screen,/Save a compact research outcome to my private history/);
assert.match(screen,/crypto\.randomUUID\(\)/);
assert.match(screen,/action:"run_and_save"/);
assert.match(screen,/historySave\?\.status==="SAVED"/);
assert.match(screen,/Saved research history \(last 50\)/);
assert.match(screen,/No saved research outcomes yet/);
assert.doesNotMatch(screen,/localStorage|sessionStorage|\.insert\(|\.upsert\(/);

console.log("AG one-symbol hypothetical BUY test UI and no-trade guard passed.");
