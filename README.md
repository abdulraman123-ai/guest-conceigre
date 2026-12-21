# GuestLoop

GuestLoop is a multi-property hotel guest desk built with Next.js, Supabase Auth, Supabase Postgres and Google Gemini BYOK.

## Included
- Email/password sign-up, sign-in and password reset
- Separate hotel workspaces per account
- Persistent hotel profile and settings
- Public guest portals at /guest/hotel-slug
- Real QR PNG downloads for each room or hotel area
- Persistent hotel FAQ knowledge base with edit/remove
- Guest request submission and staff request inbox with status updates
- Google Gemini concierge preview using each hotel's own API key

## Database
The SQL migration is at supabase/migrations/20261221080000_guestloop_core.sql. It creates only guestloop_ tables. Every new table has RLS enabled. Public access is limited to published property data and guest request inserts; hotel account access is scoped through memberships.

For now, GuestLoop shares the Axion Supabase Auth/Postgres project because the Supabase Free organization has reached its two active-project cap. GuestLoop uses separately prefixed tables and does not modify Axion's existing tables.

## Vercel environment variables
- NEXT_PUBLIC_SUPABASE_URL
- NEXT_PUBLIC_SUPABASE_ANON_KEY

Never add the service-role key or a hotel's Gemini key to a public environment variable.

## AI cost and privacy
Hotel operators paste their own Google AI Studio key in the AI Concierge panel. It is held in page memory and sent only with the test request; GuestLoop does not store it. Google's free-tier quotas and eligibility are managed by Google and are not unlimited.

## Launch hardening still needed
- Staff invitation/revocation workflow
- Anti-spam controls and abuse monitoring for public guest request submissions
- Server-side encrypted hotel API-key vault if AI answers should run for public guests
- Email/WhatsApp notifications and hotel PMS/booking integrations
- Subscription billing and production data backup arrangements before charging hotels
