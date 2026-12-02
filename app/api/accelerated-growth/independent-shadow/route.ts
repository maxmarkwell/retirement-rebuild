import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Retired: the original one-request 44-company comparison exceeded the vendor
 * request budget and discarded work on rate limit. Never run it again.
 */
export async function GET() {
  return NextResponse.json({
    error: "UNSAFE_BULK_COMPARISON_RETIRED",
    replacement: "/accelerated-growth/discovery-shadow",
    explanation: "Use the checkpointed one-company-at-a-time research workflow; the old bulk endpoint is disabled.",
    providerEvaluations: 0, committeeDecisionsIssued: 0,
    persistedInvestmentDecisions: false, executionEnabled: false,
  }, { status: 410, headers: { "Cache-Control": "private, no-store" } });
}
