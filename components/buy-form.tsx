"use client";

import { useActionState, useState } from "react";
import { AgRealFillForm, AgRealTrackingSetup } from "@/components/ag-real-tracking-form";
import { addBuyTransaction } from "@/app/actions";
import {
  initialActionState,
  type ActionState,
} from "@/lib/forms/action-state";
import FormMessage from "@/components/form-message";

type Portfolio = {
  id: string;
  name: string;
};

type BuyFormProps = {
  portfolios: Portfolio[];
  agRealPortfolioId?: string | null;
};

export default function BuyForm({
  portfolios,
  agRealPortfolioId,
}: BuyFormProps) {
  const [selectedPortfolio, setSelectedPortfolio] = useState("");
  const agRealSelected = selectedPortfolio === "ag-real-tracking";
  const [state, formAction, pending] = useActionState<
    ActionState,
    FormData
  >(addBuyTransaction, initialActionState);

  return (
    <div className="mt-10 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
      <h2 className="text-xl font-semibold text-gray-900">
        Record Manual Buy
      </h2>

      <p className="mt-1 text-sm text-gray-600">
        Manually record a transaction in the selected portfolio. This does not place a brokerage order.
      </p>

      <div className="mt-6">
        <label htmlFor="buy_portfolio_id" className="mb-1 block text-sm font-medium text-gray-700">Portfolio</label>
        <select id="buy_portfolio_id" required value={selectedPortfolio} onChange={e => setSelectedPortfolio(e.target.value)}
          className="w-full rounded border border-gray-300 px-3 py-2">
          <option value="">Select a portfolio</option>
          <option value="ag-real-tracking">Accelerated Growth (Real Money)</option>
          {portfolios.map((portfolio) => (
            <option key={portfolio.id} value={portfolio.id}>{portfolio.name}</option>
          ))}
        </select>
      </div>

      {agRealSelected ? (
        <div className="mt-4">
          {agRealPortfolioId ? (
            <><AgRealFillForm portfolioId={agRealPortfolioId} /><a className="mt-3 inline-block text-sm font-semibold text-cyan-800 underline" href="/accelerated-growth/real-tracking">View AG real holdings and fill history</a></>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-slate-700">Set up your separate AG Real Money tracking ledger once, then record completed brokerage purchases here.</p>
              <AgRealTrackingSetup />
              <p className="text-xs text-slate-600">After setup, refresh Mission Control and select Accelerated Growth (Real Money) again. No trade is placed during setup.</p>
            </div>
          )}
        </div>
      ) : selectedPortfolio ? (
        <>
          <div className="mt-4"><FormMessage state={state} /></div>
          <form action={formAction} className="mt-6 grid gap-4 md:grid-cols-2">
            <input type="hidden" name="portfolio_id" value={selectedPortfolio} />
        <div>
          <label
            htmlFor="buy_ticker"
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Ticker
          </label>

          <input
            id="buy_ticker"
            name="ticker"
            type="text"
            required
            placeholder="MSFT"
            className="w-full rounded border border-gray-300 px-3 py-2 uppercase"
          />
        </div>

        <div>
          <label
            htmlFor="buy_quantity"
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Quantity
          </label>

          <input
            id="buy_quantity"
            name="quantity"
            type="number"
            min="0.00000001"
            step="0.00000001"
            required
            className="w-full rounded border border-gray-300 px-3 py-2"
          />
        </div>

        <div>
          <label
            htmlFor="buy_price_per_share"
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Price Per Share
          </label>

          <input
            id="buy_price_per_share"
            name="price_per_share"
            type="number"
            min="0.00000001"
            step="0.00000001"
            required
            className="w-full rounded border border-gray-300 px-3 py-2"
          />
        </div>

        <div>
          <label
            htmlFor="buy_fees"
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Fees
          </label>

          <input
            id="buy_fees"
            name="fees"
            type="number"
            min="0"
            step="0.01"
            defaultValue="0"
            className="w-full rounded border border-gray-300 px-3 py-2"
          />
        </div>

        <div>
          <label
            htmlFor="buy_transaction_date"
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Transaction Date
          </label>

          <input
            id="buy_transaction_date"
            name="transaction_date"
            type="datetime-local"
            required
            className="w-full rounded border border-gray-300 px-3 py-2"
          />
        </div>

        <div className="md:col-span-2">
          <label
            htmlFor="buy_notes"
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Notes
          </label>

          <input
            id="buy_notes"
            name="notes"
            type="text"
            className="w-full rounded border border-gray-300 px-3 py-2"
          />
        </div>

        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={pending}
            className="rounded bg-black px-5 py-2 text-white disabled:opacity-50"
          >
            {pending ? "Recording..." : "Record Manual Buy"}
          </button>
        </div>
          </form>
        </>
      ) : (
        <p className="mt-3 text-sm text-slate-500">Choose a portfolio to enter a completed purchase.</p>
      )}
    </div>
  );
}