import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { evaluateAcceleratedGrowthCandidate } from "@/lib/discovery/accelerated-growth/evaluate";
import type { AgDiscoveryCandidate } from "@/lib/discovery/accelerated-growth/discovery";
import { researchAgCatalyst } from "@/lib/discovery/accelerated-growth/catalyst-research";
import { researchAgDeepCandidate } from "@/lib/discovery/accelerated-growth/deep-research";
import { getAgValuationSnapshot, type AgValuationSnapshot } from "@/lib/discovery/accelerated-growth/valuation-snapshot";
import { runAgCommittee } from "@/lib/discovery/accelerated-growth/committee";
import { assessAgPriceDiscipline } from "@/lib/discovery/accelerated-growth/price-discipline";
import { fingerprintAgInput, AG_RESEARCH_FINGERPRINT_VERSION } from "@/lib/discovery/accelerated-growth/research-fingerprint";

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

async function runPilot(
  request: NextRequest,
  params: URLSearchParams,
  saveAttemptId: string | null = null,
) {
  const db = await createClient();
  const { data: { user }, error } = await db.auth.getUser();
  if (error || !user) return NextResponse.json({
    error: "AUTH_REQUIRED", executionEnabled: false,
  }, { status: 401, headers });

  const requestedSymbol = (params.get("symbol") ?? "").trim().toUpperCase();
  const runId = (params.get("runId") ?? "").trim();
  if (params.get("run") !== "1" ||
      (!pilot.has(requestedSymbol) && requestedSymbol !== "AUTO")) {
    return NextResponse.json({
      error: "EXPLICIT_COMMITTEE_PILOT_REQUIRED",
      instruction: "Use ?run=1&symbol=AMAT (or ADI or ALAB), or run=1&symbol=AUTO&runId=<completed-shadow-run-id> for one independently discovered stock.",
      executionEnabled: false,
    }, { status: 400, headers });
  }
  let symbol = requestedSymbol;
  let source: {method: "FIXED_SYMBOL_PILOT"|"INDEPENDENT_SHADOW_ADVANCE";runId:string|null;checkpointScore:number|null} = {
    method: "FIXED_SYMBOL_PILOT", runId:null, checkpointScore:null,
  };
  // AUTO is selected exclusively from the authenticated user's completed,
  // frozen 22-vs-22 Discovery run. Browser symbols cannot bypass this step.
  if (requestedSymbol === "AUTO") {
    if (!/^[0-9a-f-]{36}$/i.test(runId)) return NextResponse.json({
      error: "COMPLETED_DISCOVERY_RUN_ID_REQUIRED", executionEnabled:false,
    }, {status:400,headers});
    const {data:run,error:runError}=await db.from("ag_discovery_shadow_runs")
      .select("id,status,method").eq("id",runId).eq("user_id",user.id).maybeSingle();
    if (runError || !run || run.status !== "complete" ||
        run.method !== "AG_SECTOR_DIVERSIFIED_FUNDAMENTAL_SAMPLE_V1")
      return NextResponse.json({
        error:"COMPLETED_DISCOVERY_RUN_REQUIRED",executionEnabled:false,
      },{status:422,headers});
    const {data:rows,error:rowsError}=await db.from("ag_discovery_shadow_checkpoints")
      .select("cohort,symbol,status,score").eq("run_id",runId).eq("user_id",user.id);
    if (rowsError || !rows || rows.length !== 44 ||
        rows.some(row=>row.status!=="complete") ||
        rows.filter(row=>row.cohort==="shadow").length!==22 ||
        rows.filter(row=>row.cohort==="incumbent").length!==22)
      return NextResponse.json({
        error:"DISCOVERY_CHECKPOINTS_INCOMPLETE",executionEnabled:false,
      },{status:422,headers});
    const rankRaw=params.get("rank")??"1";
    const rank=Number(rankRaw);
    if(!/^[1-5]$/.test(rankRaw)||!Number.isInteger(rank))
      return NextResponse.json({error:"SHADOW_RANK_OUT_OF_RANGE",executionEnabled:false},
        {status:400,headers});
    const qualified=rows.filter(row=>row.cohort==="shadow" &&
        row.score && typeof row.score==="object" &&
        (row.score as {status?:unknown}).status==="ADVANCE" &&
        typeof (row.score as {total?:unknown}).total==="number" &&
        Number.isFinite((row.score as {total:number}).total) &&
        typeof row.symbol==="string" && /^[A-Z][A-Z0-9.-]{0,9}$/.test(row.symbol))
      .sort((a,b)=>(b.score as {total:number}).total -
        (a.score as {total:number}).total || a.symbol.localeCompare(b.symbol));
    if (!qualified.length) return NextResponse.json({
      error:"NO_INDEPENDENT_SHADOW_ADVANCE",
      researchGate:"NO_QUALIFIED_DISCOVERY_CANDIDATE",
      shadowEvaluated:22,committeeDecisionsIssued:0,
      persisted:false,executionEnabled:false,
    },{status:422,headers});
    const selected=qualified[rank-1];
    if(!selected) return NextResponse.json({
      error:"SHADOW_ADVANCE_RANK_UNAVAILABLE",availableAdvanceCount:qualified.length,
      committeeDecisionsIssued:0,persisted:false,executionEnabled:false,
    },{status:422,headers});
    symbol=selected.symbol;
    source={method:"INDEPENDENT_SHADOW_ADVANCE",runId,
      checkpointScore:(selected.score as {total:number}).total};
  }
  try {
    // Retrieve quote, SEC share evidence, and four-quarter financial periods
    // before incurring extra model research calls.
    const valuation = await getAgValuationSnapshot(symbol);
    const blockers = assessPilotValuation(valuation, Date.now());
    if (blockers.length > 0) {
      return NextResponse.json({
        symbol, source, error: "VALUATION_EVIDENCE_NOT_READY", blockers,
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
        symbol, source, error: "CANDIDATE_NO_LONGER_ADVANCE",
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
        symbol, source, researchGate: "STOP_NO_SUPPORTED_CATALYST",
        committeeDecisionsIssued: 0, persisted: false, executionEnabled: false,
      }, { status: 422, headers });
    }
    const deepResearch = await researchAgDeepCandidate(researchCandidate, catalyst, null);
    if (deepResearch.researchStatus !== "PROCEED") {
      return NextResponse.json({
        symbol, source, researchGate: deepResearch.researchStatus,
        committeeDecisionsIssued: 0, persisted: false, executionEnabled: false,
      }, { status: 422, headers });
    }

    // A BUY label is only a hypothetical ownership-merit research output.
    // The deterministic engine, authorization, allocation and execution
    // are intentionally NOT imported or invoked.
    const researchFingerprints = {
      version: AG_RESEARCH_FINGERPRINT_VERSION,
      // Economic facts can remain identical while a fresh AI dossier changes.
      valuationEconomicFactsSha256: fingerprintAgInput({
        symbol, quotePrice:valuation.reconciliation.quotePrice,
        quoteTimestamp:valuation.reconciliation.quoteTimestamp,
        marketCap:valuation.marketCap,enterpriseValue:valuation.enterpriseValue,
        ttmRevenue:valuation.ttmRevenue,ttmNetIncome:valuation.ttmNetIncome,
        ttmFreeCashFlow:valuation.ttmFreeCashFlow,
        quarterEnds:valuation.ttmQuarterEnds,
        secShares:valuation.secReconciliation.sharesOutstanding,
        secShareDate:valuation.secReconciliation.shareCountDate,
        cash:valuation.reconciliation.balanceSheetCash,
        debt:valuation.reconciliation.balanceSheetDebt,
        balanceSheetDate:valuation.reconciliation.balanceSheetDate,
      }),
      fullValuationSha256: fingerprintAgInput(valuation),
      quantitativeSha256: fingerprintAgInput(candidate),
      catalystSha256: fingerprintAgInput(catalyst),
      deepResearchSha256: fingerprintAgInput(deepResearch),
      // A digest is a comparison aid, not a provenance or source-verification stamp.
    };
    const committee = await runAgCommittee(deepResearch, valuation);
    const priceDiscipline = committee.decision === "BUY"
      ? assessAgPriceDiscipline(valuation, Date.now()) : null;

    // Optional POST-only summary persistence, AFTER independent Committee
    // adjudication. Never trust a browser-provided verdict or source artifact.
    let historySave: {status:"NOT_REQUESTED"|"SAVED"|"FAILED";id:string|null} = {
      status:"NOT_REQUESTED",id:null,
    };
    if (saveAttemptId) {
      const {data:saved,error:historyError}=await db.from("ag_research_pilot_history")
        .insert({
          user_id:user.id,attempt_id:saveAttemptId,symbol,
          source_method:source.method,source_run_id:source.runId,
          verdict:committee.decision,evidence_quality:committee.valuationDataQuality,
          quote_price:valuation.reconciliation.quotePrice,
          quote_timestamp:valuation.reconciliation.quoteTimestamp,
          research_generated_at:new Date().toISOString(),
          committee_model:committee.model,committee_prompt_version:committee.promptVersion,
          fingerprint_version:researchFingerprints.version,
          economic_facts_hash:researchFingerprints.valuationEconomicFactsSha256,
          full_valuation_hash:researchFingerprints.fullValuationSha256,
          quantitative_hash:researchFingerprints.quantitativeSha256,
          catalyst_hash:researchFingerprints.catalystSha256,
          deep_research_hash:researchFingerprints.deepResearchSha256,
          price_preflight_status:priceDiscipline?.status??null,
        }).select("id").single();
      historySave=historyError||!saved?{status:"FAILED",id:null}:
        {status:"SAVED",id:saved.id};
    }
    return NextResponse.json({
      symbol, generatedAt: new Date().toISOString(), source,
      cohort: source.method==="FIXED_SYMBOL_PILOT" ? ["AMAT", "ADI", "ALAB"] : ["independent-shadow"],
      method: "AG_DISCOVERY_COMMITTEE_READONLY_V2",
      quantitativeScore: candidate.score.total,
      catalystStatus: catalyst.catalystStatus, deepResearchGate: deepResearch.researchStatus,
      valuation, committee, priceDiscipline, researchFingerprints,
      historySave: historySave,
      decisionStatus: "HYPOTHETICAL_RESEARCH_ONLY",
      portfolioEligible: false, executionEnabled: false, persisted: false,
      caveat: "Committee BUY is NOT a persisted investment decision or permission to size or execute trades. Verify all source claims, quote dates, and fiscal periods before any investment action.",
    }, { headers });
  } catch {
    return NextResponse.json({
      symbol, source, error: "AG_COMMITTEE_PILOT_INCOMPLETE",
      detail: "One or more vendor or model stages failed. No partial Committee decision is accepted.",
      persisted: false, executionEnabled: false,
    }, { status: 503, headers });
  }
}

