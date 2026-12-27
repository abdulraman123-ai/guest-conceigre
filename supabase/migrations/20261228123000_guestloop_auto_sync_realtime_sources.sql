-- Publish operational rows to realtime so hotel workspaces can mirror changes automatically.
-- On a failed sync, keep the timestamp of the last successful sync.
create or replace function public.guestloop_update_supabase_sync_status(
  p_hotel_id uuid,
  p_last_synced_at timestamptz,
  p_sync_error text,
  p_internal_secret text
) returns boolean
language plpgsql security definer set search_path to ''
as $function$
begin
  if not exists (
    select 1 from public.guestloop_server_config c
    where c.id=1 and c.internal_secret_hash=extensions.digest(convert_to(coalesce(p_internal_secret,''),'UTF8'),'sha256')
  ) then raise exception 'GuestLoop connection service authorization failed'; end if;
  if not exists (
    select 1 from public.guestloop_memberships m
    where m.hotel_id=p_hotel_id and m.user_id=(select auth.uid()) and m.role in ('owner','admin')
  ) then raise exception 'Only this hotel owner or admin can update Supabase sync status'; end if;
  update public.guestloop_supabase_connections
    set last_synced_at=coalesce(p_last_synced_at,last_synced_at),
        sync_error=nullif(left(coalesce(p_sync_error,''),1000),''),
        updated_at=now()
    where hotel_id=p_hotel_id;
  return found;
end;
$function$;

do $publication$
declare t text;
begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') then
    foreach t in array array['guestloop_hotels','guestloop_faqs','guestloop_services'] loop
      if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
        execute format('alter publication supabase_realtime add table public.%I',t);
      end if;
    end loop;
  end if;
end;
$publication$;
