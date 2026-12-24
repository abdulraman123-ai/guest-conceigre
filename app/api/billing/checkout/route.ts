import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PRICE_ENV: Record<string,string> = {
  starter: "PADDLE_PRICE_STARTER",
  growth: "PADDLE_PRICE_GROWTH",
  scale: "PADDLE_PRICE_SCALE",
};

export async function POST(request: NextRequest) {
  try {
    const authorization = request.headers.get("authorization") || "";
    const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || "";
    if (!token) return NextResponse.json({ error: "Sign in to manage this hotel's subscription." }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const hotelId = typeof body.hotel_id === "string" ? body.hotel_id : "";
    const planCode = typeof body.plan_code === "string" ? body.plan_code : "";
    if (!hotelId || !["starter","growth","scale"].includes(planCode)) {
      return NextResponse.json({ error: "Choose a valid hotel and paid plan." }, { status: 400 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const apiKey = process.env.PADDLE_API_KEY;
    const priceEnv = PRICE_ENV[planCode];
    const priceId = priceEnv ? process.env[priceEnv] : "";
    if (!supabaseUrl || !publishableKey) return NextResponse.json({ error: "GuestLoop database configuration is incomplete." }, { status: 503 });
    if (!apiKey || !priceId) {
      return NextResponse.json({
        error: "Paddle checkout is not configured yet. Add PADDLE_API_KEY and " + priceEnv + " to the Vercel project environment variables.",
        code: "PADDLE_SETUP_REQUIRED"
      }, { status: 503 });
    }

    const db = createClient(supabaseUrl, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: "Bearer " + token } },
    });
    const { data: auth, error: authError } = await db.auth.getUser(token);
    if (authError || !auth.user) return NextResponse.json({ error: "Your sign-in session has expired." }, { status: 401 });

    const { data: membership, error: membershipError } = await db
      .from("guestloop_memberships")
      .select("role")
      .eq("hotel_id", hotelId)
      .eq("user_id", auth.user.id)
      .maybeSingle();
    if (membershipError) return NextResponse.json({ error: "Could not verify hotel billing access." }, { status: 503 });
    if (!membership || !["owner","admin"].includes(membership.role)) {
      return NextResponse.json({ error: "Only this hotel's owner or admin can change its plan." }, { status: 403 });
    }

    const environment = process.env.PADDLE_ENV === "production" ? "https://api.paddle.com" : "https://sandbox-api.paddle.com";
    const checkoutUrl = process.env.PADDLE_DEFAULT_CHECKOUT_URL;
    const payload: Record<string, unknown> = {
      items: [{ price_id: priceId, quantity: 1 }],
      custom_data: {
        guestloop_hotel_id: hotelId,
        guestloop_plan_code: planCode,
        guestloop_account_user_id: auth.user.id,
      },
    };
    if (checkoutUrl) payload.checkout = { url: checkoutUrl };

    const paddleResponse = await fetch(environment + "/transactions", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json",
        "Paddle-Version": "1",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    const paddleData = await paddleResponse.json().catch(() => ({}));
    if (!paddleResponse.ok) {
      console.error("[GuestLoop Paddle checkout failed]", {
        status: paddleResponse.status,
        requestId: paddleData?.meta?.request_id,
      });
      const providerMessage = typeof paddleData?.error?.detail === "string" ? paddleData.error.detail : "";
      return NextResponse.json({
        error: providerMessage || "Paddle could not create the checkout. Check the price ID, API permissions and default payment link.",
      }, { status: 502 });
    }

    const url = paddleData?.data?.checkout?.url;
    if (typeof url !== "string" || !url.startsWith("https://")) {
      return NextResponse.json({ error: "Paddle created a transaction but did not return a checkout URL. Check your approved default payment link in Paddle." }, { status: 502 });
    }

    return NextResponse.json({
      checkout_url: url,
      transaction_id: paddleData.data.id,
      status: paddleData.data.status,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[GuestLoop checkout route failed]", { name: error instanceof Error ? error.name : "UnknownError" });
    return NextResponse.json({ error: "Checkout could not be started. Please try again." }, { status: 502 });
  }
}
