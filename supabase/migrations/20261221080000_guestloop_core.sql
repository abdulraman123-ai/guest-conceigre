-- GuestLoop core schema. Objects are namespaced to avoid collisions with other products.
create table if not exists public.guestloop_hotels (
 id uuid primary key default gen_random_uuid(), name text not null, slug text not null unique,
 address text, city text, country text, phone text, contact_email text, website text, description text,
 checkin_time text default '15:00', checkout_time text default '11:00', wifi_name text, wifi_password text,
 is_published boolean not null default false, created_by uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.guestloop_memberships (
 hotel_id uuid not null references public.guestloop_hotels(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null default 'owner' check(role in('owner','admin','staff')),
 created_at timestamptz not null default now(), primary key(hotel_id,user_id)
);
create table if not exists public.guestloop_faqs (
 id uuid primary key default gen_random_uuid(), hotel_id uuid not null references public.guestloop_hotels(id) on delete cascade,
 question text not null check(char_length(question) between 3 and 300),
 answer text not null check(char_length(answer) between 3 and 2000),
 is_public boolean not null default true, sort_order integer not null default 0,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.guestloop_requests (
 id uuid primary key default gen_random_uuid(), hotel_id uuid not null references public.guestloop_hotels(id) on delete cascade,
 guest_name text not null check(char_length(guest_name) between 1 and 120), guest_email text, guest_phone text,
 room_number text, request_type text not null default 'Other',
 details text not null check(char_length(details) between 3 and 1600),
 status text not null default 'New' check(status in('New','In progress','Done')),
 source text not null default 'guest_portal' check(source in('guest_portal','staff_dashboard')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists guestloop_memberships_user_idx on public.guestloop_memberships(user_id);
create index if not exists guestloop_faqs_hotel_sort_idx on public.guestloop_faqs(hotel_id,sort_order);
create index if not exists guestloop_requests_hotel_created_idx on public.guestloop_requests(hotel_id,created_at desc);
create index if not exists guestloop_requests_hotel_status_idx on public.guestloop_requests(hotel_id,status);
alter table public.guestloop_hotels enable row level security;
alter table public.guestloop_memberships enable row level security;
alter table public.guestloop_faqs enable row level security;
alter table public.guestloop_requests enable row level security;
grant select,insert,update on public.guestloop_hotels to authenticated;
grant select on public.guestloop_hotels to anon;
grant select,insert,update,delete on public.guestloop_memberships to authenticated;
grant select,insert,update,delete on public.guestloop_faqs to authenticated;
grant select on public.guestloop_faqs to anon;
grant select,update on public.guestloop_requests to authenticated;
grant insert on public.guestloop_requests to anon,authenticated;
drop policy if exists guestloop_hotels_select on public.guestloop_hotels;
create policy guestloop_hotels_select on public.guestloop_hotels for select to anon,authenticated
using(is_published=true or created_by=(select auth.uid()) or exists(select 1 from public.guestloop_memberships m where m.hotel_id=id and m.user_id=(select auth.uid())));
drop policy if exists guestloop_hotels_insert on public.guestloop_hotels;
create policy guestloop_hotels_insert on public.guestloop_hotels for insert to authenticated with check(created_by=(select auth.uid()));
drop policy if exists guestloop_hotels_update on public.guestloop_hotels;
create policy guestloop_hotels_update on public.guestloop_hotels for update to authenticated
using(created_by=(select auth.uid()) or exists(select 1 from public.guestloop_memberships m where m.hotel_id=id and m.user_id=(select auth.uid()) and m.role in('owner','admin')))
with check(created_by=(select auth.uid()) or exists(select 1 from public.guestloop_memberships m where m.hotel_id=id and m.user_id=(select auth.uid()) and m.role in('owner','admin')));
drop policy if exists guestloop_memberships_select on public.guestloop_memberships;
create policy guestloop_memberships_select on public.guestloop_memberships for select to authenticated using(user_id=(select auth.uid()));
drop policy if exists guestloop_memberships_insert_owner on public.guestloop_memberships;
create policy guestloop_memberships_insert_owner on public.guestloop_memberships for insert to authenticated
with check(user_id=(select auth.uid()) and exists(select 1 from public.guestloop_hotels h where h.id=hotel_id and h.created_by=(select auth.uid())));
drop policy if exists guestloop_faqs_select on public.guestloop_faqs;
create policy guestloop_faqs_select on public.guestloop_faqs for select to anon,authenticated
using((is_public=true and exists(select 1 from public.guestloop_hotels h where h.id=hotel_id and h.is_published=true)) or exists(select 1 from public.guestloop_memberships m where m.hotel_id=hotel_id and m.user_id=(select auth.uid())));
drop policy if exists guestloop_faqs_insert on public.guestloop_faqs;
create policy guestloop_faqs_insert on public.guestloop_faqs for insert to authenticated
with check(exists(select 1 from public.guestloop_memberships m where m.hotel_id=hotel_id and m.user_id=(select auth.uid()) and m.role in('owner','admin')));
drop policy if exists guestloop_faqs_update on public.guestloop_faqs;
create policy guestloop_faqs_update on public.guestloop_faqs for update to authenticated
using(exists(select 1 from public.guestloop_memberships m where m.hotel_id=hotel_id and m.user_id=(select auth.uid()) and m.role in('owner','admin')))
with check(exists(select 1 from public.guestloop_memberships m where m.hotel_id=hotel_id and m.user_id=(select auth.uid()) and m.role in('owner','admin')));
drop policy if exists guestloop_faqs_delete on public.guestloop_faqs;
create policy guestloop_faqs_delete on public.guestloop_faqs for delete to authenticated
using(exists(select 1 from public.guestloop_memberships m where m.hotel_id=hotel_id and m.user_id=(select auth.uid()) and m.role in('owner','admin')));
drop policy if exists guestloop_requests_public_insert on public.guestloop_requests;
create policy guestloop_requests_public_insert on public.guestloop_requests for insert to anon,authenticated
with check(exists(select 1 from public.guestloop_hotels h where h.id=hotel_id and h.is_published=true));
drop policy if exists guestloop_requests_member_select on public.guestloop_requests;
create policy guestloop_requests_member_select on public.guestloop_requests for select to authenticated
using(exists(select 1 from public.guestloop_memberships m where m.hotel_id=hotel_id and m.user_id=(select auth.uid())));
drop policy if exists guestloop_requests_member_update on public.guestloop_requests;
create policy guestloop_requests_member_update on public.guestloop_requests for update to authenticated
using(exists(select 1 from public.guestloop_memberships m where m.hotel_id=hotel_id and m.user_id=(select auth.uid())))
with check(exists(select 1 from public.guestloop_memberships m where m.hotel_id=hotel_id and m.user_id=(select auth.uid())));
