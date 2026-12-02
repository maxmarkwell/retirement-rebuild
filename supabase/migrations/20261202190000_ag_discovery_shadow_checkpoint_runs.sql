-- Independent AG Discovery audit checkpoints. NEVER investment decisions or trade authorizations.
create table if not exists public.ag_discovery_shadow_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  method text not null default 'AG_SECTOR_DIVERSIFIED_FUNDAMENTAL_SAMPLE_V1',
  status text not null default 'active' check (status in ('active','paused_rate_limit','complete','incomplete')),
  universe_count integer not null check (universe_count > 0),
  eligible_universe_count integer not null check (eligible_universe_count > 0),
  manifest jsonb not null,
  paused_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.ag_discovery_shadow_checkpoints (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.ag_discovery_shadow_runs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  cohort text not null check (cohort in ('incumbent','shadow')),
  slot integer not null check (slot between 0 and 21),
  symbol text not null check (length(symbol) between 1 and 10 and symbol = upper(symbol)),
  sector text,
  bucket text not null check (bucket in ('small','mid','large','mega')),
  status text not null default 'pending' check (status in ('pending','running','complete','failed')),
  attempt_count integer not null default 0 check (attempt_count between 0 and 2),
  claim_token uuid,
  lease_expires_at timestamptz,
  score jsonb,
  error_kind text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (run_id, cohort, slot),
  unique (run_id, symbol)
);
-- A single in-flight vendor evaluation across BOTH cohorts per run.
create unique index if not exists ag_shadow_one_running_per_run
on public.ag_discovery_shadow_checkpoints (run_id) where status='running';
create unique index if not exists ag_shadow_one_active_run_per_user
on public.ag_discovery_shadow_runs (user_id) where status in ('active', 'paused_rate_limit');
create index if not exists ag_shadow_runs_user_created
on public.ag_discovery_shadow_runs (user_id, created_at desc);
create index if not exists ag_shadow_checkpoints_run_status
on public.ag_discovery_shadow_checkpoints (run_id, status);
alter table public.ag_discovery_shadow_runs enable row level security;
alter table public.ag_discovery_shadow_checkpoints enable row level security;
create policy "Users own their AG shadow runs" on public.ag_discovery_shadow_runs
 for all to authenticated using ((select auth.uid()) = user_id)
 with check ((select auth.uid()) = user_id);
create policy "Users own their AG shadow checkpoints" on public.ag_discovery_shadow_checkpoints
 for all to authenticated using (
  (select auth.uid()) = user_id and exists
   (select 1 from public.ag_discovery_shadow_runs r where r.id=run_id and r.user_id=(select auth.uid()))
 ) with check (
  (select auth.uid()) = user_id and exists
   (select 1 from public.ag_discovery_shadow_runs r where r.id=run_id and r.user_id=(select auth.uid()))
 );
grant select, insert, update, delete on public.ag_discovery_shadow_runs to authenticated;
grant select, insert, update, delete on public.ag_discovery_shadow_checkpoints to authenticated;
),
  sector text,
  bucket text not null check (bucket in ('small','mid','large','mega')),
  status text not null default 'pending' check (status in ('pending','running','complete','failed')),
  attempt_count integer not null default 0 check (attempt_count between 0 and 2),
  claim_token uuid,
  lease_expires_at timestamptz,
  score jsonb,
  error_kind text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (run_id, cohort, slot),
  unique (run_id, symbol)
);
-- A single in-flight vendor evaluation across BOTH cohorts per run.
create unique index if not exists ag_shadow_one_running_per_run
on public.ag_discovery_shadow_checkpoints (run_id) where status='running';
create unique index if not exists ag_shadow_one_active_run_per_user
on public.ag_discovery_shadow_runs (user_id) where status in ('active', 'paused_rate_limit');
create index if not exists ag_shadow_runs_user_created
on public.ag_discovery_shadow_runs (user_id, created_at desc);
create index if not exists ag_shadow_checkpoints_run_status
on public.ag_discovery_shadow_checkpoints (run_id, status);
alter table public.ag_discovery_shadow_runs enable row level security;
alter table public.ag_discovery_shadow_checkpoints enable row level security;
create policy "Users own their AG shadow runs" on public.ag_discovery_shadow_runs
 for all to authenticated using ((select auth.uid()) = user_id)
 with check ((select auth.uid()) = user_id);
create policy "Users own their AG shadow checkpoints" on public.ag_discovery_shadow_checkpoints
 for all to authenticated using (
  (select auth.uid()) = user_id and exists
   (select 1 from public.ag_discovery_shadow_runs r where r.id=run_id and r.user_id=(select auth.uid()))
 ) with check (
  (select auth.uid()) = user_id and exists
   (select 1 from public.ag_discovery_shadow_runs r where r.id=run_id and r.user_id=(select auth.uid()))
 );
grant select, insert, update, delete on public.ag_discovery_shadow_runs to authenticated;
grant select, insert, update, delete on public.ag_discovery_shadow_checkpoints to authenticated;
