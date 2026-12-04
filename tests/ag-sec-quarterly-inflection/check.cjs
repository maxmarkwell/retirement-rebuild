const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),ts=require("typescript");
const path="lib/discovery/accelerated-growth/sec-quarterly-inflection.ts";
const js=ts.transpileModule(fs.readFileSync(path,"utf8"),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const e={};vm.runInNewContext(js,{exports:e});
const {inspectSecQuarterlyInflection:inspect}=e;
const end=["2025-10-31","2026-10-31"],start=["2025-08-01","2026-08-01"],
  filed=["2025-12-03","2026-12-03"],
  accn=["0001005731-25-000010","0001005731-26-000010"];
const flow=(vals)=>vals.map((val,i)=>({form:"10-Q",accn:accn[i],start:start[i],
  end:end[i],filed:filed[i],fy:2026+i,fp:"Q1",val}));
const fixture={cik:1005731,facts:{"us-gaap":{
  RevenueFromContractWithCustomerExcludingAssessedTax:{units:{USD:flow([320e6,348e6])}},
  OperatingIncomeLoss:{units:{USD:flow([31e6,37.2e6])}},
}}};
const report=inspect("IDT",1005731,"2026-12-04",fixture);
assert.equal(report.status,"SIGNALS_PRESENT");
assert.ok(Math.abs(report.revenueGrowthPct-8.75)<1e-8);
assert.ok(Math.abs(report.operatingIncomeGrowthPct-20)<1e-8);
assert.ok(report.signals.some(s=>s.mechanism==="YEAR_OVER_YEAR_OPERATING_INCOME_GROWTH"));
assert.equal(report.cashFlowQuarterlyEvaluated,false);
assert.equal(report.priceEconomicsAssessed,false);
assert.equal(report.recommendation,null);
assert.equal(report.executionEnabled,false);
// Do not launder a December 3 filing into a November observation.
const before=inspect("IDT",1005731,"2026-12-02",fixture);
assert.equal(before.status,"EVIDENCE_GAP");
assert.equal(before.signals.length,0);
// Three-month 10-Q flows only; a 9-month YTD figure is not a quarter.
const ytd=structuredClone(fixture);
ytd.facts["us-gaap"].OperatingIncomeLoss.units.USD[1].start="2026-02-01";
const ytdReport=inspect("IDT",1005731,"2026-12-04",ytd);
assert.equal(ytdReport.operatingIncomeUsd,null);
assert.equal(ytdReport.operatingIncomeGrowthPct,null);
assert.ok(ytdReport.gaps.includes("COMPARABLE_QUARTER_OPERATING_INCOME_UNAVAILABLE"));
// Equivalent alternate tags are allowed, conflicting ones must not be presented as evidence.
const contradiction=structuredClone(fixture);
contradiction.facts["us-gaap"].Revenues={units:{USD:[{...flow([320e6,348e6])[1],val:450e6}]}};
const c=inspect("IDT",1005731,"2026-12-04",contradiction);
assert.ok(c.gaps.some(g=>g.includes("CONFLICTING_REVENUE_TAGS")));
assert.equal(c.status,"EVIDENCE_GAP");
// Comparison quarter must be from a prior-year original SEC 10-Q.
const onlyCurrent=structuredClone(fixture);
onlyCurrent.facts["us-gaap"].RevenueFromContractWithCustomerExcludingAssessedTax.units.USD.shift();
assert.equal(inspect("IDT",1005731,"2026-12-04",onlyCurrent).status,"EVIDENCE_GAP");
assert.throws(()=>inspect("IDT",888,"2026-12-04",fixture));
const route=fs.readFileSync("app/api/accelerated-growth/sec-shadow-opportunity-probe/route.ts","utf8");
assert.match(route,/inspectSecQuarterlyInflection\(candidate.symbol,cik,asOf,facts\)/);
assert.match(route,/paidVendorRequests:0/);
assert.match(route,/transactionsWritten:false/);
assert.doesNotMatch(route,/FMP_API_KEY|openai|executeTransactions/);
const ui=fs.readFileSync("components/ag-sec-shadow-probe.tsx","utf8");
assert.match(ui,/Latest matched original 10-Q comparison/);
console.log("AG SEC quarterly same-fiscal-quarter evidence and no-trade regression passed.");

// Exercise newer earnings-release coverage in the existing AG CI test job.
require("../ag-sec-earnings-coverage/check.cjs");
