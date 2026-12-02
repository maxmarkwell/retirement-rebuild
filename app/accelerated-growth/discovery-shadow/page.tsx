import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AgShadowCheckpoints from "@/components/ag-shadow-checkpoints";

export const dynamic = "force-dynamic";

export default async function DiscoveryShadowPage() {
  const db = await createClient();
  const {data:{user}} = await db.auth.getUser();
  if (!user) redirect("/login");
  return <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-8">
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Retirement Rebuild / Accelerated Growth</p>
        <h1 className="mt-2 text-3xl font-bold text-slate-900">Discovery comparison checkpoints</h1>
        <p className="mt-2 text-sm text-slate-600">
          Continue a budget-limited quantitative experiment safely across vendor rate limits.
          Results are research-only, not portfolio orders or Committee recommendations.
        </p>
        <Link href="/accelerated-growth" className="mt-3 inline-block text-sm font-semibold text-cyan-800 underline">Back to Accelerated Growth</Link>
      </header>
      <AgShadowCheckpoints />
    </div>
  </main>;
}
