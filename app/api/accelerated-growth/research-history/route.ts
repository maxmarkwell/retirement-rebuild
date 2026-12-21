import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { assessAgDecisionStability, type AgStabilityRun } from
  "@/lib/discovery/accelerated-growth/decision-stability";

export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};

type SavedRow={
  id:string;symbol:string;verdict:"BUY"|"WATCH"|"REJECT";
  source_method:string;source_run_id:string|null;research_generated_at:string;
  quote_price:number|null;quote_timestamp:string|null;evidence_quality:string;
  committee_model:string;committee_prompt_version:string;fingerprint_version:string;
  economic_facts_hash:string;full_valuation_hash:string;quantitative_hash:string;
  catalyst_hash:string;deep_research_hash:string;price_preflight_status:string|null;
  created_at:string;
};
function asRun(r:SavedRow):AgStabilityRun {
  return {
    symbol:r.symbol,verdict:r.verdict,generatedAt:r.research_generated_at,
    sourceMethod:r.source_method,sourceRunId:r.source_run_id,
    model:r.committee_model,promptVersion:r.committee_prompt_version,
    economicFactsHash:r.economic_facts_hash,fullValuationHash:r.full_valuation_hash,
    quantitativeHash:r.quantitative_hash,catalystHash:r.catalyst_hash,
    deepResearchHash:r.deep_research_hash,
  };
}

/** Read-only owner-scoped research history; no financial vendors or AI requests. */
export async function GET() {
  const db=await createClient();
  const {data:{user},error:authError}=await db.auth.getUser();
  if(authError||!user)return NextResponse.json({error:"AUTH_REQUIRED",
    executionEnabled:false},{status:401,headers});
  const {data,error}=await db.from("ag_research_pilot_history")
    .select("id,symbol,verdict,source_method,source_run_id,research_generated_at,quote_price,quote_timestamp,evidence_quality,committee_model,committee_prompt_version,fingerprint_version,economic_facts_hash,full_valuation_hash,quantitative_hash,catalyst_hash,deep_research_hash,price_preflight_status,created_at")
    .eq("user_id",user.id).order("created_at",{ascending:false}).limit(50);
  if(error||!data)return NextResponse.json({error:"RESEARCH_HISTORY_READ_FAILED",
    executionEnabled:false},{status:503,headers});
  // Responses are chronological newest-first. Comparisons are computed
  // forward in time, never using future runs to judge earlier ones.
  const chronological=(data as SavedRow[]).slice().reverse();
  const prior:AgStabilityRun[]=[];
  const entries=chronological.map(row=>{
    const run=asRun(row);
    const stability=assessAgDecisionStability(prior,run);
    prior.push(run);
    return {
      id:row.id,symbol:row.symbol,verdict:row.verdict,
      sourceMethod:row.source_method,sourceRunId:row.source_run_id,
      generatedAt:row.research_generated_at,quotePrice:row.quote_price,
      quoteTimestamp:row.quote_timestamp,evidenceQuality:row.evidence_quality,
      model:row.committee_model,promptVersion:row.committee_prompt_version,
      pricePreflightStatus:row.price_preflight_status,
      stabilityStatus:stability.status,
      economicFactsIdentical:stability.economicFactsIdentical,
      inputsIdentical:stability.inputsIdentical,
      explanation:stability.explanation,
    };
  }).reverse();
  return NextResponse.json({historyKind:"USER_SAVED_RESEARCH_ONLY",
    entries,count:entries.length,hasMoreThanLatest50:entries.length===50,
    authorization:false,portfolioEligible:false,executionEnabled:false,
    warning:"Saved summaries are not a tamper-proof compliance audit. They are not investment decisions or trading instructions."},
    {headers});
}
