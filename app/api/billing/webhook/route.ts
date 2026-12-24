import { NextRequest, NextResponse } from "next/server";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function secureEqualHex(expected: Buffer, value: string) {
  if (!/^[0-9a-f]{128}$/i.test(value)) return false;
  try {
    const supplied = Buffer.from(value, "hex");
    return supplied.length === expected.length && timingSafeEqual(supplied, expected);
  } catch {
    return false;
  }
}

function verifyPaystackSignature(rawBody: string, headers: Headers) {
  const signingSecret = process.env.PAYSTACK_WEBHOOK_SECRET?.trim();
  const apiSecret = process.env.PAYSTACK_SECRET_KEY?.trim();
  const modern = headers.get("paystack-signature") || "";
  if (modern && signingSecret) {
    const fields = modern.split(",").map(part => part.trim());
    const timestamp = fields.find(field => field.startsWith("t="))?.slice(2) || "";
    const seconds = Number(timestamp);
    if (!timestamp || !Number.isFinite(seconds) || Math.abs(Date.now() / 1000 - seconds) > 300) return false;
    const signatures = fields.filter(field => field.startsWith("v1=")).map(field => field.slice(3).split(":").at(-1) || "");
    if (!signatures.length) return false;
    const expected = createHmac("sha512", signingSecret).update(timestamp + "." + rawBody).digest();
    return signatures.some(signature => secureEqualHex(expected, signature));
  }

  // Legacy X-Paystack-Signature remains supported while the signing secret is being enabled.
  const legacy = headers.get("x-paystack-signature") || "";
  if (legacy && apiSecret) {
    const expected = createHmac("sha512", apiSecret).update(rawBody).digest();
    return secureEqualHex(expected, legacy);
  }
  return false;
}

export async function POST(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const internalSecret = process.env.GUESTLOOP_INTERNAL_SECRET?.trim();
  if (!supabaseUrl || !supabaseKey || !internalSecret) {
    return NextResponse.json({ error: "Paystack webhook is not configured." }, { status: 503 });
  }

  const rawBody = await request.text();
  if (!verifyPaystackSignature(rawBody, request.headers)) {
    return NextResponse.json({ error: "Invalid Paystack webhook signature." }, { status: 401 });
  }

  try {
    const event = JSON.parse(rawBody);
    const eventType = typeof event?.event === "string" ? event.event : "";
    const data = event?.data || {};
    if (!eventType || !data || typeof data !== "object") {
      return NextResponse.json({ error: "Invalid Paystack event." }, { status: 400 });
    }

    const subscription = data.subscription || {};
    const customer = data.customer || {};
    const eventId = typeof data.id === "number" || typeof data.id === "string"
      ? String(data.id) + ":" + eventType
      : createHash("sha256").update(rawBody).digest("hex");

    const db = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: result, error } = await db.rpc("guestloop_process_paystack_event", {
      p_event_id: eventId,
      p_event_type: eventType,
      p_reference: typeof data.transaction?.reference === "string"
        ? data.transaction.reference
        : typeof data.reference === "string" ? data.reference : "",
      p_customer_code: typeof customer.customer_code === "string" ? customer.customer_code : "",
      p_subscription_code: typeof subscription.subscription_code === "string"
        ? subscription.subscription_code
        : typeof data.subscription_code === "string" ? data.subscription_code : "",
      p_paystack_status: typeof subscription.status === "string"
        ? subscription.status
        : typeof data.status === "string" ? data.status : "",
      p_next_payment_date: typeof subscription.next_payment_date === "string"
        ? subscription.next_payment_date
        : typeof data.next_payment_date === "string" ? data.next_payment_date : null,
      p_amount: Number.isFinite(Number(data.amount ?? data.transaction?.amount)) ? Number(data.amount ?? data.transaction.amount) : null,
      p_currency: typeof data.currency === "string" ? data.currency : typeof data.transaction?.currency === "string" ? data.transaction.currency : "",
      p_internal_secret: internalSecret,
    });
    if (error) {
      console.error("[GuestLoop Paystack webhook processing failed]", { code: error.code || "unknown" });
      return NextResponse.json({ error: "Could not process this Paystack event." }, { status: 500 });
    }
    return NextResponse.json({ received: true, result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[GuestLoop Paystack webhook parse failed]", { name: error instanceof Error ? error.name : "UnknownError" });
    return NextResponse.json({ error: "Paystack webhook processing failed." }, { status: 500 });
  }
}
