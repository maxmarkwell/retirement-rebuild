const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),ts=require("typescript");
const path="lib/discovery/accelerated-growth/sec-8k-exhibit-bridge.ts";
const compiled=ts.transpileModule(fs.readFileSync(path,"utf8"),
 {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const e={};vm.runInNewContext(compiled,{exports:e,Date});
const cik=1005731,accn="0001437749-26-038838";
const index="<html><table>"+
 '<tr><td>8-K</td><td><a href="idt8k.htm">cover</a></td><td>8-K</td></tr>'+
 '<tr><td>Exhibit 99.1</td><td><a href="ex_998326.htm">Earnings release</a></td><td>EX-99.1</td></tr>'+
 '<tr><td>Other</td><td><a href="ex_998327.htm">Other</a></td><td>EX-99.2</td></tr>'+
 "</table></html>";
const item=e.selectSecEarningsExhibit(cik,accn,index);
assert.equal(item.filename,"ex_998326.htm");
assert.equal(item.sourceUrl,"https://www.sec.gov/Archives/edgar/data/1005731/000143774926038838/ex_998326.htm");
assert.ok(e.secFilingIndexUrl(cik,accn).endsWith("/0001437749-26-038838-index.htm"));
// Real EDGAR example: IDT 8-K of Dec 3, 2026 has a -index.htm URL,
// and its EX-99.1 document is ex_998326.htm.
assert.equal(e.secFilingIndexUrl(cik,accn),
 "https://www.sec.gov/Archives/edgar/data/1005731/000143774926038838/0001437749-26-038838-index.htm");
const absoluteIndex=index.replace('href="ex_998326.htm"',
 'href="/Archives/edgar/data/1005731/000143774926038838/ex_998326.htm"');
assert.equal(e.selectSecEarningsExhibit(cik,accn,absoluteIndex).filename,"ex_998326.htm");
const foreignIndex=index.replace('href="ex_998326.htm"',
 'href="/Archives/edgar/data/1005731/000143774926038839/ex_998326.htm"');
assert.equal(e.selectSecEarningsExhibit(cik,accn,foreignIndex),null);
const hostileIndex=index.replace('href="ex_998326.htm"',
 'href="https://attacker.example/ex_998326.htm"');
assert.equal(e.selectSecEarningsExhibit(cik,accn,hostileIndex),null);
assert.equal(e.selectSecEarningsExhibit(cik,accn,index.replace("EX-99.1","EX-99.2")),null);
assert.equal(e.selectSecEarningsExhibit(cik,accn,index.replace('ex_998326.htm','https://attacker.example/evil.htm')),null);
assert.equal(e.selectSecEarningsExhibit(cik,accn,index.replace("</table>",'<tr><td><a href="other.htm">other</a></td><td>EX-99.1</td></tr></table>')),null);
assert.throws(()=>e.secFilingIndexUrl(cik,"../bad"));
assert.throws(()=>e.selectSecEarningsExhibit(cik,accn,"x".repeat(1_000_001)));
const html='<html><style>Revenue increases 99% to $999 million</style>'+
 '<script>bad()</script><h1>Quarter ended October 31, 2026</h1>'+
 '<p>Revenue increases 8% to $348 million &amp; gross profit increases 16% to $137 million</p>'+
 '<p>Adjusted EBITDA* also increases 20% to $45.4 million</p></html>';
const normalized=e.normalizeSecEarningsHtml(html);
assert.equal(normalized.includes("999 million"),false);
assert.ok(normalized.includes("Revenue increases 8%"));
assert.ok(normalized.includes("& gross profit"));
assert.equal(e.findSecReportedQuarterEnd(normalized,"2026-12-03"),"2026-10-31");
assert.equal(e.findSecReportedQuarterEnd("Quarter ended January 31, 2027","2026-12-03"),null);
assert.equal(e.findSecReportedQuarterEnd("Quarter ended February 30, 2026","2026-12-03"),null);
assert.equal(e.findSecReportedQuarterEnd("Fiscal Q1 2027 results","2026-12-03"),null);
assert.equal(e.findSecReportedQuarterEnd("Quarter ended October 31, 2026; quarter ended July 31, 2026","2026-12-03"),null);
const route=fs.readFileSync("app/api/accelerated-growth/sec-shadow-opportunity-probe/route.ts","utf8");
assert.match(route,/selectSecEarningsExhibit\(cik,accession,index\)/);
assert.match(route,/findSecReportedQuarterEnd\(plainText,newest.filed\)/);
assert.match(route,/extractAg8kHeadlines\(\{issuer:candidate.symbol/);
assert.match(route,/secRequestsMax:13/);
assert.match(route,/paidVendorRequests:0/);
assert.match(route,/transactionsWritten:false/);
assert.match(route,/executionEnabled:false/);
assert.doesNotMatch(route,/FMP_API_KEY|executeTransactions/);
const ui=fs.readFileSync("components/ag-sec-shadow-probe.tsx","utf8");
assert.match(ui,/Unreconciled 8-K exhibit claims/);
console.log("SEC EX-99.1 bounded exhibit bridge and no-trade contract passed.");
