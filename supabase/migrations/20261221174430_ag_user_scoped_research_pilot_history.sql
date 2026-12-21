-- Research-only, user-consented snapshots. No investment decision or trade rights.
create table if not exists public.ag_research_pilot_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  attempt_id uuid not null,
  symbol text not null check (symbol ~ '^[A-Z][A-Z0-9.-]{0,9}$'),
  source_method text not null check (source_method in ('FIXED_SYMBOL_PILOT','INDEPENDENT_SHADOW_ADVANCE')),
  source_run_id uuid,
  verdict text not null check (verdict in ('BUY','WATCH','REJECT')),
  evidence_quality text not null check (evidence_quality in ('QUANTIFIED','PARTIAL','UNAVAILABLE')),
  quote_price numeric,
  quote_timestamp timestamptz,
  research_generated_at timestamptz not null,
  committee_model text not null,
  committee_prompt_version text not null,
  fingerprint_version text not null,
  economic_facts_hash text not null check (economic_facts_hash ~ '^[a-f0-9]{64}$'),
  full_valuation_hash text not null check (full_valuation_hash ~ '^[a-f0-9]{64}$'),
  quantitative_hash text not null check (quantitative_hash ~ '^[a-f0-9]{64}$'),
  catalyst_hash text not null check (catalyst_hash ~ '^[a-f0-9]{64}$'),
  deep_research_hash text not null check (deep_research_hash ~ '^[a-f0-9]{64}$'),
  price_preflight_status text check (price_preflight_status in ('NOT_READY')),
  created_at timestamptz not null default now(),
  constraint ag_research_pilot_history_attempt_unique unique(user_id,attempt_id),
  constraint ag_research_pilot_history_source_consistency check (
    (source_method='FIXED_SYMBOL_PILOT' and source_run_id is null)
    or (source_method='INDEPENDENT_SHADOW_ADVANCE' and source_run_id is not null)
  )
);
create index if not exists ag_research_pilot_history_user_recent_idx
 on public.ag_research_pilot_history(user_id,created_at desc);
alter table public.ag_research_pilot_history enable row level security;
create policy "Users read their own AG pilot history"
 on public.ag_research_pilot_history for select to authenticated
 using ((select auth.uid())=user_id);
create policy "Users explicitly save their own AG pilot history"
 on public.ag_research_pilot_history for insert to authenticated
 with check ((select auth.uid())=user_id);
revoke all on public.ag_research_pilot_history from anon;
grant select,insert on public.ag_research_pilot_history to authenticated;
comment on table public.ag_research_pilot_history is
 'User-consented research-only summaries, not tamper-proof evidence, investment decisions, or execution authorization; no raw AI dossiers stored.';
