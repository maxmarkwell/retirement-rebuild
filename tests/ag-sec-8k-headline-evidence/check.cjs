const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),ts=require("typescript");
const path="lib/discovery/accelerated-growth/sec-8k-headline-evidence.ts";
const js=ts.transpileModule(fs.readFileSync(path,"utf8"),
 {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const e={};vm.runInNewContext(js,{exports:e});
const extract=e.extractAg8kHeadlines;
const base={
 issuer:"IDT",filed:"2026-12-03",periodEnd:"2026-10-31",
 sourceUrl:"https://www.sec.gov/Archives/edgar/data/1005731/000143774926038838/ex_998326.htm"
};
const text=[
 "IDT Corporation Reports First Quarter Fiscal Year 2027 Results",
 "Revenue increases 8% to $348 million; Gross profit increases 16% to a record $137 million",
 "Income from operations increases 20% to $37.2 million; Adjusted EBITDA* also increases 20% to a record $45.4 million"
].join("\n");
const result=extract({...base,text});
assert.equal(result.status,"CLAIMS_EXTRACTED");
assert.equal(result.claims.length,4);
assert.equal(result.claims.find(x=>x.metric==="revenue").reportedValueUsdMillions,348);
assert.equal(result.claims.find(x=>x.metric==="operating_income").reportedGrowthPct,20);
assert.equal(result.claims.find(x=>x.metric==="adjusted_ebitda").reportedValueUsdMillions,45.4);
assert.equal(result.claims.every(x=>x.status==="ISSUER_CLAIM_UNRECONCILED"),true);
assert.equal(result.comparablePeriodValidated,false);
assert.equal(result.gaapReconciled,false);
assert.equal(result.valuationAssessed,false);
assert.equal(result.recommendation,null);
assert.equal(result.executionEnabled,false);
const missing=extract({...base,text:"Filed earnings release. No supported headline claim."});
assert.equal(missing.status,"EVIDENCE_GAP");
assert.equal(missing.claims.length,0);
const duplicate=extract({...base,text:text+" Revenue increases 9% to $350 million"});
assert.equal(duplicate.status,"CONFLICTING_CLAIMS");
assert.equal(duplicate.claims.length,0);
const unsupported=extract({...base,text:"Revenue fell 20% to $100 million"});
assert.equal(unsupported.status,"EVIDENCE_GAP");
assert.throws(()=>extract({...base,filed:"2026-10-01",text}));
assert.throws(()=>extract({...base,sourceUrl:"https://example.org/fake",text}));
assert.throws(()=>extract({...base,text:"x".repeat(250001)}));
console.log("SEC 8-K headline claim extraction evidence-only regression passed.");
