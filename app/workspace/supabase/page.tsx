"use client";

import { useEffect, useState } from "react";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";

type Hotel = { id: string; name: string; slug: string };
type Project = { ref: string; name: string; status: string; region: string };
type Status = { connected: boolean; project_ref?: string | null; project_name?: string | null; last_synced_at?: string | null; sync_error?: string | null };

export default function SupabaseConnectionPage() {
  const [ready] = useState(isSupabaseConfigured());
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [hotelId, setHotelId] = useState("");
  const [token, setToken] = useState("");
  const [status, setStatus] = useState<Status>({ connected: false });
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectRef, setProjectRef] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const hotel = hotels.find(item => item.id === hotelId) || null;

  async function callApi(path: string, init: RequestInit = {}) {
    const response = await fetch(path, {
      ...init,
      headers: {
        ...(init.headers || {}),
        ...(token ? { Authorization: "Bearer " + token } : {}),
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
      cache: "no-store",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.error || "GuestLoop could not complete this Supabase action.");
    return data;
  }

  async function loadStatus(selectedHotelId: string, accessToken: string) {
    const response = await fetch("/api/supabase-connect/status?hotel_id=" + encodeURIComponent(selectedHotelId), {
      headers: { Authorization: "Bearer " + accessToken },
      cache: "no-store",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.error || "Could not check the Supabase connection.");
    setStatus(data as Status);
    if (data.connected && data.project_ref) {
      setProjectRef(data.project_ref);
      setProjects([{ ref: data.project_ref, name: data.project_name || data.project_ref, status: "CONNECTED", region: "" }]);
    } else if (data.connected) {
      const projectData = await fetch("/api/supabase-connect/projects?hotel_id=" + encodeURIComponent(selectedHotelId), {
        headers: { Authorization: "Bearer " + accessToken },
        cache: "no-store",
      }).then(async response => {
        const json = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(json?.error || "Could not list authorized projects.");
        return json;
      });
      setProjects(projectData.projects || []);
    } else {
      setProjects([]);
      setProjectRef("");
    }
  }

  useEffect(() => {
    if (!ready) {
      setLoading(false);
      setError("GuestLoop database configuration is missing.");
      return;
    }
    let active = true;
    void (async () => {
      try {
        const db = getSupabase();
        const { data: auth, error: authError } = await db.auth.getSession();
        if (authError) throw authError;
        const session = auth.session;
        if (!session?.access_token) throw new Error("Sign in to GuestLoop first.");
        const { data: memberships, error: membershipError } = await db
          .from("guestloop_memberships")
          .select("hotel_id,guestloop_hotels(id,name,slug)")
          .eq("user_id", session.user.id);
        if (membershipError) throw membershipError;
        const owned = (memberships || [])
          .map((row: any) => row.guestloop_hotels)
          .filter(Boolean)
          .map((item: any) => ({ id: String(item.id), name: String(item.name), slug: String(item.slug) })) as Hotel[];
        if (!active) return;
        setToken(session.access_token);
        setHotels(owned);
        const params = new URLSearchParams(window.location.search);
        const queryHotel = params.get("hotel_id") || "";
        const selected = owned.some(item => item.id === queryHotel) ? queryHotel : owned[0]?.id || "";
        setHotelId(selected);
        const oauthError = params.get("error");
        if (oauthError) setError(oauthError);
        if (params.get("connected") === "1") setMessage("Supabase authorization completed. Choose the project to connect below.");
        if (selected) await loadStatus(selected, session.access_token);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Could not open the integration settings.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [ready]);

  async function changeHotel(next: string) {
    setHotelId(next);
    setError("");
    setMessage("");
    setStatus({ connected: false });
    setProjects([]);
    setProjectRef("");
    if (!next) return;
    setBusy(true);
    try { await loadStatus(next, token); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load the connection."); }
    finally { setBusy(false); }
  }

  async function authorize() {
    if (!hotel || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const data = await callApi("/api/supabase-connect/start", {
        method: "POST",
        body: JSON.stringify({ hotel_id: hotel.id }),
      });
      window.location.assign(data.authorization_url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start Supabase authorization.");
      setBusy(false);
    }
  }

  async function connectProject() {
    if (!hotel || !projectRef || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const project = projects.find(item => item.ref === projectRef);
      const data = await callApi("/api/supabase-connect/connect", {
        method: "POST",
        body: JSON.stringify({ hotel_id: hotel.id, project_ref: projectRef }),
      });
      setStatus({ connected: true, project_ref: data.project_ref, project_name: data.project_name });
      setMessage("Project connected. GuestLoop created a private mirror table in the selected Supabase project.");
      setProjects(project ? [project] : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not initialize the customer's project.");
    } finally { setBusy(false); }
  }

  async function syncNow() {
    if (!hotel || !busy) {
      if (!hotel) return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const data = await callApi("/api/supabase-connect/sync", {
        method: "POST",
        body: JSON.stringify({ hotel_id: hotel.id }),
      });
      setStatus(previous => ({ ...previous, connected: true, last_synced_at: data.last_synced_at, sync_error: null }));
      setMessage("Synced " + data.record_count + " hotel records to " + (status.project_name || status.project_ref) + ".");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The Supabase data sync failed.");
    } finally { setBusy(false); }
  }

  async function disconnect() {
    if (!hotel || busy) return;
    if (!window.confirm("Remove GuestLoop's saved Supabase authorization for this hotel? The mirrored data already in the customer's project will remain there.")) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await callApi("/api/supabase-connect", { method: "DELETE", body: JSON.stringify({ hotel_id: hotel.id }) });
      setStatus({ connected: false });
      setProjects([]);
      setProjectRef("");
      setMessage("GuestLoop disconnected. Remote mirrored records were not deleted; the customer can remove GuestLoop's OAuth grant in Supabase as well.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not disconnect Supabase.");
    } finally { setBusy(false); }
  }

  return (
    <main style={{ minHeight: "100vh", padding: "clamp(18px,4vw,52px)", background: "linear-gradient(135deg,#f7f6ee,#eef3e7 58%,#f7f5ed)", fontFamily: "Arial,sans-serif", color: "#27372d" }}>
      <div style={{ width: "min(820px,100%)", margin: "0 auto 22px", display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <a href="/workspace" style={{ color: "#536b4d", textDecoration: "none", fontWeight: 700 }}>← Back to GuestLoop workspace</a>
        <span style={{ color: "#788572", fontSize: 11, letterSpacing: ".12em", fontWeight: 800 }}>DATA & INTEGRATIONS</span>
      </div>
      <section style={{ width: "min(820px,100%)", margin: "0 auto", padding: "clamp(20px,4vw,38px)", borderRadius: 22, background: "rgba(255,255,255,.96)", border: "1px solid #e7e9df", boxShadow: "0 18px 60px rgba(42,58,43,.08)" }}>
        <p style={{ margin: 0, color: "#7c8c70", fontSize: 11, fontWeight: 800, letterSpacing: ".15em" }}>OPTIONAL CUSTOMER-OWNED DATABASE</p>
        <h1 style={{ margin: "10px 0", fontSize: "clamp(27px,4vw,38px)", letterSpacing: "-.04em" }}>Connect your Supabase project</h1>
        <p style={{ color: "#6c786a", lineHeight: 1.7 }}>Authorize GuestLoop to mirror this hotel's operational data into a Supabase project owned by the hotel. The existing GuestLoop account and billing continue to work as normal.</p>

        <label style={{ display: "grid", gap: 8, marginTop: 24, color: "#425442", fontSize: 13, fontWeight: 700 }}>
          Select hotel
          <select value={hotelId} onChange={event => void changeHotel(event.target.value)} disabled={loading || busy || !hotels.length} style={{ width: "100%", padding: 13, border: "1px solid #dce3d6", borderRadius: 10, background: "#fff" }}>
            {!hotels.length && <option value="">No hotel workspaces found</option>}
            {hotels.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>

        {loading && <p style={{ color: "#71816b" }}>Loading your hotel workspaces…</p>}
        {!loading && !hotels.length && <p style={{ color: "#71816b" }}>Create a hotel workspace first, then come back to connect its database.</p>}

        {hotel && <>
          <div style={{ marginTop: 24, padding: 18, background: "#f5f7f0", border: "1px solid #e4eadf", borderRadius: 13 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <b>{hotel.name}</b>
              <span style={{ borderRadius: 99, padding: "7px 11px", background: status.connected ? "#e8f2df" : "#f4eee2", color: status.connected ? "#4f7548" : "#927348", fontSize: 11, fontWeight: 800 }}>{status.connected ? (status.project_ref ? "PROJECT CONNECTED" : "SUPABASE AUTHORIZED") : "NOT CONNECTED"}</span>
            </div>

            {!status.connected ? (
              <>
                <h2 style={{ fontSize: 17, margin: "18px 0 8px" }}>1. Authorize GuestLoop</h2>
                <p style={{ color: "#687768", fontSize: 13, lineHeight: 1.65 }}>The hotel owner signs in to Supabase and chooses the specific project GuestLoop may use. GuestLoop rejects authorizations that grant access to every project in an organization.</p>
                <button type="button" onClick={authorize} disabled={busy} style={{ marginTop: 10, padding: 13, border: 0, borderRadius: 10, background: "#49664d", color: "#fff", fontWeight: 800, cursor: busy ? "wait" : "pointer" }}>{busy ? "Opening Supabase…" : "Sign in with Supabase ↗"}</button>
              </>
            ) : !status.project_ref ? (
              <>
                <h2 style={{ fontSize: 17, margin: "18px 0 8px" }}>2. Choose the hotel's project</h2>
                <label style={{ display: "grid", gap: 8, marginTop: 12, fontSize: 13, fontWeight: 700 }}>
                  Authorized projects
                  <select value={projectRef} onChange={event => setProjectRef(event.target.value)} style={{ padding: 13, border: "1px solid #dce3d6", borderRadius: 10, background: "#fff" }}>
                    <option value="">Choose a project</option>
                    {projects.map(project => <option value={project.ref} key={project.ref}>{project.name} · {project.ref} · {project.status}</option>)}
                  </select>
                </label>
                <button type="button" onClick={connectProject} disabled={busy || !projectRef} style={{ marginTop: 12, padding: 13, border: 0, borderRadius: 10, background: "#49664d", color: "#fff", fontWeight: 800 }}>{busy ? "Initializing project…" : "Connect selected project"}</button>
              </>
            ) : (
              <>
                <h2 style={{ fontSize: 17, margin: "18px 0 6px" }}>{status.project_name || "Customer Supabase project"}</h2>
                <p style={{ color: "#687768", fontSize: 12 }}>Project ref: {status.project_ref}</p>
                <p style={{ color: "#687768", fontSize: 13, lineHeight: 1.65 }}>GuestLoop mirrors the hotel's profile, published FAQs, services and guest requests into <b>public.guestloop_hotel_data</b>. It does not copy Gemini API keys, billing credentials or private hotel Wi-Fi passwords.</p>
                {status.last_synced_at && <p style={{ color: "#65735f", fontSize: 12 }}>Last successful sync: {new Date(status.last_synced_at).toLocaleString()}</p>}
                {status.sync_error && <p style={{ color: "#9a4d40", fontSize: 12 }}>Last sync issue: {status.sync_error}</p>}
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 15 }}>
                  <button type="button" onClick={syncNow} disabled={busy} style={{ padding: 12, border: 0, borderRadius: 10, background: "#49664d", color: "#fff", fontWeight: 800 }}>{busy ? "Syncing…" : "Sync hotel data now"}</button>
                  <button type="button" onClick={disconnect} disabled={busy} style={{ padding: 12, border: "1px solid #d1ddc9", borderRadius: 10, background: "#fff", color: "#815346" }}>Disconnect</button>
                </div>
              </>
            )}
          </div>
        </>}

        {error && <p role="alert" style={{ marginTop: 18, padding: 13, borderRadius: 10, background: "#fff0ec", color: "#934c3f", lineHeight: 1.5 }}>{error}</p>}
        {message && <p role="status" style={{ marginTop: 18, padding: 13, borderRadius: 10, background: "#edf5e7", color: "#476441", lineHeight: 1.5 }}>{message}</p>}

        <div style={{ marginTop: 24, borderTop: "1px solid #e7ebe2", paddingTop: 18, color: "#788572", fontSize: 12, lineHeight: 1.75 }}>
          <b>Important architecture note:</b> this first version creates a private, customer-owned data mirror. GuestLoop still keeps the login, subscription and operational source-of-truth in its own database. The customer owns the mirror project and can inspect/delete its table at any time. To move all live application reads and writes fully into that project would require a separate per-tenant database adapter and migration.
        </div>
      </section>
    </main>
  );
}
