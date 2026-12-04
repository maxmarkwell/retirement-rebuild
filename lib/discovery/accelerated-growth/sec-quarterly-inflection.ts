/**
 * Point-in-time SEC original 10-Q quarterly growth and margin probe.
 * Uses single-quarter USD flows from the *original filing for each period*.
 * Does not annualize YTD CFO/capex, fabricate narratives, or value stock.
 */
export const AG_SEC_QUARTERLY_VERSION="ag-sec-quarterly-v1";
type Obj=Record<string,unknown>;
const obj=(x:unknown):x is Obj=>!!x&&typeof x==="object"&&!Array.isArray(x);
const date=(x:unknown):x is string=>typeof x==="string"&&
  /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(x)&&!Number.isNaN(Date.parse(x+"T00:00:00Z"));
const days=(a:string,b:string)=>(Date.parse(b+"T00:00:00Z")-Date.parse(a+"T00:00:00Z"))/86400000;
const finite=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x);
const accn=(x:unknown):x is string=>typeof x==="string"&&/^[0-9]{10}-[0-9]{2}-[0-9]{6}$/.test(x);
const revenueTags=[
  "RevenueFromContractWithCustomerExcludingAssessedTax",
  "Revenues","SalesRevenueNet","RevenueFromContractWithCustomerIncludingAssessedTax",
];
type Fact={start:string;end:string;filed:string;accn:string;val:number;fp:string;fy:number;tag:string};
function facts(gaap:Obj,tags:string[],asOf:string):Fact[]{
  const found:Fact[]=[];
  for(const tag of tags){
    const metric=gaap[tag];
    if(!obj(metric)||!obj(metric.units)||!Array.isArray(metric.units.USD))continue;
    for(const f of metric.units.USD){
      if(!obj(f)||f.form!=="10-Q"||!date(f.start)||!date(f.end)||!date(f.filed)||
        f.filed>asOf||!accn(f.accn)||!finite(f.val)||!Number.isInteger(f.fy)||
        !["Q1","Q2","Q3"].includes(String(f.fp))||
        days(f.start,f.end)<70||days(f.start,f.end)>110)continue;
      found.push({start:f.start,end:f.end,filed:f.filed,accn:f.accn,
        val:f.val,fp:String(f.fp),fy:Number(f.fy),tag});
    }
  }
  return found;
}
function sameNumber(vals:Fact[]):number|null{
  if(vals.length===0)return null;
  const v=vals[0].val;
  return vals.every(x=>Math.abs(x.val-v)<=Math.max(1,Math.abs(v)*1e-6))?v:null;
}
type Period={end:string;start:string;filed:string;accn:string;fy:number;fp:string};
export type AgQuarterlySignal={
  path:"accelerating_fundamentals"|"turnaround";
  mechanism:"YEAR_OVER_YEAR_REVENUE_GROWTH"|"YEAR_OVER_YEAR_OPERATING_INCOME_GROWTH"|
    "YEAR_OVER_YEAR_OPERATING_MARGIN_EXPANSION"|"OPERATING_PROFIT_RECOVERY";
  observation:string;
  status:"RESEARCH_HYPOTHESIS_ONLY";
};
export type AgQuarterlyReport={
  version:typeof AG_SEC_QUARTERLY_VERSION;symbol:string;cik:number;asOf:string;
  status:"SIGNALS_PRESENT"|"NO_MECHANICAL_SIGNAL"|"EVIDENCE_GAP";
  periods:{prior:Period;latest:Period}|null;
  revenuesUsd:{prior:number;latest:number}|null;
  operatingIncomeUsd:{prior:number;latest:number}|null;
  revenueGrowthPct:number|null;
  operatingIncomeGrowthPct:number|null;
  operatingMarginChangePp:number|null;
  signals:AgQuarterlySignal[];
  gaps:string[];
  sourceUrl:string;
  cashFlowQuarterlyEvaluated:false;
  priceEconomicsAssessed:false;
  recommendation:null;executionEnabled:false;
};
export function inspectSecQuarterlyInflection(
  symbol:string,cik:number,asOf:string,raw:unknown,
):AgQuarterlyReport{
  if(!/^[A-Z][A-Z0-9.-]{0,14}$/.test(symbol)||!Number.isInteger(cik)||cik<=0||
    !date(asOf)||!obj(raw)||raw.cik!==cik||!obj(raw.facts)||
    !obj(raw.facts["us-gaap"]))throw Error("AG_QUARTERLY_BAD_ISSUER_OR_FACTS");
  const gaap=raw.facts["us-gaap"] as Obj;
  const sourceUrl="https://data.sec.gov/api/xbrl/companyfacts/CIK"+
    String(cik).padStart(10,"0")+".json";
  const r=facts(gaap,revenueTags,asOf);
  const gaps:string[]=[];
  // Build only original filing-period revenue groups. Avoid later-filed
  // comparatives and cross-filing sums or YTD amounts.
  const grouped=new Map<string,Fact[]>();
  for(const f of r){
    const key=f.end+"|"+f.start+"|"+f.accn+"|"+f.filed;
    if(!grouped.has(key))grouped.set(key,[]);
    grouped.get(key)!.push(f);
  }
  const periods:Period[]=[];
  for(const group of grouped.values()){
    const f=group[0];
    if(sameNumber(group)===null){gaps.push("CONFLICTING_REVENUE_TAGS_"+f.end);continue;}
    periods.push({end:f.end,start:f.start,accn:f.accn,filed:f.filed,fy:f.fy,fp:f.fp});
  }
  periods.sort((a,b)=>b.end.localeCompare(a.end)||a.filed.localeCompare(b.filed));
  const latest=periods[0]??null;
  let prior:Period|null=null;
  if(latest){
    const matches=periods.filter(p=>p.end!==latest.end&&p.fp===latest.fp&&
      p.fy===latest.fy-1&&days(p.end,latest.end)>=330&&
      days(p.end,latest.end)<=400&&
      p.filed<=latest.end);
    if(matches.length===1)prior=matches[0];
  }
  const endPeriod=(p:Period)=>r.filter(x=>x.end===p.end&&x.start===p.start&&
    x.accn===p.accn&&x.filed===p.filed);
  const a=prior?sameNumber(endPeriod(prior)):null;
  const b=latest?sameNumber(endPeriod(latest)):null;
  if(!latest)gaps.push("LATEST_ORIGINAL_10Q_REVENUE_NOT_FOUND");
  if(!prior)gaps.push("PRIOR_YEAR_SAME_FISCAL_QUARTER_NOT_FOUND");
  if(a===null||b===null||a<=0||b<0)gaps.push("COMPARABLE_QUARTER_REVENUE_INVALID");
  const oper=facts(gaap,["OperatingIncomeLoss"],asOf);
  const getOp=(p:Period|null)=>p?sameNumber(oper.filter(f=>
    f.end===p.end&&f.start===p.start&&f.accn===p.accn&&f.filed===p.filed)):null;
  const opOld=getOp(prior),opNew=getOp(latest);
  if(opOld===null||opNew===null)gaps.push("COMPARABLE_QUARTER_OPERATING_INCOME_UNAVAILABLE");
  const growth=a!==null&&a>0&&b!==null?(b/a-1)*100:null;
  const opGrowth=opOld!==null&&opOld>0&&opNew!==null?(opNew/opOld-1)*100:null;
  const margin=a!==null&&a>0&&b!==null&&b>0&&
    opOld!==null&&opNew!==null?(opNew/b-opOld/a)*100:null;
  const signals:AgQuarterlySignal[]=[];
  if(growth!==null&&growth>=10)
    signals.push({path:"accelerating_fundamentals",
      mechanism:"YEAR_OVER_YEAR_REVENUE_GROWTH",
      observation:"Latest single-quarter revenue increased at least 10% year over year.",
      status:"RESEARCH_HYPOTHESIS_ONLY"});
  if(opGrowth!==null&&opGrowth>=15)
    signals.push({path:"accelerating_fundamentals",
      mechanism:"YEAR_OVER_YEAR_OPERATING_INCOME_GROWTH",
      observation:"Latest single-quarter operating profit grew at least 15% year over year.",
      status:"RESEARCH_HYPOTHESIS_ONLY"});
  if(margin!==null&&margin>=3)
    signals.push({path:"accelerating_fundamentals",
      mechanism:"YEAR_OVER_YEAR_OPERATING_MARGIN_EXPANSION",
      observation:"Latest single-quarter operating margin expanded at least 3 percentage points year over year.",
      status:"RESEARCH_HYPOTHESIS_ONLY"});
  if(opOld!==null&&opOld<=0&&opNew!==null&&opNew>0)
    signals.push({path:"turnaround",
      mechanism:"OPERATING_PROFIT_RECOVERY",
      observation:"Quarterly operating income recovered from a loss or zero to a profit.",
      status:"RESEARCH_HYPOTHESIS_ONLY"});
  // If revenue comparison is unavailable, no signals are decision-ready:
  // operating metrics may be known but cannot be reliably compared economically.
  const comparisonOK=a!==null&&a>0&&b!==null&&b>0&&!!prior&&!!latest;
  const safeSignals=comparisonOK?signals:[];
  return {
    version:AG_SEC_QUARTERLY_VERSION,symbol,cik,asOf,
    status:!comparisonOK?"EVIDENCE_GAP":safeSignals.length?"SIGNALS_PRESENT":"NO_MECHANICAL_SIGNAL",
    periods:prior&&latest?{prior,latest}:null,
    revenuesUsd:comparisonOK?{prior:a!,latest:b!}:null,
    operatingIncomeUsd:opOld!==null&&opNew!==null?{prior:opOld,latest:opNew}:null,
    revenueGrowthPct:growth,operatingIncomeGrowthPct:opGrowth,
    operatingMarginChangePp:margin,signals:safeSignals,gaps,sourceUrl,
    cashFlowQuarterlyEvaluated:false,priceEconomicsAssessed:false,
    recommendation:null,executionEnabled:false,
  };
}
