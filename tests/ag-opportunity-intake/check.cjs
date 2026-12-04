const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
const source = fs.readFileSync("lib/discovery/accelerated-growth/opportunity-intake.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText;
const moduleExports = {};
vm.runInNewContext(compiled, { exports: moduleExports });
const { inspectAgOpportunityIntake } = moduleExports;

const paths = [
  "accelerating_fundamentals", "emerging_opportunity", "turnaround",
  "catalyst_driven", "valuation_dislocation"
];
const evidence = [
  { role: "supporting", observedAt: "2026-12-02", sourceUrl: "https://sec.gov/filing/a",
    observation: "Reported operating results demonstrate a change deserving research." },
  { role: "counter", observedAt: "2026-12-02", sourceUrl: "https://sec.gov/filing/b",
    observation: "The same filing discloses material competition and cyclicality." },
];
const base = (symbol, path) => ({
  symbol, path, asOf: "2026-12-04",
  thesis: "An observable change might create incremental shareholder value.",
  economicMechanism: "Better operating returns could grow sustainable owner cash earnings.",
  counterEvidence: "Financing requirements and competition could exhaust growth returns.",
  invalidation: "Repeat filings fail to show improved collections or operating results.",
  realizationHorizon: "Review the next four reported fiscal quarters for confirmation.",
  evidence,
  quote: {priceUsd: 20, observedAt: "2026-12-03",sourceUrl:"https://example.com/prices"},
  priceImpliedExpectation: "Share price embeds sustained margin expansion and future returns.",
  potentialDownsideMechanism: "Valuation compression plus weak collections can impair capital.",
});
const varied = paths.map((p, i) => base("CASE"+i, p));
const report = inspectAgOpportunityIntake(varied);
assert.equal(report.count, 5);
assert.equal(report.readinessCount, 5);
assert.equal(report.missingEvidenceCount, 0);
assert.deepEqual(Object.values(report.coverageByPath).sort(), [1,1,1,1,1]);
assert.equal(report.rankedByInvestmentAttractiveness, false);
assert.equal(report.committeeDecisionsIssued, 0);
assert.equal(report.executionEnabled, false);
// A turnaround with weak FCF must not be excluded by an acceleration gate.
const turnaround = base("FTK", "turnaround");
const noPrice = {...turnaround, quote:null, priceImpliedExpectation:null};
const missing = inspectAgOpportunityIntake([noPrice]);
assert.equal(missing.entries[0].state, "EVIDENCE_REQUIRED");
assert.ok(missing.entries[0].missing.includes("DATED_PRICE_SOURCE"));
assert.ok(missing.entries[0].missing.includes("PRICE_IMPLIED_EXPECTATION"));
assert.equal(missing.entries[0].recommendation,null);
const noCounter = {...turnaround,evidence:evidence.slice(0,1)};
assert.ok(inspectAgOpportunityIntake([noCounter]).entries[0].missing.includes("DATED_COUNTER_EVIDENCE"));
// Fail closed on future-dated source material and duplicate symbol+path.
assert.throws(()=>inspectAgOpportunityIntake([{...turnaround, evidence:[
  {...evidence[0],observedAt:"2026-12-05"},evidence[1]]}]));
assert.throws(()=>inspectAgOpportunityIntake([turnaround,turnaround]));
// The same stock may be considered via *different independent thesis paths*.
assert.equal(inspectAgOpportunityIntake([turnaround,base("FTK","emerging_opportunity")]).count,2);
const liveSelector = fs.readFileSync("lib/discovery/accelerated-growth/discovery.ts","utf8");
assert.doesNotMatch(liveSelector,/inspectAgOpportunityIntake/);
assert.doesNotMatch(source, /fetch\(|\.from\(|executeTransactions|positionSizing|investment_decisions/);
console.log("Five-path AG opportunity evidence intake, point-in-time and no-trade tests passed.");
