"use client";

import { useActionState, useState } from "react";
import { initializeAgRealTracking, recordDiscretionaryAgRealBuy } from "@/app/ag-real-tracking-actions";
import { initialActionState } from "@/lib/forms/action-state";
import FormMessage from "@/components/form-message";

export function AgRealTrackingSetup() {
  const [state, action, pending] = useActionState(initializeAgRealTracking, initialActionState);
  return <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
    <h2 className="text-lg font-semibold">Initialize AG Real Tracking</h2>
    <p className="mt-2 text-sm text-slate-600">Enter the amount of real brokerage cash you are allocating to this separate tracking ledger. This is a tracking balance, not a deposit, transfer, purchase, or position-size recommendation. AG Paper and Permanent Capital are unchanged.</p>
    <form action={action} className="mt-4 space-y-3">
      <label htmlFor="ag_real_starting_cash" className="block text-sm font-medium">Cash allocated for tracking ($)</label>
      <input id="ag_real_starting_cash" name="starting_capital" type="number" min="5" max="100000" step="0.01" required className="w-full rounded border border-slate-300 px-3 py-2" placeholder="40.00" />
      <button disabled={pending} className="rounded bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" type="submit">{pending ? "Initializing..." : "Create separate AG real ledger"}</button>
      <FormMessage state={state} />
    </form>
  </section>;
}

export function AgRealFillForm({portfolioId}: {portfolioId:string}) {
  const [state, action, pending] = useActionState(recordDiscretionaryAgRealBuy, initialActionState);
  const [executionIso, setExecutionIso] = useState("");
  return <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
    <h2 className="text-lg font-semibold">Record completed E*TRADE purchase</h2>
    <p className="mt-2 text-sm text-slate-600">For actual completed fills only. No order is placed. This is your discretionary real-money experiment, not a saved AI Committee authorization or an AG deterministic position-sizing instruction.</p>
    <form action={action} className="mt-4 grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="portfolio_id" value={portfolioId} />
      <label className="text-sm font-medium">Ticker<input name="ticker" required maxLength={10} placeholder="AMAT" className="mt-1 block w-full rounded border border-slate-300 px-3 py-2 uppercase" /></label>
      <label className="text-sm font-medium">Shares purchased<input name="quantity" type="number" min="0.001" step="0.001" required className="mt-1 block w-full rounded border border-slate-300 px-3 py-2" /></label>
      <label className="text-sm font-medium">Actual fill price per share ($)<input name="price_per_share" type="number" min="0.000001" step="0.000001" required className="mt-1 block w-full rounded border border-slate-300 px-3 py-2" /></label>
      <label className="text-sm font-medium">Fees ($)<input name="fees" type="number" min="0" step="0.01" defaultValue="0" required className="mt-1 block w-full rounded border border-slate-300 px-3 py-2" /></label>
      <label className="text-sm font-medium">Execution date and time (your local time)<input type="datetime-local" required onChange={e => setExecutionIso(e.target.value ? new Date(e.target.value).toISOString() : "")} className="mt-1 block w-full rounded border border-slate-300 px-3 py-2" /></label><input type="hidden" name="transaction_date" value={executionIso} />
      <label className="text-sm font-medium">Brokerage fill reference (optional)<input name="brokerage_reference" maxLength={100} className="mt-1 block w-full rounded border border-slate-300 px-3 py-2" /></label>
      <div className="sm:col-span-2"><button disabled={pending} type="submit" className="rounded bg-slate-900 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">{pending ? "Recording..." : "Record actual completed buy"}</button></div>
      <div className="sm:col-span-2"><FormMessage state={state} /></div>
    </form>
  </section>;
}
