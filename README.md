# GuestLoop — hotel guest experience workspace

GuestLoop is a prototype SaaS workspace for independent hotels: hotel profile setup, AI concierge testing with a bring-your-own-key (BYOK) Gemini integration, a guest portal preview, QR-code preview, and a local sample guest-request inbox.

## Run locally
```bash
npm install
npm run dev
```

## AI setup — no AI API bill for GuestLoop
1. A hotel owner creates their own API key at https://aistudio.google.com/apikey.
2. Open **AI concierge** in the dashboard and paste the key.
3. The key is held in browser session storage and sent in the request header to the GuestLoop API route for test calls. GuestLoop does not store the key or pay for model usage.
4. Check the active model's free-tier availability and quotas in Google AI Studio.

The API route currently uses Gemini 2.5 Flash. Google's free tier is model-, account- and project-dependent, has request/token quotas, and is not unlimited or guaranteed for production. Free-tier data handling differs from paid-tier data handling. Avoid sending sensitive guest data.

## Important current prototype limits
- Hotel profile and sample request records are stored in the current browser's local storage only.
- The Gemini key is stored in session storage on the current browser only. It is not persisted to a server database.
- The QR code and guest portal are preview-only. They do not yet share a persistent hotel profile across devices.
- Guest request submission, staff notifications, user authentication, multi-tenant isolation, database persistence and production key management are not yet implemented.
- Do not deploy this prototype as a live hotel service until a dedicated database and authentication are added, hotel data is persisted securely, and guest-facing AI is routed through a protected per-hotel key vault.

## Build
```bash
npm run build
```
