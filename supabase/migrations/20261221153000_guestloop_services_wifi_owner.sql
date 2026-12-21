-- GuestLoop guest-facing Wi-Fi publishing, hotel services, and atomic workspace ownership.
alter table public.guestloop_hotels
  add column if not exists wifi_password_public text;

create table if not exists public.guestloop_services (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references public.guestloop_hotels(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 100),
  category text not null default 'Other' check (category in ('Dining','Wellness','Transport','Housekeeping','Reception','Amenities','Other')),
  description text not null check (char_length(description) between 3 and 800),
  availability text,
  contact_phone text,
  contact_email text,
  is_public boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists guestloop_services_hotel_order_idx
  on public.guestloop_services(hotel_id, sort_order, created_at);

alter table public.guestloop_services enable row level security;
grant select on public.guestloop_services to anon;
grant select, insert, update, delete on public.guestloop_services to authenticated;

drop policy if exists guestloop_services_select on public.guestloop_services;
create policy guestloop_services_select on public.guestloop_services
for select to anon, authenticated
using (
  (is_public = true and exists (
    select 1 from public.guestloop_hotels h
    where h.id = guestloop_services.hotel_id and h.is_published = true
  ))
  or exists (
    select 1 from public.guestloop_memberships m
    where m.hotel_id = guestloop_services.hotel_id and m.user_id = (select auth.uid())
  )
);
drop policy if exists guestloop_services_insert on public.guestloop_services;
create policy guestloop_services_insert on public.guestloop_services
for insert to authenticated
with check (exists (
  select 1 from public.guestloop_memberships m
  where m.hotel_id = guestloop_services.hotel_id
    and m.user_id = (select auth.uid())
    and m.role in ('owner','admin')
));
drop policy if exists guestloop_services_update on public.guestloop_services;
create policy guestloop_services_update on public.guestloop_services
for update to authenticated
using (exists (
  select 1 from public.guestloop_memberships m
  where m.hotel_id = guestloop_services.hotel_id
    and m.user_id = (select auth.uid())
    and m.role in ('owner','admin')
))
with check (exists (
  select 1 from public.guestloop_memberships m
  where m.hotel_id = guestloop_services.hotel_id
    and m.user_id = (select auth.uid())
    and m.role in ('owner','admin')
));
drop policy if exists guestloop_services_delete on public.guestloop_services;
create policy guestloop_services_delete on public.guestloop_services
for delete to authenticated
using (exists (
  select 1 from public.guestloop_memberships m
  where m.hotel_id = guestloop_services.hotel_id
    and m.user_id = (select auth.uid())
    and m.role in ('owner','admin')
));

-- Anonymous guest pages may read only the explicitly published password column.
revoke select on table public.guestloop_hotels from anon;
grant select (
  id, name, slug, address, city, country, phone, contact_email, website,
  description, checkin_time, checkout_time, wifi_name, wifi_password_public, is_published
) on public.guestloop_hotels to anon;

-- Create the owner membership in the same database transaction as the hotel row.
create or replace function public.guestloop_create_owner_membership()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  if new.created_by is distinct from (select auth.uid()) then
    raise exception 'Hotel owner must match authenticated user';
  end if;
  insert into public.guestloop_memberships (hotel_id, user_id, role)
  values (new.id, new.created_by, 'owner')
  on conflict (hotel_id, user_id) do nothing;
  return new;
end;
$$;
revoke all on function public.guestloop_create_owner_membership() from public, anon, authenticated;
drop trigger if exists guestloop_hotel_owner_membership on public.guestloop_hotels;
create trigger guestloop_hotel_owner_membership
after insert on public.guestloop_hotels
for each row execute function public.guestloop_create_owner_membership();
