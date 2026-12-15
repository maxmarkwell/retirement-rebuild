import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { evaluateAcceleratedGrowthCandidate } from "@/lib/discovery/accelerated-growth/evaluate";
import type { AgDiscoveryCandidate } from "@/lib/discovery/accelerated-growth/discovery";
import { researchAgCatalyst } from "@/lib/discovery/accelerated-growth/catalyst-research";
import { researchAgDeepCandidate } from "@/lib/discovery/accelerated-growth/deep-research";
import { getAgValuationSnapshot, type AgValuationSnapshot } from "@/lib/discovery/accelerated-growth/valuation-snapshot";
import { runAgCommittee } from "@/lib/discovery/accelerated-growth/committee";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
const headers = { "Cache-Control": "private, no-store" };
const pilot = new Set(["AMAT", "ADI", "ALAB"]);
const maximumQuoteAgeMs = 72 * 60 * 60 * 1000;

/**
 * A bounded, one-symbol-per-request research-only Committee experiment.
 * No persistence, portfolio writes, BUY sizing, trade execution or order path.
 * No trust is placed in a browser-supplied prior research artifact.
 */
function assessPilotValuation(snapshot: AgValuationSnapshot, nowMs: number): string[] {
  const reasons: string[] = [];
  const quoteTime = snapshot.reconciliation.quoteTimestamp
    ? Date.parse(snapshot.reconciliation.quoteTimestamp) : NaN;
  if (!Number.isFinite(quoteTime) || quoteTime > nowMs + 5 * 60_000 ||
      nowMs - quoteTime > maximumQuoteAgeMs) reasons.push("QUOTE_STALE_OR_UNDATED");
  if (snapshot.reconciliation.quotePrice == null || snapshot.reconciliation.quotePrice <= 0 ||
      snapshot.marketCap == null || snapshot.marketCap <= 0) reasons.push("MARKET_PRICE_OR_CAP_UNAVAILABLE");
  if (snapshot.secReconciliation.status !== "CONSISTENT") reasons.push("SEC_SHARE_RECONCILIATION_UNVERIFIED_OR_MISMATCH");
  if (snapshot.reconciliation.marketCapStatus !== "MATCH") reasons.push("VENDOR_MARKET_CAP_UNVERIFIED_OR_MISMATCH");
  if (snapshot.reconciliation.enterpriseValueStatus !== "MATCH") reasons.push("ENTERPRISE_VALUE_UNVERIFIED_OR_MISMATCH");
  if (snapshot.ttmRevenue == null || snapshot.ttmRevenue <= 0 ||
      snapshot.ttmNetIncome == null) reasons.push("TTM_FINANCIALS_INCOMPLETE");
  if (snapshot.ttmFreeCashFlow == null) reasons.push("TTM_FCF_INCOMPLETE");
  if (snapshot.limitations.some(value => /FCF_COMPONENT_MISMATCH|FCF_COMPONENT_INCOMPLETE|CASH_CONVERSION_REVIEW/.test(value)))
    reasons.push("FCF_RECONCILIATION_REQUIRES_REVIEW");
  return reasons;
}

