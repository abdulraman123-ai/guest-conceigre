-- GuestLoop tenant isolation correction.
-- Apply after 20261221080000_guestloop_core.sql.
revoke all privileges on table public.guestloop_hotels, public.guestloop_memberships, public.guestloop_faqs, public.guestloop_requests from anon, authenticated;
grant select on public.guestloop_hotels to anon, authenticated;
grant insert, update on public.guestloop_hotels to authenticated;
grant select, insert on public.guestloop_memberships to authenticated;
grant select on public.guestloop_faqs to anon;
grant select, insert, update, delete on public.guestloop_faqs to authenticated;
grant insert on public.guestloop_requests to anon;
grant select, update on public.guestloop_requests to authenticated;

drop policy if exists guestloop_hotels_select on public.guestloop_hotels;
create policy guestloop_hotels_select on public.guestloop_hotels for select to anon, authenticated
using (is_published=true or created_by=(select auth.uid()) or exists(
 select 1 from public.guestloop_memberships m where m.hotel_id=guestloop_hotels.id and m.user_id=(select auth.uid())
));
drop policy if exists guestloop_hotels_insert on public.guestloop_hotels;
create policy guestloop_hotels_insert on public.guestloop_hotels for insert to authenticated
with check (created_by=(select auth.uid()));
drop policy if exists guestloop_hotels_update on public.guestloop_hotels;
create policy guestloop_hotels_update on public.guestloop_hotels for update to authenticated
using (created_by=(select auth.uid()) or exists(
 select 1 from public.guestloop_memberships m where m.hotel_id=guestloop_hotels.id and m.user_id=(select auth.uid()) and m.role in('owner','admin')
))
with check (created_by=(select auth.uid()) or exists(
 select 1 from public.guestloop_memberships m where m.hotel_id=guestloop_hotels.id and m.user_id=(select auth.uid()) and m.role in('owner','admin')
));

drop policy if exists guestloop_memberships_select on public.guestloop_memberships;
create policy guestloop_memberships_select on public.guestloop_memberships for select to authenticated
using (user_id=(select auth.uid()));
drop policy if exists guestloop_memberships_insert_owner on public.guestloop_memberships;
create policy guestloop_memberships_insert_owner on public.guestloop_memberships for insert to authenticated
with check (user_id=(select auth.uid()) and role='owner' and exists(
 select 1 from public.guestloop_hotels h where h.id=guestloop_memberships.hotel_id and h.created_by=(select auth.uid())
));

drop policy if exists guestloop_faqs_select on public.guestloop_faqs;
create policy guestloop_faqs_select on public.guestloop_faqs for select to anon, authenticated
using (
 (is_public=true and exists(select 1 from public.guestloop_hotels h where h.id=guestloop_faqs.hotel_id and h.is_published=true))
 or exists(select 1 from public.guestloop_memberships m where m.hotel_id=guestloop_faqs.hotel_id and m.user_id=(select auth.uid()))
);
drop policy if exists guestloop_faqs_insert on public.guestloop_faqs;
create policy guestloop_faqs_insert on public.guestloop_faqs for insert to authenticated
with check (exists(select 1 from public.guestloop_memberships m where m.hotel_id=guestloop_faqs.hotel_id and m.user_id=(select auth.uid()) and m.role in('owner','admin')));
drop policy if exists guestloop_faqs_update on public.guestloop_faqs;
create policy guestloop_faqs_update on public.guestloop_faqs for update to authenticated
using (exists(select 1 from public.guestloop_memberships m where m.hotel_id=guestloop_faqs.hotel_id and m.user_id=(select auth.uid()) and m.role in('owner','admin')))
with check (exists(select 1 from public.guestloop_memberships m where m.hotel_id=guestloop_faqs.hotel_id and m.user_id=(select auth.uid()) and m.role in('owner','admin')));
drop policy if exists guestloop_faqs_delete on public.guestloop_faqs;
create policy guestloop_faqs_delete on public.guestloop_faqs for delete to authenticated
using (exists(select 1 from public.guestloop_memberships m where m.hotel_id=guestloop_faqs.hotel_id and m.user_id=(select auth.uid()) and m.role in('owner','admin')));

drop policy if exists guestloop_requests_public_insert on public.guestloop_requests;
create policy guestloop_requests_public_insert on public.guestloop_requests for insert to anon, authenticated
with check (exists(select 1 from public.guestloop_hotels h where h.id=guestloop_requests.hotel_id and h.is_published=true));
drop policy if exists guestloop_requests_member_select on public.guestloop_requests;
create policy guestloop_requests_member_select on public.guestloop_requests for select to authenticated
using (exists(select 1 from public.guestloop_memberships m where m.hotel_id=guestloop_requests.hotel_id and m.user_id=(select auth.uid())));
drop policy if exists guestloop_requests_member_update on public.guestloop_requests;
create policy guestloop_requests_member_update on public.guestloop_requests for update to authenticated
using (exists(select 1 from public.guestloop_memberships m where m.hotel_id=guestloop_requests.hotel_id and m.user_id=(select auth.uid())))
with check (exists(select 1 from public.guestloop_memberships m where m.hotel_id=guestloop_requests.hotel_id and m.user_id=(select auth.uid())));
