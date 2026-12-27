import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { encryptHotelGeminiKey, getGuestLoopInternalSecret } from "@/lib/hotel-ai-crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

function getToken(request: NextRequest) {
  const authorization = request.headers.get("authorization") || "";
  return authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || "";
}

async function getOwnerDb(request: NextRequest, hotelId: string) {
  const token = getToken(request);
  if (!token) throw new Error("Sign in before connecting a Gemini account.");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("GuestLoop database configuration is incomplete.");
  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: "Bearer " + token } },
  });
  const { data: auth, error: authError } = await db.auth.getUser(token);
  if (authError || !auth.user) throw new Error("Your sign-in session has expired.");
  const { data: membership, error: membershipError } = await db
    .from("guestloop_memberships")
    .select("role")
    .eq("hotel_id", hotelId)
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (membershipError) throw new Error("Could not verify hotel permissions.");
  if (!membership || !["owner", "admin"].includes(membership.role)) {
    throw new Error("Only this hotel's owner or admin can manage its Gemini connection.");
  }
  return db;
}

async function validateGeminiApiKey(apiKey: string) {
  const models = [...new Set([
    (process.env.GEMINI_MODEL || "gemini-3.5-flash-lite").trim(),
    (process.env.GEMINI_FALLBACK_MODEL || "gemini-3.8-flash").trim(),
  ])];
  let lastStatus = 0;

  for (const model of models) {
    let response: Response;
    try {
      response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: "Reply with OK." }] }],
            generationConfig: { temperature: 0, maxOutputTokens: 8 },
          }),
          signal: AbortSignal.timeout(30_000),
          cache: "no-store",
        }
      );
    } catch (error) {
      const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
      throw new Error(timedOut
        ? "Google took too long to verify this key. Check your connection and try again."
        : "GuestLoop could not reach Google to verify this key. Check your internet connection and try again.");
    }

    if (response.ok) return { model };

    lastStatus = response.status;
    const provider = await response.json().catch(() => ({}));
    const providerMessage = typeof provider?.error?.message === "string" ? provider.error.message : "";

    if (response.status === 401) {
      throw new Error("Google rejected this API key. New Google AI Studio authorization keys can take up to one minute to activate. Wait 60 seconds, then try connecting it again.");
    }

    // A key may be valid while one model is unavailable to that project; try the backup model.
    if ([403, 404, 429, 500, 502, 503, 504].includes(response.status)) continue;

    throw new Error(providerMessage || "Google could not verify this Gemini API key. Check the key and try again.");
  }

  if (lastStatus === 403) {
    throw new Error("Google denied Gemini access for this project. Check API access in Google AI Studio. Some Google projects are not eligible for free-tier access and may require the hotel owner to enable billing on their own Google account.");
  }
  if (lastStatus === 429) {
    throw new Error("Google accepted the key but this project has no available Gemini quota right now. Check usage and rate limits in Google AI Studio, then try again.");
  }
  if (lastStatus === 404) {
    throw new Error("Neither configured Gemini model is available to this Google project. Contact GuestLoop support before reconnecting.");
  }
  throw new Error("Google Gemini is temporarily unavailable. Please try connecting this key again shortly.");
}

export async function GET(request: NextRequest) {
  try {
    const hotelId = request.nextUrl.searchParams.get("hotel_id") || "";
    if (!hotelId) return NextResponse.json({ error: "Hotel is required." }, { status: 400 });
    const db = await getOwnerDb(request, hotelId);
    const { data, error } = await db.rpc("guestloop_hotel_ai_key_status", { p_hotel_id: hotelId });
    if (error) throw error;
    return NextResponse.json(data || { configured: false }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Could not check the hotel's Gemini connection."
    }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const hotelId = typeof body.hotel_id === "string" ? body.hotel_id : "";
    const apiKey = typeof body.api_key === "string" ? body.api_key.trim() : "";
    if (!hotelId) return NextResponse.json({ error: "Hotel is required." }, { status: 400 });
    if (apiKey.length < 20 || apiKey.length > 256 || /\s/.test(apiKey)) {
      return NextResponse.json({ error: "Enter a valid Gemini API key from the hotel's Google AI Studio project." }, { status: 400 });
    }
    const db = await getOwnerDb(request, hotelId);
    // Verify the customer's key before storing it, so the workspace never shows a false connected state.
    const validation = await validateGeminiApiKey(apiKey);
    const encrypted = encryptHotelGeminiKey(apiKey);
    const { error } = await db.rpc("guestloop_store_hotel_ai_key", {
      p_hotel_id: hotelId,
      p_encrypted_key: encrypted.encrypted_key,
      p_iv: encrypted.iv,
      p_auth_tag: encrypted.auth_tag,
      p_internal_secret: getGuestLoopInternalSecret(),
    });
    if (error) throw error;
    return NextResponse.json({ configured: true, validated: true, model: validation.model, message: "Google verified this hotel's Gemini API key. It is encrypted and connected." }, {
      headers: { "Cache-Control": "no-store" }
    });
  } catch (error) {
    console.error("[GuestLoop Gemini key save failed]", { name: error instanceof Error ? error.name : "UnknownError" });
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Could not save the hotel's Gemini connection."
    }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const hotelId = typeof body.hotel_id === "string" ? body.hotel_id : "";
    if (!hotelId) return NextResponse.json({ error: "Hotel is required." }, { status: 400 });
    const db = await getOwnerDb(request, hotelId);
    const { error } = await db.rpc("guestloop_delete_hotel_ai_key", {
      p_hotel_id: hotelId,
      p_internal_secret: getGuestLoopInternalSecret(),
    });
    if (error) throw error;
    return NextResponse.json({ configured: false, message: "The hotel's Gemini key was disconnected." }, {
      headers: { "Cache-Control": "no-store" }
    });
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Could not disconnect Gemini."
    }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
}
