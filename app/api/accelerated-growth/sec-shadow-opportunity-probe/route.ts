import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {inspectSecAnnualShadow} from "@/lib/discovery/accelerated-growth/sec-shadow-probe";
import {inspectSecQuarterlyInflection} from "@/lib/discovery/accelerated-growth/sec-quarterly-inflection";
import {inspectSecEarningsCoverage} from "@/lib/discovery/accelerated-growth/sec-earnings-coverage";
import {secFilingIndexUrl,selectSecEarningsExhibit,normalizeSecEarningsHtml,findSecReportedQuarterEnd} from "@/lib/discovery/accelerated-growth/sec-8k-exhibit-bridge";
import {extractAg8kHeadlines} from "@/lib/discovery/accelerated-growth/sec-8k-headline-evidence";
import {review8kAgainstPrior10q} from "@/lib/discovery/accelerated-growth/sec-8k-prior-quarter-review";

export const dynamic="force-dynamic";
export const maxDuration=90;
const headers={"Cache-Control":"private, no-store"};
const error=(code:string,status:number)=>NextResponse.json({
  error:code,paidVendorRequests:0,transactionsWritten:false,executionEnabled:false,
},{status,headers});
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
async function secGet(url:string,agent:string) {
  const response=await fetch(url,{
    headers:{"User-Agent":agent,Accept:"application/json"},
    cache:"no-store",redirect:"error",signal:AbortSignal.timeout(17000),
  });
  if(!response.ok)throw Error("SEC_HTTP_"+response.status);
  const size=response.headers.get("content-length");
  if(size&&Number(size)>12_000_000)throw Error("SEC_PAYLOAD_TOO_LARGE");
  const data:unknown=await response.json();
  if(!object(data))throw Error("SEC_INVALID_JSON");
  return data;
}

async function secGetHtml(url:string,agent:string,limit:number){
  // URL is constructed exclusively by the filing-index helper or a strictly
  // selected EX-99.1 basename. Never accept client or filing-controlled hosts.
  const parsed=new URL(url);
  if(parsed.protocol!=="https:"||parsed.hostname!=="www.sec.gov"||
    !/^\/Archives\/edgar\/data\/\d+\/\d+\/[a-zA-Z0-9_.-]+$/.test(parsed.pathname)||
    parsed.search||parsed.hash)throw Error("SEC_EXHIBIT_URL_INVALID");
  const response=await fetch(url,{
    headers:{"User-Agent":agent,Accept:"text/html"},
    cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000),
  });
  if(!response.ok)throw Error("SEC_EXHIBIT_HTTP_"+response.status);
  if(!/text\/html|text\/plain/i.test(response.headers.get("content-type")??""))
    throw Error("SEC_EXHIBIT_MEDIA_TYPE");
  const length=Number(response.headers.get("content-length"));
  if(Number.isFinite(length)&&length>limit)throw Error("SEC_EXHIBIT_TOO_LARGE");
  if(!response.body)throw Error("SEC_EXHIBIT_EMPTY");
  const reader=response.body.getReader();
  const decoder=new TextDecoder();
  let count=0,output="";
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      count+=value.byteLength;
      if(count>limit)throw Error("SEC_EXHIBIT_TOO_LARGE");
      output+=decoder.decode(value,{stream:true});
    }
    output+=decoder.decode();
  }finally{await reader.cancel().catch(()=>{});}
  return output;
}

/**
 * User-triggered, SEC-only probe of 3 *not-yet-deep-researched* independent
 * shadow REVIEW cases from the latest completed 44-company run.
 * Deliberately does NOT claim full-market scanning or economic attractiveness.
 */
