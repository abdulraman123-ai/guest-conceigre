-- GuestLoop bank transfer invoicing in NGN (manual verification; no Paystack or PayPal).
-- The live project was migrated on 2026-12-25.
create table if not exists public.guestloop_platform_admins (
 user_id uuid primary key references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
alter table public.guestloop_platform_admins enable row level security;
revoke all on public.guestloop_platform_admins from public,anon,authenticated;

create table if not exists public.guestloop_manual_payment_settings (
 id integer primary key check(id=1),
 bank_name text not null default '',
 account_name text not null default '',
 account_number text not null default '',
 transfer_instructions text not null default '',
 updated_by uuid references auth.users(id),
 updated_at timestamptz not null default now()
);
alter table public.guestloop_manual_payment_settings enable row level security;
revoke all on public.guestloop_manual_payment_settings from public,anon,authenticated;
insert into public.guestloop_manual_payment_settings(id,bank_name,account_name,account_number,transfer_instructions)
values(1,'','','','') on conflict(id) do nothing;

create table if not exists public.guestloop_manual_invoices (
 id uuid primary key default gen_random_uuid(),
 invoice_number text not null unique,
 hotel_id uuid not null references public.guestloop_hotels(id) on delete cascade,
 invoice_type text not null check(invoice_type in ('setup','maintenance')),
 plan_code text not null references public.guestloop_plans(plan_code),
 amount_kobo bigint not null check(amount_kobo>0 and amount_kobo<=100000000000),
 currency text not null default 'NGN' check(currency='NGN'),
 period_start date not null,
 period_end date not null,
 due_date date not null,
 status text not null default 'awaiting_transfer'
  check(status in ('awaiting_transfer','payment_submitted','paid','rejected','cancelled')),
 transfer_reference text,
 customer_note text,
 admin_note text,
 created_by uuid not null references auth.users(id),
 submitted_at timestamptz,
 verified_at timestamptz,
 verified_by uuid references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(period_end>=period_start)
);
alter table public.guestloop_manual_invoices enable row level security;
revoke all on public.guestloop_manual_invoices from public,anon,authenticated;
create index if not exists guestloop_manual_invoices_hotel_created_idx on public.guestloop_manual_invoices(hotel_id,created_at desc);
create index if not exists guestloop_manual_invoices_status_due_idx on public.guestloop_manual_invoices(status,due_date);

alter table public.guestloop_subscriptions drop constraint if exists guestloop_subscriptions_provider_check;
alter table public.guestloop_subscriptions add constraint guestloop_subscriptions_provider_check check(provider in ('none','manual'));
drop function if exists public.guestloop_process_paystack_event(text,text,text,text,text,text,timestamptz,bigint,text,text);
drop table if exists public.guestloop_billing_checkouts;
drop table if exists public.guestloop_billing_events;

CREATE OR REPLACE FUNCTION public.guestloop_admin_add_operator(p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user_id uuid;
begin
 if not public.guestloop_is_platform_admin() then raise exception 'Platform administrator access required'; end if;
 select u.id into v_user_id from auth.users u where lower(u.email)=lower(trim(coalesce(p_email,'')));
 if v_user_id is null then raise exception 'No GuestLoop account was found for that email. Ask the operator to create an account first.'; end if;
 insert into public.guestloop_platform_admins(user_id) values(v_user_id) on conflict(user_id) do nothing;
 return jsonb_build_object('added',true);
end;
$function$

revoke all on function public.guestloop_admin_add_operator(text) from public,anon; grant execute on function public.guestloop_admin_add_operator(text) to authenticated;
CREATE OR REPLACE FUNCTION public.guestloop_admin_create_manual_invoice(p_hotel_id uuid, p_invoice_type text, p_plan_code text, p_amount_kobo bigint, p_period_start date, p_period_end date, p_due_date date, p_note text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_invoice public.guestloop_manual_invoices%rowtype; v_number text;
begin
 if not public.guestloop_is_platform_admin() then raise exception 'Platform administrator access required'; end if;
 if p_invoice_type not in ('setup','maintenance') then raise exception 'Choose a setup or maintenance invoice'; end if;
 if not exists(select 1 from public.guestloop_hotels h where h.id=p_hotel_id) then raise exception 'Hotel not found'; end if;
 if not exists(select 1 from public.guestloop_plans p where p.plan_code=p_plan_code and p.is_active) then raise exception 'The selected plan is unavailable'; end if;
 if p_amount_kobo is null or p_amount_kobo<=0 or p_amount_kobo>100000000000 then raise exception 'Enter an invoice amount in NGN'; end if;
 if p_period_start is null or p_period_end is null or p_period_end<p_period_start then raise exception 'Choose a valid service period'; end if;
 if p_due_date is null then raise exception 'Choose a payment due date'; end if;

 if p_invoice_type='maintenance' and exists(
  select 1 from public.guestloop_manual_invoices i where i.hotel_id=p_hotel_id and i.invoice_type='maintenance'
   and i.period_start=p_period_start and i.status not in ('cancelled','rejected')
 ) then raise exception 'A maintenance invoice already exists for this service period'; end if;

 v_number:='GL-'||to_char(now(),'YYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
 insert into public.guestloop_manual_invoices(invoice_number,hotel_id,invoice_type,plan_code,amount_kobo,
  period_start,period_end,due_date,customer_note,created_by)
 values(v_number,p_hotel_id,p_invoice_type,p_plan_code,p_amount_kobo,p_period_start,p_period_end,p_due_date,
  left(trim(coalesce(p_note,'')),1000),(select auth.uid()))
 returning * into v_invoice;
 return jsonb_build_object('id',v_invoice.id,'invoice_number',v_invoice.invoice_number,'status',v_invoice.status);
end;
$function$

revoke all on function public.guestloop_admin_create_manual_invoice(uuid,text,text,bigint,date,date,date,text) from public,anon; grant execute on function public.guestloop_admin_create_manual_invoice(uuid,text,text,bigint,date,date,date,text) to authenticated;
CREATE OR REPLACE FUNCTION public.guestloop_admin_get_manual_payment_settings()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_result jsonb;
begin
 if not public.guestloop_is_platform_admin() then raise exception 'Platform administrator access required'; end if;
 select jsonb_build_object('bank_name',s.bank_name,'account_name',s.account_name,
  'account_number',s.account_number,'transfer_instructions',s.transfer_instructions,
  'configured',(length(trim(s.bank_name))>0 and length(trim(s.account_name))>0 and length(trim(s.account_number))>=8)
 ) into v_result from public.guestloop_manual_payment_settings s where s.id=1;
 return coalesce(v_result,jsonb_build_object('configured',false));
end;
$function$

revoke all on function public.guestloop_admin_get_manual_payment_settings() from public,anon; grant execute on function public.guestloop_admin_get_manual_payment_settings() to authenticated;
CREATE OR REPLACE FUNCTION public.guestloop_admin_list_hotels()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_result jsonb;
begin
 if not public.guestloop_is_platform_admin() then raise exception 'Platform administrator access required'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
   'id',h.id,'name',h.name,'slug',h.slug,'created_at',h.created_at,
   'owner_email',(select u.email from public.guestloop_memberships m join auth.users u on u.id=m.user_id
     where m.hotel_id=h.id and m.role='owner' order by m.created_at asc limit 1),
   'plan_code',s.plan_code,'plan_name',p.name,'subscription_status',s.status,
   'provider',s.provider,'current_period_start',s.current_period_start,'current_period_end',s.current_period_end
 ) order by h.created_at desc),'[]'::jsonb) into v_result
 from public.guestloop_hotels h
 left join public.guestloop_subscriptions s on s.hotel_id=h.id
 left join public.guestloop_plans p on p.plan_code=s.plan_code;
 return v_result;
end;
$function$

revoke all on function public.guestloop_admin_list_hotels() from public,anon; grant execute on function public.guestloop_admin_list_hotels() to authenticated;
CREATE OR REPLACE FUNCTION public.guestloop_admin_list_manual_invoices()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_result jsonb;
begin
 if not public.guestloop_is_platform_admin() then raise exception 'Platform administrator access required'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',i.id,'invoice_number',i.invoice_number,'hotel_id',i.hotel_id,'hotel_name',h.name,
  'invoice_type',i.invoice_type,'plan_code',i.plan_code,'plan_name',p.name,
  'amount_kobo',i.amount_kobo,'currency',i.currency,'period_start',i.period_start,'period_end',i.period_end,
  'due_date',i.due_date,'status',i.status,'transfer_reference',i.transfer_reference,
  'customer_note',i.customer_note,'admin_note',i.admin_note,'submitted_at',i.submitted_at,
  'created_at',i.created_at
 ) order by case when i.status='payment_submitted' then 0 when i.status='awaiting_transfer' then 1 else 2 end,
 i.created_at desc),'[]'::jsonb) into v_result
 from public.guestloop_manual_invoices i
 join public.guestloop_hotels h on h.id=i.hotel_id
 join public.guestloop_plans p on p.plan_code=i.plan_code;
 return v_result;
