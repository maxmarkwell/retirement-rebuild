const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),ts=require("typescript");
const path="lib/discovery/accelerated-growth/sec-earnings-coverage.ts";
const js=ts.transpileModule(fs.readFileSync(path,"utf8"),
 {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const e={};vm.runInNewContext(js,{exports:e});
const inspect=e.inspectSecEarningsCoverage;
const fixture={cik:1005731,filings:{recent:{
 form:["8-K","8-K","10-Q","8-K","8-K"],
 filingDate:["2026-12-03","2026-12-02","2026-09-10","2026-09-12","2026-12-05"],
 accessionNumber:["0001437749-26-038838","0001437749-26-038800","0001437749-26-031469","0001437749-26-034001","0001437749-26-039000"],
 primaryDocument:["idt20261203_8k.htm","other.htm","q.htm","old.htm","future.htm"],
 items:["2.02,9.01","5.02","", "2.02","2.02"]
}}};
const seen=inspect(1005731,"2026-12-04","2026-09-10",fixture);
assert.equal(seen.status,"NEWER_EARNINGS_8K_FOUND");
assert.equal(seen.filings.length,2);
assert.equal(seen.filings[0].filed,"2026-12-03");
assert.ok(seen.filings[0].sourceUrl.endsWith("/000143774926038838/idt20261203_8k.htm"));
assert.equal(inspect(1005731,"2026-12-02","2026-09-10",fixture).filings.length,1);
assert.equal(inspect(1005731,"2026-12-04","2026-12-04",fixture).filings.length,0);
assert.equal(inspect(1005731,"2026-12-04",null,fixture).filings.length,2); // Future-dated Item 2.02 remains excluded.
assert.throws(()=>inspect(200,"2026-12-04",null,fixture));
const malformed=structuredClone(fixture);delete malformed.filings.recent.items;
assert.equal(inspect(1005731,"2026-12-04",null,malformed).status,"EVIDENCE_GAP");
const route=fs.readFileSync("app/api/accelerated-growth/sec-shadow-opportunity-probe/route.ts","utf8");
assert.match(route,/inspectSecEarningsCoverage\(cik,asOf,/);
assert.match(route,/secRequestsMax:13/);
assert.match(route,/paidVendorRequests:0/);
assert.match(route,/transactionsWritten:false/);
assert.match(route,/executionEnabled:false/);
const ui=fs.readFileSync("components/ag-sec-shadow-probe.tsx","utf8");
assert.match(ui,/Newer earnings filing coverage:/);
console.log("AG SEC 8-K earnings index coverage and no-trade regression passed.");

// Headline extraction is claim-only and cannot alter investment selection.
require("../ag-sec-8k-headline-evidence/check.cjs");

// Verify guarded SEC EX-99.1 resolution alongside headline evidence coverage.
require("../ag-sec-8k-exhibit-bridge/check.cjs");

// SEC 8-K issuer claims versus original prior-year 10-Q comparison.
require("../ag-sec-8k-prior-quarter-review/check.cjs");

// Controlled point-in-time fixture replay using published IDT earnings exhibit values.
require("../ag-sec-idt-historical-replay/check.cjs");
