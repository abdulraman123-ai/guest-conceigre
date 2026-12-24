-- GuestLoop commercial SaaS layer.
-- Applied to Supabase project ikdymcuirftvbkzgraam on 2026-12-24.
-- Hotel-scoped RLS remains the isolation boundary; all elevated functions pin search_path.

create table if not exists public.guestloop_plans (
  plan_code text primary key,
  name text not null,
  monthly_price_cents integer not null check(monthly_price_cents >= 0),
  currency text not null default 'USD',
  monthly_ai_messages integer not null check(monthly_ai_messages >= 0),
  max_team_members integer not null check(max_team_members >= 1),
  max_properties integer not null check(max_properties >= 1),
  display_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.guestloop_plans
(plan_code,name,monthly_price_cents,currency,monthly_ai_messages,max_team_members,max_properties,display_order,is_active)
values
('free','Free',0,'USD',30,1,1,0,true),
('starter','Starter',1900,'USD',750,3,1,1,true),
('growth','Growth',3900,'USD',3000,10,3,2,true),
('scale','Scale',7900,'USD',10000,25,10,3,true)
on conflict(plan_code) do update set
 name=excluded.name,monthly_price_cents=excluded.monthly_price_cents,currency=excluded.currency,
 monthly_ai_messages=excluded.monthly_ai_messages,max_team_members=excluded.max_team_members,
 max_properties=excluded.max_properties,display_order=excluded.display_order,is_active=excluded.is_active;

create table if not exists public.guestloop_subscriptions (
 hotel_id uuid primary key references public.guestloop_hotels(id) on delete cascade,
 plan_code text not null default 'free' references public.guestloop_plans(plan_code),
 status text not null default 'active' check(status in('active','trialing','past_due','paused','canceled')),
 provider text not null default 'none' check(provider in('none','paddle','manual')),
 provider_customer_id text,
 provider_subscription_id text unique,
 billing_email text,
 current_period_start date not null default date_trunc('month',now())::date,
 current_period_end date not null default (date_trunc('month',now())+interval '1 month')::date,
 cancel_at_period_end boolean not null default false,
 updated_at timestamptz not null default now(),
 created_at timestamptz not null default now()
);

create table if not exists public.guestloop_ai_usage_monthly (
 hotel_id uuid not null references public.guestloop_hotels(id) on delete cascade,
 period_month date not null,
 messages_used integer not null default 0 check(messages_used>=0),
 updated_at timestamptz not null default now(),
 primary key(hotel_id,period_month)
);

create table if not exists public.guestloop_team_invites (
 id uuid primary key default pg_catalog.gen_random_uuid(),
 hotel_id uuid not null references public.guestloop_hotels(id) on delete cascade,
 email text not null,
 role text not null check(role in('admin','staff')),
 token text not null unique,
 invited_by uuid not null references auth.users(id) on delete cascade,
 expires_at timestamptz not null default now()+interval '7 days',
 accepted_at timestamptz,
 created_at timestamptz not null default now()
);

create table if not exists public.guestloop_billing_events (
 event_id text primary key,
 event_type text not null,
 provider text not null default 'paddle',
 processed_at timestamptz not null default now()
);

create index if not exists guestloop_ai_usage_period_idx on public.guestloop_ai_usage_monthly(period_month,hotel_id);
create index if not exists guestloop_team_invites_hotel_idx on public.guestloop_team_invites(hotel_id,created_at desc);
create index if not exists guestloop_subscriptions_provider_idx on public.guestloop_subscriptions(provider,provider_subscription_id);

alter table public.guestloop_plans enable row level security;
alter table public.guestloop_subscriptions enable row level security;
alter table public.guestloop_ai_usage_monthly enable row level security;
alter table public.guestloop_team_invites enable row level security;
alter table public.guestloop_billing_events enable row level security;
revoke all on public.guestloop_plans,public.guestloop_subscriptions,public.guestloop_ai_usage_monthly,public.guestloop_team_invites,public.guestloop_billing_events from anon,authenticated;
grant select on public.guestloop_plans to authenticated;
grant select on public.guestloop_subscriptions,public.guestloop_ai_usage_monthly to authenticated;

drop policy if exists guestloop_plans_authenticated_read on public.guestloop_plans;
create policy guestloop_plans_authenticated_read on public.guestloop_plans for select to authenticated using(is_active=true);
drop policy if exists guestloop_subscriptions_member_read on public.guestloop_subscriptions;
create policy guestloop_subscriptions_member_read on public.guestloop_subscriptions for select to authenticated using(
 exists(select 1 from public.guestloop_memberships m where m.hotel_id=guestloop_subscriptions.hotel_id and m.user_id=(select auth.uid()))
);
drop policy if exists guestloop_ai_usage_member_read on public.guestloop_ai_usage_monthly;
create policy guestloop_ai_usage_member_read on public.guestloop_ai_usage_monthly for select to authenticated using(
 exists(select 1 from public.guestloop_memberships m where m.hotel_id=guestloop_ai_usage_monthly.hotel_id and m.user_id=(select auth.uid()))
);

insert into public.guestloop_subscriptions(hotel_id,plan_code,status,provider)
select h.id,'free','active','none' from public.guestloop_hotels h on conflict(hotel_id) do nothing;

create or replace function public.guestloop_create_default_subscription()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 insert into public.guestloop_subscriptions(hotel_id,plan_code,status,provider)
 values(new.id,'free','active','none') on conflict(hotel_id) do nothing;
 return new;
end;
$$;
revoke all on function public.guestloop_create_default_subscription() from public,anon,authenticated;
drop trigger if exists guestloop_hotel_default_subscription on public.guestloop_hotels;
create trigger guestloop_hotel_default_subscription after insert on public.guestloop_hotels
for each row execute function public.guestloop_create_default_subscription();

create or replace function public.guestloop_enforce_property_limit()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_count integer; v_limit integer;
begin
 if new.created_by is distinct from (select auth.uid()) then raise exception 'Hotel creator must match the signed-in account'; end if;
 select count(*) into v_count from public.guestloop_hotels h where h.created_by=new.created_by;
 select coalesce(max(p.max_properties),1) into v_limit
 from public.guestloop_memberships m
 join public.guestloop_subscriptions s on s.hotel_id=m.hotel_id
 join public.guestloop_plans p on p.plan_code=s.plan_code
 where m.user_id=new.created_by and m.role in('owner','admin') and s.status in('active','trialing');
 if v_count>=v_limit then
  raise exception 'PROPERTY_LIMIT_REACHED: Your current GuestLoop plan allows % hotel propert(y/ies). Upgrade your plan to add another property.',v_limit;
 end if;
 return new;
end;
$$;
revoke all on function public.guestloop_enforce_property_limit() from public,anon,authenticated;
drop trigger if exists guestloop_hotel_plan_limit on public.guestloop_hotels;
create trigger guestloop_hotel_plan_limit before insert on public.guestloop_hotels
for each row execute function public.guestloop_enforce_property_limit();

create or replace function public.guestloop_list_hotel_team(p_hotel_id uuid)
returns table(user_id uuid,email text,role text,created_at timestamptz)
language plpgsql security definer set search_path=''
as $$
begin
 if not exists(select 1 from public.guestloop_memberships m where m.hotel_id=p_hotel_id and m.user_id=(select auth.uid()) and m.role in('owner','admin')) then
  raise exception 'Only hotel owners or admins can view the team';
 end if;
 return query select m.user_id,coalesce(u.email,'')::text,m.role,m.created_at
 from public.guestloop_memberships m join auth.users u on u.id=m.user_id
 where m.hotel_id=p_hotel_id order by case m.role when 'owner' then 0 when 'admin' then 1 else 2 end,m.created_at;
end;
$$;
revoke all on function public.guestloop_list_hotel_team(uuid) from public,anon;
grant execute on function public.guestloop_list_hotel_team(uuid) to authenticated;

create or replace function public.guestloop_create_team_invite(p_hotel_id uuid,p_email text,p_role text default 'staff')
returns text language plpgsql security definer set search_path=''
as $$
declare v_role text; v_max integer; v_members integer; v_pending integer; v_token text;
begin
 select m.role into v_role from public.guestloop_memberships m where m.hotel_id=p_hotel_id and m.user_id=(select auth.uid());
 if v_role is null or v_role not in('owner','admin') then raise exception 'Only hotel owners or admins can invite teammates'; end if;
 if p_role not in('admin','staff') then raise exception 'Invite role must be admin or staff'; end if;
 if v_role<>'owner' and p_role='admin' then raise exception 'Only the hotel owner can invite another admin'; end if;
 if p_email is null or length(trim(p_email))<5 or position('@' in p_email)<2 then raise exception 'Enter a valid email address'; end if;
 if exists(select 1 from auth.users u join public.guestloop_memberships m on m.user_id=u.id where m.hotel_id=p_hotel_id and lower(u.email)=lower(trim(p_email))) then
  raise exception 'That person is already a member of this hotel';
 end if;
 select p.max_team_members into v_max from public.guestloop_subscriptions s join public.guestloop_plans p on p.plan_code=s.plan_code
 where s.hotel_id=p_hotel_id and s.status in('active','trialing');
 if v_max is null then raise exception 'This hotel subscription is not active'; end if;
 select count(*) into v_members from public.guestloop_memberships m where m.hotel_id=p_hotel_id;
 select count(*) into v_pending from public.guestloop_team_invites i where i.hotel_id=p_hotel_id and i.accepted_at is null and i.expires_at>now();
 if v_members+v_pending>=v_max then raise exception 'TEAM_LIMIT_REACHED: Your current plan allows % team member(s). Upgrade to invite more people.',v_max; end if;
 update public.guestloop_team_invites set expires_at=now() where hotel_id=p_hotel_id and lower(email)=lower(trim(p_email)) and accepted_at is null and expires_at>now();
 v_token:=replace(pg_catalog.gen_random_uuid()::text,'-','')||replace(pg_catalog.gen_random_uuid()::text,'-','');
 insert into public.guestloop_team_invites(hotel_id,email,role,token,invited_by) values(p_hotel_id,lower(trim(p_email)),p_role,v_token,(select auth.uid()));
 return v_token;
end;
$$;
revoke all on function public.guestloop_create_team_invite(uuid,text,text) from public,anon;
grant execute on function public.guestloop_create_team_invite(uuid,text,text) to authenticated;

create or replace function public.guestloop_accept_team_invite(p_token text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_invite public.guestloop_team_invites%rowtype; v_email text; v_max integer; v_members integer;
begin
 if (select auth.uid()) is null then raise exception 'Sign in before accepting a hotel invitation'; end if;
 select lower(u.email) into v_email from auth.users u where u.id=(select auth.uid());
 select * into v_invite from public.guestloop_team_invites i where i.token=p_token for update;
 if v_invite.id is null then raise exception 'This invitation link is invalid'; end if;
 if v_invite.accepted_at is not null then raise exception 'This invitation has already been used'; end if;
 if v_invite.expires_at<=now() then raise exception 'This invitation has expired. Ask the hotel owner for a new link'; end if;
 if v_email is null or v_email<>lower(v_invite.email) then raise exception 'Sign in with the email address this invitation was sent to'; end if;
 select p.max_team_members into v_max from public.guestloop_subscriptions s join public.guestloop_plans p on p.plan_code=s.plan_code where s.hotel_id=v_invite.hotel_id and s.status in('active','trialing');
 select count(*) into v_members from public.guestloop_memberships m where m.hotel_id=v_invite.hotel_id;
 if v_max is null or v_members>=v_max then raise exception 'This hotel team limit has been reached. Ask the owner to upgrade its plan'; end if;
 insert into public.guestloop_memberships(hotel_id,user_id,role) values(v_invite.hotel_id,(select auth.uid()),v_invite.role) on conflict(hotel_id,user_id) do nothing;
 update public.guestloop_team_invites set accepted_at=now() where id=v_invite.id;
 return jsonb_build_object('hotel_id',v_invite.hotel_id,'role',v_invite.role);
end;
$$;
revoke all on function public.guestloop_accept_team_invite(text) from public,anon;
grant execute on function public.guestloop_accept_team_invite(text) to authenticated;

create or replace function public.guestloop_remove_team_member(p_hotel_id uuid,p_user_id uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
declare v_actor_role text; v_target_role text;
begin
 select m.role into v_actor_role from public.guestloop_memberships m where m.hotel_id=p_hotel_id and m.user_id=(select auth.uid());
 select m.role into v_target_role from public.guestloop_memberships m where m.hotel_id=p_hotel_id and m.user_id=p_user_id;
 if v_actor_role not in('owner','admin') or v_target_role is null then raise exception 'You do not have permission to remove this teammate'; end if;
 if v_target_role='owner' then raise exception 'The hotel owner cannot be removed'; end if;
 if v_actor_role<>'owner' and v_target_role='admin' then raise exception 'Only the hotel owner can remove an admin'; end if;
 delete from public.guestloop_memberships where hotel_id=p_hotel_id and user_id=p_user_id;
 return true;
end;
$$;
revoke all on function public.guestloop_remove_team_member(uuid,uuid) from public,anon;
grant execute on function public.guestloop_remove_team_member(uuid,uuid) to authenticated;

create or replace function public.guestloop_get_plan_summary(p_hotel_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_plan public.guestloop_plans%rowtype; v_sub public.guestloop_subscriptions%rowtype;
 v_used integer:=0; v_role text; v_month date:=date_trunc('month',now())::date;
begin
 select m.role into v_role from public.guestloop_memberships m where m.hotel_id=p_hotel_id and m.user_id=(select auth.uid());
 if v_role is null then raise exception 'You are not a member of this hotel'; end if;
 select * into v_sub from public.guestloop_subscriptions s where s.hotel_id=p_hotel_id;
 if v_sub.hotel_id is null then
  select * into v_plan from public.guestloop_plans p where p.plan_code='free';
  v_sub.plan_code:='free'; v_sub.status:='active'; v_sub.provider:='none';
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
  'status',coalesce(v_sub.status,'active'),'provider',coalesce(v_sub.provider,'none'),
  'provider_customer_id',case when v_role in('owner','admin') then v_sub.provider_customer_id else null end,
  'provider_subscription_id',case when v_role in('owner','admin') then v_sub.provider_subscription_id else null end,
  'current_period_end',v_sub.current_period_end,'cancel_at_period_end',coalesce(v_sub.cancel_at_period_end,false),
  'can_manage_billing',v_role in('owner','admin')
 );
end;
$$;
revoke all on function public.guestloop_get_plan_summary(uuid) from public,anon;
grant execute on function public.guestloop_get_plan_summary(uuid) to authenticated;

create or replace function public.guestloop_consume_ai_message(p_hotel_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_published boolean; v_member boolean; v_limit integer; v_status text;
 v_month date:=date_trunc('month',now())::date; v_used integer;
begin
 select h.is_published into v_published from public.guestloop_hotels h where h.id=p_hotel_id;
 if v_published is null then return jsonb_build_object('allowed',false,'reason','hotel_not_found'); end if;
 select exists(select 1 from public.guestloop_memberships m where m.hotel_id=p_hotel_id and m.user_id=(select auth.uid())) into v_member;
 if not v_published and not v_member then return jsonb_build_object('allowed',false,'reason','hotel_not_published'); end if;
 select coalesce(s.status,'active'),p.monthly_ai_messages into v_status,v_limit
 from public.guestloop_plans p
 left join public.guestloop_subscriptions s on s.plan_code=p.plan_code and s.hotel_id=p_hotel_id
 where p.plan_code=coalesce((select s2.plan_code from public.guestloop_subscriptions s2 where s2.hotel_id=p_hotel_id),'free');
 if v_status not in('active','trialing') then return jsonb_build_object('allowed',false,'reason','subscription_inactive','status',v_status); end if;
 insert into public.guestloop_ai_usage_monthly(hotel_id,period_month,messages_used) values(p_hotel_id,v_month,0) on conflict(hotel_id,period_month) do nothing;
 update public.guestloop_ai_usage_monthly u set messages_used=u.messages_used+1,updated_at=now()
 where u.hotel_id=p_hotel_id and u.period_month=v_month and u.messages_used<v_limit returning u.messages_used into v_used;
 if v_used is null then
  select u.messages_used into v_used from public.guestloop_ai_usage_monthly u where u.hotel_id=p_hotel_id and u.period_month=v_month;
  return jsonb_build_object('allowed',false,'reason','monthly_limit_reached','messages_used',coalesce(v_used,0),'monthly_limit',v_limit);
 end if;
 return jsonb_build_object('allowed',true,'messages_used',v_used,'messages_remaining',greatest(v_limit-v_used,0),'monthly_limit',v_limit);
end;
$$;
revoke all on function public.guestloop_consume_ai_message(uuid) from public;
grant execute on function public.guestloop_consume_ai_message(uuid) to anon,authenticated;
