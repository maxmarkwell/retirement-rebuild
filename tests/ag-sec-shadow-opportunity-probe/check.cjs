const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const ts=require("typescript");
function load(p,dependency){
  const compiled=ts.transpileModule(fs.readFileSync(p,"utf8"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  }).outputText;
  const mod={};
  vm.runInNewContext(compiled,{exports:mod,require:dependency??(()=>{throw Error("unexpected import")})});
  return mod;
}
const signals=load("lib/discovery/accelerated-growth/financial-inflection-signals.ts");
const {inspectSecAnnualShadow}=load("lib/discovery/accelerated-growth/sec-shadow-probe.ts",
  name=>{assert.equal(name,"./financial-inflection-signals");return signals;});
const ends=["2023-12-31","2024-12-31","2025-12-31"];
const starts=["2023-01-01","2024-01-01","2025-01-01"];
const filed=["2024-02-15","2025-02-15","2026-02-15"];
const accns=["0000001234-24-000001","0000001234-25-000001","0000001234-26-000001"];
const entries=(values)=>values.map((val,i)=>({
  start:starts[i],end:ends[i],filed:filed[i],accn:accns[i],
  form:"10-K",val,fy:2023+i,fp:"FY"
}));
const fixture={
  cik:1234,facts:{"us-gaap":{
    RevenueFromContractWithCustomerExcludingAssessedTax:{units:{USD:entries([100e6,110e6,145e6])}},
    OperatingIncomeLoss:{units:{USD:entries([-10e6,5e6,20e6])}},
    NetIncomeLoss:{units:{USD:entries([-12e6,1e6,10e6])}},
    NetCashProvidedByUsedInOperatingActivities:{units:{USD:entries([-2e6,3e6,20e6])}},
    PaymentsToAcquirePropertyPlantAndEquipment:{units:{USD:entries([4e6,4e6,4e6])}},
  }}
};
const outcome=inspectSecAnnualShadow("EXAMPLE",1234,"2026-12-04",fixture);
assert.equal(outcome.result,"SIGNALS_PRESENT");
assert.equal(outcome.report.fiscalEnds.length,3);
assert.ok(outcome.report.signals.some(s=>s.path==="accelerating_fundamentals"));
assert.ok(outcome.report.signals.some(s=>s.path==="turnaround"));
assert.equal(outcome.recommendation,null);
assert.equal(outcome.executionEnabled,false);
assert.equal(outcome.economicsMissing.length,3);
assert.ok(outcome.report.signals.every(s=>s.status==="RESEARCH_HYPOTHESIS_ONLY"));
// Prospective validation rejects future filings, not backfilled hindsight.
const before=inspectSecAnnualShadow("EXAMPLE",1234,"2025-12-04",fixture);
assert.equal(before.result,"EVIDENCE_GAP");
assert.equal(before.report,null);
// A cash-flow fact from a later comparative filing cannot be substituted for
// an original 10-K value; missing cash remains visibly missing.
const missing=structuredClone(fixture);
missing.facts["us-gaap"].NetCashProvidedByUsedInOperatingActivities.units.USD.pop();
const partial=inspectSecAnnualShadow("EXAMPLE",1234,"2026-12-04",missing);
assert.equal(partial.report.observations.latestCashFlowProxyUsd,null);
assert.ok(!partial.report.signals.some(s=>s.mechanism==="CASH_FLOW_RECOVERY"));
// Different CIK must never create an issuer signal.
assert.throws(()=>inspectSecAnnualShadow("EXAMPLE",9999,"2026-12-04",fixture));
// Multiple conflicting original revenue values fail as evidence gap.
const conflict=structuredClone(fixture);
conflict.facts["us-gaap"].Revenues={units:{USD:[{...entries([100e6,110e6,145e6])[2],val:155e6}]}};
const contaminated=inspectSecAnnualShadow("EXAMPLE",1234,"2026-12-04",conflict);
assert.equal(contaminated.result,"EVIDENCE_GAP");
const route=fs.readFileSync("app/api/accelerated-growth/sec-shadow-opportunity-probe/route.ts","utf8");
assert.match(route,/rows\.length!==44/);
assert.match(route,/r\.cohort==="shadow"/);
assert.match(route,/r\.score\.status==="REVIEW"/);
assert.match(route,/slice\(0,3\)/);
assert.match(route,/SEC_USER_AGENT/);
assert.match(route,/paidVendorRequests:0/);
assert.match(route,/transactionsWritten:false/);
assert.doesNotMatch(route,/FMP_API_KEY|openai|executeTransactions|update\(|\.insert\(/i);
console.log("SEC-only prospective shadow signal probe: original-filing, missing data, issuer, and no-trade tests passed.");
