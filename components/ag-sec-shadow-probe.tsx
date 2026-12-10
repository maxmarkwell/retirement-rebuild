"use client";

import {useState} from "react";

type Finding = {
  symbol:string;
  result:"SIGNALS_PRESENT"|"NO_MECHANICAL_SIGNAL"|"EVIDENCE_GAP";
  gaps?:string[];
  sourceUrl?:string;
  report?:{
    signals:Array<{path:string;mechanism:string;observation:string;periodEnd:string}>;
    fiscalEnds:string[];
    missing:string[];
  }|null;
  economicsMissing?:string[];
  priorQuarterReview?:{
    status:"COMPARISON_AVAILABLE"|"EVIDENCE_GAP"|"INCONSISTENCY_FOUND";
    checks:Array<{
      metric:string;status:string;reportedGrowthPct:number;
      priorUsdMillions:number|null;impliedGrowthPct:number|null;
      priorEnd:string|null;priorFiled:string|null;priorAccession:string|null;reason:string;
    }>;
    currentYearGaapVerified:false;cashConversionVerified:false;
  }|null;
  earningsHeadlineGap?:string|null;
  earningsHeadline?:{
    status:"CLAIMS_EXTRACTED"|"EVIDENCE_GAP"|"CONFLICTING_CLAIMS";
    filed:string;periodEnd:string;sourceUrl:string;
    claims:Array<{metric:string;reportedGrowthPct:number;reportedValueUsdMillions:number;status:string}>;
    gaps:string[];gaapReconciled:false;comparablePeriodValidated:false;
  }|null;
  earningsCoverage?:{
    status:"NEWER_EARNINGS_8K_FOUND"|"NO_NEWER_EARNINGS_8K_IN_RECENT_INDEX"|"EVIDENCE_GAP";
    latestMatched10QFiled:string|null;
    filings:Array<{filed:string;accession:string;sourceUrl:string;items:string}>;
    caveat:string;
  };
  quarterly?:{
    status:"SIGNALS_PRESENT"|"NO_MECHANICAL_SIGNAL"|"EVIDENCE_GAP";
    revenueGrowthPct:number|null; operatingIncomeGrowthPct:number|null;
    operatingMarginChangePp:number|null;
    periods?:{latest:{end:string};prior:{end:string}}|null;
    signals:Array<{path:string;mechanism:string;observation:string}>;
    gaps:string[];
  };
};
type Probe = {
  error?:string;runId?:string;asOf?:string;
  candidateSelection?:string;paidVendorRequests?:number;
  candidates?:Finding[];notice?:string;
};

