import { NextRequest, NextResponse } from "next/server";
import { getFreshConnection, getHotelOwnerContext, managementApi, saveConnection } from "@/lib/guestloop-supabase-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MIRROR_SETUP_QUERIES = [
  `create table if not exists public.guestloop_hotel_data (
    guestloop_hotel_id text not null,
    hotel_slug text not null,
    record_type text not null check(record_type in ('hotel','faq','service','guest_request')),
    record_id text not null,
    payload jsonb not null,
    synced_at timestamptz not null default now(),
    primary key (guestloop_hotel_id, record_type, record_id)
  )`,
  "create index if not exists guestloop_hotel_data_slug_idx on public.guestloop_hotel_data(hotel_slug)",
  "alter table public.guestloop_hotel_data enable row level security",
  "revoke all on public.guestloop_hotel_data from public, anon, authenticated",
];

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const hotelId = typeof body.hotel_id === "string" ? body.hotel_id : "";
    const projectRef = typeof body.project_ref === "string" ? body.project_ref : "";
    const owner = await getHotelOwnerContext(request, hotelId);
    const connection = await getFreshConnection(owner.db, hotelId, owner.internalSecret);
    if (!/^[a-z0-9]{15,25}$/.test(projectRef)) throw new Error("Select a valid Supabase project.");
    if (!(connection.metadata.project_refs || []).includes(projectRef)) {
      throw new Error("That project was not included in the Supabase authorization. Reconnect and select it.");
    }
    const projects = await managementApi(connection.tokens.access_token, "/v1/projects");
    const project = (Array.isArray(projects) ? projects : []).find((item: any) => String(item.ref || item.id) === projectRef);
    if (!project) throw new Error("The selected project is no longer available to this authorization.");
    if (project.status && project.status !== "ACTIVE_HEALTHY") throw new Error("This Supabase project is not active and healthy yet.");

    for (const query of MIRROR_SETUP_QUERIES) {
      await managementApi(connection.tokens.access_token, "/v1/projects/" + encodeURIComponent(projectRef) + "/database/query", {
        method: "POST",
        body: JSON.stringify({ query }),
      });
    }
    await saveConnection(owner.db, hotelId, owner.internalSecret, connection.tokens, {
      projectRef,
      projectName: String(project.name || projectRef),
      projectRefs: connection.metadata.project_refs,
    });
    return NextResponse.json({ connected: true, project_ref: projectRef, project_name: String(project.name || projectRef) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not initialize this hotel's Supabase data mirror." }, { status: 400 });
  }
}
