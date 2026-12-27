import { NextRequest, NextResponse } from "next/server";
import { getFreshConnection, getHotelOwnerContext, managementApi } from "@/lib/guestloop-supabase-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

function sqlString(value: string) {
  return "'" + value.replace(/'/g, "''") + "'";
}

export async function POST(request: NextRequest) {
  let owner: Awaited<ReturnType<typeof getHotelOwnerContext>> | null = null;
  let hotelId = "";
  try {
    const body = await request.json().catch(() => ({}));
    hotelId = typeof body.hotel_id === "string" ? body.hotel_id : "";
    owner = await getHotelOwnerContext(request, hotelId);
    const connection = await getFreshConnection(owner.db, hotelId, owner.internalSecret);
    const projectRef = String(connection.metadata.project_ref || "");
    if (!projectRef || !(connection.metadata.project_refs || []).includes(projectRef)) {
      throw new Error("Choose an authorized Supabase project before syncing.");
    }

    const [{ data: hotel, error: hotelError }, { data: faqs, error: faqError }, { data: services, error: serviceError }, { data: requests, error: requestError }] = await Promise.all([
      owner.db.from("guestloop_hotels").select("id,name,slug,address,city,country,phone,contact_email,website,description,checkin_time,checkout_time,wifi_name,wifi_password_public,is_published,updated_at").eq("id", hotelId).single(),
      owner.db.from("guestloop_faqs").select("id,question,answer,is_public,sort_order,updated_at").eq("hotel_id", hotelId).order("sort_order").limit(200),
      owner.db.from("guestloop_services").select("id,name,category,description,availability,contact_phone,contact_email,is_public,sort_order,updated_at").eq("hotel_id", hotelId).order("sort_order").limit(200),
      owner.db.from("guestloop_requests").select("id,guest_name,guest_email,guest_phone,room_number,request_type,details,status,source,created_at,updated_at").eq("hotel_id", hotelId).order("created_at", { ascending: false }).limit(250),
    ]);
    if (hotelError || !hotel) throw new Error("Could not read the selected hotel's profile.");
    if (faqError || serviceError || requestError) throw new Error("Could not read all of this hotel's operational data for sync.");

    const slug = String(hotel.slug);
    const records = [
      { guestloop_hotel_id: hotelId, hotel_slug: slug, record_type: "hotel", record_id: hotelId, payload: hotel },
      ...(faqs || []).map((row: any) => ({ guestloop_hotel_id: hotelId, hotel_slug: slug, record_type: "faq", record_id: row.id, payload: row })),
      ...(services || []).map((row: any) => ({ guestloop_hotel_id: hotelId, hotel_slug: slug, record_type: "service", record_id: row.id, payload: row })),
      ...(requests || []).map((row: any) => ({ guestloop_hotel_id: hotelId, hotel_slug: slug, record_type: "guest_request", record_id: row.id, payload: row })),
    ];
    const syncedAt = new Date().toISOString();
    if (records.length) {
      const recordJson = JSON.stringify(records).replace(/'/g, "''");
      const insertSql = `
insert into public.guestloop_hotel_data (guestloop_hotel_id,hotel_slug,record_type,record_id,payload,synced_at)
select incoming.guestloop_hotel_id,incoming.hotel_slug,incoming.record_type,incoming.record_id,incoming.payload,'${syncedAt}'::timestamptz
from jsonb_to_recordset('${recordJson}'::jsonb) as incoming(
  guestloop_hotel_id text, hotel_slug text, record_type text, record_id text, payload jsonb
)
on conflict (guestloop_hotel_id,record_type,record_id)
do update set hotel_slug=excluded.hotel_slug,payload=excluded.payload,synced_at=excluded.synced_at
`;
      await managementApi(connection.tokens.access_token, "/v1/projects/" + encodeURIComponent(projectRef) + "/database/query", {
        method: "POST", body: JSON.stringify({ query: insertSql }),
      });
    }

    // Remove deleted records only after the new snapshot has been written successfully.
    const cleanupSql = "delete from public.guestloop_hotel_data where guestloop_hotel_id = " + sqlString(hotelId) + " and synced_at < " + sqlString(syncedAt) + "::timestamptz";
    await managementApi(connection.tokens.access_token, "/v1/projects/" + encodeURIComponent(projectRef) + "/database/query", {
      method: "POST", body: JSON.stringify({ query: cleanupSql }),
    });
    const { error: statusError } = await owner.db.rpc("guestloop_update_supabase_sync_status", {
      p_hotel_id: hotelId,
      p_last_synced_at: syncedAt,
      p_sync_error: "",
      p_internal_secret: owner.internalSecret,
    });
    if (statusError) throw new Error("Data synced, but GuestLoop could not update the sync timestamp.");
    return NextResponse.json({ synced: true, record_count: records.length, last_synced_at: syncedAt, project_ref: projectRef }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Supabase sync failed.";
    if (owner && hotelId) {
      try {
        await owner.db.rpc("guestloop_update_supabase_sync_status", {
          p_hotel_id: hotelId, p_last_synced_at: null, p_sync_error: message, p_internal_secret: owner.internalSecret,
        });
      } catch { /* Preserve the original sync failure for the caller. */ }
    }
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
