import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const checks = {
    database: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    geminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    ownerScope: Boolean(process.env.GEMINI_OWNER_EMAIL?.trim()),
  };
  return NextResponse.json(
    { ready: Object.values(checks).every(Boolean), checks },
    { headers: { "Cache-Control": "no-store" } }
  );
}
