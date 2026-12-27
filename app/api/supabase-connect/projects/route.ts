import { NextRequest, NextResponse } from "next/server";
import { getFreshConnection, getHotelOwnerContext, managementApi } from "@/lib/guestloop-supabase-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const hotelId = request.nextUrl.searchParams.get("hotel_id") || "";
    const owner = await getHotelOwnerContext(request, hotelId);
    const connection = await getFreshConnection(owner.db, hotelId, owner.internalSecret);
    const allowed = new Set<string>(connection.metadata.project_refs || []);
    const projects = await managementApi(connection.tokens.access_token, "/v1/projects");
    const result = (Array.isArray(projects) ? projects : [])
      .filter((project: any) => allowed.has(String(project.ref || project.id || "")))
      .map((project: any) => ({
        ref: String(project.ref || project.id || ""),
        name: String(project.name || project.ref || "Supabase project"),
        status: String(project.status || "UNKNOWN"),
        region: String(project.region || ""),
      }))
      .filter((project: any) => project.ref);
    return NextResponse.json({ projects: result, selected_project_ref: connection.metadata.project_ref || null }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not list authorized Supabase projects." }, { status: 400 });
  }
}
