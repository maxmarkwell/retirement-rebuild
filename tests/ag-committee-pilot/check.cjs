const assert = require("node:assert/strict");
const fs = require("node:fs");
const code = fs.readFileSync("app/api/accelerated-growth/committee-pilot/route.ts", "utf8");
assert.match(code, /db\.auth\.getUser\(\)/);
assert.match(code, /searchParams\.get\("run"\) !== "1"/);
assert.match(code, /new Set\(\["AMAT", "ADI", "ALAB"\]\)/);
assert.match(code, /getAgValuationSnapshot\(symbol\)/);
assert.match(code, /assessPilotValuation\(valuation, Date\.now\(\)\)/);
assert.match(code, /QUOTE_STALE_OR_UNDATED/);
assert.match(code, /SEC_SHARE_RECONCILIATION_UNVERIFIED_OR_MISMATCH/);
assert.match(code, /FCF_RECONCILIATION_REQUIRES_REVIEW/);
assert.match(code, /CANDIDATE_NO_LONGER_ADVANCE/);
assert.match(code, /researchAgCatalyst\(researchCandidate\)/);
assert.match(code, /researchAgDeepCandidate\(researchCandidate, catalyst, null\)/);
assert.match(code, /deepResearch\.researchStatus !== "PROCEED"/);
assert.match(code, /runAgCommittee\(deepResearch, valuation\)/);
assert.match(code, /decisionStatus: "HYPOTHETICAL_RESEARCH_ONLY"/);
assert.match(code, /portfolioEligible: false, executionEnabled: false, persisted: false/);
assert.doesNotMatch(code, /\.insert\(|\.upsert\(|\.update\(|\.delete\(|executeAgPaperBuy|executeReal|placeOrder|sizeAgBuy|persistAg|saveDecision/);
console.log("AG read-only Committee pilot static contract passed.");

// Keep the user-triggered decision lab strictly hypothetical and read-only.
require("../ag-buy-decision-test/check.cjs");
