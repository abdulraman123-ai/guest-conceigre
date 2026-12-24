import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const prices = {
    starter: Boolean(process.env.PADDLE_PRICE_STARTER),
    growth: Boolean(process.env.PADDLE_PRICE_GROWTH),
    scale: Boolean(process.env.PADDLE_PRICE_SCALE),
  };
  const api = Boolean(process.env.PADDLE_API_KEY);
  const webhook = Boolean(process.env.PADDLE_WEBHOOK_SECRET && process.env.SUPABASE_SERVICE_ROLE_KEY);
  return NextResponse.json({
    provider: "paddle",
    environment: process.env.PADDLE_ENV === "production" ? "production" : "sandbox",
    apiConfigured: api,
    prices,
    checkoutReady: api && Object.values(prices).some(Boolean),
    webhookReady: webhook,
    fullBillingReady: api && Object.values(prices).every(Boolean) && webhook,
  }, { headers: { "Cache-Control": "no-store" } });
}
