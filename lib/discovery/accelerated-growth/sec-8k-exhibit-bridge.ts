/**
 * Strict index-to-exhibit bridge. Accept only the canonical SEC filing-index
 * row explicitly typed EX-99.1. Never fetch a URL supplied by a filing.
 * Caller remains responsible for bounded, no-redirect HTTP retrieval.
 */
const date=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&
  !Number.isNaN(Date.parse(value+"T00:00:00Z"));
const accession=(value:string)=>/^\d{10}-\d{2}-\d{6}$/.test(value);
const file=(value:string)=>/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,179}\.html?$/i.test(value);
export function secFilingIndexUrl(cik:number,accn:string):string{
  if(!Number.isInteger(cik)||cik<=0||!accession(accn))throw Error("SEC_FILING_ID_INVALID");
  return "https://www.sec.gov/Archives/edgar/data/"+cik+"/"+
    accn.replaceAll("-","")+"/"+accn+"-index.htm";
}
export function selectSecEarningsExhibit(cik:number,accn:string,indexHtml:string):
  {sourceUrl:string;filename:string}|null{
  const indexUrl=secFilingIndexUrl(cik,accn);
  const filingBase=indexUrl.slice(0,indexUrl.lastIndexOf("/")+1);
  if(typeof indexHtml!=="string"||indexHtml.length>1_000_000)throw Error("SEC_INDEX_INVALID");
  const rows=[...indexHtml.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
  const names:string[]=[];
  for(const row of rows){
    const cells=[...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)]
      .map(m=>m[1].replace(/<[^>]+>/g,"").replace(/\s+/g," ").trim());
    if(!cells.some(cell=>/^EX-99\.1$/i.test(cell)))continue;
    const hrefs=[...row[1].matchAll(/\bhref\s*=\s*["']([^"']+)["']/gi)];
    for(const href of hrefs){
      const hrefValue=href[1];
      // EDGAR document tables may emit bare filenames or accession-local
      // /Archives/ URLs. No cross-accession, remote, or parent paths.
      const expectedPath=filingBase.replace("https://www.sec.gov","");
      const filename=hrefValue.startsWith(expectedPath)
        ?hrefValue.slice(expectedPath.length):hrefValue;
      if(file(filename))names.push(filename);
    }
  }
  const distinct=[...new Set(names)];
  if(distinct.length!==1)return null;
  const filename=distinct[0];
  return {sourceUrl:filingBase+filename,filename};
}
function unescapeCommon(value:string){
  return value.replace(/&(nbsp|amp|lt|gt|quot|apos|#39|#34|#x27|#x22);/gi,(_,code:string)=>{
    const c=code.toLowerCase();
    return ({nbsp:" ",amp:"&",lt:"<",gt:">",quot:'"',apos:"'", "#39":"'","#34":'"',"#x27":"'","#x22":'"'} as Record<string,string>)[c]??" ";
  });
}
export function normalizeSecEarningsHtml(html:string):string{
  if(typeof html!=="string"||html.length>1_200_000)throw Error("SEC_EXHIBIT_INVALID");
  // Exclude scripts/styles, discard markup, keep paragraph boundaries.
  const stripped=html.replace(/<(script|style|svg)\b[^>]*>[\s\S]*?<\/\1\s*>/gi," ")
    .replace(/<\/(?:p|div|tr|li|h[1-6]|br|td|th)\s*>/gi,"\n")
    .replace(/<br\b[^>]*\/?>/gi,"\n")
    .replace(/<[^>]*>/g," ");
  return unescapeCommon(stripped).replace(/\r/g,"").replace(/[ \t]+/g," ")
    .replace(/\n\s*\n+/g,"\n").trim().slice(0,200_000);
}
const months:Record<string,number>={january:1,february:2,march:3,april:4,may:5,june:6,
  july:7,august:8,september:9,october:10,november:11,december:12};
export function findSecReportedQuarterEnd(text:string,filed:string):string|null{
  if(!date(filed)||typeof text!=="string")throw Error("SEC_PERIOD_INVALID");
  const matches:string[]=[];
  // Only an explicit "quarter ended" or "three months ended" statement,
  // not a calendar date inferred from fiscal quarter labels.
  for(const m of text.slice(0,12000).matchAll(
    /\b(?:quarter|three months)\s+ended\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(20\d{2})\b/gi)){
    const month=months[m[1].toLowerCase()],day=Number(m[2]),year=Number(m[3]);
    const value=year+"-"+String(month).padStart(2,"0")+"-"+String(day).padStart(2,"0");
    if(!date(value)||new Date(value+"T00:00:00Z").getUTCDate()!==day||value>filed)continue;
    matches.push(value);
  }
  return [...new Set(matches)].length===1?matches[0]:null;
}
