# Sometimes Hotel Guest Concierge

A bilingual (English/Turkish) hotel guest-information and reservation-enquiry concept demo. The original Axion Marketplace repository is not modified.

## Run locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

## Enable the live AI concierge

1. Create an API key in [Google AI Studio](https://aistudio.google.com/apikey).
2. Add the key to `.env.local` as `GEMINI_API_KEY`.
3. Optionally set `GEMINI_MODEL`; the current default is `gemini-3.8-flash`.
4. Restart the development server.

On Vercel, add `GEMINI_API_KEY` as an encrypted environment variable for Production, Preview and Development, then redeploy. Never use a `NEXT_PUBLIC_` prefix for this key.

Google AI Studio may offer a no-cost API tier, but availability, supported models and rate limits depend on Google's current account/project eligibility and quotas. Check the usage and limits displayed in your AI Studio account. If no key is configured, the site uses its clearly labelled guided-demo responses instead of pretending to be live AI.

## Assistant safeguards

- The model is instructed to answer only from the hotel facts included in the server prompt.
- It must not invent room rates, availability, reservations, cancellation terms or services.
- Guest enquiries are not stored or delivered to hotel staff by this demo.
- Room availability and rates are not live-connected.
- Verify all services, contact details and reservation information directly with the hotel.

## Important demo limitations

This is an independent concept demonstration, not the hotel's official website and not affiliated with or approved by the property. Photos are illustrative stock photography. Replace and verify all hotel-specific content, imagery, policies, branding and contact details with the actual hotel's permission before offering a production installation.
