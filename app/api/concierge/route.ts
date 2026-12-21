import { NextRequest, NextResponse } from "next/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: NextRequest) {
  let body: any;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
  if (!message || message.length > 1200) return NextResponse.json({ error: "Enter a question under 1,200 characters." }, { status: 400 });
  if (!apiKey || apiKey.length > 300) return NextResponse.json({ error: "Paste this hotel's own Google AI Studio API key first." }, { status: 400 });
  const hotelName = typeof body.hotelName === "string" ? body.hotelName.slice(0, 120) : "the hotel";
  const faqs = Array.isArray(body.faq) ? body.faq.slice(0, 60).map((x: any) => ({ q: String(x?.q || "").slice(0, 300), a: String(x?.a || "").slice(0, 2000) })) : [];
  const facts = faqs.map((x: any) => "Question: " + x.q + "\nApproved answer: " + x.a).join("\n\n");
  const system = "You are a concise, friendly guest information assistant for " + hotelName + ". Reply in the guest's language. Only use the hotel-approved answers below. If information is missing or uncertain, say the hotel team must confirm it. Never invent prices, availability, reservations, amenities, opening hours, transfer arrangements, cancellations, refunds or booking confirmations. Never ask for payment card details, passwords or identity documents.\n\nAPPROVED HOTEL KNOWLEDGE:\n" + (facts || "No approved FAQs have been added yet.");
  try {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text: message }] }], generationConfig: { temperature: 0.25, maxOutputTokens: 400 } }),
      signal: AbortSignal.timeout(20000), cache: "no-store",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = response.status === 429 ? "This key has reached its current Gemini quota. Check Google AI Studio or try again later."
        : response.status === 401 || response.status === 403 ? "Gemini rejected this API key. Check its project permissions and model access."
        : "Gemini is temporarily unavailable. Try again shortly.";
      return NextResponse.json({ error }, { status: response.status === 429 ? 429 : 502 });
    }
    const reply = data?.candidates?.[0]?.content?.parts?.map((p: any) => typeof p.text === "string" ? p.text : "").join("").trim();
    if (!reply) return NextResponse.json({ error: "Gemini returned an empty answer." }, { status: 502 });
    return NextResponse.json({ reply });
  } catch { return NextResponse.json({ error: "Could not connect to Gemini. Please try again." }, { status: 502 }); }
}