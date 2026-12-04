# LRCX | Charter-based growth feasibility and conditional valuation
**Research date:** December 4, 2026. **Status:** Research hypothesis, not an Investment Committee decision, forecast or trading authorization. **Prior dossier:** [First economic triage](./AG_FIRST_ECONOMIC_TRIAGE_2026-12-04.md).

## 1. Decision question

Can Lam Research's operating growth and sustainable shareholder cash generation plausibly exceed the expectations embedded in a **December 3, 2026 price of $210.94**? We explicitly test the downside if semiconductor equipment spending or valuation multiples disappoint. We are not treating quantitative AG ADVANCE (76.3) as an investment BUY.

## 2. Verified operating evidence and dated forecasts

- SEC earnings release October 21, 2026: September 27, 2026 quarterly revenue **$8.219418 billion**; GAAP gross margin **52.3%**; GAAP operating margin **40.0%**; net income **$2.753138 billion**. **December 27 quarter guidance midpoint $8.60 billion revenue (±$0.40B)**, gross margin **52.5% (±1 percentage point)**, operating margin **40.5% (±1 percentage point)**, diluted shares **1.253 billion**. Source: https://www.sec.gov/Archives/edgar/data/707549/000070754926000052/lrcx_exhibitx991xq1x2027.htm
- Trailing revenue through September 2026 **$26.127935 billion**, reconstructed FY2026 revenue $23.232690B + September 2026 revenue $8.219418B - September 2025 revenue $5.324173B. **Annualized December guidance midpoint $34.4B** is a *quarterly run-rate illustration only*, **not company annual guidance**. Never silently compare a full-year trailing measure and a recent run rate as if equivalent observations.
- SEMI July 14, 2026 *industry forecast*: WFE equipment sales **$143.9 billion in 2026**, projected growth **21.8% in 2027** and **14.1% in 2028** (approximately $175.3B and $200.0B, respectively). Figures refer to **WFE industry equipment sales** and are *not company revenue, guaranteed orders or an investment return projection*. Source: https://www.semi.org/en/semi-press-release/global-semiconductor-equipment-sales-forecast-to-reach-a-record-229-billion-dollars-in-2028-semi-reports
- Management October 21, 2026 call: expects **2026 systems revenue growth well over 40% year on year**, and projects **2027 WFE spending exceeding $200 billion**. That is a **more optimistic management estimate for a distinct period** than SEMI's July 2026 2027 industry forecast; do not combine the two as a coherent single growth path or treat management's market outlook as independent verification. Source: https://stockanalysis.com/stocks/lrcx/transcripts/718719-q1-2027/
- SEC quarterly cash-flow filing: September 2026 CFO **$3.497652B**, capex/intangibles **$0.257697B**; operating asset/liability cash inflows **$0.535413B**. This unusually strong quarter contained working-capital help; it cannot be safely extrapolated into a stable 39%-plus cash conversion assumption. China represented **35%** of September-quarter sales; restrictions, demand geography and mature-node spending are material variables. Source: https://www.sec.gov/Archives/edgar/data/707549/000070754926000054/lrcx-20260927.htm
- Existing SEC-derived trailing **CFO less capex/intangibles $6.537364B**, divided by trailing revenue $26.127935B gives approximately **25.0%** historical levered cash conversion. This is a diagnostic ratio, **not normalized owner FCF**. The ratio can move with working capital, tax, capital spending and cycles.

## 3. Conditional three-year price-return scenarios, NOT forecasts

**Why this model:** The existing research-only `ag-economics-kernel-v1` uses *unlevered* FCF and **enterprise** multiples. We do not have sufficiently verified normalized unlevered FCF plus prospective net debt to populate that model with evidence-based company scenarios. Instead, this section transparently tests an **equity P/levered-FCF** arithmetic sensitivity using actual historical inputs. It is **not** promoted as a decision-grade valuation.

