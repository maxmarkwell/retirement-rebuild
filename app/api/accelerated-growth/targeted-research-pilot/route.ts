import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { evaluateAcceleratedGrowthCandidate } from "@/lib/discovery/accelerated-growth/evaluate";
import type { AgDiscoveryCandidate } from "@/lib/discovery/accelerated-growth/discovery";
import { researchAgCatalyst } from "@/lib/discovery/accelerated-growth/catalyst-research";
import { researchAgDeepCandidate } from "@/lib/discovery/accelerated-growth/deep-research";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
const headers = { "Cache-Control": "private, no-store" };
const allowedSymbols = new Set(["AMAT", "ADI", "ALAB"]);

/**
 * Research only: one frozen pilot ticker per explicit authenticated request.
 * Independently reruns quantitative evaluation and fails closed if it no longer
 * qualifies. Uses the existing primary-source-seeking catalyst and deep
 * research stages. No Committee, persistence, watch writes or trading.
 */
export async function GET(request: NextRequest) {
  const db = await createClient();
  const { data: { user }, error } = await db.auth.getUser();
  if (error || !user) {
    return NextResponse.json({ error: "AUTH_REQUIRED", executionEnabled: false }, { status: 401, headers });
  }
  const symbol = (request.nextUrl.searchParams.get("symbol") ?? "").trim().toUpperCase();
  if (request.nextUrl.searchParams.get("run") !== "1" || !allowedSymbols.has(symbol)) {
    return NextResponse.json({
      error: "EXPLICIT_PILOT_SYMBOL_REQUIRED",
      instruction: "Use ?run=1&symbol=AMAT (or ADI or ALAB) to research one fixed pilot candidate.",
      allowedSymbols: Array.from(allowedSymbols),
      executionEnabled: false,
    }, { status: 400, headers });
  }

  try {
    const candidate = await evaluateAcceleratedGrowthCandidate(symbol);
    if (!candidate.acceleration.dataQuality.eligibleForScoring || candidate.score.status !== "ADVANCE") {
      return NextResponse.json({
        symbol, error: "PILOT_CANDIDATE_NOT_CURRENTLY_ADVANCE",
        quantitativeStatus: candidate.score.status, quantitativeScore: candidate.score.total,
        executionEnabled: false, persisted: false,
      }, { status: 422, headers });
    }
    // Sector, industry and the selector proxy score are not returned by the
    // company fundamentals evaluator and are not needed to issue an ownership decision.
    // Use explicit unavailable placeholders, never assert they are validated.
    const researchCandidate: AgDiscoveryCandidate = {
      ...candidate, selectorScore: 0, sector: null, industry: null,
    };
    const catalyst = await researchAgCatalyst(researchCandidate);
    if (catalyst.catalystStatus === "NOT_FOUND") {
      return NextResponse.json({
        symbol, generatedAt: new Date().toISOString(),
        quantitativeStatus: candidate.score.status, quantitativeScore: candidate.score.total,
        catalyst, deepResearch: null, researchGate: "STOP_NO_SUPPORTED_CATALYST",
        committeeDecisionsIssued: 0, buyRecommendationsIssued: 0,
        executionEnabled: false, persisted: false,
        caveat: "Catalyst and source claims require independent primary-document and filing-date reconciliation; no valuation-based ownership decision has been made.",
      }, { headers });
    }

    const deepResearch = await researchAgDeepCandidate(researchCandidate, catalyst, null);
    return NextResponse.json({
      symbol, generatedAt: new Date().toISOString(),
      quantitativeStatus: candidate.score.status, quantitativeScore: candidate.score.total,
      quantitativeComponents: candidate.score.components,
      catalyst, deepResearch, researchGate: deepResearch.researchStatus,
      committeeDecisionsIssued: 0, buyRecommendationsIssued: 0,
      executionEnabled: false, persisted: false,
      caveat: "Research-only diagnostic. A PROCEED gate is not a BUY. Independently verify source dates, current price, share count, dilution and valuation before considering ownership.",
    }, { headers });
  } catch {
    return NextResponse.json({
      error: "AG_TARGETED_RESEARCH_INCOMPLETE",
      detail: "Quantitative, catalyst, or deep research failed. No partial findings are promoted.",
      executionEnabled: false, persisted: false,
    }, { status: 503, headers });
  }
}
