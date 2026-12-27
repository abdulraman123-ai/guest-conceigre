import { NextRequest, NextResponse } from "next/server";
import { getHotelOwnerContext, oauthBasicHeader, oauthConfig, saveConnection } from "@/lib/guestloop-supabase-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function back(request: NextRequest, hotelId: string, error?: string) {
  const url = new URL("/workspace/supabase", request.nextUrl.origin);
  if (hotelId) url.searchParams.set("hotel_id", hotelId);
  if (error) url.searchParams.set("error", error.slice(0, 300));
  else url.searchParams.set("connected", "1");
  const response = NextResponse.redirect(url);
  for (const name of ["guestloop_sb_oauth_state","guestloop_sb_oauth_verifier","guestloop_sb_oauth_hotel","guestloop_sb_oauth_owner_token"]) {
    response.cookies.set(name, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
  }
  return response;
}

export async function GET(request: NextRequest) {
  const hotelId = request.cookies.get("guestloop_sb_oauth_hotel")?.value || "";
  try {
    const config = oauthConfig();
    const suppliedState = request.nextUrl.searchParams.get("state") || "";
    const expectedState = request.cookies.get("guestloop_sb_oauth_state")?.value || "";
    const verifier = request.cookies.get("guestloop_sb_oauth_verifier")?.value || "";
    const ownerToken = request.cookies.get("guestloop_sb_oauth_owner_token")?.value || "";
    const code = request.nextUrl.searchParams.get("code") || "";
    const providerError = request.nextUrl.searchParams.get("error");
    if (providerError) return back(request, hotelId, "Supabase authorization was cancelled.");
    if (!hotelId || !ownerToken || !verifier || !expectedState || suppliedState !== expectedState || !code) {
      return back(request, hotelId, "Supabase authorization could not be matched to this hotel session. Start again.");
    }

    const tokenResponse = await fetch("https://api.supabase.com/v1/oauth/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: oauthBasicHeader(config.clientId, config.clientSecret),
        Accept: "application/json",
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: config.redirectUri,
        code_verifier: verifier,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
    const tokens = await tokenResponse.json().catch(() => ({}));
    if (!tokenResponse.ok) {
      const description = typeof tokens?.error_description === "string" ? tokens.error_description : "";
      throw new Error(description || "Supabase did not complete the authorization exchange.");
    }
    if (typeof tokens.access_token !== "string" || typeof tokens.refresh_token !== "string") {
      throw new Error("Supabase returned an incomplete authorization.");
    }
    if (!Array.isArray(tokens.project_refs) || tokens.project_refs.length === 0) {
      throw new Error("This Supabase OAuth app must enable project selection and the customer must select at least one project. GuestLoop will not accept access to every project in an organization.");
    }

    const ownerRequest = new Request(request.url, { headers: { Authorization: "Bearer " + ownerToken } });
    const owner = await getHotelOwnerContext(ownerRequest, hotelId);
    const savedTokens = {
      ...tokens,
      expires_at: Date.now() + Number(tokens.expires_in || 3600) * 1000,
    };
    await saveConnection(owner.db, hotelId, owner.internalSecret, savedTokens, {
      projectRefs: tokens.project_refs.map((value: unknown) => String(value)),
    });
    return back(request, hotelId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not connect Supabase.";
    return back(request, hotelId, message);
  }
}