**Anchor:** company quarterly *guidance midpoint* $8.60B × 4 = **$34.40B annualized revenue run rate** (not FY2027 forecast). Starting reference share price **$210.94** from December 3 close (see prior dated dossier); **1.249145B shares** from SEC September 27 reporting date (not contemporaneous). Three annual compounding periods, constant outstanding shares, **no dividends**, no buybacks, no financing/mergers, no capital structure changes. The compounded revenue growth, terminal **levered CFO-minus-capex / revenue** ratio and exit equity P/FCF multiples below are explicitly **analyst-selected stress assumptions for model sensitivity**, NOT management guidance or probabilities. No interim cash is modeled or added to exit equity.

Formula: `3-year annualized price return = ((($34.4B × (1+annual revenue growth)^3 × cash conversion × terminal P/FCF) / 1.249145B shares) / $210.94)^(1/3) - 1`.

| Conditional case | Revenue CAGR from *annualized guidance run rate* | Year-3 revenue | CFO-capex / revenue | Year-3 annual CFO-capex | Hypothetical exit P/FCF | Implied stock price | Price CAGR |
|---|---:|---:|---:|---:|---:|---:|---:|
| Adverse | 0% | $34.40B | 20% | $6.88B | 20× | **$110.16** | **−19.5%** |
| Base illustration | 12% | $48.33B | 25% | $12.08B | 25× | **$241.81** | **+4.7%** |
| Favorable | 20% | $59.44B | 30% | $17.83B | 30× | **$428.28** | **+26.6%** |

These cases are **not statistically estimated adverse/base/favorable probabilities**, fair values, investment recommendations, or implied stock returns after dividends; the 'base' label only identifies the middle assumption set. The risks of overstating a quarterly run rate, overestimating future conversion, and assigning a high terminal multiple all remain substantial. No single scenario establishes adequate compensation for downside. A downside of almost half the entry price is mechanically possible in the selected adverse case.

**Sensitivity to entry price:** Holding a modeled terminal price fixed, paying a higher price today lowers the annualized return; for illustration in the middle scenario, buying at $210.94 yields +4.7% annually, while the same $241.81 modeled endpoint at $180 costs less and would provide a higher annualized price return. This is a mechanical result, not an endorsement of an entry price.

## 4. Evidence challenges and decision boundary

1. **Industry growth vs share gain:** SEMI's forecast shows robust projected WFE growth, while management expects market outperformance; we need shipment/order and installed-base evidence that Lam can sustain 12% or 20% revenue growth from a highly elevated *guide* run rate for a further three years. **No 2029 WFE point estimate is verified** here.
2. **Cash conversion quality:** September 2026 generated $535M favorable working-capital change; distinguish sustainable profitability from quarter-specific cash movements. Compare historical conversion through weak cycles before assigning 25%-30% to future revenue.
3. **Multiple discipline:** 20×/25×/30× represent explicit stress-test alternatives, **not peer-calibrated or SEC-verified fair multiples**. Validate return hurdles at lower multiples as a conservative sensitivity.
4. **China and cycle:** 35% of revenue currently in China; export-control, local substitution, wafer-fab spending downcycle or customer concentration could reduce both future growth and valuation.
5. **Accounting and shares:** Verify adjusted cash/debt, diluted shares, prospective share repurchases, stock compensation and dividends before promoting to the enterprise/unlevered-FCF kernel or Committee.
6. **Next observable checkpoint:** quarter ending December 27, 2026 against published revenue $8.6B ±$0.4B and ~40.5% operating-margin guide, following subsequent release. Reassess *at the then-current price*, with retained original dated assumptions and no hindsight.

## 5. Research disposition

**ECONOMICS_REVIEW_REQUIRED**. LRCX is a high-quality operational growth **research candidate**, but the favorable business trajectory alone does not demonstrate attractive expected returns from $210.94. Even a strong illustrative 12%-from-current-run-rate revenue expansion and 25% cash conversion combined with a 25× terminal multiple yields only **~4.7% annualized price return** under the stated, imperfect model. This warrants a careful price-sensitive research decision, **not an automatic BUY or automatic REJECT**. Seek independently supported company growth, normal-cycle conversion and justifiable multiples before requesting adversarial Deep Research/Committee.

**Security boundary:** This file is documentation only. No financial-data vendor calls, portfolio or database mutations, sizing, trades, Committee decisions, or production selector changes are performed.
