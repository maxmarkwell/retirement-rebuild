"use client";

import {useEffect,useState} from "react";
import Link from "next/link";
import { assessAgDecisionStability, type AgStabilityRun, type AgStabilityAssessment } from "@/lib/discovery/accelerated-growth/decision-stability";
type Verdict="BUY"|"WATCH"|"REJECT";
type DiscoveryRun={runId?:string;comparisonComplete?:boolean;status?:string;
  rows?:Array<{cohort:string;symbol:string;status:string;score:{status:string;total:number}|null}>;
  error?:string};
type SavedHistoryEntry={
  id:string;symbol:string;verdict:Verdict;sourceMethod:string;
  generatedAt:string;quotePrice:number|null;quoteTimestamp:string|null;
  evidenceQuality:string;stabilityStatus:string;economicFactsIdentical:boolean|null;
  inputsIdentical:boolean|null;explanation:string;
};
type HistoryResponse={entries:SavedHistoryEntry[];count:number;error?:string};
type Outcome={
  source?:{method:string;runId:string|null;checkpointScore:number|null};
  symbol?:string;error?:string;blockers?:string[];researchGate?:string;
  quantitativeStatus?:string;quoteTimestamp?:string;limitations?:string[];
  quantitativeDiagnostic?:{
    eligibility:{quarterCount:number;comparableRevenueGrowthPoints:number;
      hasQuarterlyIncome:boolean;hasQuarterlyCashFlow:boolean;eligibleForScoring:boolean};
    revenueTrajectoryPoints:number;operatingMarginTrajectoryPoints:number;
    freeCashFlowMarginTrajectoryPoints:number;
    latestFourQuarterFcf:Array<{quarterEnd:string|null;hasDateMatchedFcf:boolean;
      hasRevenue:boolean;hasOperatingIncome:boolean}>;
    missingChecks:string[];quantitativeScore:number;baselineStatus:string;
    qualificationPath:string|null;
  };
  enterpriseValueDiagnostic?:{
    vendorEnterpriseValueUsd:number|null;
    reconstructedEnterpriseValueUsd:number|null;
    differencePct:number|null;status:string;
    vendorMarketCapUsd:number|null;
    balanceSheetDebtUsd:number|null;
    balanceSheetCashUsd:number|null;
    balanceSheetDate:string|null;quoteTimestamp:string|null;
    explanation:string;
  };
  researchFingerprints?:{
    version:string; valuationEconomicFactsSha256:string; fullValuationSha256:string;
    quantitativeSha256:string;catalystSha256:string;deepResearchSha256:string;
  };
  historySave?:{status:"NOT_REQUESTED"|"SAVED"|"FAILED";id:string|null};
  generatedAt?:string;
  committeeModelVersion?:string;
  priceDiscipline?:{
    status:string;conclusion:string;priceAtQuoteUsd:number|null;
    quoteTimestamp:string|null;trailingPriceToEarnings:number|null;
    trailingFcfYieldPct:number|null;cashConversionPct:number|null;
    reverseEarningsHurdle:Array<{terminalPriceToEarnings:number;annualEarningsGrowthRequiredPct:number}>;
    horizonYears:number;illustrativeAnnualReturnHurdlePct:number;
    entryValueUsd:null;marginOfSafetyPct:null;missingEvidence:string[];
    authorization:false;explanation:string;
  }|null;
  committee?:{decision:Verdict;model?:string;promptVersion?:string;ownershipThesis:string;committeeRationale:string;
    valuationEvidence:string;valuationDataQuality:string;
    strongestCounterEvidence:string[];requiredMonitoring:string[];
    invalidation:string[];confidence:number};
  decisionStatus?:string;portfolioEligible?:boolean;
  executionEnabled?:boolean;persisted?:boolean;
};
const symbols=["AMAT","ADI","ALAB"] as const;
const formatUsd=(n:number|null|undefined)=>n==null?"Unavailable":"$"+(n/1e9).toFixed(3)+"B";
export default function AgBuyDecisionTest(){
  const [symbol,setSymbol]=useState<(typeof symbols)[number]>("AMAT");
  const [busy,setBusy]=useState(false);
  const [outcome,setOutcome]=useState<Outcome|null>(null);
  const [httpStatus,setHttpStatus]=useState<number|null>(null);
  const [discovery,setDiscovery]=useState<DiscoveryRun|null>(null);
  const [discoveryError,setDiscoveryError]=useState<string|null>(null);
  const [lastRequested,setLastRequested]=useState<string>("AMAT");
  const [shadowRank,setShadowRank]=useState(1);
  const [saveResearch,setSaveResearch]=useState(false);
  const [history,setHistory]=useState<SavedHistoryEntry[]>([]);
  const [historyLoadError,setHistoryLoadError]=useState<string|null>(null);
  async function loadSavedHistory(){
    try{
      const response=await fetch("/api/accelerated-growth/research-history",
        {credentials:"same-origin",cache:"no-store"});
      if(!response.ok)throw Error("HISTORY_NOT_AVAILABLE");
      const data=await response.json() as HistoryResponse;
      setHistory(data.entries??[]);
      setHistoryLoadError(null);
    }catch{
      setHistoryLoadError("Unable to load saved research history.");
    }
  }
  useEffect(()=>{void loadSavedHistory();},[]);

  // Session-only, never persisted. A reload clears comparisons and no
  // research result is used as a portfolio signal.
  const [researchHistory,setResearchHistory]=useState<AgStabilityRun[]>([]);
  const [stability,setStability]=useState<AgStabilityAssessment|null>(null);
  useEffect(()=>{
    let active=true;
    fetch("/api/accelerated-growth/checkpointed-shadow",{cache:"no-store",credentials:"same-origin"})
      .then(async response=>{
        if(!response.ok)throw Error("DISCOVERY_CHECKPOINT_LOOKUP_FAILED");
        return await response.json() as DiscoveryRun;
      }).then(data=>{if(active)setDiscovery(data);})
      .catch(()=>{if(active)setDiscoveryError("Discovery checkpoint lookup unavailable");});
    return ()=>{active=false};
  },[]);
  const eligibleShadow=discovery?.comparisonComplete
    ? (discovery.rows??[]).filter(r=>r.cohort==="shadow"&&r.status==="complete"&&
        r.score?.status==="ADVANCE").sort((a,b)=>(b.score?.total??0)-(a.score?.total??0)||
        a.symbol.localeCompare(b.symbol)) : [];

  async function run(mode:"fixed"|"shadow"="fixed"){
    if(busy)return;
    if(mode==="shadow"&&(!discovery?.runId||!discovery.comparisonComplete||
       !eligibleShadow.length))return;
    setLastRequested(mode==="shadow"?"Independent shadow":symbol);
    setBusy(true);setOutcome(null);setHttpStatus(null);setStability(null);
    try{
      // Calls the existing server-authenticated Committee pilot. No
      // browser supplied evidence, discretionary order or BUY size.
      const query=mode==="shadow"
        ? "?run=1&symbol=AUTO&runId="+encodeURIComponent(discovery!.runId!)+"&rank="+shadowRank
        : "?run=1&symbol="+symbol;
      const response=saveResearch
        ? await fetch("/api/accelerated-growth/committee-pilot",{
            method:"POST",headers:{"Content-Type":"application/json"},
            cache:"no-store",credentials:"same-origin",
            body:JSON.stringify({
              action:"run_and_save",symbol:mode==="shadow"?"AUTO":symbol,
              ...(mode==="shadow"?{rank:shadowRank,runId:discovery!.runId}:{}),
              attemptId:crypto.randomUUID(),
            }),
          })
        : await fetch("/api/accelerated-growth/committee-pilot"+query,
            {cache:"no-store",credentials:"same-origin"});
      const data:Outcome=await response.json();
      setHttpStatus(response.status);
      setOutcome(data);
      if(data.historySave?.status==="SAVED")void loadSavedHistory();
      if(response.ok&&data.symbol&&data.committee?.decision&&data.generatedAt){
        const hashes=data.researchFingerprints;
        const record:AgStabilityRun={
          symbol:data.symbol, verdict:data.committee.decision,
          generatedAt:data.generatedAt,
          sourceMethod:data.source?.method??"UNKNOWN",
          sourceRunId:data.source?.runId??null,
          model:data.committee.model??null,
          promptVersion:data.committee.promptVersion??null,
          economicFactsHash:hashes?.valuationEconomicFactsSha256??null,
          fullValuationHash:hashes?.fullValuationSha256??null,
          quantitativeHash:hashes?.quantitativeSha256??null,
          catalystHash:hashes?.catalystSha256??null,
          deepResearchHash:hashes?.deepResearchSha256??null,
        };
        setStability(assessAgDecisionStability(researchHistory,record));
        setResearchHistory(prev=>[...prev.slice(-19),record]);
      }
    }catch{
      setOutcome({error:"PILOT_REQUEST_INTERRUPTED"});
    }finally{setBusy(false);}
  }
  const verdict=outcome?.committee?.decision;
  const blocked=!verdict&&outcome;
  return <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
    <h2 className="text-lg font-semibold text-slate-900">Can we find a BUY? Read-only Committee test</h2>
    <p className="mt-2 text-sm text-slate-700">
      Run one real-data research attempt against a fixed pilot company. The server
      checks dated quotes, share reconciliation, fundamentals and cash-flow quality,
      then attempts quantitative Discovery, catalyst research, adversarial research
      and an independent Investment Committee decision. A run may stop at any gate.
    </p>
    <p className="mt-2 text-sm font-semibold text-amber-900">
      This is NOT a trade. BUY means hypothetical ownership merit only, not an order
      or portfolio eligibility. This test can consume paid FMP and AI requests.
      There is no BUY quota and no guarantee of a BUY.
    </p>
    <label className="mt-4 flex items-start gap-2 text-sm">
      <input type="checkbox" checked={saveResearch} disabled={busy}
        onChange={event=>setSaveResearch(event.target.checked)} />
      Save a compact research outcome to my private history when this run reaches the Committee.
      No raw research dossier, portfolio decision, trade, or position size is saved.
      Saving is optional and applies only to this explicit new paid research run.
    </label>
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <label htmlFor="ag-buy-pilot-symbol" className="text-sm font-medium">Pilot company</label>
      <select id="ag-buy-pilot-symbol" className="rounded border border-slate-300 px-3 py-2"
        value={symbol} disabled={busy} onChange={e=>setSymbol(e.target.value as typeof symbol)}>
        {symbols.map(item=><option key={item} value={item}>{item}</option>)}
      </select>
      <button type="button" onClick={()=>run("fixed")} disabled={busy}
        className="rounded bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
        {busy?"Running research checks...":"Run one read-only BUY test"}
      </button>
    </div>
    <div className="mt-5 border-t border-slate-200 pt-4">
      <h3 className="text-base font-semibold">Independent Discovery candidate</h3>
      <p className="mt-1 text-sm text-slate-700">
        Select one highest-scored quantitative ADVANCE from the previously saved,
        completed independent 22-company shadow cohort. The server verifies the
        cohort and reruns all valuation, quantitative, research and Committee gates.
        This is a fresh research test, not a persisted decision or a guaranteed BUY.
      </p>
      <p className="mt-2 text-xs text-slate-600">
        {discoveryError??(!discovery?"Loading Discovery checkpoints...":
          !discovery.comparisonComplete?
          "No completed 44-company comparison available. Complete Discovery checkpoints first.":
          eligibleShadow.length?
          eligibleShadow.length+" independently sampled ADVANCE candidate(s); select a ranked candidate below.":"Completed shadow cohort has no quantitative ADVANCE candidate. No candidate will be forced through.")}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {eligibleShadow.length>1&&<label className="flex items-center gap-2 text-sm">
          Discovery rank
          <select value={shadowRank} disabled={busy} onChange={event=>setShadowRank(Number(event.target.value))}
            className="rounded border border-slate-300 bg-white px-2 py-2">
            {eligibleShadow.slice(0,5).map((candidate,index)=><option key={candidate.symbol} value={index+1}>
              #{index+1} {candidate.symbol} (quantitative score {candidate.score?.total.toFixed(1)})
            </option>)}
          </select>
        </label>}
        <button type="button" disabled={busy||!discovery?.comparisonComplete||
          !eligibleShadow.length} onClick={()=>run("shadow")}
          className="rounded bg-cyan-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {busy?"Running research checks...":"Test one discovered candidate (paid research)"}
        </button>
        <Link className="text-sm font-semibold text-cyan-800 underline"
          href="/accelerated-growth/discovery-shadow">Discovery comparison checkpoints</Link>
      </div>
    </div>
    {outcome&&<div aria-live="polite" className="mt-5 rounded-lg border border-slate-200 p-4">
      <p className="text-sm font-semibold">Result for {outcome.symbol??lastRequested}</p>
      {verdict?<><p className="mt-2 text-xl font-bold">{verdict} (HYPOTHETICAL)</p>
        {stability&&<section className="mt-3 rounded-md border border-slate-300 bg-slate-50 p-3 text-sm">
          <p className="font-semibold">Decision stability: {stability.status.replaceAll("_"," ")}</p>
          {stability.priorVerdict&&<p className="mt-1">
            Previous comparable run: {stability.priorVerdict}; current run: {stability.currentVerdict}.
            Economic facts {stability.economicFactsIdentical===null?"not comparable":
              stability.economicFactsIdentical?"match":"changed"}.
          </p>}
          <p className="mt-1">{stability.explanation}</p>
          <p className="mt-2 text-xs text-slate-600">
            This comparison is held only while this page is open. It does not retrieve
            historical runs, establish a stable investment signal, or authorize trades.
            Do not rerun paid research solely to force agreement.
          </p>
        </section>}
        {outcome.source?.method==="INDEPENDENT_SHADOW_ADVANCE"&&
          <p className="mt-1 text-xs font-semibold text-cyan-800">Selected by independent saved Discovery cohort; Committee was not given a user-nominated stock.</p>}
        {outcome.priceDiscipline&&<section className="mt-4 rounded-md border border-slate-300 bg-slate-50 p-4">
          <h3 className="text-sm font-semibold text-slate-900">Price &amp; margin-of-safety preflight</h3>
          <p className="mt-1 font-semibold text-amber-900">ENTRY PRICE NOT ESTABLISHED</p>
          <p className="mt-1 text-xs text-slate-600">
            No validated margin of safety or entry value. The Committee's BUY is ownership-merit
            research only. This price preflight cannot authorize an order or position size.
          </p>
          {outcome.priceDiscipline.reverseEarningsHurdle.length>0&&<>
            <p className="mt-3 text-sm font-semibold">Reverse earnings-growth hurdle (illustrative, not a forecast)</p>
            <p className="text-xs text-slate-600">
              Required annual net-income growth over {outcome.priceDiscipline.horizonYears} years
              for a hypothetical {outcome.priceDiscipline.illustrativeAnnualReturnHurdlePct}% annual
              price return, under fixed ending P/E assumptions. No dividends or taxes modeled.
            </p>
            <table className="mt-2 w-full text-left text-sm">
              <thead><tr><th className="py-1">Ending P/E</th><th className="py-1">Required annual earnings growth</th></tr></thead>
              <tbody>{outcome.priceDiscipline.reverseEarningsHurdle.map(item=><tr key={item.terminalPriceToEarnings}>
                <td className="py-1">{item.terminalPriceToEarnings}×</td>
                <td className="py-1">{item.annualEarningsGrowthRequiredPct.toFixed(1)}%</td>
              </tr>)}</tbody>
            </table>
          </>}
          <details className="mt-3 text-xs"><summary>Why entry economics are not verified</summary>
            <p className="mt-1">{outcome.priceDiscipline.missingEvidence.join("; ").replaceAll("_"," ")}</p>
            <p className="mt-2">{outcome.priceDiscipline.explanation}</p>
          </details>
        </section>}
        <p className="mt-2 text-sm"><strong>Thesis:</strong> {outcome.committee?.ownershipThesis}</p>
        <p className="mt-2 text-sm"><strong>Reasoning:</strong> {outcome.committee?.committeeRationale}</p>
        <p className="mt-2 text-sm"><strong>Valuation:</strong> {outcome.committee?.valuationEvidence}</p>
        <p className="mt-2 text-sm"><strong>Evidence quality:</strong> {outcome.committee?.valuationDataQuality}</p>
        {!!outcome.committee?.strongestCounterEvidence?.length&&<p className="mt-2 text-sm">
          <strong>Counter-evidence:</strong> {outcome.committee.strongestCounterEvidence.join("; ")}</p>}
        {!!outcome.committee?.requiredMonitoring?.length&&<p className="mt-2 text-sm">
          <strong>Monitor:</strong> {outcome.committee.requiredMonitoring.join("; ")}</p>}
      </>:blocked?<><p className="mt-2 text-base font-semibold text-amber-900">NO BUY DECISION REACHED</p>
        <p className="mt-1 text-sm">Stopped at: {outcome.error??outcome.researchGate??"UNVERIFIED_RESEARCH_GATE"}</p>
        {outcome.quantitativeStatus&&<p className="text-sm">Quantitative status: {outcome.quantitativeStatus}</p>}
        {!!outcome.blockers?.length&&<p className="mt-2 text-sm">Blockers: {outcome.blockers.join("; ")}</p>}
        {outcome.quantitativeDiagnostic&&<div className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm">
          <p className="font-semibold">Quantitative Discovery evidence check</p>
          <p className="mt-1">Income quarters: {outcome.quantitativeDiagnostic.eligibility.quarterCount} of 8 required;
            year-over-year revenue points: {outcome.quantitativeDiagnostic.revenueTrajectoryPoints} of 4 required;
            operating-margin points: {outcome.quantitativeDiagnostic.operatingMarginTrajectoryPoints} of 3 required;
            FCF-margin points: {outcome.quantitativeDiagnostic.freeCashFlowMarginTrajectoryPoints} of 3 required.</p>
          <p className="mt-2 font-medium">Missing checks: {outcome.quantitativeDiagnostic.missingChecks.length
            ?outcome.quantitativeDiagnostic.missingChecks.join("; ").replaceAll("_"," "):"No missing data check; candidate did not qualify under quantitative scoring."}</p>
          <p className="mt-2 text-xs">Latest four cash-flow coverage (date-matched):</p>
          <ul className="ml-5 mt-1 list-disc text-xs">
            {outcome.quantitativeDiagnostic.latestFourQuarterFcf.map((q,index)=>
              <li key={index}>{q.quarterEnd??"Undated quarter"}: {q.hasDateMatchedFcf?"FCF available":"FCF unavailable or unmatched"};
                revenue {q.hasRevenue?"available":"missing"}, operating income {q.hasOperatingIncome?"available":"missing"}</li>)}
          </ul>
          <p className="mt-2 text-xs text-amber-900">
            These are data sufficiency checks, not a stock recommendation. A missing vendor quarter
            or cash-flow alignment issue must be verified before changing eligibility rules.</p>
        </div>}

        {outcome.quoteTimestamp&&<p className="text-xs">Latest quote timestamp: {outcome.quoteTimestamp}</p>}
        {outcome.blockers?.includes("ENTERPRISE_VALUE_UNVERIFIED_OR_MISMATCH")&&
          outcome.enterpriseValueDiagnostic&&<div className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm">
          <p className="font-semibold">Enterprise-value reconciliation details</p>
          <p className="mt-1">Vendor EV: {formatUsd(outcome.enterpriseValueDiagnostic.vendorEnterpriseValueUsd)}</p>
          <p>Reconstructed EV: {formatUsd(outcome.enterpriseValueDiagnostic.reconstructedEnterpriseValueUsd)}</p>
          <p>Difference: {outcome.enterpriseValueDiagnostic.differencePct==null
            ?"Unavailable":outcome.enterpriseValueDiagnostic.differencePct.toFixed(2)+"%"}</p>
          <p className="mt-1">Inputs: market cap {formatUsd(outcome.enterpriseValueDiagnostic.vendorMarketCapUsd)},
            debt {formatUsd(outcome.enterpriseValueDiagnostic.balanceSheetDebtUsd)},
            cash {formatUsd(outcome.enterpriseValueDiagnostic.balanceSheetCashUsd)}.</p>
          <p className="mt-1 text-xs">Balance sheet: {outcome.enterpriseValueDiagnostic.balanceSheetDate??"undated"};
            quote: {outcome.enterpriseValueDiagnostic.quoteTimestamp??"undated"}.</p>
          <p className="mt-2 text-xs text-amber-900">{outcome.enterpriseValueDiagnostic.explanation}</p>
        </div>}
        {!!outcome.limitations?.length&&<details className="mt-2 text-xs">
          <summary>Additional evidence limitations</summary>
          <p>{outcome.limitations.join("; ")}</p>
        </details>}
        {httpStatus&&<p className="mt-2 text-xs text-slate-500">HTTP status: {httpStatus}</p>}
      </>:null}
      {outcome.historySave?.status==="SAVED"&&
        <p className="mt-3 text-sm font-semibold text-emerald-800">Research summary saved to private history.</p>}
      {outcome.historySave?.status==="FAILED"&&
        <p className="mt-3 text-sm font-semibold text-amber-900">
          Research completed, but history was not saved. Do not rerun paid research merely to retry saving.
        </p>}
      {outcome.researchFingerprints&&<details className="mt-4 rounded-md border border-slate-200 p-3 text-xs">
        <summary className="cursor-pointer font-semibold">Research reproducibility fingerprints</summary>
        <p className="mt-2">These SHA-256 digests are not proof of data accuracy.
          Compare them between runs to identify input changes without saving raw dossiers.</p>
        {outcome.generatedAt&&<p>Run generated: {outcome.generatedAt}</p>}
        <p>Committee model: {outcome.committee?.model??"Unavailable"}; prompt: {outcome.committee?.promptVersion??"Unavailable"}</p>
        <p>Fingerprint version: {outcome.researchFingerprints.version}</p>
        <div className="mt-2 space-y-1 font-mono break-all">
          <p>Economic facts: {outcome.researchFingerprints.valuationEconomicFactsSha256}</p>
          <p>Full valuation: {outcome.researchFingerprints.fullValuationSha256}</p>
          <p>Quantitative: {outcome.researchFingerprints.quantitativeSha256}</p>
          <p>Catalyst: {outcome.researchFingerprints.catalystSha256}</p>
          <p>Deep research: {outcome.researchFingerprints.deepResearchSha256}</p>
        </div>
        <p className="mt-2">If economic facts match but dossier hashes differ, inspect
          research-input drift. If all hashes and prompt/model match but the verdict
          changes, investigate model variability. The digests themselves do not
          identify which individual claim changed.</p>
      </details>}
      <p className="mt-3 text-xs text-slate-600">
        Research only. No position sizing, order submission or portfolio writes. Results are
        saved only when the save option is enabled and confirmed above. Investment decisions are never persisted by this lab.
      </p>
    </div>}
    <section className="mt-5 rounded-lg border border-slate-200 p-4">
      <h3 className="text-base font-semibold">Saved research history (last 50)</h3>
      <p className="mt-1 text-xs text-slate-600">Only explicitly saved Committee results are listed.
        These are user-scoped research summaries, not tamper-proof compliance records or
        position decisions. Prior unsaved LRCX/FTK/CTRI outcomes cannot be reconstructed.</p>
      {historyLoadError&&<p className="mt-2 text-sm text-amber-900">{historyLoadError}</p>}
      {!historyLoadError&&history.length===0&&<p className="mt-2 text-sm text-slate-600">
        No saved research outcomes yet. Existing read-only experiments are not retroactively saved.
      </p>}
      {history.length>0&&<div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b">
            <th className="p-2">Research date</th><th className="p-2">Symbol</th>
            <th className="p-2">Committee</th><th className="p-2">History comparison</th>
          </tr></thead>
          <tbody>{history.map(item=><tr key={item.id} className="border-b border-slate-100">
            <td className="p-2 text-xs">{new Date(item.generatedAt).toLocaleString()}</td>
            <td className="p-2 font-semibold">{item.symbol}</td>
            <td className="p-2">{item.verdict}</td>
            <td className="p-2 text-xs">
              <span>{item.stabilityStatus.replaceAll("_"," ")}</span>
              <details><summary className="cursor-pointer underline">Evidence</summary>
                <p>{item.explanation}</p></details>
            </td>
          </tr>)}</tbody>
        </table>
      </div>}
    </section>
  </section>;
}
