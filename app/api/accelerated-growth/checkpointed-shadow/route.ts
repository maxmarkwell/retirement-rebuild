import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getDynamicDiscoveryUniverse } from "@/lib/discovery/dynamic-universe";
import { preselectAgUniverse } from "@/lib/discovery/accelerated-growth/discovery";
import { buildAgIndependentShadowManifest } from "@/lib/discovery/accelerated-growth/independent-shadow";
import { evaluateAcceleratedGrowthCandidate } from "@/lib/discovery/accelerated-growth/evaluate";

export const dynamic = "force-dynamic";
export const maxDuration = 180;
const headers = { "Cache-Control": "private, no-store" };
const version = "AG_SECTOR_DIVERSIFIED_FUNDAMENTAL_SAMPLE_V1";
const cooldownMs = 6 * 60 * 60 * 1000;
const errorResponse = (error: string, status: number) =>
  NextResponse.json({ error, committeeDecisionsIssued: 0, persistedInvestmentDecisions: false,
    executionEnabled: false }, { status, headers });

function isRateLimit(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /429|rate.limit|limit reach|quota exceeded/i.test(message);
}
async function authed() {
  const db = await createClient();
  const { data: { user }, error } = await db.auth.getUser();
  return { db, user: error ? null : user };
}
type Checkpoint = {
  id: string; run_id: string; cohort: string; slot: number; symbol: string;
  status: string; attempt_count: number; claim_token: string | null;
  score: { status: string; total: number } | null; sector: string | null; bucket: string;
};
async function snapshot(db: Awaited<ReturnType<typeof createClient>>, userId: string, runId: string) {
  const { data: run, error: runError } = await db.from("ag_discovery_shadow_runs")
    .select("id,status,method,universe_count,eligible_universe_count,manifest,paused_at,created_at")
    .eq("id", runId).eq("user_id", userId).maybeSingle();
  if (runError || !run) return null;
  const { data: checkpoints, error: ckError } = await db.from("ag_discovery_shadow_checkpoints")
    .select("id,run_id,cohort,slot,symbol,status,attempt_count,claim_token,score,sector,bucket")
    .eq("run_id", runId).eq("user_id", userId)
    .order("cohort", { ascending: true }).order("slot", { ascending: true });
  if (ckError || !checkpoints) return null;
  const rows = checkpoints as Checkpoint[];
  const complete = rows.length === 44 && rows.every(row => row.status === "complete");
  const incumbent = rows.filter(row => row.cohort === "incumbent");
  const shadow = rows.filter(row => row.cohort === "shadow");
  const advanceCount = (group: Checkpoint[]) => group.filter(r => r.score?.status === "ADVANCE").length;
  return {
    runId, status: run.status, method: run.method, universeCount: run.universe_count,
    eligibleUniverseCount: run.eligible_universe_count, pausedAt: run.paused_at,
    rows: rows.map(({ id: _id, run_id: _runId, claim_token: _token, ...row }) => row),
    progress: { completed: rows.filter(r => r.status === "complete").length,
      requested: 44, incumbentCompleted: incumbent.filter(r=>r.status==="complete").length,
      shadowCompleted: shadow.filter(r=>r.status==="complete").length },
    comparison: complete ? {
      incumbentAdvanceCount: advanceCount(incumbent), shadowAdvanceCount: advanceCount(shadow),
      incumbentCount: incumbent.length, shadowCount: shadow.length,
    } : null,
    comparisonComplete: complete,
    notice: complete
      ? "Quantitative diagnostic only. ADVANCE is not an investment decision, and one sampled cohort cannot prove superior investment outcomes."
      : "Partial research checkpoints are visible for audit only. No comparison or investment conclusion is issued until all 44 are complete.",
    committeeDecisionsIssued: 0, persistedInvestmentDecisions: false, executionEnabled: false,
  };
}

/** Read-only resume/status. GET never calls financial-data or AI providers. */
export async function GET(request: NextRequest) {
  const { db, user } = await authed();
  if (!user) return errorResponse("AUTH_REQUIRED", 401);
  let runId = request.nextUrl.searchParams.get("runId");
  if (!runId) {
    const { data: recent, error: lookupError } = await db.from("ag_discovery_shadow_runs")
      .select("id").eq("user_id", user.id).order("created_at", { ascending: false }).limit(1);
    if (lookupError) return errorResponse("RUN_LOOKUP_FAILED", 503);
    runId = recent?.[0]?.id ?? null;
    if (!runId) return NextResponse.json({ status: "NO_RUN",
      instructions: "Start a frozen cohort first; each subsequent explicit Next action evaluates one company.",
      vendorFundedEvaluationsPerNext: 1, vendorFundedEvaluationsOnGet: 0,
      executionEnabled: false, persistedInvestmentDecisions: false }, { headers });
  }
  if (!/^[0-9a-f-]{36}$/i.test(runId)) return errorResponse("VALID_RUN_ID_REQUIRED", 400);
  const run = await snapshot(db, user.id, runId);
  return run ? NextResponse.json(run, { headers }) : errorResponse("RUN_NOT_FOUND", 404);
}