end;
$function$

revoke all on function public.guestloop_admin_list_manual_invoices() from public,anon; grant execute on function public.guestloop_admin_list_manual_invoices() to authenticated;
CREATE OR REPLACE FUNCTION public.guestloop_admin_review_manual_invoice(p_invoice_id uuid, p_decision text, p_admin_note text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_invoice public.guestloop_manual_invoices%rowtype;
begin
 if not public.guestloop_is_platform_admin() then raise exception 'Platform administrator access required'; end if;
 select * into v_invoice from public.guestloop_manual_invoices i where i.id=p_invoice_id for update;
 if v_invoice.id is null then raise exception 'Invoice not found'; end if;
 if v_invoice.status<>'payment_submitted' then raise exception 'Only a submitted transfer can be verified'; end if;
 if p_decision='paid' then
  update public.guestloop_manual_invoices set status='paid',verified_at=now(),verified_by=(select auth.uid()),
   admin_note=left(trim(coalesce(p_admin_note,'')),1000),updated_at=now() where id=p_invoice_id;
  insert into public.guestloop_subscriptions(hotel_id,plan_code,status,provider,provider_customer_id,
   provider_subscription_id,current_period_start,current_period_end,cancel_at_period_end,updated_at)
  values(v_invoice.hotel_id,v_invoice.plan_code,'active','manual',null,null,v_invoice.period_start,v_invoice.period_end,false,now())
  on conflict(hotel_id) do update set plan_code=excluded.plan_code,status='active',provider='manual',
   provider_customer_id=null,provider_subscription_id=null,
   current_period_start=excluded.current_period_start,current_period_end=excluded.current_period_end,
   cancel_at_period_end=false,updated_at=now();
  return jsonb_build_object('reviewed',true,'status','paid','service_until',v_invoice.period_end);
 elsif p_decision='reject' then
  update public.guestloop_manual_invoices set status='rejected',
   admin_note=left(trim(coalesce(p_admin_note,'')),1000),updated_at=now() where id=p_invoice_id;
  return jsonb_build_object('reviewed',true,'status','rejected');
 else
  raise exception 'Choose paid or reject';
 end if;
end;
$function$

revoke all on function public.guestloop_admin_review_manual_invoice(uuid,text,text) from public,anon; grant execute on function public.guestloop_admin_review_manual_invoice(uuid,text,text) to authenticated;
CREATE OR REPLACE FUNCTION public.guestloop_admin_set_manual_payment_settings(p_bank_name text, p_account_name text, p_account_number text, p_transfer_instructions text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not public.guestloop_is_platform_admin() then raise exception 'Platform administrator access required'; end if;
 if length(trim(coalesce(p_bank_name,'')))<2 or length(trim(coalesce(p_account_name,'')))<2
   or length(regexp_replace(coalesce(p_account_number,''),'[^0-9]','','g')) not between 8 and 20 then
   raise exception 'Enter the actual bank name, account holder name and account number';
 end if;
 insert into public.guestloop_manual_payment_settings(id,bank_name,account_name,account_number,transfer_instructions,updated_by,updated_at)
 values(1,trim(p_bank_name),trim(p_account_name),regexp_replace(p_account_number,'[^0-9]','','g'),trim(coalesce(p_transfer_instructions,'')),(select auth.uid()),now())
 on conflict(id) do update set bank_name=excluded.bank_name,account_name=excluded.account_name,
  account_number=excluded.account_number,transfer_instructions=excluded.transfer_instructions,
  updated_by=excluded.updated_by,updated_at=now();
 return jsonb_build_object('saved',true);
end;
$function$

revoke all on function public.guestloop_admin_set_manual_payment_settings(text,text,text,text) from public,anon; grant execute on function public.guestloop_admin_set_manual_payment_settings(text,text,text,text) to authenticated;
CREATE OR REPLACE FUNCTION public.guestloop_consume_ai_message(p_hotel_id uuid, p_internal_secret text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_published boolean; v_member boolean; v_limit integer; v_status text;
 v_period_end date; v_month date:=date_trunc('month',now())::date; v_used integer;
begin
 if not exists(select 1 from public.guestloop_server_config c where c.id=1
   and c.internal_secret_hash=extensions.digest(convert_to(coalesce(p_internal_secret,''),'UTF8'),'sha256')) then
  raise exception 'GuestLoop quota service authorization failed';
 end if;
 select h.is_published into v_published from public.guestloop_hotels h where h.id=p_hotel_id;
 if v_published is null then return jsonb_build_object('allowed',false,'reason','hotel_not_found'); end if;
 select exists(select 1 from public.guestloop_memberships m where m.hotel_id=p_hotel_id and m.user_id=(select auth.uid())) into v_member;
 if not v_published and not v_member then return jsonb_build_object('allowed',false,'reason','hotel_not_published'); end if;

 select coalesce(s.status,'active'),p.monthly_ai_messages,s.current_period_end into v_status,v_limit,v_period_end
 from public.guestloop_plans p
 left join public.guestloop_subscriptions s on s.plan_code=p.plan_code and s.hotel_id=p_hotel_id
 where p.plan_code=coalesce((select s2.plan_code from public.guestloop_subscriptions s2 where s2.hotel_id=p_hotel_id),'free');
 if v_status not in('active','trialing') then return jsonb_build_object('allowed',false,'reason','subscription_inactive','status',v_status); end if;
 if v_period_end is null or v_period_end<current_date then
  return jsonb_build_object('allowed',false,'reason','subscription_expired','service_until',v_period_end);
 end if;

 insert into public.guestloop_ai_usage_monthly(hotel_id,period_month,messages_used) values(p_hotel_id,v_month,0)
 on conflict(hotel_id,period_month) do nothing;
 update public.guestloop_ai_usage_monthly u set messages_used=u.messages_used+1,updated_at=now()
 where u.hotel_id=p_hotel_id and u.period_month=v_month and u.messages_used<v_limit
 returning u.messages_used into v_used;
 if v_used is null then
  select u.messages_used into v_used from public.guestloop_ai_usage_monthly u where u.hotel_id=p_hotel_id and u.period_month=v_month;
  return jsonb_build_object('allowed',false,'reason','monthly_limit_reached','messages_used',coalesce(v_used,0),'monthly_limit',v_limit);
 end if;
 return jsonb_build_object('allowed',true,'messages_used',v_used,'messages_remaining',greatest(v_limit-v_used,0),'monthly_limit',v_limit);
end;
$function$

revoke all on function public.guestloop_consume_ai_message(uuid,text) from public; grant execute on function public.guestloop_consume_ai_message(uuid,text) to anon,authenticated;
CREATE OR REPLACE FUNCTION public.guestloop_get_manual_billing_context(p_hotel_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_admin boolean; v_member boolean; v_settings jsonb; v_invoices jsonb;
begin
 v_admin:=public.guestloop_is_platform_admin();
 select exists(select 1 from public.guestloop_memberships m where m.hotel_id=p_hotel_id
   and m.user_id=(select auth.uid()) and m.role in ('owner','admin')) into v_member;
 if not v_admin and not v_member then raise exception 'You do not have access to this hotel billing information'; end if;

 select jsonb_build_object(
   'bank_name',s.bank_name,'account_name',s.account_name,'account_number',s.account_number,
   'transfer_instructions',s.transfer_instructions,'configured',
   (length(trim(s.bank_name))>0 and length(trim(s.account_name))>0 and length(trim(s.account_number))>=8)
 ) into v_settings from public.guestloop_manual_payment_settings s where s.id=1;
 if v_settings is null then v_settings:=jsonb_build_object('configured',false); end if;

 select coalesce(jsonb_agg(jsonb_build_object(
   'id',i.id,'invoice_number',i.invoice_number,'hotel_id',i.hotel_id,
   'hotel_name',h.name,'invoice_type',i.invoice_type,'plan_code',i.plan_code,
   'plan_name',p.name,'amount_kobo',i.amount_kobo,'currency',i.currency,
   'period_start',i.period_start,'period_end',i.period_end,'due_date',i.due_date,
   'status',i.status,'transfer_reference',i.transfer_reference,
   'customer_note',i.customer_note,'admin_note',i.admin_note,
   'submitted_at',i.submitted_at,'verified_at',i.verified_at,'created_at',i.created_at
 ) order by i.created_at desc),'[]'::jsonb)
 into v_invoices
 from public.guestloop_manual_invoices i
 join public.guestloop_hotels h on h.id=i.hotel_id
 join public.guestloop_plans p on p.plan_code=i.plan_code
 where i.hotel_id=p_hotel_id;

 return jsonb_build_object('is_platform_admin',v_admin,'bank',v_settings,'invoices',v_invoices);
end;
$function$

revoke all on function public.guestloop_get_manual_billing_context(uuid) from public,anon; grant execute on function public.guestloop_get_manual_billing_context(uuid) to authenticated;
CREATE OR REPLACE FUNCTION public.guestloop_get_plan_summary(p_hotel_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_plan public.guestloop_plans%rowtype; v_sub public.guestloop_subscriptions%rowtype;
 v_used integer:=0; v_role text; v_month date:=date_trunc('month',now())::date; v_admin boolean;
begin
 select m.role into v_role from public.guestloop_memberships m where m.hotel_id=p_hotel_id and m.user_id=(select auth.uid());
 v_admin:=public.guestloop_is_platform_admin();
 if v_role is null and not v_admin then raise exception 'You are not a member of this hotel'; end if;
 select * into v_sub from public.guestloop_subscriptions s where s.hotel_id=p_hotel_id;
 if v_sub.hotel_id is null then
  select * into v_plan from public.guestloop_plans p where p.plan_code='free';
  v_sub.plan_code:='free';v_sub.status:='active';v_sub.provider:='none';
 else
  select * into v_plan from public.guestloop_plans p where p.plan_code=v_sub.plan_code;
 end if;
 select coalesce(u.messages_used,0) into v_used from public.guestloop_ai_usage_monthly u where u.hotel_id=p_hotel_id and u.period_month=v_month;
 v_used:=coalesce(v_used,0);
 return jsonb_build_object(
  'hotel_id',p_hotel_id,'plan_code',v_plan.plan_code,'plan_name',v_plan.name,
  'monthly_price_cents',v_plan.monthly_price_cents,'currency',v_plan.currency,
  'monthly_ai_messages',v_plan.monthly_ai_messages,'messages_used',v_used,
  'messages_remaining',greatest(v_plan.monthly_ai_messages-v_used,0),
  'max_team_members',v_plan.max_team_members,'max_properties',v_plan.max_properties,
  'team_members',(select count(*) from public.guestloop_memberships m where m.hotel_id=p_hotel_id),
  'status',case when v_sub.current_period_end<current_date then 'past_due' else coalesce(v_sub.status,'active') end,
  'provider',coalesce(v_sub.provider,'none'),
  'provider_customer_id',case when v_role in('owner','admin') or v_admin then v_sub.provider_customer_id else null end,
  'provider_subscription_id',case when v_role in('owner','admin') or v_admin then v_sub.provider_subscription_id else null end,
  'current_period_end',v_sub.current_period_end,'cancel_at_period_end',coalesce(v_sub.cancel_at_period_end,false),
  'can_manage_billing',coalesce(v_role in('owner','admin'),false) or v_admin,
  'is_platform_admin',v_admin
 );
end;
$function$

revoke all on function public.guestloop_get_plan_summary(uuid) from public,anon; grant execute on function public.guestloop_get_plan_summary(uuid) to authenticated;
CREATE OR REPLACE FUNCTION public.guestloop_guest_portal_access(p_hotel_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_hotel record; v_sub public.guestloop_subscriptions%rowtype;
begin
 select id,is_published,name into v_hotel from public.guestloop_hotels where id=p_hotel_id;
 if v_hotel.id is null then return jsonb_build_object('allowed',false,'reason','hotel_not_found'); end if;
 if not v_hotel.is_published then return jsonb_build_object('allowed',false,'reason','not_published'); end if;
 select * into v_sub from public.guestloop_subscriptions where hotel_id=p_hotel_id;
 if v_sub.hotel_id is null then return jsonb_build_object('allowed',false,'reason','subscription_missing'); end if;
 if v_sub.status not in ('active','trialing') or v_sub.current_period_end<current_date then
  return jsonb_build_object('allowed',false,'reason','maintenance_due','service_until',v_sub.current_period_end);
 end if;
 return jsonb_build_object('allowed',true,'service_until',v_sub.current_period_end);
end;
$function$

revoke all on function public.guestloop_guest_portal_access(uuid) from public; grant execute on function public.guestloop_guest_portal_access(uuid) to anon,authenticated;
CREATE OR REPLACE FUNCTION public.guestloop_is_platform_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select exists(select 1 from public.guestloop_platform_admins a where a.user_id=(select auth.uid()));
$function$

revoke all on function public.guestloop_is_platform_admin() from public,anon; grant execute on function public.guestloop_is_platform_admin() to authenticated;
CREATE OR REPLACE FUNCTION public.guestloop_request_manual_maintenance_invoice(p_hotel_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_sub public.guestloop_subscriptions%rowtype; v_plan public.guestloop_plans%rowtype;
 v_start date; v_end date; v_due date; v_existing public.guestloop_manual_invoices%rowtype; v_number text; v_created public.guestloop_manual_invoices%rowtype;
begin
 if not exists(select 1 from public.guestloop_memberships m where m.hotel_id=p_hotel_id
  and m.user_id=(select auth.uid()) and m.role in ('owner','admin')) then raise exception 'Only this hotel owner or admin can request an invoice'; end if;
 select * into v_sub from public.guestloop_subscriptions s where s.hotel_id=p_hotel_id;
 if v_sub.hotel_id is null then raise exception 'The hotel does not have a maintenance plan yet. Contact GuestLoop to arrange setup'; end if;
 select * into v_plan from public.guestloop_plans p where p.plan_code=v_sub.plan_code;
 if v_plan.plan_code is null or v_plan.plan_code='free' or v_plan.monthly_price_cents<=0 then
  raise exception 'Ask GuestLoop to issue a setup invoice and choose your maintenance plan first';
 end if;

 select * into v_existing from public.guestloop_manual_invoices i
 where i.hotel_id=p_hotel_id and i.invoice_type='maintenance'
   and i.status in ('awaiting_transfer','payment_submitted')
 order by i.created_at desc limit 1;
 if v_existing.id is not null then
  return jsonb_build_object('created',false,'invoice_id',v_existing.id,'invoice_number',v_existing.invoice_number,'status',v_existing.status);
 end if;

 v_start:=case when v_sub.current_period_end>=current_date then v_sub.current_period_end+1 else current_date end;
 v_end:=(v_start+interval '1 month'-interval '1 day')::date;
 v_due:=case when v_sub.current_period_end>=current_date then greatest(current_date,v_sub.current_period_end-7) else current_date end;
 v_number:='GL-'||to_char(now(),'YYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
 insert into public.guestloop_manual_invoices(invoice_number,hotel_id,invoice_type,plan_code,amount_kobo,
  period_start,period_end,due_date,customer_note,created_by)
 values(v_number,p_hotel_id,'maintenance',v_plan.plan_code,v_plan.monthly_price_cents,
  v_start,v_end,v_due,'Monthly maintenance renewal',(select auth.uid()))
 returning * into v_created;
 return jsonb_build_object('created',true,'invoice_id',v_created.id,'invoice_number',v_created.invoice_number,'status',v_created.status);
end;
$function$

revoke all on function public.guestloop_request_manual_maintenance_invoice(uuid) from public,anon; grant execute on function public.guestloop_request_manual_maintenance_invoice(uuid) to authenticated;
CREATE OR REPLACE FUNCTION public.guestloop_submit_manual_transfer(p_invoice_id uuid, p_transfer_reference text, p_customer_note text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_invoice public.guestloop_manual_invoices%rowtype;
begin
 select * into v_invoice from public.guestloop_manual_invoices i where i.id=p_invoice_id for update;
 if v_invoice.id is null then raise exception 'Invoice not found'; end if;
 if not exists(select 1 from public.guestloop_memberships m where m.hotel_id=v_invoice.hotel_id
  and m.user_id=(select auth.uid()) and m.role in ('owner','admin')) then raise exception 'Only this hotel owner or admin can submit payment'; end if;
 if v_invoice.status not in ('awaiting_transfer','rejected') then raise exception 'This invoice is not awaiting payment submission'; end if;
 if length(trim(coalesce(p_transfer_reference,'')))<3 or length(trim(p_transfer_reference))>200 then raise exception 'Enter the bank transfer reference or receipt number';
 end if;
 update public.guestloop_manual_invoices set status='payment_submitted',
  transfer_reference=trim(p_transfer_reference),customer_note=left(trim(coalesce(p_customer_note,'')),1000),
  submitted_at=now(),admin_note=null,updated_at=now()
 where id=p_invoice_id;
 return jsonb_build_object('submitted',true,'status','payment_submitted');
end;
$function$

revoke all on function public.guestloop_submit_manual_transfer(uuid,text,text) from public,anon; grant execute on function public.guestloop_submit_manual_transfer(uuid,text,text) to authenticated;