/** Existing GET is strictly read-only, including the research history. */
export async function GET(request: NextRequest) {
  return runPilot(request, request.nextUrl.searchParams);
}

/** Explicit opt-in to a new live research run AND saving its small summary.
 * No browser evidence, Committee label, hashes or portfolio actions are accepted.
 */
export async function POST(request: NextRequest) {
  if (!request.headers.get("content-type")?.includes("application/json"))
    return NextResponse.json({error:"JSON_BODY_REQUIRED",executionEnabled:false},
      {status:415,headers});
  const input=await request.json().catch(()=>null) as {
    action?:unknown;symbol?:unknown;rank?:unknown;runId?:unknown;attemptId?:unknown;
  }|null;
  if (!input || input.action!=="run_and_save" ||
      typeof input.symbol!=="string" ||
      typeof input.attemptId!=="string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.attemptId))
    return NextResponse.json({error:"EXPLICIT_SAVE_ACTION_AND_UUID_REQUIRED",
      executionEnabled:false},{status:400,headers});
  const params=new URLSearchParams({run:"1",symbol:input.symbol});
  if (input.runId!==undefined) {
    if (typeof input.runId!=="string")
      return NextResponse.json({error:"INVALID_DISCOVERY_RUN_ID",executionEnabled:false},
        {status:400,headers});
    params.set("runId",input.runId);
  }
  if (input.rank!==undefined) {
    if (typeof input.rank!=="string"&&typeof input.rank!=="number")
      return NextResponse.json({error:"INVALID_SHADOW_RANK",executionEnabled:false},
        {status:400,headers});
    params.set("rank",String(input.rank));
  }
  return runPilot(request,params,input.attemptId);
}