/**
 * Each explicit POST next evaluates AT MOST ONE symbol and checkpoints its
 * score. No background auto-loop, Committee, portfolio, trade or AI call.
 */
export async function POST(request: NextRequest) {
  const { db, user } = await authed();
  if (!user) return errorResponse("AUTH_REQUIRED", 401);
  const input = await request.json().catch(() => null) as { action?: string; runId?: string } | null;
  if (!input || !["start", "next"].includes(input.action ?? "")) {
    return errorResponse("EXPLICIT_ACTION_REQUIRED", 400);
  }

  if (input.action === "start") {
    // Prevent accidental duplicate costly runs, even if the user returns later.
    const { data: active, error: activeError } = await db.from("ag_discovery_shadow_runs")
      .select("id").eq("user_id", user.id).in("status", ["active", "paused_rate_limit"]).limit(1);
    if (activeError) return errorResponse("RUN_LOOKUP_FAILED", 503);
    if (active?.length) {
      const existing = await snapshot(db, user.id, active[0].id);
      return existing ? NextResponse.json(existing, { headers }) : errorResponse("RUN_RESTORE_FAILED", 503);
    }
    try {
      const universe = await getDynamicDiscoveryUniverse();
      const incumbent = preselectAgUniverse(universe);
      const incumbentSymbols = incumbent.selected.map(({ stock }) => stock.ticker.toUpperCase());
      const shadow = buildAgIndependentShadowManifest(universe, incumbentSymbols);
      if (!shadow.complete || incumbentSymbols.length !== 22 ||
          shadow.incumbentCount !== 22 || shadow.eligibleUniverseCount !== incumbent.eligibleUniverseCount ||
          new Set([...incumbentSymbols, ...shadow.selected.map(c=>c.symbol)]).size !== 44) {
        return errorResponse("FROZEN_COHORT_INCOMPLETE", 422);
      }
      const { data: run, error: runError } = await db.from("ag_discovery_shadow_runs").insert({
        user_id: user.id, status: "active", method: version, universe_count: universe.length,
        eligible_universe_count: incumbent.eligibleUniverseCount,
        manifest: { incumbent: incumbentSymbols, shadow: shadow.selected, createdAt: new Date().toISOString() },
      }).select("id").single();
      if (runError || !run) return errorResponse("RUN_CREATE_FAILED_OR_ALREADY_EXISTS", 409);
      const rows = [
        ...incumbent.selected.map(({ stock }, slot) => ({
          user_id: user.id, run_id: run.id, cohort: "incumbent", slot,
          symbol: stock.ticker.toUpperCase(), sector: stock.sector, bucket: stock.marketCapBucket,
        })),
        ...shadow.selected.map((stock, slot) => ({
          user_id: user.id, run_id: run.id, cohort: "shadow", slot,
          symbol: stock.symbol, sector: stock.sector, bucket: stock.bucket,
        })),
      ];
      const { error: insertError } = await db.from("ag_discovery_shadow_checkpoints").insert(rows);
      if (insertError) {
        await db.from("ag_discovery_shadow_runs").update({ status: "incomplete" })
          .eq("id", run.id).eq("user_id", user.id);
        return errorResponse("CHECKPOINT_MANIFEST_INSERT_FAILED", 503);
      }
      const state = await snapshot(db, user.id, run.id);
      return state ? NextResponse.json(state, { headers }) : errorResponse("RUN_RESTORE_FAILED", 503);
    } catch (err) {
      return errorResponse(isRateLimit(err) ? "UNIVERSE_VENDOR_RATE_LIMIT" : "UNIVERSE_FETCH_FAILED", 503);
    }
  }

  const runId = input.runId ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(runId)) return errorResponse("VALID_RUN_ID_REQUIRED", 400);
  const { data: run, error: runError } = await db.from("ag_discovery_shadow_runs")
    .select("id,status,paused_at").eq("id", runId).eq("user_id", user.id).maybeSingle();
  if (runError || !run) return errorResponse("RUN_NOT_FOUND", 404);
  if (run.status === "paused_rate_limit") {
    const elapsed = Date.now() - new Date(run.paused_at ?? "").getTime();
    if (!Number.isFinite(elapsed) || elapsed < cooldownMs) {
      return errorResponse("RATE_LIMIT_COOLDOWN_ACTIVE_6_HOURS_FROM_PAUSE", 429);
    }
    const { error: unpauseError } = await db.from("ag_discovery_shadow_runs")
      .update({ status: "active", paused_at: null, updated_at: new Date().toISOString() })
      .eq("id", runId).eq("user_id", user.id).eq("status", "paused_rate_limit");
    if (unpauseError) return errorResponse("RESUME_STATE_FAILED", 503);
  } else if (run.status !== "active") {
    return errorResponse("RUN_NOT_ACTIVE", 409);
  }

  const { data: rows, error: rowsError } = await db.from("ag_discovery_shadow_checkpoints")
    .select("id,cohort,slot,symbol,status,attempt_count")
    .eq("run_id", runId).eq("user_id", user.id).order("cohort")
    .order("slot");
  if (rowsError || !rows || rows.length !== 44) return errorResponse("CHECKPOINT_MANIFEST_INVALID", 503);
  if (rows.some(r => r.status === "running")) {
    return errorResponse("EVALUATION_ALREADY_IN_FLIGHT_OR_STALE_LEASE_REQUIRES_REVIEW", 409);
  }
  if (rows.some(r => r.status === "failed")) return errorResponse("RUN_HAS_FAILED_CHECKPOINT", 409);
  const candidate = rows.find(r => r.status === "pending");
  if (!candidate) {
    const state = await snapshot(db, user.id, runId);
    if (!state?.comparisonComplete) return errorResponse("COMPLETE_MANIFEST_VERIFICATION_FAILED", 503);
    const { error: finishError } = await db.from("ag_discovery_shadow_runs")
      .update({ status: "complete", updated_at: new Date().toISOString() })
      .eq("id", runId).eq("user_id", user.id).eq("status", "active");
    if (finishError) return errorResponse("FINALIZE_FAILED", 503);
    return NextResponse.json({ ...state, status: "complete" }, { headers });
  }
  if (candidate.attempt_count >= 2) return errorResponse("EVALUATION_RETRY_BUDGET_EXHAUSTED", 409);

  // Row-level compare-and-set and partial unique 'one running per run' index
  // enforce one vendor-funded evaluation even under competing HTTP requests.
  const token = crypto.randomUUID();
  const { data: claimed, error: claimError } = await db.from("ag_discovery_shadow_checkpoints")
    .update({ status: "running", claim_token: token, attempt_count: candidate.attempt_count + 1,
      lease_expires_at: new Date(Date.now() + 600_000).toISOString() })
    .eq("id", candidate.id).eq("run_id", runId).eq("user_id", user.id)
    .eq("status", "pending").eq("attempt_count", candidate.attempt_count).select("id").maybeSingle();
  if (claimError || !claimed) return errorResponse("EVALUATION_CLAIM_CONFLICT", 409);

  try {
    const evaluated = await evaluateAcceleratedGrowthCandidate(candidate.symbol);
    const score = {
      status: evaluated.score.status, total: evaluated.score.total,
      fundamentalAcceleration: evaluated.score.components.fundamentalAcceleration,
      earningsConfirmation: evaluated.score.components.earningsConfirmation,
      businessQuality: evaluated.score.components.businessQuality,
      valuationReward: evaluated.score.components.valuationReward,
      fundamentalsScorable: evaluated.acceleration.dataQuality.eligibleForScoring,
      scoreVersion: "existing-ag-quantitative-scorer",
    };
    const { data: saved, error: saveError } = await db.from("ag_discovery_shadow_checkpoints")
      .update({ status: "complete", score, claim_token: null,
        lease_expires_at: null, completed_at: new Date().toISOString(), error_kind: null })
      .eq("id", candidate.id).eq("user_id", user.id).eq("claim_token", token)
      .eq("status", "running").select("id").maybeSingle();
    if (saveError || !saved) return errorResponse("EVALUATION_COMPLETED_BUT_CHECKPOINT_UNVERIFIED_DO_NOT_RETRY", 503);
    const state = await snapshot(db, user.id, runId);
    if (!state) return errorResponse("CHECKPOINT_READ_FAILED", 503);
    if (state.comparisonComplete) {
      const { error: finishError } = await db.from("ag_discovery_shadow_runs")
        .update({ status: "complete", updated_at: new Date().toISOString() })
        .eq("id", runId).eq("user_id", user.id).eq("status", "active");
      if (finishError) return errorResponse("FINALIZE_FAILED", 503);
      return NextResponse.json({ ...state, status: "complete" }, { headers });
    }
    return NextResponse.json(state, { headers });
  } catch (err) {
    const limited = isRateLimit(err);
    const { error: ckError } = await db.from("ag_discovery_shadow_checkpoints")
      .update({ status: limited && candidate.attempt_count < 1 ? "pending" :
          limited && candidate.attempt_count + 1 < 2 ? "pending" : "failed",
        claim_token: null, lease_expires_at: null,
        error_kind: limited ? "VENDOR_RATE_LIMIT" : "VENDOR_EVALUATION_FAILED" })
      .eq("id", candidate.id).eq("user_id", user.id).eq("claim_token", token)
      .eq("status", "running");
    if (ckError) return errorResponse("ERROR_CHECKPOINT_WRITE_FAILED_REQUIRES_REVIEW", 503);
    if (limited) {
      await db.from("ag_discovery_shadow_runs")
        .update({ status: "paused_rate_limit", paused_at: new Date().toISOString() })
        .eq("id", runId).eq("user_id", user.id).eq("status", "active");
    }
    return errorResponse(limited ? "VENDOR_RATE_LIMIT_PAUSED_WITH_CHECKPOINTS" : "VENDOR_EVALUATION_FAILED_WITH_CHECKPOINT", 503);
  }
}
