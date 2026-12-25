# GuestLoop

GuestLoop is a hotel guest-service platform with a mobile-first owner workspace, room-specific QR portals, a private guest-request inbox, hotel-approved knowledge and an AI concierge.

## Product features

- Public product site at `/` and hotel-owner workspace at `/workspace`
- Independent hotel owner accounts and hotel-scoped memberships
- Team invitations for owner, admin and staff roles
- Guest portals at `/guest/{hotel-slug}` with room-specific QR codes
- Hotel profile, guest-visible services and published FAQs
- Guest requests saved to the selected hotel's private inbox
- One encrypted Gemini API key per hotel
- AI replies grounded in that hotel's verified profile, services and published FAQs
- Per-hotel monthly AI message allowances, team-seat and property limits
- Manual Nigerian Naira bank-transfer invoicing for one-time setup and monthly maintenance
- Platform billing console for bank details, invoices, operator access and payment verification
- Public guest portal and AI concierge are available only during the hotel's paid service period

## Plans and maintenance

| Plan | Monthly maintenance | AI messages | Team seats | Properties |
|---|---:|---:|---:|---:|
| Free | ₦0 | 30 | 1 | 1 |
| Starter | ₦15,000 | 750 | 3 | 1 |
| Growth | ₦35,000 | 3,000 | 10 | 3 |
| Scale | ₦75,000 | 10,000 | 25 | 10 |

Amounts are stored in kobo in `guestloop_plans.monthly_price_cents`. Confirm pricing with each hotel before issuing an invoice. The platform administrator chooses a plan and creates a custom one-time setup invoice. Customers then request or receive a monthly maintenance invoice.

### Manual bank-transfer payment flow

1. The GuestLoop administrator opens `/admin/billing` and enters the actual receiving bank, account holder and account number.
2. The administrator selects a hotel, creates a one-time setup invoice, selects the service plan, enters the agreed amount and service period, and issues the invoice.
3. The hotel owner sees the invoice and receiving account in Workspace → Plans & billing.
4. After transferring NGN to the published account, the hotel owner enters the bank transfer reference.
5. The GuestLoop administrator checks the receiving account and marks the invoice as paid.
6. Only after verification does GuestLoop activate the chosen plan and extend the hotel's service period.

A setup invoice uses a custom amount agreed for the build. A maintenance invoice uses the hotel's agreed recurring price. A bank transfer reference alone does not activate a subscription.

The customer can request its next maintenance invoice from the Billing screen. The administrator can also issue one directly. Open or submitted invoices are reused to avoid accidental duplicate charges.

After the service period ends without verified renewal, the public guest portal is disabled and AI usage is blocked. The owner workspace remains available to view invoices and arrange renewal.

### Platform administrators

The current platform owner is provisioned in the private `guestloop_platform_admins` table. To add a friend or other billing operator:

1. Ask them to create a GuestLoop account using their own email.
2. Open `/admin/billing`.
3. Enter their exact registered email under “Add your friend as a billing operator”.
4. They can then sign in and use the same restricted billing console.

Only platform operators can publish or change the receiving bank account, create invoices, and verify payments. Hotel owners can see their own invoices and submit a transfer reference.

No bank details are hard-coded. Enter the real account in the platform billing console before asking customers to transfer money. Do not accept payment to an account until the bank and account name have been confirmed.

## Per-hotel Gemini setup

Each hotel owner opens Concierge chat in their workspace, creates a key in Google AI Studio, and pastes that hotel's API key in the “Connect Google Gemini” panel.

The API key is:
1. Sent to the GuestLoop server over HTTPS.
2. Encrypted with AES-256-GCM.
3. Stored as ciphertext, IV and authentication tag in Supabase.
4. Decrypted on the server only for that hotel's concierge requests.
5. Never returned to the browser after saving.

Each hotel uses its own Google AI Studio project and key. GuestLoop does not share one hotel's key with another. If a hotel has not connected Gemini yet, concierge chat still answers from saved profile facts; broader questions receive a normal assistant message explaining that the hotel's Gemini connection is pending. It does not fabricate hotel details.

Default model: Gemini 3.5 Flash-Lite, then 3.8 Flash and 3.1 Flash-Lite.

## Database

GuestLoop uses `guestloop_*` tables in the connected Supabase project. RLS protects hotel data. Sensitive billing and key actions use security-definer RPCs that check the current signed-in hotel member or platform admin.

Key migrations:
- `20261224050000_guestloop_saas_commercial.sql`: plans, subscriptions, AI quotas and team access
- `20261224070000_guestloop_paystack_byok.sql`: encrypted per-hotel Gemini key vault
- `20261225070000_guestloop_manual_bank_transfer.sql`: manual bank-transfer invoices, service periods and platform administration

The migration intentionally creates no fake hotel, bank account, invoice or payment. On a fresh project, bootstrap the first platform admin by inserting that authenticated user's UUID into `public.guestloop_platform_admins` using the Supabase SQL editor.

## Vercel environment variables

Required:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `HOTEL_AI_ENCRYPTION_KEY` (64-character hexadecimal AES-256 key)
- `GUESTLOOP_INTERNAL_SECRET` (long server-only secret matching the SHA-256 hash in `guestloop_server_config`)

Model selection (optional):
- `GEMINI_MODEL` (default `gemini-3.5-flash-lite`)
- `GEMINI_FALLBACK_MODEL` (default `gemini-3.8-flash`)
- `GEMINI_LAST_RESORT_MODEL` (default `gemini-3.1-flash-lite`)

Bank details are entered in the database from `/admin/billing`; they are not stored in Vercel environment variables. There is no PayPal, Paddle or Paystack checkout requirement in the manual-transfer flow.

Never expose the encryption key, internal service secret or any hotel's Gemini API key in browser code or a `NEXT_PUBLIC_*` variable.

## QR and guest access

The room QR encodes the published `/guest/{hotel-slug}?room={room-or-location}` URL using the local QR library. The guest portal checks that the hotel is published and has an active service period. Guests can view published hotel information, use the concierge and submit real requests to the hotel's inbox.

The PWA can be installed on supported mobile and desktop browsers. It is not a signed native App Store or Play Store package.

## Deploy

Push the `main` branch to Vercel. GuestLoop uses Next.js, Supabase Auth/Postgres and Google Gemini.
