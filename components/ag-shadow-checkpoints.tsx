"use client";

import { useEffect, useState } from "react";
import AgSecShadowProbe from "./ag-sec-shadow-probe";

type Row = {
  cohort: string; slot: number; symbol: string; sector: string | null;
  bucket: string; status: string; attempt_count: number;
  score: { total:number; status:string; fundamentalAcceleration:number } | null;
};
type Run = {
  runId?: string; status: string; progress?: {completed:number;requested:number;incumbentCompleted:number;shadowCompleted:number};
  comparison?: {incumbentAdvanceCount:number;shadowAdvanceCount:number};
  comparisonComplete?: boolean; pausedAt?: string|null; rows?: Row[]; notice?: string;
  error?: string;
};
const endpoint = "/api/accelerated-growth/checkpointed-shadow";

export default function AgShadowCheckpoints() {
  const [state, setState] = useState<Run | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let mounted = true;
    fetch(endpoint, {cache:"no-store"}).then(r=>r.json())
      .then(data=>{if(mounted)setState(data)})
      .catch(()=>{if(mounted)setMessage("Unable to load experiment status.")});
    return ()=>{mounted=false};
  }, []);
  async function submit(action: "start" | "next") {
    if (busy) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch(endpoint, { method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action,runId:state?.runId}) });
      const data = await response.json() as Run;
      if (!response.ok) {
        setMessage(data.error ?? "The evaluation was blocked.");
        // Reload read-only state, since the error may have persisted a cooldown.
        const fresh = await fetch(endpoint, {cache:"no-store"}).then(r=>r.json());
        setState(fresh);
      } else {
        setState(data);
      }
    } catch {
      setMessage("Network request interrupted. Reload status before retrying; an in-flight evaluation may have completed.");
    } finally {
      setBusy(false);
    }
  }
  const rows = state?.rows ?? [];
  const incomplete = rows.filter(r=>r.status==="pending").length;
  const running = rows.some(r=>r.status==="running");
  const pauseExpired = state?.status === "paused_rate_limit" && !!state.pausedAt &&
    Date.now() - new Date(state.pausedAt).getTime() >= 6 * 60 * 60 * 1000;
  const runnable = state?.status === "active" || pauseExpired;
  const nextDisabled = busy || !state?.runId || !runnable || running;
  return <div className="space-y-5">
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold">Independent Discovery comparison</h2>
      <p className="mt-2 text-sm text-slate-600">
        A fixed 22-versus-22 quantitative research sample. The first action captures the eligible universe and candidate list; each subsequent click evaluates exactly one company using paid financial data. No AI research, portfolio writes, Committee decisions, sizing, or trades.
      </p>
      {!state?.runId
        ? <button type="button" disabled={busy} onClick={()=>submit("start")} className="mt-4 rounded bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {busy?"Capturing sample...":"Create frozen comparison (vendor screener requests)"}
          </button>
        : <>
          <p className="mt-3 text-sm font-semibold">Progress: {state.progress?.completed ?? 0} / {state.progress?.requested ?? 44} completed</p>
          <p className="mt-1 text-xs text-slate-600">Incumbent {state.progress?.incumbentCompleted ?? 0}/22 · Independent shadow {state.progress?.shadowCompleted ?? 0}/22 · Pending {incomplete}</p>
          <p className="mt-1 text-xs text-slate-600">Run ID: {state.runId} · Status: {state.status}</p>
          {state.status==="paused_rate_limit" && <p className="mt-2 text-sm text-amber-800">Vendor limit detected. The run is paused for at least six hours; a daily quota may require longer. Completed checkpoints remain saved.</p>}
          {(state.status==="active" || state.status==="paused_rate_limit") && !state.comparisonComplete && !running &&
            <button type="button" disabled={nextDisabled} onClick={()=>submit("next")}
              className="mt-4 rounded bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              {busy?"Evaluating...":state.status==="paused_rate_limit" ? "Resume next ONE company after cooldown" : "Evaluate next ONE company (vendor credits)"}
            </button>}
          {state.comparisonComplete && <p className="mt-3 text-sm font-semibold">All candidates scored. Incumbent ADVANCE {state.comparison?.incumbentAdvanceCount}; independent shadow ADVANCE {state.comparison?.shadowAdvanceCount}. These are not investment decisions.</p>}
        </>}
      {message && <p role="alert" className="mt-3 text-sm text-amber-800">{message}</p>}
      {state?.notice && <p className="mt-3 text-xs text-slate-600">{state.notice}</p>}
    </section>
    {state?.comparisonComplete && state.runId && <AgSecShadowProbe runId={state.runId} />}
    {rows.length > 0 && <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold">Saved research checkpoints</h2>
      <p className="mt-1 text-xs text-slate-600">Partial scores are diagnostic only and must not be promoted to Committee or investment decisions.</p>
      <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr className="border-b"><th className="p-2">Cohort</th><th className="p-2">Ticker</th><th className="p-2">Status</th><th className="p-2">Score</th></tr></thead>
        <tbody>{rows.map(r=><tr key={r.cohort+":"+r.slot} className="border-b border-slate-100">
          <td className="p-2">{r.cohort}</td><td className="p-2 font-semibold">{r.symbol}</td>
          <td className="p-2">{r.score?.status ?? r.status}</td>
          <td className="p-2">{r.score?.total?.toFixed(1) ?? "Not evaluated"}</td>
        </tr>)}</tbody>
      </table></div>
    </section>}
  </div>;
}
