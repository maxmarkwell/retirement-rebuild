const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),ts=require("typescript");
const path="lib/discovery/accelerated-growth/sec-8k-prior-quarter-review.ts";
const js=ts.transpileModule(fs.readFileSync(path,"utf8"),{compilerOptions:{
  module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const e={};vm.runInNewContext(js,{exports:e,Date});
const review=e.review8kAgainstPrior10q;
const raw={cik:1005731,facts:{"us-gaap":{
 RevenueFromContractWithCustomerExcludingAssessedTax:{units:{USD:[
   {form:"10-Q",start:"2025-08-01",end:"2025-10-31",filed:"2025-12-03",
     accn:"0001005731-25-000040",val:322e6},
   // The later 10-Q must not be laundered into the original prior-year figure:
   {form:"10-Q",start:"2025-08-01",end:"2025-10-31",filed:"2026-12-04",
     accn:"0001005731-26-000050",val:333e6}
 ]}},
 OperatingIncomeLoss:{units:{USD:[{form:"10-Q",start:"2025-08-01",
  end:"2025-10-31",filed:"2025-12-03",accn:"0001005731-25-000040",val:31e6}]}}
}}};
const headline={issuer:"IDT",filed:"2026-12-03",periodEnd:"2026-10-31",
 status:"CLAIMS_EXTRACTED",claims:[
 {metric:"revenue",reportedGrowthPct:8,reportedValueUsdMillions:347.6},
 {metric:"operating_income",reportedGrowthPct:20,reportedValueUsdMillions:37.2},
 {metric:"gross_profit",reportedGrowthPct:16,reportedValueUsdMillions:136.6},
 {metric:"adjusted_ebitda",reportedGrowthPct:20,reportedValueUsdMillions:45.4}
]};
const result=review(headline,"2026-12-10",1005731,raw);
assert.equal(result.status,"COMPARISON_AVAILABLE");
assert.equal(result.checks.length,4);
assert.equal(result.checks[0].status,"CONSISTENT_WITH_PRIOR_10Q");
assert.equal(result.checks[0].priorUsdMillions,322);
assert.ok(Math.abs(result.checks[0].impliedGrowthPct-7.95)<0.1);
assert.equal(result.checks[1].status,"CONSISTENT_WITH_PRIOR_10Q");
assert.equal(result.checks[2].status,"NOT_GAAP_CHECKED");
assert.equal(result.checks[3].status,"NOT_GAAP_CHECKED");
assert.equal(result.currentYearGaapVerified,false);
assert.equal(result.cashConversionVerified,false);
assert.equal(result.recommendation,null);
assert.equal(result.executionEnabled,false);
const changed=structuredClone(headline);changed.claims[0].reportedGrowthPct=29;
assert.equal(review(changed,"2026-12-10",1005731,raw).status,"INCONSISTENCY_FOUND");
const missing=structuredClone(raw);missing.facts["us-gaap"].OperatingIncomeLoss.units.USD=[];
assert.equal(review(headline,"2026-12-10",1005731,missing).checks[1].status,"EVIDENCE_GAP");
const yearToDate=structuredClone(raw);
yearToDate.facts["us-gaap"].RevenueFromContractWithCustomerExcludingAssessedTax.units.USD[0].start="2025-02-01";
assert.equal(review(headline,"2026-12-10",1005731,yearToDate).checks[0].status,"EVIDENCE_GAP");
const disagreement=structuredClone(raw);
disagreement.facts["us-gaap"].Revenues={units:{USD:[
 {form:"10-Q",start:"2025-08-01",end:"2025-10-31",filed:"2025-12-03",
 accn:"0001005731-25-000040",val:350e6}
]}};
assert.equal(review(headline,"2026-12-10",1005731,disagreement).checks[0].reason,
 "CONFLICTING_PRIOR_10Q_GAAP_TAGS");
const noPrior=structuredClone(raw);noPrior.facts["us-gaap"].OperatingIncomeLoss.units.USD[0].filed="2026-12-05";
assert.equal(review(headline,"2026-12-10",1005731,noPrior).checks[1].status,"EVIDENCE_GAP");
assert.throws(()=>review(headline,"2026-12-02",1005731,raw));
assert.throws(()=>review(headline,"2026-12-10",999,raw));
const route=fs.readFileSync("app/api/accelerated-growth/sec-shadow-opportunity-probe/route.ts","utf8");
assert.match(route,/review8kAgainstPrior10q\(earningsHeadline,asOf,cik,facts\)/);
assert.match(route,/paidVendorRequests:0/);assert.match(route,/transactionsWritten:false/);
assert.match(route,/executionEnabled:false/);
const ui=fs.readFileSync("components/ag-sec-shadow-probe.tsx","utf8");
assert.match(ui,/Original prior-year 10-Q comparison/);
console.log("AG 8-K original prior-quarter cross-check and no-trade regression passed.");
