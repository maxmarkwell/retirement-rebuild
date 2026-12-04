/**
 * Read-only SEC submissions index review for more recent earnings releases.
 * Item 2.02 denotes Results of Operations and Financial Condition.
 * Never infer the content or economics of an 8-K from its index entry.
 */
type Obj=Record<string,unknown>;
const obj=(v:unknown):v is Obj=>!!v&&typeof v==="object"&&!Array.isArray(v);
const date=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&
  !Number.isNaN(Date.parse(v+"T00:00:00Z"));
const accession=(v:unknown):v is string=>typeof v==="string"&&/^\d{10}-\d{2}-\d{6}$/.test(v);
const document=(v:unknown):v is string=>typeof v==="string"&&/^[a-zA-Z0-9_.-]{1,180}$/.test(v);
export type AgEarningsCoverage={
  status:"NEWER_EARNINGS_8K_FOUND"|"NO_NEWER_EARNINGS_8K_IN_RECENT_INDEX"|"EVIDENCE_GAP";
  latestMatched10QFiled:string|null;
  filings:Array<{filed:string;accession:string;sourceUrl:string;items:string}>;
  caveat:string;
};
export function inspectSecEarningsCoverage(cik:number,asOf:string,
  latestMatched10QFiled:string|null,raw:unknown):AgEarningsCoverage{
  if(!Number.isInteger(cik)||cik<=0||!date(asOf)||
    (latestMatched10QFiled!==null&&!date(latestMatched10QFiled))||
    !obj(raw)||Number(raw.cik)!==cik)throw Error("AG_8K_ISSUER_OR_DATE_INVALID");
  const recent=obj(raw.filings)&&obj(raw.filings.recent)?raw.filings.recent:null;
  const caveat="Index-only Item 2.02 earnings alert. An 8-K is not an original 10-Q; figures, amendments, issuer relevance and cash economics require separate verification. Recent index is not full filing history.";
  if(!recent||!Array.isArray(recent.form)||!Array.isArray(recent.filingDate)||
    !Array.isArray(recent.accessionNumber)||!Array.isArray(recent.primaryDocument)||
    !Array.isArray(recent.items))return {status:"EVIDENCE_GAP",latestMatched10QFiled,filings:[],caveat};
  const filings:AgEarningsCoverage["filings"]=[];
  for(let i=0;i<recent.form.length;i++){
    const form=recent.form[i],filed=recent.filingDate[i],accn=recent.accessionNumber[i],
      doc=recent.primaryDocument[i],items=recent.items[i];
    if(form!=="8-K"||!date(filed)||filed>asOf||
      (latestMatched10QFiled!==null&&filed<=latestMatched10QFiled)||
      !accession(accn)||!document(doc)||typeof items!=="string"||
      !items.split(/[,\s]+/).includes("2.02"))continue;
    filings.push({filed,accession:accn,items,
      sourceUrl:"https://www.sec.gov/Archives/edgar/data/"+cik+"/"+
        accn.replaceAll("-","")+"/"+doc});
  }
  filings.sort((a,b)=>b.filed.localeCompare(a.filed)||b.accession.localeCompare(a.accession));
  return {status:filings.length?"NEWER_EARNINGS_8K_FOUND":"NO_NEWER_EARNINGS_8K_IN_RECENT_INDEX",
    latestMatched10QFiled,filings:filings.slice(0,3),caveat};
}
