/**
 * Conservative read-only extraction of issuer-claimed growth headlines from
 * human-readable SEC 8-K earnings exhibit text. Does not parse raw HTML.
 * A caller must independently verify the source document and filing metadata.
 * No financial fact is promoted to a 10-Q, recommendation, or score.
 */
export const AG_8K_HEADLINE_VERSION="ag-8k-headlines-v1";
export type AgHeadlineMetric="revenue"|"gross_profit"|"operating_income"|"adjusted_ebitda";
export type AgHeadlineClaim={
  metric:AgHeadlineMetric;reportedGrowthPct:number;reportedValueUsdMillions:number;
  evidence:string;status:"ISSUER_CLAIM_UNRECONCILED";
};
export type AgHeadlineEvidence={
  version:typeof AG_8K_HEADLINE_VERSION;
  status:"CLAIMS_EXTRACTED"|"EVIDENCE_GAP"|"CONFLICTING_CLAIMS";
  issuer:string;filed:string;periodEnd:string;sourceUrl:string;
  claims:AgHeadlineClaim[];gaps:string[];
  comparablePeriodValidated:false;gaapReconciled:false;
  valuationAssessed:false;recommendation:null;executionEnabled:false;
};
const date=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&
  !Number.isNaN(Date.parse(v+"T00:00:00Z"));
const rules:Array<[AgHeadlineMetric,RegExp]>=[
  ["revenue",/\brevenue\s+increases?\s+(\d{1,3}(?:\.\d+)?)%\s+to\s+(?:a\s+record\s+)?\$([\d,]+(?:\.\d+)?)\s+million\b/gi],
  ["gross_profit",/\bgross\s+profit\s+increases?\s+(\d{1,3}(?:\.\d+)?)%\s+to\s+(?:a\s+record\s+)?\$([\d,]+(?:\.\d+)?)\s+million\b/gi],
  ["operating_income",/\b(?:income\s+from\s+operations|operating\s+income)\s+increases?\s+(\d{1,3}(?:\.\d+)?)%\s+to\s+(?:a\s+record\s+)?\$([\d,]+(?:\.\d+)?)\s+million\b/gi],
  ["adjusted_ebitda",/\badjusted\s+EBITDA(?:\s*[*†])?\s+(?:also\s+)?increases?\s+(\d{1,3}(?:\.\d+)?)%\s+to\s+(?:a\s+record\s+)?\$([\d,]+(?:\.\d+)?)\s+million\b/gi],
];
export function extractAg8kHeadlines(input:{
  issuer:string;filed:string;periodEnd:string;sourceUrl:string;text:string;
}):AgHeadlineEvidence{
  const {issuer,filed,periodEnd,sourceUrl,text}=input;
  if(!/^[A-Z][A-Z0-9.-]{0,14}$/.test(issuer)||!date(filed)||!date(periodEnd)||
    periodEnd>filed||!/^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\/\d+\/[a-zA-Z0-9_.-]+$/.test(sourceUrl)||
    typeof text!=="string"||text.length>250_000)throw Error("AG_8K_EVIDENCE_INVALID_INPUT");
  // Only the opening release headline, not tables or repeated segment claims.
  // Normalize whitespace without accepting general untrusted HTML as text.
  const opening=text.slice(0,3000).replace(/\s+/g," ");
  const gaps:string[]=[];
  const claims:AgHeadlineClaim[]=[];
  for(const [metric,regex] of rules){
    regex.lastIndex=0;
    const matches=[...opening.matchAll(regex)];
    if(matches.length>1){
      gaps.push("AMBIGUOUS_MULTIPLE_"+metric.toUpperCase());
      continue;
    }
    if(matches.length!==1){gaps.push("HEADLINE_"+metric.toUpperCase()+"_NOT_FOUND");continue;}
    const m=matches[0],growth=Number(m[1]),value=Number(m[2].replaceAll(",",""));
    if(!Number.isFinite(growth)||!Number.isFinite(value)||growth<0||growth>100||
      value<=0||value>100000){
      gaps.push("HEADLINE_"+metric.toUpperCase()+"_INVALID");continue;
    }
    claims.push({metric,reportedGrowthPct:growth,reportedValueUsdMillions:value,
      evidence:m[0],status:"ISSUER_CLAIM_UNRECONCILED"});
  }
  const conflicting=gaps.some(g=>g.startsWith("AMBIGUOUS_MULTIPLE_"));
  return {version:AG_8K_HEADLINE_VERSION,
    status:conflicting?"CONFLICTING_CLAIMS":claims.length?"CLAIMS_EXTRACTED":"EVIDENCE_GAP",
    issuer,filed,periodEnd,sourceUrl,claims:conflicting?[]:claims,gaps,
    comparablePeriodValidated:false,gaapReconciled:false,
    valuationAssessed:false,recommendation:null,executionEnabled:false};
}
