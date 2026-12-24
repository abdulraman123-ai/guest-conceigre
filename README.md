# GuestLoop

GuestLoop is a multi-property hotel guest desk and operations SaaS built with Next.js, Supabase Auth/Postgres and a server-managed Google Gemini key. It includes an installable PWA for phones and laptops.

## Product features

- Independent owner accounts, hotel-scoped memberships and role-based team access
- Guest portals at `/guest/hotel-slug` with room-specific QR codes
- Downloadable room QR PNGs, copyable portal links and an open-portal test action
- Guest requests with a hotel staff inbox and status tracking
- Hotel profile, public Wi-Fi details, guest-visible services and approved FAQ knowledge
- Streaming AI concierge with per-hotel monthly message limits
- Hotel-specific plans, subscription status, team-seat and property limits
- Team invite links tied to the invited email, single-use and expiring after seven days
- Paddle checkout transaction creation, signed webhook handling and customer billing portal links

## Plans currently defined

| Plan | Monthly price | AI messages | Team seats | Properties |
|---|---:|---:|---:|---:|
| Free | $0 | 30 | 1 | 1 |
| Starter | $19 | 750 | 3 | 1 |
| Growth | $39 | 3,000 | 10 | 3 |
| Scale | $79 | 10,000 | 25 | 10 |

Prices and limits are stored in `guestloop_plans`; AI limits and property/team caps are enforced in Postgres, not only in the interface.

## Database

GuestLoop uses only `guestloop_*` tables in the shared Supabase project. The SQL source migrations are in `supabase/migrations`. RLS protects hotel data, while the narrow team/plan/quota RPC functions enforce tenant membership and limits.

The commercial migration is `supabase/migrations/20261224050000_guestloop_saas_commercial.sql`.

## Vercel environment variables

Required:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `GEMINI_API_KEY`

Optional model selection:
- `GEMINI_MODEL` (defaults to Gemini 3.1 Flash-Lite)
- `GEMINI_FALLBACK_MODEL` (defaults to Gemini 3.5 Flash-Lite)
- `GEMINI_LAST_RESORT_MODEL` (defaults to Gemini 3.8 Flash)

Paddle setup (the billing dashboard shows which items are missing):
- `PADDLE_ENV` = `sandbox` for testing or `production` when approved
- `PADDLE_API_KEY`
- `PADDLE_PRICE_STARTER`
- `PADDLE_PRICE_GROWTH`
- `PADDLE_PRICE_SCALE`
- `PADDLE_WEBHOOK_SECRET`
- `PADDLE_DEFAULT_CHECKOUT_URL` (optional if a default payment link is configured in Paddle)
- `SUPABASE_SERVICE_ROLE_KEY` (server-side webhook only)

Configure a Paddle notification destination pointing to `https://YOUR_DOMAIN/api/billing/webhook`. Subscribe to `subscription.created`, `subscription.updated`, `subscription.paused`, `subscription.resumed`, `subscription.canceled`, and `transaction.completed`. The webhook signature is checked before subscription records are changed.

**Never** expose `GEMINI_API_KEY`, `PADDLE_API_KEY`, `PADDLE_WEBHOOK_SECRET` or `SUPABASE_SERVICE_ROLE_KEY` in browser code or any `NEXT_PUBLIC_*` variable.

## Payments and activation

Checkout creates a Paddle transaction with the hotel's ID and plan code as custom data. GuestLoop activates or changes the subscription only after a valid Paddle webhook. The customer portal is generated on demand and is not cached.

Paid checkout remains unavailable until the real Paddle API key, price IDs and webhook secret have been added to the Vercel environment. No payment or paid subscription is simulated.

## AI usage

Guest greetings, thanks and profile-backed answers are handled locally without calling Gemini. Open-ended AI replies consume one monthly message from that hotel's quota. Public guest chats are allowed only for published hotel portals; draft previews require an owner/admin membership. Usage is counted atomically in Postgres.

## QR guest request flow

The room QR encodes `/guest/{hotel-slug}?room={room-or-location}`. The guest page reads the room value, displays only public hotel information, offers the concierge and submits service requests into the hotel's private request inbox. QR downloads remain disabled until the hotel portal is published.

## Deployment

Deploy the GitHub `main` branch to Vercel. The PWA works in modern mobile and desktop browsers. It is installable as a web app; it is not a signed native App Store or Play Store package.
