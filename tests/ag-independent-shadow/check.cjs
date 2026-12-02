const assert = require("node:assert/strict");
const fs = require("node:fs");
const source = fs.readFileSync("app/api/accelerated-growth/independent-shadow/route.ts", "utf8");
const selector = fs.readFileSync("lib/discovery/accelerated-growth/independent-shadow.ts", "utf8");
const production = fs.readFileSync("lib/discovery/accelerated-growth/discovery.ts", "utf8");
assert.match(production, /options\?\.universe \?\? await getDynamicDiscoveryUniverse\(\)/);
assert.match(source, /db\.auth\.getUser\(\)/);
assert.match(source, /searchParams\.get\("run"\) !== "1"/);
assert.match(source, /AG_INDEPENDENT_SHADOW_BUDGET/);
assert.match(source, /runAcceleratedGrowthDiscovery\(\{ universe \}\)/);
assert.match(source, /getDynamicDiscoveryUniverse\(\)/);
assert.match(source, /buildAgIndependentShadowManifest/);
assert.match(source, /manifest\.complete/);
assert.match(source, /manifest\.eligibleUniverseCount !== incumbent\.eligibleUniverseCount/);
assert.match(source, /partialFindingsPromoted: false/);
assert.match(source, /candidate\.score\.components\.fundamentalAcceleration/);
assert.match(source, /committeeDecisionsIssued: 0, buyRecommendationsIssued: 0/);
assert.match(source, /executionEnabled: false, persisted: false/);
assert.doesNotMatch(source, /\.insert\(|\.upsert\(|\.update\(|\.delete\(|runAgCommittee\(|sizeAgBuy|placeOrder|saveDecision/);
assert.match(selector, /AG_INDEPENDENT_SHADOW_BUDGET = 22/);
for (const [bucket, limit] of Object.entries({ small:8,mid:8,large:4,mega:2 })) {
  assert.match(selector, new RegExp(bucket + ": " + limit));
}
assert.match(selector, /passesAgTradabilityGate\(stock\)/);
assert.match(selector, /excluded\.has\(s\.ticker\.toUpperCase\(\)\)/);
assert.match(selector, /SECTOR_ROUND_ROBIN_STABLE_HASH/);
assert.match(production, /const BUCKET_LIMITS: Record<UniverseMarketCapBucket, number> = \{ small: 8, mid: 8, large: 4, mega: 2 \}/);
console.log("Independent shadow no-write, 22-slot and incumbent-preservation contract passed.");
