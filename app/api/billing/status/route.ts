import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const plans = {
    starter: Boolean(process.env.PAYSTACK_PLAN_STARTER),
    growth: Boolean(process.env.PAYSTACK_PLAN_GROWTH),
    scale: Boolean(process.env.PAYSTACK_PLAN_SCALE),
  };
  const api = Boolean(process.env.PAYSTACK_SECRET_KEY);
  const webhook = Boolean(process.env.PAYSTACK_WEBHOOK_SECRET || process.env.PAYSTACK_SECRET_KEY);
  return NextResponse.json({
    provider: "paystack",
    currency: "NGN",
    environment: (process.env.PAYSTACK_SECRET_KEY || "").startsWith("sk_live_") ? "live" : "test",
    apiConfigured: api,
    prices: plans,
    checkoutReady: api && Object.values(plans).some(Boolean),
    webhookReady: webhook,
    fullBillingReady: api && Object.values(plans).every(Boolean) && webhook,
    hotelGeminiVaultReady: Boolean(process.env.HOTEL_AI_ENCRYPTION_KEY && process.env.GUESTLOOP_INTERNAL_SECRET),
  }, { headers: { "Cache-Control": "no-store" } });
}
