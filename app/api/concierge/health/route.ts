import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const database = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const checks = {
    database,
    geminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    hotelTenantAuthorization: database,
  };
  const billing = {
    paddleApi: Boolean(process.env.PADDLE_API_KEY),
    paddleWebhook: Boolean(process.env.PADDLE_WEBHOOK_SECRET && process.env.SUPABASE_SERVICE_ROLE_KEY),
  };
  return NextResponse.json(
    { ready: Object.values(checks).every(Boolean), checks, billing },
    { headers: { "Cache-Control": "no-store" } }
  );
}
