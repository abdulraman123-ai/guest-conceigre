-- Keep private Wi-Fi credentials staff-only.
revoke select on table public.guestloop_hotels from anon;
grant select (
  id, name, slug, address, city, country, phone, contact_email, website,
  description, checkin_time, checkout_time, wifi_name, is_published
) on public.guestloop_hotels to anon;

-- The membership table has no anon SELECT policy, so anonymous queries return no rows.
-- The permission is needed for RLS expressions on public-facing hotel data.
grant select on public.guestloop_memberships to anon;
