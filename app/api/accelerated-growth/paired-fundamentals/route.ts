import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { runAcceleratedGrowthDiscovery } from "@/lib/discovery/accelerated-growth/discovery";
import { evaluateAcceleratedGrowthCandidate } from "@/lib/discovery/accelerated-growth/evaluate";
import { compareAgPairedFundamentals } from "@/lib/discovery/accelerated-growth/paired-fundamentals";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };

/**
 * Explicit, authenticated, non-persistent research diagnostic.
 * Runs a normal Discovery (vendor requests) PLUS exactly five omitted-name
 * evaluations. No Committee, watchlist, portfolio or trade operations.
 */
export async function GET(request: NextRequest) {
  const db = await createClient();
  const { data: { user }, error } = await db.auth.getUser();
  if (error || !user) {
    return NextResponse.json({ error: "AUTH_REQUIRED", executionEnabled: false }, { status: 401, headers });
  }
  if (request.nextUrl.searchParams.get("run") !== "1") {
    return NextResponse.json({
      error: "EXPLICIT_MANUAL_RUN_REQUIRED",
      instruction: "Use ?run=1 to initiate a bounded, read-only vendor-funded comparison.",
      executionEnabled: false,
    }, { status: 400, headers });
  }

  try {
    const discovery = await runAcceleratedGrowthDiscovery();
    if (discovery.rateLimited || discovery.stoppedEarly || discovery.errors.length > 0) {
      return NextResponse.json({
        error: "DISCOVERY_INCOMPLETE",
        rateLimited: discovery.rateLimited, stoppedEarly: discovery.stoppedEarly,
        errorCount: discovery.errors.length,
        executionEnabled: false,
      }, { status: 503, headers });
    }
    const omitted = discovery.candidateCoverage.shadowComparisonSymbols;
    const eligibleIncumbents = discovery.candidates.filter(c => c.score.status === "ADVANCE");
    if (omitted.length !== 5 || eligibleIncumbents.length < 5) {
      return NextResponse.json({
        error: "COHORT_INCOMPLETE",
        omittedCount: omitted.length,
        eligibleIncumbentCount: eligibleIncumbents.length,
        executionEnabled: false,
      }, { status: 422, headers });
    }

    // Sequential to avoid surprising additional provider concurrency.
    const evaluatedOmitted = [];
    for (const symbol of omitted) {
      const evaluated = await evaluateAcceleratedGrowthCandidate(symbol);
      evaluatedOmitted.push(evaluated);
    }
    const report = compareAgPairedFundamentals({
      incumbentCandidates: discovery.candidates,
      omittedSymbols: omitted,
      evaluatedOmitted,
    });

    return NextResponse.json({
      ...report,
      generatedAt: new Date().toISOString(),
      provenance: "LIVE_VENDOR_RESPONSES_WITH_UNVERIFIED_UNDERLYING_FILING_AS_OF_DATES",
      universeCount: discovery.universeCount,
      eligibleUniverseCount: discovery.eligibleUniverseCount,
      evaluatedIncumbentCount: discovery.evaluatedCount,
      candidateCoverage: discovery.candidateCoverage,
      cohortManifest: { incumbent: report.incumbent.map(c => c.symbol), omitted: omitted },
      persisted: false,
    }, { headers });
  } catch {
    return NextResponse.json({
      error: "AG_PAIRED_EVALUATION_FAILED",
      detail: "A vendor or evidence error prevented a complete comparison. No partial comparison is accepted.",
      executionEnabled: false,
    }, { status: 503, headers });
  }
}
