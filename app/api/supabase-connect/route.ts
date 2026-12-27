import { NextRequest, NextResponse } from "next/server";
import { getHotelOwnerContext } from "@/lib/guestloop-supabase-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const hotelId = typeof body.hotel_id === "string" ? body.hotel_id : "";
    const owner = await getHotelOwnerContext(request, hotelId);
    const { error } = await owner.db.rpc("guestloop_delete_supabase_connection", {
      p_hotel_id: hotelId,
      p_internal_secret: owner.internalSecret,
    });
    if (error) throw error;
    return NextResponse.json({ disconnected: true, message: "GuestLoop removed its saved authorization for this hotel. Remote mirrored records remain in the hotel's Supabase project." });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not disconnect Supabase." }, { status: 400 });
  }
}
