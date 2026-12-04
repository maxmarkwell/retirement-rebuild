const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
const path = "lib/discovery/accelerated-growth/equity-cash-hurdle.ts";
const source = fs.readFileSync(path, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText;
const moduleExports = {};
vm.runInNewContext(compiled, { exports: moduleExports });
const { assessAgEquityCashHurdles } = moduleExports;
function build(symbol, marketCapUsd, latestAnnualReportedFreeCashFlowUsd, fiscalYear = "2026") {
  return assessAgEquityCashHurdles({
    symbol, marketCapUsd, latestAnnualReportedFreeCashFlowUsd, fiscalYear
  });
}
const caseOf = (r, annualReturn, multiple) => r.rows.find(
  x => x.priceReturnAnnualizedPct === annualReturn &&
    x.hypotheticalExitEquityPriceToFcf === multiple
);
const lrcx = build("LRCX", 263.4946463e9, 6.537364e9);
// LRCX values are a known arithmetic fixture. The actual integration receives
// the latest FMP ANNUAL value, not this historical TTM comparison figure.
assert.equal(lrcx.status, "ILLUSTRATIVE_PRICE_HURDLE");
assert.equal(lrcx.rows.length, 9);
assert.ok(Math.abs(caseOf(lrcx,10,25).requiredTerminalAnnualLeveredFcfUsd/1e9-14.028455)<.00001);
assert.ok(Math.abs(caseOf(lrcx,10,25).multipleOfReportedAnnualFcf-2.145889)<.00001);
assert.equal(lrcx.recommendation, null);
assert.equal(lrcx.rankedByEconomics, false);
assert.equal(lrcx.thesisPathQualified, false);
assert.equal(lrcx.executionEnabled, false);
// At identical operating assumptions, higher stock price must demand more cash.
const moreExpensive = build("LRCX", 1.2*263.4946463e9, 6.537364e9);
assert.ok(caseOf(moreExpensive,10,25).requiredTerminalAnnualLeveredFcfUsd >
          caseOf(lrcx,10,25).requiredTerminalAnnualLeveredFcfUsd);
assert.ok(caseOf(lrcx,15,25).requiredTerminalAnnualLeveredFcfUsd >
          caseOf(lrcx,10,25).requiredTerminalAnnualLeveredFcfUsd);
assert.ok(caseOf(lrcx,10,20).requiredTerminalAnnualLeveredFcfUsd >
          caseOf(lrcx,10,30).requiredTerminalAnnualLeveredFcfUsd);
// Missing/negative FCF must NOT imply a zero-valued business, REJECT, or
// fabricated positive growth rate. Dollar hurdle still calculable.
for (const symbol of ["FTK","CTRI"]) {
  const negative = build(symbol, 2e9, -20e6);
  assert.equal(negative.rows.length, 9);
  assert.equal(negative.baselineHistoricalFcfPositive, false);
  assert.equal(caseOf(negative,10,25).multipleOfReportedAnnualFcf, null);
  assert.equal(caseOf(negative,10,25).impliedAnnualFcfGrowthPct, null);
}
const amat = build("AMAT", 250e9, 5e9);
assert.equal(amat.rows.length, 9);
assert.equal(amat.recommendation, null);
assert.equal(amat.thesisPathQualified, false);
// Vendor market value absent yields honest no-price-hurdle status.
const unavailable = build("MISSING",null,null,null);
assert.equal(unavailable.status, "MARKET_VALUE_UNAVAILABLE");
assert.equal(unavailable.rows.length, 0);
assert.throws(() => build("BAD!", 5e9, 2e9));
assert.throws(() => build("INF", Infinity, 2e9));
assert.throws(() => build("NAN", 5e9, NaN));
const evaluator = fs.readFileSync("lib/discovery/accelerated-growth/evaluate.ts","utf8");
assert.match(evaluator, /economicCashHurdle: assessAgEquityCashHurdles/);
assert.match(evaluator, /latestAnnualReportedFreeCashFlowUsd: fundamentals\.freeCashFlow != null/);
const selection = fs.readFileSync("lib/discovery/accelerated-growth/discovery.ts","utf8");
assert.doesNotMatch(selection, /economicCashHurdle|assessAgEquityCashHurdles/);
assert.doesNotMatch(source, /fetch\(|\.from\(|getOpenAIClient|executeTransactions|InvestmentCommittee/);
console.log("AG read-only price-implied equity cash hurdle tests passed; production selection unchanged.");
