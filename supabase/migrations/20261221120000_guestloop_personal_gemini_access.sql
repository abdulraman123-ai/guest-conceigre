-- Restrict the platform Gemini key to hotels created by the connected GuestLoop account.
create or replace function public.guestloop_is_personal_hotel(
  p_slug text,
  p_owner_email text
)
returns boolean
language sql
security definer
set search_path = public, auth, pg_temp
as $$
  select exists (
    select 1
    from public.guestloop_hotels h
    join auth.users u on u.id = h.created_by
    where h.slug = p_slug
      and h.is_published = true
      and lower(coalesce(u.email, '')) = lower(coalesce(p_owner_email, ''))
  );
$$;

revoke all on function public.guestloop_is_personal_hotel(text, text) from public;
grant execute on function public.guestloop_is_personal_hotel(text, text) to anon, authenticated;
