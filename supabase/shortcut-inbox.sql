-- Apply after multi-household.sql and conflict-safe-sync.sql.
begin;
create table if not exists private.shortcut_inbox_keys (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  digest bytea not null unique check (octet_length(digest) = 32),
  expires_at timestamptz not null,
  primary key (household_id, user_id)
);
revoke all on private.shortcut_inbox_keys from public, anon, authenticated;

create or replace function public.set_shortcut_inbox_key(target uuid, key_hash text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.household_members where household_id = target and user_id = auth.uid()
    and role in ('owner', 'editor')
  ) then raise exception 'Not an editor'; end if;
  if key_hash is null then
    delete from private.shortcut_inbox_keys where household_id = target and user_id = auth.uid();
  elsif key_hash ~ '^[0-9a-f]{64}$' then
    insert into private.shortcut_inbox_keys values (target, auth.uid(), decode(key_hash, 'hex'), now() + interval '1 year')
    on conflict (household_id, user_id) do update set digest = excluded.digest, expires_at = excluded.expires_at;
  else raise exception 'Invalid key'; end if;
end $$;
revoke all on function public.set_shortcut_inbox_key(uuid,text) from public, anon;
grant execute on function public.set_shortcut_inbox_key(uuid,text) to authenticated;

-- A capability to append only. Never return the household, recipes or snapshot.
create or replace function public.receive_shortcut_links(shortcut_key text, links text[])
returns integer language plpgsql security definer set search_path = '' as $$
declare
  target uuid; snapshot jsonb; inbox jsonb; initial_count integer; added integer := 0; url text;
begin
  if shortcut_key is null or shortcut_key !~ '^[0-9a-f]{64}$' then raise exception 'Pair shortcut'; end if;
  if coalesce(cardinality(links),0) not between 1 and 40 then raise exception 'Invalid links'; end if;
  select k.household_id into target from private.shortcut_inbox_keys k
    join public.household_members m on m.household_id = k.household_id and m.user_id = k.user_id
    where k.digest = sha256(convert_to(shortcut_key, 'UTF8')) and k.expires_at > now()
      and m.role in ('owner','editor') for share of k, m;
  if not found then raise exception 'Pair shortcut'; end if;
  perform pg_advisory_xact_lock(hashtextextended('weekwise:false:' || target::text, 0));
  select app_state into snapshot from public.household_app_snapshots where household_id = target for update;
  if not found then raise exception 'Household not ready'; end if;
  inbox := coalesce(snapshot->'recipeInbox','{}'::jsonb);
  select count(*) into initial_count from jsonb_object_keys(inbox);
  foreach url in array links loop
    if url is null or length(url) > 4096 or url !~* '^https?://([a-z0-9-]+\.)+[a-z][a-z0-9-]*(:[0-9]+)?([/?][^[:space:][:cntrl:]]*)?$'
      or url ~* '^https?://[^/?:]+\.(localhost|local|internal)([:/?]|$)' then raise exception 'Invalid links'; end if;
    if not inbox ? url and not exists (select 1 from jsonb_array_elements(snapshot->'recipes') r where r->>'sourceUrl' = url) then
      inbox := inbox || jsonb_build_object(url,true); added := added + 1;
    end if;
  end loop;
  if added > 0 then
    if initial_count + added > 300 then raise exception 'Inbox full'; end if;
    update public.household_app_snapshots set app_state = jsonb_set(snapshot,'{recipeInbox}',inbox),
      updated_at = now(), revision = revision + 1 where household_id = target;
  end if;
  return added;
end $$;
revoke all on function public.receive_shortcut_links(text,text[]) from public, authenticated;
grant execute on function public.receive_shortcut_links(text,text[]) to anon;
commit;