export async function POST(request:NextRequest){
  const db=await createClient();
  const {data:{user},error:authError}=await db.auth.getUser();
  if(authError||!user)return error("AUTH_REQUIRED",401);
  const origin=request.headers.get("origin");
  if(!origin||origin!==new URL(request.url).origin)return error("SAME_ORIGIN_REQUIRED",403);
  let input:unknown;
  try{input=await request.json();}catch{return error("INVALID_BODY",400);}
  if(!object(input)||Object.keys(input).some(k=>k!=="runId")||
     (input.runId!==undefined&&
       (typeof input.runId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.runId))))
    return error("RUN_ID_OR_BODY_INVALID",400);
  const agent=process.env.SEC_USER_AGENT;
  if(!agent||!/\S+@\S+\.\S+/.test(agent))return error("SEC_CONTACT_NOT_CONFIGURED",503);
  const runQuery=db.from("ag_discovery_shadow_runs").select("id,status,method")
    .eq("user_id",user.id).eq("status","complete");
  const {data:runs,error:runError}=input.runId
    ?await runQuery.eq("id",input.runId as string).limit(1)
    :await runQuery.order("created_at",{ascending:false}).limit(1);
  if(runError||!runs?.length)return error("COMPLETED_SHADOW_RUN_NOT_FOUND",404);
  const run=runs[0];
  const {data:rows,error:rowError}=await db.from("ag_discovery_shadow_checkpoints")
    .select("cohort,symbol,status,score").eq("run_id",run.id).eq("user_id",user.id);
  if(rowError||!rows||rows.length!==44||rows.some(r=>r.status!=="complete"))
    return error("COMPLETE_44_SNAPSHOT_REQUIRED",409);
  const candidates=rows.filter(r=>r.cohort==="shadow"&&
      object(r.score)&&r.score.status==="REVIEW"&&
      typeof r.score.total==="number"&&Number.isFinite(r.score.total))
    .sort((a,b)=>Number((b.score as {total:number}).total)-Number((a.score as {total:number}).total)||
      a.symbol.localeCompare(b.symbol)).slice(0,3);
  if(candidates.length<3)return error("INSUFFICIENT_SHADOW_REVIEW_CANDIDATES",409);
  const asOf=new Date().toISOString().slice(0,10);
  let mapping:Record<string,unknown>;
  try{mapping=await secGet("https://www.sec.gov/files/company_tickers.json",agent);}
  catch{return error("SEC_ISSUER_MAP_UNAVAILABLE",503);}
  const tickers=Object.values(mapping).filter(object);
  const results=[];
  // Three companyfacts and up to three submissions-index lookups, sequential for SEC fair access.
  for(const candidate of candidates) {
    const matches=tickers.filter(x=>x.ticker===candidate.symbol&&
      Number.isInteger(x.cik_str)&&Number(x.cik_str)>0);
    if(matches.length!==1){
      results.push({symbol:candidate.symbol,result:"EVIDENCE_GAP",
        gaps:["SEC_TICKER_CIK_NOT_UNIQUE"],report:null});continue;
    }
    const cik=Number(matches[0].cik_str);
    const url="https://data.sec.gov/api/xbrl/companyfacts/CIK"+
      String(cik).padStart(10,"0")+".json";
    try{
      const facts=await secGet(url,agent);
      const annual=inspectSecAnnualShadow(candidate.symbol,cik,asOf,facts);
      const quarterly=inspectSecQuarterlyInflection(candidate.symbol,cik,asOf,facts);
      let earningsCoverage;
      try{
        const submissions=await secGet(
          "https://data.sec.gov/submissions/CIK"+String(cik).padStart(10,"0")+".json",agent);
        earningsCoverage=inspectSecEarningsCoverage(cik,asOf,
          quarterly.periods?.latest.filed??null,submissions);
      }catch{
        earningsCoverage={status:"EVIDENCE_GAP" as const,
          latestMatched10QFiled:quarterly.periods?.latest.filed??null,filings:[],
          caveat:"SEC submissions index unavailable; newer 8-K earnings coverage cannot be assessed."};
      }
      let earningsHeadline:null|ReturnType<typeof extractAg8kHeadlines>=null;
      let earningsHeadlineGap:string|null=null;
      const newest=earningsCoverage.filings[0];
      if(newest){
        try{
          const accession=newest.accession;
          const index=await secGetHtml(secFilingIndexUrl(cik,accession),agent,1_000_000);
          const exhibit=selectSecEarningsExhibit(cik,accession,index);
          if(!exhibit)throw Error("EX_99_1_UNIQUE_NOT_FOUND");
          const exhibitHtml=await secGetHtml(exhibit.sourceUrl,agent,1_200_000);
          const plainText=normalizeSecEarningsHtml(exhibitHtml);
          const periodEnd=findSecReportedQuarterEnd(plainText,newest.filed);
          if(!periodEnd)throw Error("EXPLICIT_QUARTER_END_UNAVAILABLE");
          earningsHeadline=extractAg8kHeadlines({issuer:candidate.symbol,
            filed:newest.filed,periodEnd,sourceUrl:exhibit.sourceUrl,text:plainText});
        }catch{
          // A failed exhibit lookup never invents a metric or erases a
          // valid original-filing 10-Q/10-K observation.
          earningsHeadlineGap="EXHIBIT_NOT_SAFELY_VERIFIABLE";
        }
      }
      const priorQuarterReview=earningsHeadline?.status==="CLAIMS_EXTRACTED"
        ?review8kAgainstPrior10q(earningsHeadline,asOf,cik,facts):null;
      results.push({...annual,quarterly,earningsCoverage,earningsHeadline,
        earningsHeadlineGap,priorQuarterReview});
    }catch{
      results.push({symbol:candidate.symbol,result:"EVIDENCE_GAP",
        gaps:["SEC_SOURCE_OR_ANNUAL_VALIDATION_FAILED"],report:null});
    }
  }
  return NextResponse.json({
    version:"ag-sec-shadow-probe-v5-prior-quarter-compare",runId:run.id,asOf,
    sourceCohort:"shadow",candidateSelection:"TOP_3_SHADOW_REVIEW_QUANT_SCORES",
    selectionPurpose:"FIXED_COMPARATIVE_RESEARCH_SAMPLE_NOT_ECONOMIC_RANKING",
    candidates:results,secRequestsMax:13,paidVendorRequests:0,
    durableCheckpointWritten:false,committeeDecisionsIssued:0,
    transactionsWritten:false,executionEnabled:false,
    notice:"Original 10-K annual and 10-Q same-quarter SEC trends identify financial research hypotheses. Newer SEC 8-K Item 2.02 exhibits may yield issuer-claimed headlines and prior-year original 10-Q cross-checks. Agreement with prior filings does not verify the current 8-K numerator, cash conversion, or fair value; neither claims nor checks affect selection. Quarterly CFO is intentionally not extrapolated from YTD cash flow. Neither signal establishes emerging catalysts, investment value, downside or a BUY. This is not broad market discovery.",
  },{headers});
}
