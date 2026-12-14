/*
 * Controlled, fixture-based IDT 2026-12-03 historical replay.
 * SEC source anchor: www.sec.gov/Archives/edgar/data/1005731/000143774926038838/
 * Index and EX-99.1 visible on SEC. The markup below is reconstructed.
 * Prior-year numeric values are copied from SEC earnings exhibit, but the
 * original 10-Q Company Facts accession and data are synthetic test fixtures.
 * This tests deterministic logic, NOT real HTTP or source authenticity.
 */
const assert=require("node:assert/strict");
const fs=require("node:fs"),ts=require("typescript"),vm=require("node:vm");
function load(path){
 const js=ts.transpileModule(fs.readFileSync(path,"utf8"),{
   compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports={};
 vm.runInNewContext(js,{exports,Date});
 return exports;
}
const coverage=load("lib/discovery/accelerated-growth/sec-earnings-coverage.ts");
const bridge=load("lib/discovery/accelerated-growth/sec-8k-exhibit-bridge.ts");
const headlines=load("lib/discovery/accelerated-growth/sec-8k-headline-evidence.ts");
const comparison=load("lib/discovery/accelerated-growth/sec-8k-prior-quarter-review.ts");
const cik=1005731,accession="0001437749-26-038838",asOf="2026-12-04";
const submissions={cik,filings:{recent:{
 form:["8-K","8-K","10-Q"],
 filingDate:["2026-12-03","2026-12-05","2026-06-10"],
 accessionNumber:[accession,"0001437749-26-039000","0001437749-26-020000"],
 primaryDocument:["idt20260804_8k.htm","future.htm","prior.htm"],
 items:["2.02,7.01,9.01","2.02",""]
}}};
const detected=coverage.inspectSecEarningsCoverage(cik,asOf,"2026-06-10",submissions);
assert.equal(detected.status,"NEWER_EARNINGS_8K_FOUND");
assert.equal(detected.filings.length,1);
assert.equal(detected.filings[0].accession,accession);
const index='<table><tr><td>EXHIBIT 99.1</td>'+
 '<td><a href="/Archives/edgar/data/1005731/000143774926038838/ex_998326.htm">ex_998326.htm</a></td>'+
 '<td>EX-99.1</td></tr></table>';
assert.ok(bridge.secFilingIndexUrl(cik,accession).endsWith("/0001437749-26-038838-index.htm"));
const exhibit=bridge.selectSecEarningsExhibit(cik,accession,index);
assert.equal(exhibit.sourceUrl,"https://www.sec.gov/Archives/edgar/data/1005731/000143774926038838/ex_998326.htm");
// Intentionally simplified representation of two SEC-disclosed rounded headlines.
const html='<html><style>unrelated()</style><h1>IDT fiscal 2027 Q1</h1>'+
 '<p>Revenue increases 8% to $348 million</p>'+
 '<p>Income from operations increases 20% to $37.2 million</p>'+
 '<p>The three months ended October 31, 2026.</p></html>';
const plain=bridge.normalizeSecEarningsHtml(html);
const periodEnd=bridge.findSecReportedQuarterEnd(plain,detected.filings[0].filed);
assert.equal(periodEnd,"2026-10-31");
const claims=headlines.extractAg8kHeadlines({issuer:"IDT",filed:"2026-12-03",
 periodEnd,sourceUrl:exhibit.sourceUrl,text:plain});
assert.equal(claims.status,"CLAIMS_EXTRACTED");
assert.equal(claims.claims.length,2);
const syntheticFacts={cik,facts:{"us-gaap":{
 RevenueFromContractWithCustomerExcludingAssessedTax:{units:{USD:[{
  form:"10-Q",filed:"2025-12-03",start:"2025-08-01",end:"2025-10-31",
  accn:"0001005731-25-000040",val:322752000
 }]}},
 OperatingIncomeLoss:{units:{USD:[{
  form:"10-Q",filed:"2025-12-03",start:"2025-08-01",end:"2025-10-31",
  accn:"0001005731-25-000040",val:30926000
 }]}}
}}};
const review=comparison.review8kAgainstPrior10q(claims,asOf,cik,syntheticFacts);
assert.equal(review.status,"COMPARISON_AVAILABLE");
assert.equal(review.checks.length,2);
assert.equal(review.checks.every(c=>c.status==="CONSISTENT_WITH_PRIOR_10Q"),true);
assert.ok(Math.abs(review.checks[0].impliedGrowthPct-7.82)<0.15);
assert.ok(Math.abs(review.checks[1].impliedGrowthPct-20.3)<0.15);
assert.equal(review.currentYearGaapVerified,false);
assert.equal(review.cashConversionVerified,false);
assert.equal(review.valuationAssessed,false);
assert.equal(review.recommendation,null);
assert.equal(review.executionEnabled,false);
assert.equal(coverage.inspectSecEarningsCoverage(cik,"2026-12-02","2026-06-10",submissions).filings.length,0);
assert.equal(coverage.inspectSecEarningsCoverage(cik,"2026-12-14","2026-12-10",submissions).filings.length,0);
assert.equal(bridge.selectSecEarningsExhibit(cik,accession,
 index.replace("000143774926038838/ex_998326","000143774926038839/ex_998326")),null);
console.log("SEC IDT historical replay passed (fixture-only; no live SEC HTTP).");
