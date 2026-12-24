import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PLAN_ENV: Record<string,string> = {
  starter: "PAYSTACK_PLAN_STARTER",
  growth: "PAYSTACK_PLAN_GROWTH",
  scale: "PAYSTACK_PLAN_SCALE",
};

export async function POST(request: NextRequest) {
  try {
    const authorization = request.headers.get("authorization") || "";
    const token = authorization.match(/^Bearer\\s+(.+)$/i)?.[1]?.trim() || "";
    if (!token) return NextResponse.json({ error: "Sign in to manage this hotel's subscription." }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const hotelId = typeof body.hotel_id === "string" ? body.hotel_id : "";
    const planCode = typeof body.plan_code === "string" ? body.plan_code : "";
    if (!hotelId || !["starter","growth","scale"].includes(planCode)) {
      return NextResponse.json({ error: "Choose a valid hotel and paid plan." }, { status: 400 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
    const internalSecret = process.env.GUESTLOOP_INTERNAL_SECRET?.trim();
    const planEnv = PLAN_ENV[planCode];
    const providerPlanCode = planEnv ? process.env[planEnv]?.trim() : "";
    if (!supabaseUrl || !publishableKey || !internalSecret) {
      return NextResponse.json({ error: "GuestLoop billing service is not fully configured." }, { status: 503 });
    }
    if (!secretKey || !providerPlanCode) {
      return NextResponse.json({
        error: "Paystack checkout is not configured yet. The billing administrator must add PAYSTACK_SECRET_KEY and " + planEnv + " in Vercel.",
        code: "PAYSTACK_SETUP_REQUIRED",
      }, { status: 503 });
    }

    const db = createClient(supabaseUrl, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: "Bearer " + token } },
    });
    const { data: auth, error: authError } = await db.auth.getUser(token);
    if (authError || !auth.user?.email) return NextResponse.json({ error: "Your sign-in session has expired." }, { status: 401 });

    const { data: plan, error: planError } = await db
      .from("guestloop_plans")
      .select("plan_code,monthly_price_cents,currency,is_active")
      .eq("plan_code", planCode)
      .eq("is_active", true)
      .maybeSingle();
    if (planError) return NextResponse.json({ error: "Could not load this GuestLoop plan." }, { status: 503 });
    if (!plan || plan.currency !== "NGN" || plan.monthly_price_cents <= 0) {
      return NextResponse.json({ error: "This plan is not configured for Nigerian Naira billing." }, { status: 409 });
    }

    const reference = "gl" + randomBytes(18).toString("hex");
    const { data: checkout, error: checkoutError } = await db.rpc("guestloop_create_billing_checkout", {
      p_hotel_id: hotelId,
      p_plan_code: planCode,
      p_reference: reference,
      p_customer_email: auth.user.email,
      p_internal_secret: internalSecret,
    });
    if (checkoutError) {
      return NextResponse.json({ error: checkoutError.message || "Could not prepare the hotel checkout." }, { status: 403 });
    }

    const origin = request.nextUrl.origin;
    const callbackUrl = origin + "/workspace?billing=return";
    const payload = {
      email: auth.user.email,
      amount: String(checkout?.amount || plan.monthly_price_cents),
      currency: "NGN",
      plan: providerPlanCode,
      reference,
      callback_url: callbackUrl,
      metadata: JSON.stringify({
        guestloop_hotel_id: hotelId,
        guestloop_plan_code: planCode,
        guestloop_reference: reference,
      }),
    };

    const response = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: { Authorization: "Bearer " + secretKey, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data?.status !== true) {
      console.error("[GuestLoop Paystack checkout failed]", { status: response.status, message: data?.message });
      return NextResponse.json({ error: data?.message || "Paystack could not initialize this subscription." }, { status: 502 });
    }

    const checkoutUrl = data?.data?.authorization_url;
    if (typeof checkoutUrl !== "string" || !checkoutUrl.startsWith("https://checkout.paystack.com/")) {
      return NextResponse.json({ error: "Paystack did not return a valid hosted checkout URL." }, { status: 502 });
    }

    return NextResponse.json({
      checkout_url: checkoutUrl,
      reference,
      provider: "paystack",
      currency: "NGN",
      amount: plan.monthly_price_cents,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[GuestLoop Paystack checkout route failed]", { name: error instanceof Error ? error.name : "UnknownError" });
    return NextResponse.json({ error: "Checkout could not be started. Please try again." }, { status: 502 });
  }
}
