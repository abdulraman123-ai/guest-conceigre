-- Optional per-hotel Supabase OAuth connection storage and realtime guest request updates.
-- This keeps the GuestLoop auth/control plane in its existing database; an owner's project is an optional data mirror.
create table if not exists public.guestloop_supabase_connections (
  hotel_id uuid primary key references public.guestloop_hotels(id) on delete cascade,
  project_ref text,
  project_name text,
  encrypted_payload text not null,
  iv text not null,
  auth_tag text not null,
  token_expires_at timestamptz,
  project_refs jsonb not null default '[]'::jsonb,
  last_synced_at timestamptz,
  sync_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.guestloop_supabase_connections enable row level security;
revoke all on public.guestloop_supabase_connections from public, anon, authenticated;
create index if not exists guestloop_supabase_connections_project_ref_idx on public.guestloop_supabase_connections(project_ref);

create or replace function public.guestloop_store_supabase_connection(
  p_hotel_id uuid, p_project_ref text, p_project_name text,
  p_encrypted_payload text, p_iv text, p_auth_tag text, p_token_expires_at timestamptz,
  p_project_refs jsonb, p_internal_secret text
) returns jsonb
language plpgsql security definer set search_path to ''
as $function$
begin
  if not exists (select 1 from public.guestloop_server_config c where c.id=1
    and c.internal_secret_hash=extensions.digest(convert_to(coalesce(p_internal_secret,''),'UTF8'),'sha256')) then
    raise exception 'GuestLoop connection service authorization failed';
  end if;
  if (select auth.uid()) is null then raise exception 'Sign in before connecting Supabase'; end if;
  if not exists (select 1 from public.guestloop_memberships m where m.hotel_id=p_hotel_id
    and m.user_id=(select auth.uid()) and m.role in ('owner','admin')) then
    raise exception 'Only this hotel owner or admin can connect its Supabase project';
  end if;
  if p_encrypted_payload is null or length(p_encrypted_payload)<20 or length(p_encrypted_payload)>24000
     or p_iv is null or length(p_iv)>128 or p_auth_tag is null or length(p_auth_tag)>128 then
    raise exception 'Encrypted Supabase authorization is invalid';
  end if;
  if p_project_ref is not null and p_project_ref !~ '^[a-z0-9]{15,25}$' then raise exception 'Supabase project reference is invalid'; end if;
  if p_project_refs is null or jsonb_typeof(p_project_refs)<>'array' or jsonb_array_length(p_project_refs)=0 then
    raise exception 'The Supabase authorization must be limited to one or more explicitly selected projects';
  end if;
  insert into public.guestloop_supabase_connections(hotel_id,project_ref,project_name,encrypted_payload,iv,auth_tag,token_expires_at,project_refs,updated_at)
  values(p_hotel_id,nullif(trim(coalesce(p_project_ref,'')),''),nullif(trim(coalesce(p_project_name,'')), ''),
    p_encrypted_payload,p_iv,p_auth_tag,p_token_expires_at,p_project_refs,now())
  on conflict(hotel_id) do update set project_ref=excluded.project_ref,project_name=excluded.project_name,
    encrypted_payload=excluded.encrypted_payload,iv=excluded.iv,auth_tag=excluded.auth_tag,
    token_expires_at=excluded.token_expires_at,project_refs=excluded.project_refs,sync_error=null,updated_at=now();
  return jsonb_build_object('saved',true);
end;
$function$;

create or replace function public.guestloop_get_supabase_connection(p_hotel_id uuid,p_internal_secret text)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare v_row public.guestloop_supabase_connections%rowtype;
begin
  if not exists (select 1 from public.guestloop_server_config c where c.id=1
    and c.internal_secret_hash=extensions.digest(convert_to(coalesce(p_internal_secret,''),'UTF8'),'sha256')) then
    raise exception 'GuestLoop connection service authorization failed';
  end if;
  if not exists (select 1 from public.guestloop_memberships m where m.hotel_id=p_hotel_id
    and m.user_id=(select auth.uid()) and m.role in ('owner','admin')) then
    raise exception 'Only this hotel owner or admin can access its Supabase connection';
  end if;
  select * into v_row from public.guestloop_supabase_connections c where c.hotel_id=p_hotel_id;
  if v_row.hotel_id is null then return jsonb_build_object('connected',false); end if;
  return jsonb_build_object('connected',true,'project_ref',v_row.project_ref,'project_name',v_row.project_name,
    'encrypted_payload',v_row.encrypted_payload,'iv',v_row.iv,'auth_tag',v_row.auth_tag,
    'token_expires_at',v_row.token_expires_at,'project_refs',v_row.project_refs,
    'last_synced_at',v_row.last_synced_at,'sync_error',v_row.sync_error);
end;
$function$;

create or replace function public.guestloop_supabase_connection_status(p_hotel_id uuid)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare v_row public.guestloop_supabase_connections%rowtype;
begin
  if not exists (select 1 from public.guestloop_memberships m where m.hotel_id=p_hotel_id
    and m.user_id=(select auth.uid()) and m.role in ('owner','admin')) then
    raise exception 'Only this hotel owner or admin can view Supabase connection status';
  end if;
  select * into v_row from public.guestloop_supabase_connections c where c.hotel_id=p_hotel_id;
  if v_row.hotel_id is null then return jsonb_build_object('connected',false); end if;
  return jsonb_build_object('connected',true,'project_ref',v_row.project_ref,'project_name',v_row.project_name,
    'token_expires_at',v_row.token_expires_at,'last_synced_at',v_row.last_synced_at,'sync_error',v_row.sync_error);
end;
$function$;

create or replace function public.guestloop_update_supabase_sync_status(p_hotel_id uuid,p_last_synced_at timestamptz,p_sync_error text,p_internal_secret text)
returns boolean language plpgsql security definer set search_path to ''
as $function$
begin
  if not exists (select 1 from public.guestloop_server_config c where c.id=1
    and c.internal_secret_hash=extensions.digest(convert_to(coalesce(p_internal_secret,''),'UTF8'),'sha256')) then
    raise exception 'GuestLoop connection service authorization failed';
  end if;
  if not exists (select 1 from public.guestloop_memberships m where m.hotel_id=p_hotel_id
    and m.user_id=(select auth.uid()) and m.role in ('owner','admin')) then
    raise exception 'Only this hotel owner or admin can update Supabase sync status';
  end if;
  update public.guestloop_supabase_connections set last_synced_at=p_last_synced_at,
    sync_error=nullif(left(coalesce(p_sync_error,''),1000),''),updated_at=now() where hotel_id=p_hotel_id;
  return found;
end;
$function$;

create or replace function public.guestloop_delete_supabase_connection(p_hotel_id uuid,p_internal_secret text)
returns boolean language plpgsql security definer set search_path to ''
as $function$
begin
  if not exists (select 1 from public.guestloop_server_config c where c.id=1
    and c.internal_secret_hash=extensions.digest(convert_to(coalesce(p_internal_secret,''),'UTF8'),'sha256')) then
    raise exception 'GuestLoop connection service authorization failed';
  end if;
  if not exists (select 1 from public.guestloop_memberships m where m.hotel_id=p_hotel_id
    and m.user_id=(select auth.uid()) and m.role in ('owner','admin')) then
    raise exception 'Only this hotel owner or admin can disconnect Supabase';
  end if;
  delete from public.guestloop_supabase_connections where hotel_id=p_hotel_id;
  return true;
end;
$function$;

revoke all on function public.guestloop_store_supabase_connection(uuid,text,text,text,text,text,timestamptz,jsonb,text) from public,anon;
revoke all on function public.guestloop_get_supabase_connection(uuid,text) from public,anon;
revoke all on function public.guestloop_supabase_connection_status(uuid) from public,anon;
revoke all on function public.guestloop_update_supabase_sync_status(uuid,timestamptz,text,text) from public,anon;
revoke all on function public.guestloop_delete_supabase_connection(uuid,text) from public,anon;
grant execute on function public.guestloop_store_supabase_connection(uuid,text,text,text,text,text,timestamptz,jsonb,text) to authenticated;
grant execute on function public.guestloop_get_supabase_connection(uuid,text) to authenticated;
grant execute on function public.guestloop_supabase_connection_status(uuid) to authenticated;
grant execute on function public.guestloop_update_supabase_sync_status(uuid,timestamptz,text,text) to authenticated;
grant execute on function public.guestloop_delete_supabase_connection(uuid,text) to authenticated;

do $publication$
begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime')
     and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='guestloop_requests') then
    alter publication supabase_realtime add table public.guestloop_requests;
  end if;
end;
$publication$;
