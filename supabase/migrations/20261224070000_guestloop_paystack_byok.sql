-- GuestLoop per-hotel Gemini vault and Paystack Nigeria billing.
-- Make the existing generic updated_at trigger safe against mutable search_path.
alter function public.set_updated_at() set search_path = '';
-- The live Supabase schema was applied to project ikdymcuirftvbkzgraam on 2026-12-24.
--
-- Provisioning note:
-- GUESTLOOP_INTERNAL_SECRET is a Vercel-only value. Never commit it here.
-- After applying this migration on a fresh project, insert/update the singleton hash row
-- using a one-time SQL statement in the Supabase SQL editor:
--
-- insert into public.guestloop_server_config(id,internal_secret_hash)
-- values (1, extensions.digest(convert_to('<PASTE_GUESTLOOP_INTERNAL_SECRET_HERE>','UTF8'),'sha256'))
-- on conflict(id) do update set internal_secret_hash=excluded.internal_secret_hash;
--
-- Do not paste the secret into GitHub, app code, public env vars, or chat messages.

create table if not exists public.guestloop_server_config (
  id integer primary key check (id=1),
  internal_secret_hash bytea not null,
  created_at timestamptz not null default now()
);
alter table public.guestloop_server_config enable row level security;
revoke all on public.guestloop_server_config from public,anon,authenticated;

create table if not exists public.guestloop_ai_credentials (
  hotel_id uuid primary key references public.guestloop_hotels(id) on delete cascade,
  encrypted_key text not null,
  iv text not null,
  auth_tag text not null,
  key_version integer not null default 1,
  updated_at timestamptz not null default now()
);
alter table public.guestloop_ai_credentials enable row level security;
revoke all on public.guestloop_ai_credentials from public,anon,authenticated;

create or replace function public.guestloop_store_hotel_ai_key(
 p_hotel_id uuid,p_encrypted_key text,p_iv text,p_auth_tag text,p_internal_secret text
)
returns boolean language plpgsql security definer set search_path=''
as $$
begin
 if not exists(select 1 from public.guestloop_server_config c where c.id=1
   and c.internal_secret_hash=extensions.digest(convert_to(coalesce(p_internal_secret,''),'UTF8'),'sha256')) then
   raise exception 'GuestLoop credential service authorization failed';
 end if;
 if (select auth.uid()) is null then raise exception 'Sign in before connecting a Gemini account'; end if;
 if not exists(select 1 from public.guestloop_memberships m where m.hotel_id=p_hotel_id
   and m.user_id=(select auth.uid()) and m.role in ('owner','admin')) then
   raise exception 'Only this hotel owner or admin can connect its Gemini account';
 end if;
 if p_encrypted_key is null or length(p_encrypted_key)<20 or length(p_encrypted_key)>4096
    or p_iv is null or length(p_iv)>128 or p_auth_tag is null or length(p_auth_tag)>128 then
   raise exception 'Encrypted Gemini credential is invalid';
 end if;
 insert into public.guestloop_ai_credentials(hotel_id,encrypted_key,iv,auth_tag,key_version,updated_at)
 values(p_hotel_id,p_encrypted_key,p_iv,p_auth_tag,1,now())
 on conflict(hotel_id) do update set encrypted_key=excluded.encrypted_key,iv=excluded.iv,
  auth_tag=excluded.auth_tag,key_version=excluded.key_version,updated_at=now();
 return true;
end;
$$;
revoke all on function public.guestloop_store_hotel_ai_key(uuid,text,text,text,text) from public,anon;
grant execute on function public.guestloop_store_hotel_ai_key(uuid,text,text,text,text) to authenticated;

create or replace function public.guestloop_delete_hotel_ai_key(p_hotel_id uuid,p_internal_secret text)
returns boolean language plpgsql security definer set search_path=''
as $$
begin
 if not exists(select 1 from public.guestloop_server_config c where c.id=1
   and c.internal_secret_hash=extensions.digest(convert_to(coalesce(p_internal_secret,''),'UTF8'),'sha256')) then
   raise exception 'GuestLoop credential service authorization failed';
 end if;
 if not exists(select 1 from public.guestloop_memberships m where m.hotel_id=p_hotel_id
   and m.user_id=(select auth.uid()) and m.role in ('owner','admin')) then
   raise exception 'Only this hotel owner or admin can remove its Gemini account';
 end if;
 delete from public.guestloop_ai_credentials where hotel_id=p_hotel_id;
 return true;
end;
$$;
revoke all on function public.guestloop_delete_hotel_ai_key(uuid,text) from public,anon;
grant execute on function public.guestloop_delete_hotel_ai_key(uuid,text) to authenticated;

