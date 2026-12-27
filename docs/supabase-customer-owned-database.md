# GuestLoop Supabase customer-owned data connection

GuestLoop's optional Supabase integration uses the Supabase Management API OAuth integration. It does **not** replace GuestLoop authentication, subscription billing, or the canonical workspace database in this version. It creates a private data mirror in one Supabase project explicitly selected by the hotel owner.

## Required one-time setup

1. In the GuestLoop Supabase organization, open **Organization settings → OAuth Apps** and create/publish a Supabase OAuth app.
2. Set the redirect URL to exactly:
   `https://guest-concierge-drab.vercel.app/api/supabase-connect/callback`
3. Configure the OAuth app so the customer can select specific projects. Do not allow an all-current-and-future-projects grant.
4. Grant only the scopes required for the features GuestLoop uses:
   - `projects:read` — list the projects included in the authorization.
   - `database:write` — create and update the private mirror table in the selected project.
5. Copy the OAuth client ID and client secret into the **Vercel project → Settings → Environment Variables**, for Production and Preview:
   - `SUPABASE_OAUTH_CLIENT_ID`
   - `SUPABASE_OAUTH_CLIENT_SECRET`
   - `SUPABASE_OAUTH_REDIRECT_URI` = `https://guest-concierge-drab.vercel.app/api/supabase-connect/callback`
6. Redeploy GuestLoop after adding the variables.

Never add the OAuth client secret to client-side variables or commit it to this repository.

## Customer connection

A hotel owner/admin opens **Workspace → Supabase connection**, selects their hotel, signs in on Supabase's authorization page, and chooses the specific project to grant. GuestLoop refuses a grant that does not include an explicit project list. The owner then selects one authorized project and clicks **Connect selected project**.

GuestLoop creates `public.guestloop_hotel_data` in that project. The table uses RLS and has no public/anon/authenticated table grants. GuestLoop uses the customer's OAuth Management API permission to perform server-side inserts.

## What is mirrored

- Hotel profile fields intended for the guest portal (no private Wi-Fi password).
- Hotel FAQ records, including whether they are published.
- Hotel service records, including whether they are public.
- Guest service requests, including the guest's name and optional contact details.

The integration does not mirror Gemini API keys, GuestLoop OAuth tokens, subscription/billing data, or private Wi-Fi passwords. Guest requests include personal information, so the hotel must disclose its data handling to guests in its privacy notice.

## Important architecture and service limits

This is a **mirror**, not a full database migration. GuestLoop still uses its existing database for login, access control, billing and the live workspace. The hotel-owned project holds the synced copy of the operational records. If a hotel disconnects, GuestLoop removes its locally stored OAuth tokens; records already mirrored in the hotel project are intentionally left there.

The Management API SQL endpoint used for setup/sync is currently documented by Supabase as experimental/Beta. If a customer's project does not support it or the OAuth app is missing scopes, GuestLoop shows the provider error rather than falling back to a shared secret. Database-token access for Trusted Partners is not used; that feature requires separate Supabase partner approval.

Project owners can revoke GuestLoop's OAuth grant in their Supabase organization's OAuth Apps access settings at any time.
