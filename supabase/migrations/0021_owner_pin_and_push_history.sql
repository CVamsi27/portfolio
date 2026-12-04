-- Pin companion health data to the owner account and add push notification history.
-- Personal details (paired devices, health records) belong to the single owner
-- account: cvamsik99@gmail.com. Any rows created under other verified accounts
-- are reassigned so every personal detail resolves to that email.

-- 1. Reassign companion health devices + records to the owner account.
do $$
declare
  owner_id uuid;
begin
  select id into owner_id from auth.users where lower(email) = 'cvamsik99@gmail.com' limit 1;
  if owner_id is null then
    raise notice 'Owner account cvamsik99@gmail.com not found; skipping health data reassignment.';
    return;
  end if;

  -- Remove rows from other accounts that would collide with the owner's copies
  -- (primary key is (user_id, type, source, record_id)); the owner's row wins.
  delete from public.health_connect_records r
  where r.user_id is distinct from owner_id
    and exists (
      select 1 from public.health_connect_records o
      where o.user_id = owner_id
        and o.type = r.type
        and o.source = r.source
        and o.record_id = r.record_id
    );

  update public.health_connect_devices
    set user_id = owner_id
    where user_id is distinct from owner_id;

  update public.health_connect_records
    set user_id = owner_id
    where user_id is distinct from owner_id;
end $$;

-- 2. Notification history: persist payload text so the app can list recent alerts.
alter table public.push_deliveries
  add column if not exists title text,
  add column if not exists body text,
  add column if not exists url text;

-- The app (authenticated owner session) reads its own notification history.
drop policy if exists push_deliveries_owner_select on public.push_deliveries;
create policy push_deliveries_owner_select on public.push_deliveries
  for select to authenticated
  using (auth.uid() = user_id);
