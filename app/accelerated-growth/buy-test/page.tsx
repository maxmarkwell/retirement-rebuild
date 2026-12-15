import {redirect} from "next/navigation";
import Link from "next/link";
import {createClient} from "@/lib/supabase/server";
import AgBuyDecisionTest from "@/components/ag-buy-decision-test";
export const dynamic="force-dynamic";
export default async function AgBuyTestPage(){
  const db=await createClient();
  const {data:{user}}=await db.auth.getUser();
  if(!user)redirect("/login");
  return <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-8">
    <div className="mx-auto max-w-4xl">
      <Link href="/accelerated-growth" className="text-sm font-semibold text-cyan-800 underline">
        Back to Accelerated Growth
      </Link>
      <h1 className="mt-5 text-3xl font-bold text-slate-900">Accelerated Growth: BUY decision lab</h1>
      <p className="mt-2 mb-6 text-slate-600">
        An explicit, non-persistent Committee evaluation of a real market candidate.
        No portfolio integration and no execution.
      </p>
      <AgBuyDecisionTest/>
    </div>
  </main>;
}
