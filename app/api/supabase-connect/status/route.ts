import { NextRequest, NextResponse } from "next/server";
import { getHotelOwnerContext } from "@/lib/guestloop-supabase-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const hotelId = request.nextUrl.searchParams.get("hotel_id") || "";
    const owner = await getHotelOwnerContext(request, hotelId);
    const { data, error } = await owner.db.rpc("guestloop_supabase_connection_status", { p_hotel_id: hotelId });
    if (error) throw error;
    return NextResponse.json(data || { connected: false }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not read Supabase connection status." }, { status: 403 });
  }
}
