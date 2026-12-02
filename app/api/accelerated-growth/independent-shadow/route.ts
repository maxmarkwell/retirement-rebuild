import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getDynamicDiscoveryUniverse } from "@/lib/discovery/dynamic-universe";
import { runAcceleratedGrowthDiscovery } from "@/lib/discovery/accelerated-growth/discovery";
import { evaluateAcceleratedGrowthCandidate } from "@/lib/discovery/accelerated-growth/evaluate";
import { buildAgIndependentShadowManifest, AG_INDEPENDENT_SHADOW_BUDGET } from "@/lib/discovery/accelerated-growth/independent-shadow";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
const headers = { "Cache-Control": "private, no-store" };

const isLimited = (error: unknown) => /429|rate limit|limit reach/i.test(
  error instanceof Error ? error.message : String(error),
);

/**
 * Explicit manual A/B experiment. No portfolio, research watch, Committee,
 * persistence, sizing, or execution imports. The incumbent Discovery is
 * untouched and the independent shadow consumes at most 22 evaluations.
 *
 * Invoking run=1 incurs vendor requests (up to ~44 evaluations in total).
 */
export async function GET(request: NextRequest) {
  const db = await createClient();
  const { data: { user }, error } = await db.auth.getUser();
  if (error || !user) return NextResponse.json({
    error: "AUTH_REQUIRED", executionEnabled: false,
  }, { status: 401, headers });
  if (request.nextUrl.searchParams.get("run") !== "1") {
    return NextResponse.json({
      status: "EXPLICIT_MANUAL_RUN_REQUIRED",
      instruction: "Add ?run=1 for one read-only, vendor-funded comparison. The run performs normal Discovery (~22 fundamental evaluations) plus up to 22 independent shadow evaluations.",
      shadowEvaluationCap: AG_INDEPENDENT_SHADOW_BUDGET,
      executionEnabled: false, persisted: false,
    }, { status: 400, headers });
  }

  try {
    // Freeze one universe for both selectors. Matching counts alone cannot
    // detect constituent drift between two independent screener fetches.
    const universe = await getDynamicDiscoveryUniverse();
    const incumbent = await runAcceleratedGrowthDiscovery({ universe });
    if (incumbent.rateLimited || incumbent.stoppedEarly || incumbent.errors.length > 0 ||
        incumbent.evaluatedCount !== incumbent.preselectedCount) {
      return NextResponse.json({
        error: "INCUMBENT_DISCOVERY_INCOMPLETE",
        incumbentCount: incumbent.evaluatedCount,
        incumbentErrors: incumbent.errors.length,
        rateLimited: incumbent.rateLimited, stoppedEarly: incumbent.stoppedEarly,
        executionEnabled: false, persisted: false,
      }, { status: 503, headers });
    }

    const manifest = buildAgIndependentShadowManifest(
      universe, incumbent.candidates.map(c => c.symbol),
    );
    if (!manifest.complete || manifest.incumbentCount !== incumbent.evaluatedCount ||
        manifest.eligibleUniverseCount !== incumbent.eligibleUniverseCount) {
      return NextResponse.json({
        error: "COHORT_MANIFEST_INCOMPLETE_OR_UNIVERSE_DRIFT",
        manifest, incumbentEligibleCount: incumbent.eligibleUniverseCount,
        incumbentCount: incumbent.evaluatedCount,
        executionEnabled: false, persisted: false,
      }, { status: 422, headers });
    }

    const shadow: Array<{
      symbol: string; bucket: string; sector: string; quantitativeScore: number;
      status: string; fundamentalAcceleration: number; earningsConfirmation: number;
      businessQuality: number; valuationReward: number; fundamentalsScorable: boolean;
    }> = [];
    // Match the existing Discovery ceiling of three concurrent evaluations.
    // Do not publish any partial result if any request in a batch fails.
    for (let offset = 0; offset < manifest.selected.length; offset += 3) {
      const batch = manifest.selected.slice(offset, offset + 3);
      const results = await Promise.all(batch.map(async (entry) => {
        try {
          return { entry, candidate: await evaluateAcceleratedGrowthCandidate(entry.symbol), error: null };
        } catch (error) {
          return { entry, candidate: null, error };
        }
      }));
      const failed = results.find(result => result.error != null);
      if (failed) {
        return NextResponse.json({
          error: isLimited(failed.error) ? "SHADOW_VENDOR_RATE_LIMIT" : "SHADOW_EVALUATION_INCOMPLETE",
          completedShadowCount: shadow.length, requestedShadowCount: manifest.selected.length,
          partialFindingsPromoted: false, executionEnabled: false, persisted: false,
        }, { status: 503, headers });
      }
      for (const { entry, candidate } of results) {
        if (!candidate) throw new Error("Incomplete shadow batch.");
        shadow.push({
          symbol: entry.symbol, bucket: entry.bucket, sector: entry.sector,
          quantitativeScore: candidate.score.total, status: candidate.score.status,
          fundamentalAcceleration: candidate.score.components.fundamentalAcceleration,
          earningsConfirmation: candidate.score.components.earningsConfirmation,
          businessQuality: candidate.score.components.businessQuality,
          valuationReward: candidate.score.components.valuationReward,
          fundamentalsScorable: candidate.acceleration.dataQuality.eligibleForScoring,
        });
      }
    }

    const incumbentRows = incumbent.candidates.map(c => ({
      symbol: c.symbol, bucket: c.marketCapBucket, sector: c.sector,
      quantitativeScore: c.score.total, status: c.score.status,
    })).sort((a,b) => b.quantitativeScore - a.quantitativeScore || a.symbol.localeCompare(b.symbol));
    shadow.sort((a,b) => b.quantitativeScore - a.quantitativeScore || a.symbol.localeCompare(b.symbol));
    const advance = (rows: Array<{status:string}>) => rows.filter(x => x.status === "ADVANCE").length;
    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      method: manifest.method, selectionType: "SECTOR_DIVERSIFIED_FUNDAMENTAL_EVALUATION_SAMPLE",
      caveat: "The free universe feed has no company growth or margin inputs. Sector sampling only improves discovery coverage; fundamental quality is determined solely AFTER each actual vendor-funded evaluation. One sample cannot establish superiority, and this is not an investment decision.",
      universeCount: universe.length, eligibleUniverseCount: incumbent.eligibleUniverseCount,
      totalFundamentalEvaluations: incumbent.evaluatedCount + shadow.length,
      actualShadowEvaluations: shadow.length, budget: manifest.requestedBudget,
      incumbent: { count: incumbentRows.length, advanceCount: advance(incumbentRows), rows: incumbentRows },
      independentShadow: { count: shadow.length, advanceCount: advance(shadow), rows: shadow },
      manifest,
      committeeDecisionsIssued: 0, buyRecommendationsIssued: 0,
      executionEnabled: false, persisted: false,
    }, { headers });
  } catch {
    return NextResponse.json({
      error: "AG_INDEPENDENT_SHADOW_INCOMPLETE",
      detail: "Universe or quantitative provider failed. No partial comparison accepted.",
      executionEnabled: false, persisted: false,
    }, { status: 503, headers });
  }
}
