import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const authorization = request.headers.get("authorization") || "";
    const token = authorization.match(/^Bearer\\s+(.+)$/i)?.[1]?.trim() || "";
    if (!token) return NextResponse.json({ error: "Sign in to manage billing." }, { status: 401 });
    const body = await request.json().catch(() => ({}));
    const hotelId = typeof body.hotel_id === "string" ? body.hotel_id : "";
    if (!hotelId) return NextResponse.json({ error: "Hotel is required." }, { status: 400 });

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const paystackKey = process.env.PAYSTACK_SECRET_KEY?.trim();
    if (!url || !key || !paystackKey) return NextResponse.json({ error: "Paystack billing is not configured yet." }, { status: 503 });

    const db = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: "Bearer " + token } },
    });
    const { data: auth, error: authError } = await db.auth.getUser(token);
    if (authError || !auth.user) return NextResponse.json({ error: "Your sign-in session has expired." }, { status: 401 });

    const { data: membership, error: membershipError } = await db.from("guestloop_memberships")
      .select("role").eq("hotel_id", hotelId).eq("user_id", auth.user.id).maybeSingle();
    if (membershipError) return NextResponse.json({ error: "Could not verify hotel billing access." }, { status: 503 });
    if (!membership || !["owner", "admin"].includes(membership.role)) {
      return NextResponse.json({ error: "Only this hotel's owner or admin can manage billing." }, { status: 403 });
    }

    const { data: subscription, error: subscriptionError } = await db.from("guestloop_subscriptions")
      .select("provider,provider_subscription_id")
      .eq("hotel_id", hotelId).maybeSingle();
    if (subscriptionError) return NextResponse.json({ error: "Could not load the subscription." }, { status: 503 });
    if (subscription?.provider !== "paystack" || !subscription.provider_subscription_id) {
      return NextResponse.json({ error: "This hotel does not have an active Paystack subscription yet." }, { status: 409 });
    }

    const response = await fetch(
      "https://api.paystack.co/subscription/" + encodeURIComponent(subscription.provider_subscription_id) + "/manage/link",
      {
        method: "GET",
        headers: { Authorization: "Bearer " + paystackKey },
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      }
    );
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data?.status !== true || typeof data?.data?.link !== "string") {
      console.error("[GuestLoop Paystack management link failed]", { status: response.status, message: data?.message });
      return NextResponse.json({ error: data?.message || "Paystack could not create a subscription management link." }, { status: 502 });
    }
    return NextResponse.json({ url: data.data.link }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[GuestLoop Paystack portal failed]", { name: error instanceof Error ? error.name : "UnknownError" });
    return NextResponse.json({ error: "Could not open billing. Please try again." }, { status: 502 });
  }
}
