import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type HotelProfile = { name?: string; address?: string; phone?: string; wifi?: string; checkin?: string; checkout?: string; breakfast?: string; faq?: string };

export async function POST(request: NextRequest) {
  const apiKey = request.headers.get("x-goog-api-key")?.trim();
  if (!apiKey || apiKey.length < 20 || apiKey.length > 256) {
    return NextResponse.json({ error: "Add a valid Google AI Studio API key in the AI concierge settings." }, { status: 400 });
  }

  let body: { message?: unknown; hotel?: HotelProfile };
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }

  if (typeof body.message !== "string" || !body.message.trim() || body.message.length > 1200) {
    return NextResponse.json({ error: "Enter a question under 1,200 characters." }, { status: 400 });
  }

  const h = body.hotel ?? {};
  const facts = [
    `Property: ${(h.name || "Hotel").slice(0,100)}`,
    `Address: ${(h.address || "Not provided").slice(0,300)}`,
    `Reception phone: ${(h.phone || "Not provided").slice(0,80)}`,
    `Wi-Fi: ${(h.wifi || "Not provided").slice(0,300)}`,
    `Check-in: ${(h.checkin || "Not provided").slice(0,30)}`,
    `Check-out: ${(h.checkout || "Not provided").slice(0,30)}`,
    `Breakfast: ${(h.breakfast || "Not provided").slice(0,500)}`,
    `Other policies and FAQs: ${(h.faq || "Not provided").slice(0,1500)}`
  ].join("\n");

  const model = "gemini-3.5-flash-lite";
  try {
    const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: `You are a concise, professional hotel guest concierge. Answer in the language used by the guest. Use ONLY the hotel facts below. If a detail is missing, say you cannot confirm it and direct the guest to reception. Never invent prices, room availability, booking confirmations, cancellation/refund outcomes, or services. Never claim to make a reservation or send a request to staff. Do not ask for payment details, passwords or identity documents. Keep the reply under 120 words.\n\nHOTEL FACTS:\n${facts}` }] },
        contents: [{ role: "user", parts: [{ text: body.message.trim() }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 250 }
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(18000)
    });
    if (!upstream.ok) {
      if (upstream.status === 429) return NextResponse.json({ error: "Gemini free-tier quota or rate limit reached. Check your Google AI Studio limits and try again later." }, { status: 429 });
      if (upstream.status === 400 || upstream.status === 401 || upstream.status === 403) return NextResponse.json({ error: "Google rejected this API key or model request. Check the key and free-tier model access in AI Studio." }, { status: 400 });
      return NextResponse.json({ error: "Gemini is temporarily unavailable. Try again later." }, { status: 502 });
    }
    const data = await upstream.json();
    const reply = data?.candidates?.[0]?.content?.parts?.map((p: {text?:string}) => typeof p.text === "string" ? p.text : "").join("").trim();
    if (!reply) return NextResponse.json({ error: "Gemini returned an empty response." }, { status: 502 });
    return NextResponse.json({ reply }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Could not connect to Gemini. Check your connection and try again." }, { status: 502 });
  }
}
