const assert = require("node:assert/strict");
const fs = require("node:fs");

const discovery = fs.readFileSync("lib/discovery/accelerated-growth/discovery.ts", "utf8");
const pipeline = fs.readFileSync("lib/discovery/accelerated-growth/deep-research-pipeline.ts", "utf8");

// Shadow selection must be additive and never replace the production bucket selector.
assert.match(discovery, /const bucketSelected = selectBucket\(/);
assert.match(discovery, /selected\.push\(\.\.\.bucketSelected\)/);
assert.match(discovery, /const ranked = selected\.sort\(/);
assert.match(discovery, /const selectedTickerSet = new Set\(selected\.map/);

// Only tradable, currently unselected stocks enter the audit.
assert.match(discovery, /passesAgTradabilityGate\(stock\) && !selectedTickerSet\.has/);
assert.match(discovery, /\.sort\(\(a, b\) => b\.selectorScore - a\.selectorScore \|\| a\.symbol\.localeCompare\(b\.symbol\)\)/);
assert.match(discovery, /\.slice\(0, 20\)/);
assert.match(discovery, /highestRankedNotSelected\.slice\(0, 5\)/);

// Read-only cohort data travels with discovery; it must not be evaluated,
// promoted to Committee, or written as an investment decision by this patch.
assert.match(discovery, /candidateCoverage: \{ eligibleByBucket, selectedByBucket, highestRankedNotSelected, shadowComparisonSymbols \}/);
assert.match(pipeline, /candidateCoverage: discovery\.candidateCoverage/);
assert.doesNotMatch(discovery, /evaluateAcceleratedGrowthCandidate\(.*shadowComparisonSymbols/);
assert.doesNotMatch(pipeline, /researchAgDeepCandidate\(.*shadowComparisonSymbols/);
assert.doesNotMatch(discovery, /executeAgPaperBuy|executeReal|placeOrder/);
console.log("AG read-only shadow selection audit contract passed.");
