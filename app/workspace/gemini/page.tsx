"use client";

import { FormEvent, useEffect, useState } from "react";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";

type Hotel = { id: string; name: string; slug: string };
type KeyStatus = { configured: boolean; updated_at?: string };
type UserSession = { access_token: string; user: { id: string } };

const panel: React.CSSProperties = {
  width: "min(760px, 100%)",
  margin: "0 auto",
  padding: "clamp(20px, 4vw, 38px)",
  borderRadius: 22,
  background: "rgba(255,255,255,.94)",
  border: "1px solid #e7e9df",
  boxShadow: "0 18px 60px rgba(42,58,43,.08)",
  color: "#26352b",
};

export default function GeminiSetupPage() {
  const [configured] = useState(isSupabaseConfigured());
  const [session, setSession] = useState<UserSession | null>(null);
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [hotelId, setHotelId] = useState("");
  const [keyStatus, setKeyStatus] = useState<KeyStatus>({ configured: false });
  const [apiKey, setApiKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [checkingKey, setCheckingKey] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const selectedHotel = hotels.find((hotel) => hotel.id === hotelId) || null;

  useEffect(() => {
    if (!configured) {
      setLoading(false);
      setError("GuestLoop database settings are not configured.");
      return;
    }

    let active = true;
    const db = getSupabase();

    void (async () => {
      try {
        const { data, error: sessionError } = await db.auth.getSession();
        if (sessionError) throw sessionError;
        const current = data.session;
        if (!current?.access_token) {
          throw new Error("Sign in to GuestLoop before connecting a hotel's Gemini account.");
        }

        const { data: memberships, error: membershipError } = await db
          .from("guestloop_memberships")
          .select("hotel_id,guestloop_hotels(id,name,slug)")
          .eq("user_id", current.user.id);

        if (membershipError) throw membershipError;

        const owned = (memberships || [])
          .map((row: any) => row.guestloop_hotels)
          .filter((hotel: any) => hotel && typeof hotel.id === "string")
          .map((hotel: any) => ({
            id: String(hotel.id),
            name: String(hotel.name || "Hotel"),
            slug: String(hotel.slug || ""),
          })) as Hotel[];

        if (!active) return;
        setSession({ access_token: current.access_token, user: { id: current.user.id } });
        setHotels(owned);
        setHotelId((previous) => previous || owned[0]?.id || "");
        if (!owned.length) setMessage("No hotel workspace is linked to this account yet. Create a hotel in GuestLoop first.");
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load your hotel workspace.");
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => { active = false; };
  }, [configured]);

  useEffect(() => {
    if (!hotelId || !session?.access_token) {
      setKeyStatus({ configured: false });
      return;
    }

    let active = true;
    setCheckingKey(true);
    setError("");
    setMessage("");
    setApiKey("");

    void (async () => {
      try {
        const response = await fetch("/api/hotel-ai-key?hotel_id=" + encodeURIComponent(hotelId), {
          headers: { Authorization: "Bearer " + session.access_token },
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data?.error || "Could not check this hotel's Gemini connection.");
        if (active) setKeyStatus({ configured: Boolean(data.configured), updated_at: data.updated_at });
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Could not check this hotel's Gemini connection.");
      } finally {
        if (active) setCheckingKey(false);
      }
    })();

    return () => { active = false; };
  }, [hotelId, session?.access_token]);

  async function connectKey(event: FormEvent) {
    event.preventDefault();
    if (!session?.access_token || !hotelId || !apiKey.trim() || saving) return;
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/hotel-ai-key", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + session.access_token,
        },
        body: JSON.stringify({ hotel_id: hotelId, api_key: apiKey.trim() }),
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || "Google did not accept this API key.");

      setKeyStatus({ configured: true, updated_at: new Date().toISOString() });
      setApiKey("");
      setMessage(
        "Google verified this hotel's key and GuestLoop encrypted it. " +
        (data.model ? "Verified model: " + data.model + ". " : "") +
        "The concierge can now use this hotel's own Google account."
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The Gemini key could not be connected. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function disconnectKey() {
    if (!session?.access_token || !hotelId || saving) return;
    if (!window.confirm("Disconnect Gemini for this hotel? Its AI concierge will stop until another key is connected.")) return;

    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/hotel-ai-key", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + session.access_token,
        },
        body: JSON.stringify({ hotel_id: hotelId }),
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || "Could not disconnect Gemini.");
      setKeyStatus({ configured: false });
      setMessage("Gemini has been disconnected for this hotel.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not disconnect Gemini.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main style={{ minHeight: "100vh", padding: "clamp(18px, 4vw, 54px)", background: "linear-gradient(135deg,#f7f6ee 0%,#eef3e7 55%,#f7f5ed 100%)", fontFamily: "Arial, sans-serif" }}>
      <div style={{ width: "min(760px,100%)", margin: "0 auto 22px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <a href="/workspace" style={{ color: "#536b4d", fontWeight: 700, textDecoration: "none" }}>← Back to GuestLoop workspace</a>
        <span style={{ color: "#788572", fontSize: 12, letterSpacing: ".12em", fontWeight: 700 }}>GUESTLOOP · HOTEL AI SETUP</span>
      </div>

      <section style={panel}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
          <div>
            <p style={{ margin: 0, color: "#7c8c70", fontSize: 11, fontWeight: 800, letterSpacing: ".15em" }}>CONNECT A HOTEL'S OWN GOOGLE ACCOUNT</p>
            <h1 style={{ margin: "10px 0 8px", fontSize: "clamp(27px,4vw,38px)", letterSpacing: "-.04em" }}>Gemini concierge setup</h1>
            <p style={{ margin: 0, color: "#6c786a", lineHeight: 1.65 }}>Create the key in Google AI Studio, paste it here, and GuestLoop will verify and encrypt it.</p>
          </div>
          <span style={{ padding: "8px 12px", borderRadius: 99, background: keyStatus.configured ? "#e8f2df" : "#f4eee2", color: keyStatus.configured ? "#4f7548" : "#927348", fontSize: 11, fontWeight: 800 }}>
            {checkingKey ? "CHECKING…" : keyStatus.configured ? "CONNECTED" : "NOT CONNECTED"}
          </span>
        </div>

        <div style={{ marginTop: 28, display: "grid", gap: 14 }}>
          <label style={{ display: "grid", gap: 8, color: "#425442", fontSize: 13, fontWeight: 700 }}>
            Choose the hotel
            <select value={hotelId} onChange={(event) => setHotelId(event.target.value)} disabled={loading || !hotels.length} style={{ width: "100%", padding: 13, borderRadius: 10, border: "1px solid #dce3d6", background: "#fff", color: "#26352b" }}>
              {!hotels.length && <option value="">No hotel workspaces found</option>}
              {hotels.map((hotel) => <option key={hotel.id} value={hotel.id}>{hotel.name}</option>)}
            </select>
          </label>
        </div>

        {loading && <p style={{ color: "#71816b" }}>Loading your hotel workspaces…</p>}
        {!loading && !hotels.length && <p style={{ color: "#71816b" }}>Sign in to the account that owns the hotel, then return to this page.</p>}

        {selectedHotel && <>
          <div style={{ marginTop: 24, padding: 18, borderRadius: 13, background: "#f5f7f0", border: "1px solid #e4eadf" }}>
            <h2 style={{ margin: "0 0 12px", fontSize: 17 }}>Connect {selectedHotel.name}</h2>
            <ol style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 9, color: "#536253", fontSize: 13, lineHeight: 1.65 }}>
              <li>Open Google AI Studio in a new tab and sign in with the hotel's Google account.</li>
              <li>Choose <b>Create API key</b>. Select the hotel's Google project, create the key, and copy it.</li>
              <li>Return to this page, paste the key, and press <b>Verify and connect</b>.</li>
            </ol>
            <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", marginTop: 18, padding: "12px 16px", borderRadius: 10, background: "#49664d", color: "#fff", fontWeight: 700, fontSize: 13, textDecoration: "none" }}>
              Open Google AI Studio ↗
            </a>
          </div>

          {keyStatus.configured ? (
            <div style={{ marginTop: 22, padding: 18, borderRadius: 13, background: "#edf5e7", color: "#476441" }}>
              <b>Google Gemini key connected and encrypted.</b>
              <p style={{ margin: "7px 0 14px", fontSize: 13 }}>The key is stored for {selectedHotel.name} only. It is never displayed again.</p>
              {keyStatus.updated_at && <small>Last connected: {new Date(keyStatus.updated_at).toLocaleString()}</small>}
              <div style={{ marginTop: 14 }}>
                <button type="button" onClick={disconnectKey} disabled={saving} style={{ padding: "10px 13px", borderRadius: 9, border: "1px solid #d1ddc9", background: "#fff", color: "#815346", cursor: "pointer" }}>Disconnect this hotel</button>
              </div>
            </div>
          ) : (
            <form onSubmit={connectKey} style={{ marginTop: 22, display: "grid", gap: 10 }}>
              <label htmlFor="gemini-api-key" style={{ color: "#425442", fontSize: 13, fontWeight: 700 }}>Paste the Gemini API key</label>
              <input id="gemini-api-key" type="password" autoComplete="off" spellCheck={false} value={apiKey} onChange={(event) => setApiKey(event.target.value)} minLength={20} maxLength={256} placeholder="Paste the key copied from Google AI Studio" required style={{ width: "100%", boxSizing: "border-box", padding: 14, border: "1px solid #dce3d6", borderRadius: 10, background: "#fff", color: "#26352b" }} />
              <button type="submit" disabled={saving || checkingKey || !apiKey.trim()} style={{ padding: 14, border: 0, borderRadius: 10, background: saving ? "#9ca996" : "#49664d", color: "#fff", fontWeight: 800, cursor: saving ? "wait" : "pointer" }}>
                {saving ? "Verifying with Google and saving securely…" : "Verify and connect this hotel's Gemini"}
              </button>
              <small style={{ color: "#788572", lineHeight: 1.65 }}>Only the hotel owner or admin can connect a key. GuestLoop sends it to the server over HTTPS, validates it with Google, and encrypts it before storing it.</small>
            </form>
          )}
        </>}

        {error && <p role="alert" style={{ marginTop: 18, padding: 13, borderRadius: 10, background: "#fff0ec", color: "#934c3f", lineHeight: 1.5 }}>{error}</p>}
        {message && <p role="status" style={{ marginTop: 18, padding: 13, borderRadius: 10, background: "#edf5e7", color: "#476441", lineHeight: 1.5 }}>{message}</p>}

        <div style={{ marginTop: 26, paddingTop: 18, borderTop: "1px solid #e7ebe2", color: "#7a8574", fontSize: 12, lineHeight: 1.7 }}>
          <b>Usage and billing:</b> GuestLoop does not use the GuestLoop owner's Gemini key for this hotel. Requests use the hotel's own Google project and quota. Google may require project verification or billing for some projects; any Google charges remain with that hotel's Google account.
        </div>
      </section>
    </main>
  );
}