export default function AgSecShadowProbe({runId}:{runId:string}) {
  const [busy,setBusy]=useState(false);
  const [response,setResponse]=useState<Probe|null>(null);
  async function investigate(){
    if(busy)return;
    setBusy(true);setResponse(null);
    try{
      const result=await fetch("/api/accelerated-growth/sec-shadow-opportunity-probe",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({runId}),
      });
      const data=await result.json() as Probe;
      setResponse(result.ok?data:{error:data.error??"SEC probe unavailable."});
    }catch{setResponse({error:"SEC research request interrupted; no trades or portfolio writes were made."});}
    finally{setBusy(false);}
  }
  return <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
    <h2 className="text-lg font-semibold">Opportunity Hunter: public filing probe</h2>
    <p className="mt-2 text-sm text-slate-600">
      Investigate three previously overlooked independent-shadow REVIEW candidates
      using original annual SEC 10-K financial facts. This manually initiated
      probe makes at most thirteen free SEC requests and no paid FMP or AI calls.
      It compares original 10-K annual facts with matched original 10-Q quarterly data. Newer 8-K Item 2.02 exhibits may be inspected for issuer-claimed headlines, without scoring their figures. This is not a BUY
      recommendation. Emerging opportunities, catalysts, and valuation gaps
      require additional research.
    </p>
    <button type="button" disabled={busy} onClick={investigate}
      className="mt-4 rounded bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
      {busy?"Reviewing SEC financial facts...":"Probe 3 missed candidates (SEC only)"}
    </button>
    {response?.error&&<p role="alert" className="mt-3 text-sm text-amber-800">{response.error}</p>}
    {response?.candidates&&<div className="mt-4 space-y-3">
      <p className="text-xs text-slate-600">SEC research as of {response.asOf}. Zero paid data calls.
        Results are temporary and do not alter the completed comparison.</p>
      {response.candidates.map(candidate=><div key={candidate.symbol}
        className="rounded-lg border border-slate-200 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong>{candidate.symbol}</strong>
          <span className="text-xs font-medium text-slate-700">{candidate.result.replaceAll("_"," ")}</span>
        </div>
        {candidate.sourceUrl&&<a className="mt-1 inline-block text-xs text-cyan-800 underline"
          href={candidate.sourceUrl} target="_blank" rel="noopener noreferrer">Source: SEC Company Facts</a>}
        {candidate.earningsCoverage && <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3">
          <p className="text-sm font-semibold">Newer earnings filing coverage: {candidate.earningsCoverage.status.replaceAll("_"," ")}</p>
          {candidate.earningsCoverage.filings.map(filing=><p key={filing.accession} className="mt-1 text-sm">
            <a className="text-cyan-800 underline" href={filing.sourceUrl} target="_blank" rel="noopener noreferrer">
              SEC 8-K Item 2.02 filed {filing.filed}</a>
          </p>)}
          <p className="mt-1 text-xs text-slate-600">{candidate.earningsCoverage.caveat}</p>
        </div>}
        {candidate.earningsHeadline && <div className="mt-3 rounded-md border border-slate-200 p-3">
          <p className="text-sm font-semibold">Unreconciled 8-K exhibit claims: {candidate.earningsHeadline.status.replaceAll("_"," ")}</p>
          <p className="text-xs text-slate-500">Quarter ended {candidate.earningsHeadline.periodEnd}; filed {candidate.earningsHeadline.filed}</p>
          <a href={candidate.earningsHeadline.sourceUrl} target="_blank" rel="noopener noreferrer"
            className="text-xs text-cyan-800 underline">SEC earnings exhibit (original source)</a>
          {candidate.earningsHeadline.claims.map(claim=><p key={claim.metric} className="mt-1 text-sm">
            {claim.metric.replaceAll("_"," ")}: issuer reports +{claim.reportedGrowthPct}% to ${claim.reportedValueUsdMillions}M
          </p>)}
          <p className="mt-2 text-xs text-amber-800">Issuer claims only: prior-year comparability, GAAP reconciliation,
            cash conversion and valuation remain unverified. No investment recommendation.</p>
          {!!candidate.earningsHeadline.gaps.length && <p className="text-xs text-amber-800">
            Missing/ambiguous: {candidate.earningsHeadline.gaps.join(", ")}</p>}
        </div>}
        {candidate.priorQuarterReview && <div className="mt-3 rounded-md border border-slate-200 p-3">
          <p className="text-sm font-semibold">Original prior-year 10-Q comparison: {candidate.priorQuarterReview.status.replaceAll("_"," ")}</p>
          {candidate.priorQuarterReview.checks.map(check=><p key={check.metric} className="mt-1 text-xs">
            {check.metric.replaceAll("_"," ")}: {check.status.replaceAll("_"," ")}
            {check.impliedGrowthPct!==null && <>; implied growth using original prior-year 10-Q: {check.impliedGrowthPct.toFixed(1)}%
              (reported: {check.reportedGrowthPct}%; prior quarter {check.priorEnd}, filed {check.priorFiled})</>}
            {check.impliedGrowthPct===null && <>; {check.reason.replaceAll("_"," ")}</>}
          </p>)}
          <p className="mt-2 text-xs text-amber-800">
            Comparison is a rounding-level cross-check only. Current 8-K values are issuer claims,
            not independently verified GAAP facts. No cash-flow or valuation conclusion.</p>
        </div>}
        {candidate.earningsHeadlineGap && <p className="mt-2 text-xs text-amber-800">
          8-K exhibit evidence gap: {candidate.earningsHeadlineGap}</p>}
        {candidate.quarterly && <div className="mt-3 rounded-md bg-slate-50 p-3">
          <p className="text-sm font-semibold">Latest matched original 10-Q comparison: {candidate.quarterly.status.replaceAll("_"," ")}</p>
          {candidate.quarterly.periods && <p className="text-xs text-slate-500">Comparable quarter ends: {candidate.quarterly.periods.prior.end} and {candidate.quarterly.periods.latest.end}</p>}
          {candidate.quarterly.revenueGrowthPct!==null && <p className="text-sm">Year-over-year revenue: {candidate.quarterly.revenueGrowthPct.toFixed(1)}%</p>}
          {candidate.quarterly.operatingIncomeGrowthPct!==null && <p className="text-sm">Year-over-year operating income: {candidate.quarterly.operatingIncomeGrowthPct.toFixed(1)}%</p>}
          {candidate.quarterly.operatingMarginChangePp!==null && <p className="text-sm">Operating-margin change: {candidate.quarterly.operatingMarginChangePp.toFixed(1)} percentage points</p>}
          {candidate.quarterly.signals.map((signal,i)=><p key={i} className="mt-2 text-sm">{signal.path.replaceAll("_"," ")}: {signal.observation}</p>)}
          {!!candidate.quarterly.gaps.length && <p className="mt-1 text-xs text-amber-800">Quarterly limitations: {candidate.quarterly.gaps.join(", ")}</p>}
        </div>}
        {candidate.report?.signals.map((signal,i)=><p key={i} className="mt-2 text-sm text-slate-700">
          <span className="font-semibold">{signal.path.replaceAll("_"," ")}:</span> {signal.observation}
          <span className="text-xs text-slate-500"> ({signal.periodEnd})</span>
        </p>)}
        {candidate.result==="NO_MECHANICAL_SIGNAL"&&<p className="mt-2 text-sm text-slate-600">
          No signal under the specified historical annual tests. Other thesis paths remain open.</p>}
        {!!candidate.gaps?.length&&<p className="mt-2 text-xs text-amber-800">
          Evidence gaps: {candidate.gaps.join(", ")}</p>}
        {!!candidate.report?.missing.length&&<p className="mt-2 text-xs text-slate-600">
          Missing financial context: {candidate.report.missing.join(", ")}</p>}
        {!!candidate.economicsMissing?.length&&<p className="mt-2 text-xs text-slate-600">
          Still needed before an investment decision: dated price/value, counter-evidence and downside scenarios.</p>}
      </div>)}
      <p className="text-xs text-slate-600">{response.notice}</p>
    </div>}
  </section>;
}
