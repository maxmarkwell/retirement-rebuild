import {
  inspectAgFinancialInflections,
  type AnnualCompanyEvidence,
  type InflectionReport,
} from "./financial-inflection-signals";

/**
 * SEC-only original 10-K annual facts adapter for an independently sampled
 * shadow-company. No inference from later-filed comparative figures and no
 * fictional zeros for absent tags. Hypotheses, not investment recommendations.
 */
export const AG_SEC_SHADOW_PROBE_VERSION = "ag-sec-shadow-probe-v1";
type Row = Record<string, unknown>;
const object = (x: unknown): x is Row => !!x && typeof x === "object" && !Array.isArray(x);
const dated = (x: unknown): x is string =>
  typeof x === "string" && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(x) &&
  !Number.isNaN(Date.parse(x+"T00:00:00Z"));
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const days = (a:string,b:string) => (Date.parse(b+"T00:00:00Z")-Date.parse(a+"T00:00:00Z"))/86400000;
const revenueTags = [
  "RevenueFromContractWithCustomerExcludingAssessedTax",
  "Revenues", "SalesRevenueNet", "RevenueFromContractWithCustomerIncludingAssessedTax",
] as const;
type AnnualFact = {start:string;end:string;filed:string;accn:string;val:number;tag:string};
function annualFacts(gaap:Row,tags:readonly string[],end:string,accn:string,filed:string):AnnualFact[] {
  const results:AnnualFact[]=[];
  for (const tag of tags) {
    const metric=gaap[tag];
    if (!object(metric)||!object(metric.units)||!Array.isArray(metric.units.USD)) continue;
    for(const f of metric.units.USD){
      if(!object(f)||f.accn!==accn||f.filed!==filed||f.end!==end||
        f.form!=="10-K"||!dated(f.start)||!finite(f.val)||
        days(f.start,end)<330||days(f.start,end)>380) continue;
      results.push({start:f.start,end,filed,accn,val:f.val,tag});
    }
  }
  return results;
}
function sameValue(facts:AnnualFact[]):number|null {
  if (!facts.length) return null;
  const value=facts[0].val;
  return facts.every(f=>Math.abs(f.val-value)<=Math.max(1,Math.abs(value)*0.00001))?value:null;
}
export type SecShadowProbeResult = {
  version:typeof AG_SEC_SHADOW_PROBE_VERSION;
  symbol:string; cik:number; asOf:string; sourceUrl:string;
  result:"SIGNALS_PRESENT"|"NO_MECHANICAL_SIGNAL"|"EVIDENCE_GAP";
  report:InflectionReport|null;
  gaps:string[];
  economicsMissing:["DATED_PRICE_AND_FUNDAMENTAL_VALUE","COUNTER_EVIDENCE","DOWNSIDE_SCENARIOS"];
  recommendation:null;
  executionEnabled:false;
};
export function inspectSecAnnualShadow(
 symbol:string,cik:number,asOf:string,raw:unknown,
):SecShadowProbeResult {
  if(!/^[A-Z][A-Z0-9.-]{0,14}$/.test(symbol)||!Number.isInteger(cik)||cik<=0||
     !dated(asOf)||!object(raw)||raw.cik!==cik||!object(raw.facts)||
     !object(raw.facts["us-gaap"])) throw Error("AG_SEC_SHADOW_INVALID_ISSUER_OR_FACTS");
  const gaap=raw.facts["us-gaap"] as Row;
  const sourceUrl="https://data.sec.gov/api/xbrl/companyfacts/CIK"+
    String(cik).padStart(10,"0")+".json";
  const gaps:string[]=[];
  const candidateYears=new Map<string,{accn:string;filed:string}>();
  for(const tag of revenueTags) {
    const metric=gaap[tag];
    if(!object(metric)||!object(metric.units)||!Array.isArray(metric.units.USD))continue;
    for(const f of metric.units.USD) {
      if(!object(f)||f.form!=="10-K"||!dated(f.start)||!dated(f.end)||
         !dated(f.filed)||f.filed>asOf||!finite(f.val)||
         typeof f.accn!=="string"||! /^[0-9]{10}-[0-9]{2}-[0-9]{6}$/.test(f.accn)||
         days(f.start,f.end)<330||days(f.start,f.end)>380)continue;
      // Prefer earliest original 10-K for each fiscal end, never later comparative facts.
      const old=candidateYears.get(f.end);
      if(!old||f.filed<old.filed)candidateYears.set(f.end,{accn:f.accn,filed:f.filed});
      else if(f.filed===old.filed&&f.accn!==old.accn)
        gaps.push("AMBIGUOUS_ORIGINAL_10K_"+f.end);
    }
  }
  const ends=[...candidateYears.keys()].sort().reverse().slice(0,3).reverse();
  const evidence:AnnualCompanyEvidence[]=[];
  for(const end of ends){
    const filing=candidateYears.get(end)!;
    const revenue=annualFacts(gaap,revenueTags,end,filing.accn,filing.filed);
    const operating=annualFacts(gaap,["OperatingIncomeLoss"],end,filing.accn,filing.filed);
    const income=annualFacts(gaap,["NetIncomeLoss"],end,filing.accn,filing.filed);
    const cash=annualFacts(gaap,["NetCashProvidedByUsedInOperatingActivities"],end,filing.accn,filing.filed);
    const capex=annualFacts(gaap,["PaymentsToAcquirePropertyPlantAndEquipment"],end,filing.accn,filing.filed);
    const rev=sameValue(revenue);
    if(rev===null||rev<0||!revenue.length)gaps.push("REVENUE_MISSING_OR_AMBIGUOUS_"+end);
    if(operating.length&&sameValue(operating)===null)gaps.push("OPERATING_INCOME_AMBIGUOUS_"+end);
    if(cash.length&&sameValue(cash)===null)gaps.push("CFO_AMBIGUOUS_"+end);
    if(capex.length&&sameValue(capex)===null)gaps.push("CAPEX_AMBIGUOUS_"+end);
    if(!revenue.length)continue;
    const starts=new Set(revenue.map(x=>x.start));
    if(starts.size!==1){gaps.push("FISCAL_START_AMBIGUOUS_"+end);continue;}
    evidence.push({
      symbol,fiscalStart:revenue[0].start,fiscalEnd:end,filedDate:filing.filed,
      sourceRef:sourceUrl+"#10K-"+filing.accn,
      revenueUsd:rev,operatingIncomeUsd:sameValue(operating),
      netIncomeUsd:sameValue(income),operatingCashFlowUsd:sameValue(cash),
      capitalExpendituresUsd:sameValue(capex),
    });
  }
  let report:InflectionReport|null=null;
  if(ends.length!==3||evidence.length!==3||gaps.length)gaps.push("THREE_ORIGINAL_10K_YEARS_UNVERIFIED");
  else {
    try{report=inspectAgFinancialInflections(evidence,asOf);}
    catch{gaps.push("ANNUAL_SEQUENCE_OR_PERIOD_VALIDATION_FAILED");}
  }
  return {
    version:AG_SEC_SHADOW_PROBE_VERSION,symbol,cik,asOf,sourceUrl,
    result:report?(report.signals.length?"SIGNALS_PRESENT":"NO_MECHANICAL_SIGNAL"):"EVIDENCE_GAP",
    report,gaps,economicsMissing:[
      "DATED_PRICE_AND_FUNDAMENTAL_VALUE","COUNTER_EVIDENCE","DOWNSIDE_SCENARIOS",
    ],
    recommendation:null,executionEnabled:false,
  };
}