create or replace function public.guestloop_get_hotel_ai_key(p_hotel_id uuid,p_internal_secret text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_published boolean; v_member boolean; v_key public.guestloop_ai_credentials%rowtype;
begin
 if not exists(select 1 from public.guestloop_server_config c where c.id=1
   and c.internal_secret_hash=extensions.digest(convert_to(coalesce(p_internal_secret,''),'UTF8'),'sha256')) then
   raise exception 'GuestLoop credential service authorization failed';
 end if;
 select h.is_published into v_published from public.guestloop_hotels h where h.id=p_hotel_id;
 if v_published is null then raise exception 'Hotel not found'; end if;
 select exists(select 1 from public.guestloop_memberships m where m.hotel_id=p_hotel_id
   and m.user_id=(select auth.uid()) and m.role in ('owner','admin')) into v_member;
 if not coalesce(v_published,false) and not v_member then raise exception 'Hotel preview is private'; end if;
 select * into v_key from public.guestloop_ai_credentials c where c.hotel_id=p_hotel_id;
 if v_key.hotel_id is null then return jsonb_build_object('configured',false); end if;
 return jsonb_build_object('configured',true,'encrypted_key',v_key.encrypted_key,
   'iv',v_key.iv,'auth_tag',v_key.auth_tag,'key_version',v_key.key_version,'updated_at',v_key.updated_at);
end;
$$;
revoke all on function public.guestloop_get_hotel_ai_key(uuid,text) from public;
grant execute on function public.guestloop_get_hotel_ai_key(uuid,text) to anon,authenticated;

create or replace function public.guestloop_hotel_ai_key_status(p_hotel_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_updated timestamptz; v_role text;
begin
 select m.role into v_role from public.guestloop_memberships m where m.hotel_id=p_hotel_id and m.user_id=(select auth.uid());
 if v_role is null or v_role not in ('owner','admin') then raise exception 'Only a hotel owner or admin can view AI credential status'; end if;
 select c.updated_at into v_updated from public.guestloop_ai_credentials c where c.hotel_id=p_hotel_id;
 return jsonb_build_object('configured',v_updated is not null,'updated_at',v_updated);
end;
$$;
revoke all on function public.guestloop_hotel_ai_key_status(uuid) from public,anon;
grant execute on function public.guestloop_hotel_ai_key_status(uuid) to authenticated;

drop function if exists public.guestloop_consume_ai_message(uuid);
create or replace function public.guestloop_consume_ai_message(p_hotel_id uuid,p_internal_secret text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_published boolean; v_member boolean; v_limit integer; v_status text;
 v_month date:=date_trunc('month',now())::date; v_used integer;
begin
 if not exists(select 1 from public.guestloop_server_config c where c.id=1
   and c.internal_secret_hash=extensions.digest(convert_to(coalesce(p_internal_secret,''),'UTF8'),'sha256')) then
   raise exception 'GuestLoop quota service authorization failed';
 end if;
 select h.is_published into v_published from public.guestloop_hotels h where h.id=p_hotel_id;
 if v_published is null then return jsonb_build_object('allowed',false,'reason','hotel_not_found'); end if;
 select exists(select 1 from public.guestloop_memberships m where m.hotel_id=p_hotel_id
   and m.user_id=(select auth.uid())) into v_member;
 if not v_published and not v_member then return jsonb_build_object('allowed',false,'reason','hotel_not_published'); end if;
 select coalesce(s.status,'active'),p.monthly_ai_messages into v_status,v_limit
 from public.guestloop_plans p
 left join public.guestloop_subscriptions s on s.plan_code=p.plan_code and s.hotel_id=p_hotel_id
 where p.plan_code=coalesce((select s2.plan_code from public.guestloop_subscriptions s2 where s2.hotel_id=p_hotel_id),'free');
 if v_status not in('active','trialing') then return jsonb_build_object('allowed',false,'reason','subscription_inactive','status',v_status); end if;
 insert into public.guestloop_ai_usage_monthly(hotel_id,period_month,messages_used)
 values(p_hotel_id,v_month,0) on conflict(hotel_id,period_month) do nothing;
 update public.guestloop_ai_usage_monthly u set messages_used=u.messages_used+1,updated_at=now()
 where u.hotel_id=p_hotel_id and u.period_month=v_month and u.messages_used<v_limit
 returning u.messages_used into v_used;
 if v_used is null then
  select u.messages_used into v_used from public.guestloop_ai_usage_monthly u where u.hotel_id=p_hotel_id and u.period_month=v_month;
  return jsonb_build_object('allowed',false,'reason','monthly_limit_reached','messages_used',coalesce(v_used,0),'monthly_limit',v_limit);
 end if;
 return jsonb_build_object('allowed',true,'messages_used',v_used,'messages_remaining',greatest(v_limit-v_used,0),'monthly_limit',v_limit);
end;
$$;
revoke all on function public.guestloop_consume_ai_message(uuid,text) from public;
grant execute on function public.guestloop_consume_ai_message(uuid,text) to anon,authenticated;

alter table public.guestloop_subscriptions drop constraint if exists guestloop_subscriptions_provider_check;
alter table public.guestloop_subscriptions add constraint guestloop_subscriptions_provider_check
 check(provider in ('none','paddle','manual','paystack'));

update public.guestloop_plans set currency='NGN',
 monthly_price_cents=case plan_code
  when 'free' then 0 when 'starter' then 1500000 when 'growth' then 3500000 when 'scale' then 7500000
  else monthly_price_cents end
where plan_code in ('free','starter','growth','scale');

create table if not exists public.guestloop_billing_checkouts (
 reference text primary key,
 hotel_id uuid not null references public.guestloop_hotels(id) on delete cascade,
 plan_code text not null references public.guestloop_plans(plan_code),
 expected_amount bigint not null check(expected_amount>=0),
 currency text not null default 'NGN' check(currency='NGN'),
 customer_email text not null,
 status text not null default 'pending' check(status in ('pending','completed','expired','failed')),
 provider_customer_id text,
 provider_subscription_id text,
 created_by uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 completed_at timestamptz
);
alter table public.guestloop_billing_checkouts enable row level security;
revoke all on public.guestloop_billing_checkouts from public,anon,authenticated;
create index if not exists guestloop_billing_checkouts_hotel_created_idx
 on public.guestloop_billing_checkouts(hotel_id,created_at desc);
create index if not exists guestloop_billing_checkouts_email_created_idx
 on public.guestloop_billing_checkouts(lower(customer_email),created_at desc);

create or replace function public.guestloop_create_billing_checkout(
 p_hotel_id uuid,p_plan_code text,p_reference text,p_customer_email text,p_internal_secret text
)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_role text; v_plan public.guestloop_plans%rowtype;
begin
 if not exists(select 1 from public.guestloop_server_config c where c.id=1
   and c.internal_secret_hash=extensions.digest(convert_to(coalesce(p_internal_secret,''),'UTF8'),'sha256')) then
   raise exception 'GuestLoop billing service authorization failed';
 end if;
 select m.role into v_role from public.guestloop_memberships m
 where m.hotel_id=p_hotel_id and m.user_id=(select auth.uid());
 if v_role is null or v_role not in ('owner','admin') then raise exception 'Only this hotel owner or admin can change its plan'; end if;
 select * into v_plan from public.guestloop_plans p where p.plan_code=p_plan_code and p.is_active=true;
 if v_plan.plan_code is null or v_plan.plan_code='free' or v_plan.currency<>'NGN' or v_plan.monthly_price_cents<=0 then
   raise exception 'The selected paid plan is unavailable';
 end if;
 if p_reference is null or length(p_reference)<8 or length(p_reference)>100 then raise exception 'Billing reference is invalid'; end if;
 if p_customer_email is null or position('@' in p_customer_email)<2 then raise exception 'A valid billing email is required'; end if;
 insert into public.guestloop_billing_checkouts(reference,hotel_id,plan_code,expected_amount,currency,customer_email,created_by)
 values(p_reference,p_hotel_id,p_plan_code,v_plan.monthly_price_cents,'NGN',lower(trim(p_customer_email)),(select auth.uid()));
 return jsonb_build_object('reference',p_reference,'amount',v_plan.monthly_price_cents,'currency','NGN','plan_code',p_plan_code);
end;
$$;
revoke all on function public.guestloop_create_billing_checkout(uuid,text,text,text,text) from public,anon;
grant execute on function public.guestloop_create_billing_checkout(uuid,text,text,text,text) to authenticated;

create or replace function public.guestloop_process_paystack_event(
 p_event_id text,p_event_type text,p_reference text,p_customer_code text,
 p_subscription_code text,p_paystack_status text,p_next_payment_date timestamptz,
 p_amount bigint,p_currency text,p_internal_secret text
)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_checkout public.guestloop_billing_checkouts%rowtype; v_end date; v_processed integer;
begin
 if not exists(select 1 from public.guestloop_server_config c where c.id=1
   and c.internal_secret_hash=extensions.digest(convert_to(coalesce(p_internal_secret,''),'UTF8'),'sha256')) then
   raise exception 'GuestLoop billing service authorization failed';
 end if;
 if p_event_id is null or length(p_event_id)>200 or p_event_type is null then raise exception 'Paystack event is invalid'; end if;
 insert into public.guestloop_billing_events(event_id,event_type,provider)
 values(p_event_id,p_event_type,'paystack') on conflict(event_id) do nothing;
 get diagnostics v_processed=row_count;
 if v_processed=0 then return jsonb_build_object('processed',false,'duplicate',true); end if;

 if p_event_type='charge.success' then
  select * into v_checkout from public.guestloop_billing_checkouts c
  where c.reference=p_reference and c.status='pending' for update;
  if v_checkout.reference is not null then
   if p_amount is distinct from v_checkout.expected_amount or upper(coalesce(p_currency,''))<>v_checkout.currency then
    update public.guestloop_billing_checkouts set status='failed' where reference=p_reference;
    return jsonb_build_object('processed',true,'activated',false,'reason','amount_or_currency_mismatch');
   end if;
   v_end:=coalesce(p_next_payment_date::date,(now()+interval '1 month')::date);
   insert into public.guestloop_subscriptions(
    hotel_id,plan_code,status,provider,provider_customer_id,provider_subscription_id,
    billing_email,current_period_start,current_period_end,cancel_at_period_end,updated_at
   ) values(
    v_checkout.hotel_id,v_checkout.plan_code,'active','paystack',p_customer_code,p_subscription_code,
    v_checkout.customer_email,current_date,v_end,false,now()
   )
   on conflict(hotel_id) do update set
    plan_code=excluded.plan_code,status='active',provider='paystack',
    provider_customer_id=coalesce(excluded.provider_customer_id,public.guestloop_subscriptions.provider_customer_id),
    provider_subscription_id=coalesce(excluded.provider_subscription_id,public.guestloop_subscriptions.provider_subscription_id),
    billing_email=excluded.billing_email,current_period_start=current_date,current_period_end=excluded.current_period_end,
    cancel_at_period_end=false,updated_at=now();
   update public.guestloop_billing_checkouts set status='completed',completed_at=now(),
    provider_customer_id=p_customer_code,provider_subscription_id=p_subscription_code where reference=p_reference;
   return jsonb_build_object('processed',true,'activated',true,'hotel_id',v_checkout.hotel_id);
  end if;
  update public.guestloop_subscriptions s set status='active',current_period_start=current_date,
   current_period_end=coalesce(p_next_payment_date::date,(now()+interval '1 month')::date),updated_at=now()
  where s.provider='paystack' and (
   (p_subscription_code is not null and s.provider_subscription_id=p_subscription_code) or
   (p_customer_code is not null and s.provider_customer_id=p_customer_code)
  );
  return jsonb_build_object('processed',true,'renewal',true);
 end if;

 if p_event_type='subscription.create' then
  update public.guestloop_subscriptions s set
   provider_subscription_id=coalesce(p_subscription_code,s.provider_subscription_id),
   provider_customer_id=coalesce(p_customer_code,s.provider_customer_id),status='active',updated_at=now()
  where s.provider='paystack' and s.provider_customer_id=p_customer_code;
 elsif p_event_type='invoice.payment_failed' then
  update public.guestloop_subscriptions s set status='past_due',updated_at=now()
  where s.provider='paystack' and (
   (p_subscription_code is not null and s.provider_subscription_id=p_subscription_code) or
   (p_customer_code is not null and s.provider_customer_id=p_customer_code)
  );
 elsif p_event_type='subscription.not_renew' then
  update public.guestloop_subscriptions s set status='active',cancel_at_period_end=true,updated_at=now()
  where s.provider='paystack' and (
   (p_subscription_code is not null and s.provider_subscription_id=p_subscription_code) or
   (p_customer_code is not null and s.provider_customer_id=p_customer_code)
  );
 elsif p_event_type='subscription.disable' then
  update public.guestloop_subscriptions s set status='canceled',cancel_at_period_end=false,updated_at=now()
  where s.provider='paystack' and (
   (p_subscription_code is not null and s.provider_subscription_id=p_subscription_code) or
   (p_customer_code is not null and s.provider_customer_id=p_customer_code)
  );
 end if;
 return jsonb_build_object('processed',true,'activated',false);
end;
$$;
revoke all on function public.guestloop_process_paystack_event(text,text,text,text,text,text,timestamptz,bigint,text,text) from public;
revoke all on function public.guestloop_process_paystack_event(text,text,text,text,text,text,timestamptz,bigint,text,text) from public,authenticated;
grant execute on function public.guestloop_process_paystack_event(text,text,text,text,text,text,timestamptz,bigint,text,text) to anon;
