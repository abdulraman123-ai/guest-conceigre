import { NextRequest, NextResponse } from "next/server";
import { getHotelOwnerContext, makePkce, oauthConfig } from "@/lib/guestloop-supabase-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const hotelId = typeof body.hotel_id === "string" ? body.hotel_id : "";
    const owner = await getHotelOwnerContext(request, hotelId);
    const config = oauthConfig();
    const pkce = makePkce();
    const url = new URL("https://api.supabase.com/v1/oauth/authorize");
    url.searchParams.set("response_type", "code");
    url.searchParams.set("client_id", config.clientId);
    url.searchParams.set("redirect_uri", config.redirectUri);
    url.searchParams.set("state", pkce.state);
    url.searchParams.set("code_challenge", pkce.challenge);
    url.searchParams.set("code_challenge_method", "S256");

    const response = NextResponse.json({ authorization_url: url.toString() });
    const cookieOptions = {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax" as const,
      path: "/",
      maxAge: 600,
    };
    response.cookies.set("guestloop_sb_oauth_state", pkce.state, cookieOptions);
    response.cookies.set("guestloop_sb_oauth_verifier", pkce.verifier, cookieOptions);
    response.cookies.set("guestloop_sb_oauth_hotel", hotelId, cookieOptions);
    response.cookies.set("guestloop_sb_oauth_owner_token", owner.token, cookieOptions);
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not start Supabase authorization.";
    return NextResponse.json({ error: message }, {
      status: message.includes("not configured yet") ? 503 : 400,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
