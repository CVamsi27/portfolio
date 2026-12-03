-- Per-user customizable Telegram destination and delivery preferences.
-- Keep bot_token server-only (service_role only; never expose to anon/authenticated clients).
create table if not exists public.user_telegram_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  chat_id text check (chat_id is null or chat_id ~ '^-?[0-9]{1,20}$'),
  bot_token text,
  timezone text not null default 'UTC',
  include_routine boolean not null default true,
  include_timetable boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.user_telegram_settings enable row level security;
revoke all on public.user_telegram_settings from public, anon, authenticated;
grant all on public.user_telegram_settings to service_role;

-- Widen telegram_kind to support custom scheduled messages and custom timetable notifications.
alter table public.push_deliveries
  drop constraint if exists push_deliveries_telegram_kind_check;
alter table public.push_deliveries
  add constraint push_deliveries_telegram_kind_check
    check (telegram_kind in ('routine','career-digest','career-study','career-project','custom','timetable'));

create or replace function public.claim_telegram_delivery(
  p_user uuid, p_delivery text, p_kind text, p_recipient_fingerprint text,
  p_scheduled_at timestamptz, p_expires_at timestamptz
) returns jsonb language plpgsql security invoker
set search_path = pg_catalog, public as $$
declare
  current_delivery public.push_deliveries%rowtype;
  new_token uuid := gen_random_uuid();
  current_time_value timestamptz;
begin
  if p_user is null or p_delivery is null or p_delivery !~ '^[a-f0-9]{64}$'
    or p_kind is null or p_kind not in ('routine','career-digest','career-study','career-project','custom','timetable')
    or p_recipient_fingerprint is null or p_recipient_fingerprint !~ '^[a-f0-9]{64}$'
    or p_scheduled_at is null or p_expires_at is null
    or not isfinite(p_scheduled_at) or not isfinite(p_expires_at)
    or p_expires_at <= p_scheduled_at
    or p_expires_at > p_scheduled_at + interval '15 minutes' then
    raise exception using errcode = '22023', message = 'Invalid Telegram delivery arguments.';
  end if;
  if p_scheduled_at <= clock_timestamp() and p_expires_at >= clock_timestamp() then
    insert into public.push_deliveries(
      user_id, delivery_id, status, lease_until, telegram_kind, recipient_fingerprint,
      scheduled_at, expires_at, lease_token
    ) values (
      p_user, p_delivery, 'claimed', clock_timestamp() + interval '2 minutes', p_kind,
      p_recipient_fingerprint, p_scheduled_at, p_expires_at, new_token
    ) on conflict(user_id, delivery_id) do nothing;
  end if;
  select * into current_delivery from public.push_deliveries
    where user_id = p_user and delivery_id = p_delivery for update;
  if not found then return jsonb_build_object('status', 'skipped'); end if;
  current_time_value := clock_timestamp();
  if current_delivery.lease_token = new_token then
    return jsonb_build_object('status', 'claimed', 'token', new_token);
  end if;
  if current_delivery.status = 'unknown' then return jsonb_build_object('status', 'unknown'); end if;
  if current_delivery.status = 'sent' then return jsonb_build_object('status', 'skipped'); end if;
  if (current_delivery.status = 'sending' or current_delivery.status = 'pending')
    and current_delivery.lease_until < current_time_value then
    update public.push_deliveries set status = 'unknown', unknown_at = current_time_value,
      next_attempt_at = null,
      last_error_code = case when status = 'pending'
        then 'telegram-legacy-acceptance-unknown' else 'telegram-lease-expired' end,
      telegram_kind = coalesce(telegram_kind, p_kind),
      recipient_fingerprint = coalesce(recipient_fingerprint, p_recipient_fingerprint)
      where user_id = p_user and delivery_id = p_delivery;
    return jsonb_build_object('status', 'unknown');
  end if;
  if current_delivery.telegram_kind is distinct from p_kind
    or current_delivery.recipient_fingerprint is distinct from p_recipient_fingerprint
    or current_delivery.status in ('pending', 'sending') then
    return jsonb_build_object('status', 'skipped');
  end if;
  if current_delivery.expires_at < current_time_value then
    update public.push_deliveries set status = 'failed', next_attempt_at = null,
      last_error_code = 'telegram-expired-before-send'
      where user_id = p_user and delivery_id = p_delivery;
    return jsonb_build_object('status', 'skipped');
  end if;
  if current_delivery.attempt_count >= 3
    or (current_delivery.status = 'claimed' and current_delivery.lease_until >= current_time_value)
    or (current_delivery.status = 'failed' and (current_delivery.next_attempt_at is null
      or current_delivery.next_attempt_at > current_time_value)) then
    return jsonb_build_object('status', 'skipped');
  end if;
  update public.push_deliveries set status = 'claimed', lease_token = new_token,
    lease_until = current_time_value + interval '2 minutes', next_attempt_at = null
    where user_id = p_user and delivery_id = p_delivery;
  return jsonb_build_object('status', 'claimed', 'token', new_token);
end $$;

revoke all on function public.claim_telegram_delivery(uuid,text,text,text,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.claim_telegram_delivery(uuid,text,text,text,timestamptz,timestamptz) to service_role;
