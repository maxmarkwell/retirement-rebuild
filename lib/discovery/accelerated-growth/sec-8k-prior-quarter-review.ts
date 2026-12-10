/**
 * Research-only cross-source check: compare a new 8-K revenue/operating-income
 * headline to an ORIGINAL prior-year single-quarter 10-Q US-GAAP fact.
 *
 * The current-year 8-K numerator is issuer-reported, NOT GAAP verified.
 * EBITDA/gross profit are not checked; no valuation, scores, or trading.
 */
import type {AgHeadlineEvidence,AgHeadlineMetric} from "./sec-8k-headline-evidence";
type Obj=Record<string,unknown>;
const obj=(v:unknown):v is Obj=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const date=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&
  !Number.isNaN(Date.parse(v+"T00:00:00Z"));
const days=(a:string,b:string)=>(Date.parse(b+"T00:00:00Z")-Date.parse(a+"T00:00:00Z"))/86400000;
const revenueTags=["RevenueFromContractWithCustomerExcludingAssessedTax",
  "Revenues","SalesRevenueNet","RevenueFromContractWithCustomerIncludingAssessedTax"];
export type PriorQuarterCheck={
  metric:AgHeadlineMetric;
  status:"CONSISTENT_WITH_PRIOR_10Q"|"INCONSISTENT_WITH_PRIOR_10Q"|"EVIDENCE_GAP"|"NOT_GAAP_CHECKED";
  reportedGrowthPct:number;reportedCurrentUsdMillions:number;
  priorUsdMillions:number|null;impliedGrowthPct:number|null;
  priorEnd:string|null;priorFiled:string|null;priorAccession:string|null;
  reason:string;
};
export type AgPriorQuarterReview={
  status:"COMPARISON_AVAILABLE"|"EVIDENCE_GAP"|"INCONSISTENCY_FOUND";
  source:"ORIGINAL_PRIOR_YEAR_10Q_US_GAAP";
  periodEnd:string;asOf:string;
  checks:PriorQuarterCheck[];
  currentYearGaapVerified:false;cashConversionVerified:false;
  valuationAssessed:false;recommendation:null;executionEnabled:false;
};
type Fact={val:number;end:string;start:string;filed:string;accn:string;tag:string};
function originalPriorFacts(gaap:Obj,tags:string[],latestEnd:string,asOf:string):Fact[]{
  const matches:Fact[]=[];
  for(const tag of tags){
    const metric=gaap[tag];
    if(!obj(metric)||!obj(metric.units)||!Array.isArray(metric.units.USD))continue;
    for(const f of metric.units.USD){
      if(!obj(f)||f.form!=="10-Q"||!date(f.end)||!date(f.start)||!date(f.filed)||
        f.filed>asOf||f.filed<f.end||days(f.end,f.filed)>120||
        !/^\d{10}-\d{2}-\d{6}$/.test(String(f.accn))||
        typeof f.val!=="number"||!Number.isFinite(f.val)||
        days(f.start,f.end)<70||days(f.start,f.end)>110||
        days(f.end,latestEnd)<330||days(f.end,latestEnd)>400)continue;
      matches.push({val:f.val,end:f.end,start:f.start,filed:f.filed,accn:String(f.accn),tag});
    }
  }
  return matches;
}
function reconcilePrior(facts:Fact[]):{fact:Fact|null;reason:string}{
  if(!facts.length)return {fact:null,reason:"PRIOR_ORIGINAL_10Q_SINGLE_QUARTER_MISSING"};
  const groups=new Map<string,Fact[]>();
  for(const f of facts){
    const key=[f.end,f.start,f.filed,f.accn].join("|");
    const group=groups.get(key)??[];group.push(f);groups.set(key,group);
  }
  // Reject multiple plausible comparable quarters, duplicate original filings,
  // or contradictory GAAP tags. Never pick a convenient observation.
  if(groups.size!==1)return {fact:null,reason:"AMBIGUOUS_PRIOR_10Q_QUARTER"};
  const group=[...groups.values()][0],first=group[0];
  if(group.some(f=>Math.abs(f.val-first.val)>Math.max(1,Math.abs(first.val)*1e-6)))
    return {fact:null,reason:"CONFLICTING_PRIOR_10Q_GAAP_TAGS"};
  return {fact:first,reason:""};
}
export function review8kAgainstPrior10q(
  headline:AgHeadlineEvidence,asOf:string,cik:number,companyfacts:unknown,
):AgPriorQuarterReview{
  if(!date(asOf)||!Number.isInteger(cik)||cik<=0||headline.filed>asOf||
    !date(headline.periodEnd)||!obj(companyfacts)||companyfacts.cik!==cik||
    !obj(companyfacts.facts)||!obj(companyfacts.facts["us-gaap"]))
    throw Error("AG_8K_COMPARISON_BAD_SOURCE");
  const gaap=companyfacts.facts["us-gaap"] as Obj;
  const checks:PriorQuarterCheck[]=[];
  for(const claim of headline.claims){
    const {metric,reportedGrowthPct,reportedValueUsdMillions}=claim;
    const base={metric,reportedGrowthPct,reportedCurrentUsdMillions:reportedValueUsdMillions,
      priorUsdMillions:null,impliedGrowthPct:null,priorEnd:null,priorFiled:null,
      priorAccession:null};
    if(metric!=="revenue"&&metric!=="operating_income"){
      checks.push({...base,status:"NOT_GAAP_CHECKED",
        reason:"NO_COMPARABLE_VERIFIED_GAAP_TAG_FOR_THIS_CLAIM"});continue;
    }
    const tags=metric==="revenue"?revenueTags:["OperatingIncomeLoss"];
    const check=reconcilePrior(originalPriorFacts(gaap,tags,headline.periodEnd,asOf));
    if(!check.fact){
      checks.push({...base,status:"EVIDENCE_GAP",reason:check.reason});continue;
    }
    const prior=check.fact;
    if(prior.val<=0){
      checks.push({...base,status:"EVIDENCE_GAP",reason:"PRIOR_GAAP_BASE_NOT_POSITIVE"});continue;
    }
    const priorUsdMillions=prior.val/1e6;
    const impliedGrowthPct=(reportedValueUsdMillions/priorUsdMillions-1)*100;
    // Reported headlines often round growth to whole percent and dollar
    // values to 0.1 or 1 million. A two-point tolerance is only a
    // discrepancy check, not a GAAP or accounting-equivalence certification.
    const consistent=Math.abs(impliedGrowthPct-reportedGrowthPct)<=2;
    checks.push({...base,status:consistent?"CONSISTENT_WITH_PRIOR_10Q":"INCONSISTENT_WITH_PRIOR_10Q",
      reason:consistent?"ROUNDING_LEVEL_AGREEMENT_NOT_CURRENT_GAAP_VERIFICATION":
        "REPORTED_GROWTH_DIFFERS_FROM_PRIOR_10Q_IMPLIED_GROWTH",
      priorUsdMillions,impliedGrowthPct,priorEnd:prior.end,priorFiled:prior.filed,
      priorAccession:prior.accn});
  }
  return {status:checks.some(c=>c.status==="INCONSISTENT_WITH_PRIOR_10Q")?
    "INCONSISTENCY_FOUND":checks.some(c=>c.status==="CONSISTENT_WITH_PRIOR_10Q")?
    "COMPARISON_AVAILABLE":"EVIDENCE_GAP",
    source:"ORIGINAL_PRIOR_YEAR_10Q_US_GAAP",periodEnd:headline.periodEnd,asOf,checks,
    currentYearGaapVerified:false,cashConversionVerified:false,
    valuationAssessed:false,recommendation:null,executionEnabled:false};
}
