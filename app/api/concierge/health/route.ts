import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const database = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const checks = {
    database,
    encryptedHotelGeminiVault: Boolean(/^[0-9a-fA-F]{64}$/.test(process.env.HOTEL_AI_ENCRYPTION_KEY || "")),
    protectedServerRpc: Boolean((process.env.GUESTLOOP_INTERNAL_SECRET || "").trim().length >= 40),
    hotelTenantAuthorization: database,
  };
  return NextResponse.json(
    {
      ready: Object.values(checks).every(Boolean),
      checks,
      billing: {
        provider: "manual-bank-transfer",
        currency: "NGN",
        invoices: true,
        paymentVerification: "manual-admin-review",
        adminConsole: "/admin/billing",
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