export async function GET(request: NextRequest) {
  const db = await createClient();
  const { data: { user }, error } = await db.auth.getUser();
  if (error || !user) return NextResponse.json({
    error: "AUTH_REQUIRED", executionEnabled: false,
  }, { status: 401, headers });

  const symbol = (request.nextUrl.searchParams.get("symbol") ?? "").trim().toUpperCase();
  if (request.nextUrl.searchParams.get("run") !== "1" || !pilot.has(symbol)) {
    return NextResponse.json({
      error: "EXPLICIT_SINGLE_SYMBOL_COMMITTEE_PILOT_REQUIRED",
      instruction: "Use ?run=1&symbol=AMAT (or ADI or ALAB) to perform one read-only comparison.",
      executionEnabled: false,
    }, { status: 400, headers });
  }
  try {
    // Retrieve quote, SEC share evidence, and four-quarter financial periods
    // before incurring extra model research calls.
    const valuation = await getAgValuationSnapshot(symbol);
    const blockers = assessPilotValuation(valuation, Date.now());
    if (blockers.length > 0) {
      return NextResponse.json({
        symbol, error: "VALUATION_EVIDENCE_NOT_READY", blockers,
        snapshotVersion: valuation.version,
        quoteTimestamp: valuation.reconciliation.quoteTimestamp,
        secShareStatus: valuation.secReconciliation.status,
        enterpriseValueDiagnostic: {
          vendorEnterpriseValueUsd: valuation.enterpriseValue,
          reconstructedEnterpriseValueUsd: valuation.reconciliation.computedEnterpriseValue,
          differencePct: valuation.reconciliation.enterpriseValueDifferencePct,
          status: valuation.reconciliation.enterpriseValueStatus,
          vendorMarketCapUsd: valuation.marketCap,
          balanceSheetDebtUsd: valuation.reconciliation.balanceSheetDebt,
          balanceSheetCashUsd: valuation.reconciliation.balanceSheetCash,
          balanceSheetDate: valuation.reconciliation.balanceSheetDate,
          quoteTimestamp: valuation.reconciliation.quoteTimestamp,
          explanation: "Vendor EV may be calculated for a different effective date or include leases, minority interest and other adjustments absent from this simplified market-cap-plus-debt-minus-cash reconstruction. Mismatch is unresolved and is not a BUY or REJECT.",
        },
        limitations: valuation.limitations,
        committeeDecisionsIssued: 0, persisted: false, executionEnabled: false,
      }, { status: 422, headers });
    }

    const candidate = await evaluateAcceleratedGrowthCandidate(symbol);
    if (!candidate.acceleration.dataQuality.eligibleForScoring || candidate.score.status !== "ADVANCE") {
      return NextResponse.json({
        symbol, error: "CANDIDATE_NO_LONGER_ADVANCE",
        quantitativeStatus: candidate.score.status,
        quantitativeDiagnostic: {
          eligibility: candidate.acceleration.dataQuality,
          revenueTrajectoryPoints: candidate.acceleration.revenueTrajectory.pointCount,
          operatingMarginTrajectoryPoints: candidate.acceleration.operatingMarginTrajectory.pointCount,
          freeCashFlowMarginTrajectoryPoints: candidate.acceleration.freeCashFlowMarginTrajectory.pointCount,
          latestFourQuarterFcf: candidate.acceleration.quarters.slice(0,4).map(q=>({
            quarterEnd:q.date,
            hasDateMatchedFcf:q.freeCashFlowMargin!==null,
            hasRevenue:q.revenue!==null,
            hasOperatingIncome:q.operatingIncome!==null,
          })),
          missingChecks: [
            ...(candidate.acceleration.quarters.length<8?["FEWER_THAN_8_INCOME_QUARTERS"]:[]),
            ...(candidate.acceleration.revenueTrajectory.pointCount<4?["FEWER_THAN_4_YOY_REVENUE_GROWTH_POINTS"]:[]),
            ...(candidate.acceleration.operatingMarginTrajectory.pointCount<3?["FEWER_THAN_3_OPERATING_MARGIN_POINTS"]:[]),
            ...(candidate.acceleration.freeCashFlowMarginTrajectory.pointCount<3?["FEWER_THAN_3_FCF_MARGIN_POINTS"]:[]),
            ...(candidate.acceleration.quarters.slice(0,4).some(q=>q.freeCashFlowMargin===null)?["LATEST_FOUR_QUARTERS_DATE_MATCHED_FCF_INCOMPLETE"]:[]),
            ...(!candidate.acceleration.dataQuality.hasQuarterlyIncome?["QUARTERLY_INCOME_UNAVAILABLE"]:[]),
            ...(!candidate.acceleration.dataQuality.hasQuarterlyCashFlow?["QUARTERLY_CASH_FLOW_UNAVAILABLE"]:[]),
          ],
          quantitativeScore: candidate.score.total,
          baselineStatus: candidate.score.baselineStatus,
          qualificationPath: candidate.score.qualificationPath,
          scoreComponents: candidate.score.components,
        },
        committeeDecisionsIssued: 0, persisted: false, executionEnabled: false,
      }, { status: 422, headers });
    }
    const researchCandidate: AgDiscoveryCandidate = {
      ...candidate, selectorScore: 0, sector: null, industry: null,
    };
    const catalyst = await researchAgCatalyst(researchCandidate);
    if (catalyst.catalystStatus === "NOT_FOUND") {
      return NextResponse.json({
        symbol, researchGate: "STOP_NO_SUPPORTED_CATALYST",
        committeeDecisionsIssued: 0, persisted: false, executionEnabled: false,
      }, { status: 422, headers });
    }
    const deepResearch = await researchAgDeepCandidate(researchCandidate, catalyst, null);
    if (deepResearch.researchStatus !== "PROCEED") {
      return NextResponse.json({
        symbol, researchGate: deepResearch.researchStatus,
        committeeDecisionsIssued: 0, persisted: false, executionEnabled: false,
      }, { status: 422, headers });
    }

    // A BUY label is only a hypothetical ownership-merit research output.
    // The deterministic engine, authorization, allocation and execution
    // are intentionally NOT imported or invoked.
    const committee = await runAgCommittee(deepResearch, valuation);
    return NextResponse.json({
      symbol, generatedAt: new Date().toISOString(),
      cohort: ["AMAT", "ADI", "ALAB"], method: "AG_INDEPENDENT_COMMITTEE_READONLY_V1",
      quantitativeScore: candidate.score.total,
      catalystStatus: catalyst.catalystStatus, deepResearchGate: deepResearch.researchStatus,
      valuation, committee,
      decisionStatus: "HYPOTHETICAL_RESEARCH_ONLY",
      portfolioEligible: false, executionEnabled: false, persisted: false,
      caveat: "Committee BUY is NOT a persisted investment decision or permission to size or execute trades. Verify all source claims, quote dates, and fiscal periods before any investment action.",
    }, { headers });
  } catch {
    return NextResponse.json({
      error: "AG_COMMITTEE_PILOT_INCOMPLETE",
      detail: "One or more vendor or model stages failed. No partial Committee decision is accepted.",
      persisted: false, executionEnabled: false,
    }, { status: 503, headers });
  }
}
