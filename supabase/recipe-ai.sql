-- Run after multi-household.sql. No recipe text, photos or responses are stored.
begin;
create table if not exists private.recipe_ai_usage (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  household_id uuid not null,
  fingerprint text not null,
  model text not null,
  micro_gbp integer not null check (micro_gbp between 1 and 5000000),
  settled boolean not null default false
);
alter table private.recipe_ai_usage enable row level security;
revoke all on private.recipe_ai_usage from public, anon, authenticated;
create index if not exists recipe_ai_usage_started on private.recipe_ai_usage(started_at);
create index if not exists recipe_ai_usage_household on private.recipe_ai_usage(household_id, started_at);

create or replace function public.reserve_recipe_check(
  p_user uuid, p_household uuid, p_fingerprint text, p_model text, p_micro_gbp integer
) returns text language plpgsql security definer set search_path = '' as $$
declare
  reservation uuid;
  month_start timestamptz := date_trunc('month', now(), 'Europe/London');
begin
  if not exists (select 1 from public.household_members
    where household_id = p_household and user_id = p_user and role in ('editor','owner'))
    then return 'forbidden'; end if;
  -- Serialize the short check-and-reserve transaction across all Vercel instances.
  perform pg_advisory_xact_lock(420170526);
  if exists (select 1 from private.recipe_ai_usage
    where household_id = p_household and fingerprint = p_fingerprint and model = p_model
    and started_at > now() - interval '5 minutes') then return 'duplicate'; end if;
  if (select count(*) from private.recipe_ai_usage where household_id = p_household
    and started_at > now() - interval '24 hours') >= 60 then return 'rate'; end if;
  if (select coalesce(sum(micro_gbp), 0) from private.recipe_ai_usage
      where started_at >= month_start) + p_micro_gbp > 5000000 then return 'budget'; end if;
  insert into private.recipe_ai_usage (household_id, fingerprint, model, micro_gbp)
    values (p_household, p_fingerprint, p_model, p_micro_gbp) returning id into reservation;
  return reservation::text;
end;
$$;

-- Unknown usage (e.g. a timeout) retains the full reservation. Never release twice.
create or replace function public.settle_recipe_check(p_id uuid, p_micro_gbp integer)
returns void language sql security definer set search_path = '' as $$
  update private.recipe_ai_usage set micro_gbp = p_micro_gbp, settled = true
  where id = p_id and not settled;
$$;

revoke all on function public.reserve_recipe_check(uuid,uuid,text,text,integer) from public, anon, authenticated;
revoke all on function public.settle_recipe_check(uuid,integer) from public, anon, authenticated;
grant execute on function public.reserve_recipe_check(uuid,uuid,text,text,integer) to service_role;
grant execute on function public.settle_recipe_check(uuid,integer) to service_role;
commit;
