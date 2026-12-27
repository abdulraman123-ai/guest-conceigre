import { createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { decryptGuestLoopSecret, encryptGuestLoopSecret } from "@/lib/guestloop-secret-crypto";
import { getGuestLoopInternalSecret } from "@/lib/hotel-ai-crypto";

export function oauthConfig() {
  const clientId = process.env.SUPABASE_OAUTH_CLIENT_ID?.trim() || "";
  const clientSecret = process.env.SUPABASE_OAUTH_CLIENT_SECRET?.trim() || "";
  const redirectUri = process.env.SUPABASE_OAUTH_REDIRECT_URI?.trim() || "";
  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error("Supabase Connect is not configured yet. GuestLoop's OAuth app needs SUPABASE_OAUTH_CLIENT_ID, SUPABASE_OAUTH_CLIENT_SECRET and SUPABASE_OAUTH_REDIRECT_URI in Vercel.");
  }
  return { clientId, clientSecret, redirectUri };
}

export function oauthBasicHeader(clientId: string, clientSecret: string) {
  return "Basic " + Buffer.from(clientId + ":" + clientSecret).toString("base64");
}

export function makePkce() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge, state: randomBytes(32).toString("base64url") };
}

export function getOwnerToken(request: Request) {
  const authorization = request.headers.get("authorization") || "";
  return authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || "";
}

export async function getHotelOwnerContext(request: Request, hotelId: string) {
  if (!hotelId) throw new Error("Select a hotel workspace first.");
  const token = getOwnerToken(request);
  if (!token) throw new Error("Sign in to GuestLoop before connecting Supabase.");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("GuestLoop's database configuration is incomplete.");
  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: "Bearer " + token } },
  });
  const { data: auth, error: authError } = await db.auth.getUser(token);
  if (authError || !auth.user) throw new Error("Your GuestLoop sign-in session has expired. Sign in again.");
  const { data: membership, error: membershipError } = await db
    .from("guestloop_memberships")
    .select("role")
    .eq("hotel_id", hotelId)
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (membershipError) throw new Error("Could not verify your hotel permissions.");
  if (!membership || !["owner", "admin"].includes(membership.role)) {
    throw new Error("Only this hotel's owner or admin can connect its own Supabase project.");
  }
  return { db, token, userId: auth.user.id, hotelId, internalSecret: getGuestLoopInternalSecret() };
}

export async function getConnection(db: any, hotelId: string, internalSecret: string) {
  const { data, error } = await db.rpc("guestloop_get_supabase_connection", {
    p_hotel_id: hotelId,
    p_internal_secret: internalSecret,
  });
  if (error) throw new Error("Could not read this hotel's Supabase connection.");
  if (!data?.connected || !data.encrypted_payload || !data.iv || !data.auth_tag) return null;
  let tokens: any;
  try {
    tokens = JSON.parse(decryptGuestLoopSecret({
      encrypted_payload: data.encrypted_payload,
      iv: data.iv,
      auth_tag: data.auth_tag,
    }));
  } catch {
    throw new Error("The hotel's saved Supabase authorization could not be opened. Reconnect Supabase.");
  }
  if (typeof tokens?.access_token !== "string" || typeof tokens?.refresh_token !== "string") {
    throw new Error("The hotel's Supabase authorization is incomplete. Reconnect Supabase.");
  }
  return { metadata: data, tokens };
}

export async function saveConnection(
  db: any,
  hotelId: string,
  internalSecret: string,
  tokens: any,
  metadata: { projectRef?: string | null; projectName?: string | null; projectRefs: string[] }
) {
  if (!Array.isArray(metadata.projectRefs) || metadata.projectRefs.length === 0) {
    throw new Error("GuestLoop requires a project-scoped Supabase authorization. Re-authorize and select the intended project.");
  }
  const encrypted = encryptGuestLoopSecret(JSON.stringify(tokens));
  const { error } = await db.rpc("guestloop_store_supabase_connection", {
    p_hotel_id: hotelId,
    p_project_ref: metadata.projectRef || null,
    p_project_name: metadata.projectName || null,
    p_encrypted_payload: encrypted.encrypted_payload,
    p_iv: encrypted.iv,
    p_auth_tag: encrypted.auth_tag,
    p_token_expires_at: tokens.expires_at ? new Date(tokens.expires_at).toISOString() : null,
    p_project_refs: metadata.projectRefs,
    p_internal_secret: internalSecret,
  });
  if (error) throw new Error("GuestLoop could not securely store the Supabase authorization.");
}

export async function getFreshConnection(db: any, hotelId: string, internalSecret: string) {
  const connection = await getConnection(db, hotelId, internalSecret);
  if (!connection) throw new Error("Connect a Supabase project for this hotel first.");
  const { metadata } = connection;
  let { tokens } = connection;
  const expiry = Number(tokens.expires_at || 0);
  if (expiry && expiry > Date.now() + 5 * 60 * 1000) return { metadata, tokens };

  const { clientId, clientSecret } = oauthConfig();
  const response = await fetch("https://api.supabase.com/v1/oauth/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: oauthBasicHeader(clientId, clientSecret),
      Accept: "application/json",
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: tokens.refresh_token,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const renewed = await response.json().catch(() => ({}));
  if (!response.ok || typeof renewed.access_token !== "string" || typeof renewed.refresh_token !== "string") {
    if (response.status === 400 || response.status === 401) {
      throw new Error("Supabase authorization expired or was revoked. Reconnect this hotel's Supabase project.");
    }
    throw new Error("Supabase could not refresh this hotel's authorization. Try again shortly.");
  }
  tokens = {
    ...tokens,
    ...renewed,
    expires_at: Date.now() + Number(renewed.expires_in || 3600) * 1000,
  };
  await saveConnection(db, hotelId, internalSecret, tokens, {
    projectRef: metadata.project_ref,
    projectName: metadata.project_name,
    projectRefs: Array.isArray(metadata.project_refs) ? metadata.project_refs : [],
  });
  return { metadata, tokens };
}

export async function managementApi(accessToken: string, path: string, init?: RequestInit) {
  const response = await fetch("https://api.supabase.com" + path, {
    ...init,
    headers: {
      Authorization: "Bearer " + accessToken,
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers || {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  const text = await response.text();
  let data: any = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { message: text.slice(0, 500) }; }
  if (!response.ok) {
    const message = typeof data?.message === "string" ? data.message : typeof data?.error === "string" ? data.error : "";
    throw new Error(message || "Supabase Management API returned HTTP " + response.status + ".");
  }
  return data;
}
