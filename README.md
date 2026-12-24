# GuestLoop

GuestLoop is a hotel guest-service SaaS with a mobile-first owner workspace, room QR portals, guest requests, hotel knowledge and a digital concierge.

## Product

- Public product site at `/` and owner workspace at `/workspace`
- Independent hotel owner accounts with hotel-scoped membership roles
- Role-based team invitations (owner/admin/staff); invites are single-use, email-bound and expire after seven days
- Guest portals at `/guest/{hotel-slug}` with room-specific, downloadable QR codes
- Guests can view published hotel details, chat with the concierge and send real service requests to the hotel's private inbox
- Separate encrypted Gemini API key for every hotel
- AI replies restricted to verified hotel profile, guest-visible services and published FAQs
- Atomic monthly AI message quotas enforced in Postgres per hotel
- Per-hotel subscription plans, plan allowances, team seats and property limits
- Paystack recurring subscriptions in Nigerian Naira, signed webhook activation and subscription management links

## Plans

| Plan | Monthly price | AI messages | Team seats | Properties |
|---|---:|---:|---:|---:|
| Free | ₦0 | 30 | 1 | 1 |
| Starter | ₦15,000 | 750 | 3 | 1 |
| Growth | ₦35,000 | 3,000 | 10 | 3 |
| Scale | ₦75,000 | 10,000 | 25 | 10 |

Amounts are stored in kobo in `guestloop_plans.monthly_price_cents`. Confirm final commercial pricing before creating live Paystack plans.

## Database and tenancy

GuestLoop uses the `guestloop_*` tables in the connected Supabase project. Existing core, tenant isolation, service, plan and commercial migrations are under `supabase/migrations`.

RLS is the database boundary between hotels. Sensitive actions use narrowly scoped functions that check the current Supabase user and hotel membership. Gemini key records are encrypted by the Next.js server using AES-256-GCM. A server-only internal secret is hashed in `guestloop_server_config` and required by sensitive credential, billing and quota RPCs.

The latest hotel Gemini and Paystack migration is `supabase/migrations/20261224070000_guestloop_paystack_byok.sql`. When provisioning a fresh Supabase project, apply the source migration and create the single `guestloop_server_config` hash row using the server-only `GUESTLOOP_INTERNAL_SECRET` supplied to Vercel. Never commit that secret.

## Per-hotel Gemini setup

The hotel owner opens Concierge chat in its workspace, creates a key in Google AI Studio, and pastes the API key in the hotel's own "Connect Google Gemini" panel.

The key is:
1. Sent over HTTPS to the server.
2. Encrypted with AES-256-GCM.
3. Stored only as ciphertext, IV and authentication tag in Supabase.
4. Decrypted on the server for that hotel's own concierge call.
5. Never returned to the browser after saving.

No platform-wide Gemini API key is shared among hotels. Each hotel's own Google account and API project controls that hotel's Gemini usage/quota/billing.

## Paystack recurring billing (Nigeria)

Paystack subscription plans are created in the merchant's Paystack Dashboard with interval `monthly`. Create the recurring plans with amounts exactly matching the database values above, then copy each generated `plan_code` to Vercel.

Required Vercel server variables:
- `PAYSTACK_SECRET_KEY`
- `PAYSTACK_WEBHOOK_SECRET` (new `whsec_` signing secret from Paystack Developers > API configuration)
- `PAYSTACK_PLAN_STARTER`
- `PAYSTACK_PLAN_GROWTH`
- `PAYSTACK_PLAN_SCALE`
- `HOTEL_AI_ENCRYPTION_KEY` (64-character hexadecimal AES-256 key)
- `GUESTLOOP_INTERNAL_SECRET` (at least 40 characters; hashed in the DB)
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Configure the Paystack webhook URL:
`https://YOUR_DOMAIN/api/billing/webhook`

Use subscription events and successful/failed charge events. GuestLoop verifies the signed raw webhook body, checks the checkout reference, exact amount and currency, then updates the hotel's subscription. A browser redirect alone never activates a paid plan.

The app retains a legacy `X-Paystack-Signature` verification fallback while the new webhook signing secret is being enabled. Prefer the new `Paystack-Signature` header and configure `PAYSTACK_WEBHOOK_SECRET`.

Paystack subscriptions support cards and Direct Debit in Nigeria. Confirm the exact payment method availability and merchant eligibility on the friend's Paystack account before taking a live payment.

## Deploy

Push `main` to Vercel. The app is an installable PWA on supported phones and desktops; it is not a signed native Play Store or App Store application.
