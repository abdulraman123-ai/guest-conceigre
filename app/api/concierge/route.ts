import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HOTEL_KNOWLEDGE = `
Property: Sometimes Hotel, Beyoglu, Istanbul, Türkiye.
Address shown in this concept demo: Katip Mustafa Celebi Mahallesi, Anadolu Sokak No: 6, Beyoglu, Istanbul, Türkiye.
Phone shown in this concept demo: +90 212 292 08 08.
Published information currently represented in the demo: check-in from 14:00; check-out by 11:00; complimentary Wi-Fi; 24-hour front desk; continental breakfast is offered but inclusion in a selected rate must be checked; public listings mention airport shuttle service but guests must confirm availability, arrangements and charges directly.
Room categories shown in the concept demo: Superior Double, Superior Twin and Economy Double.
There is NO live room inventory, pricing engine, payment processing, booking system or confirmation integration.
The content and contact details above have not been verified for production. This is an independent concept demonstration and must not be presented as the hotel's official or approved website.
`;

const SYSTEM_PROMPT = `You are the guest-information assistant in an independent hotel website concept demo. Be warm, concise and helpful. Reply in the language the guest uses; support English and Turkish. Use only the hotel facts supplied below. If a fact is not present or could have changed, say you cannot confirm it and direct the guest to contact reception. Never invent rates, availability, room features, policies, services, airport-transfer arrangements, booking confirmations, cancellations, refunds, payment links or staff contact details. Never claim to make, change or cancel a reservation. You may collect the guest's preferred dates and party size in the conversation, but clearly say that this is only an enquiry and not a confirmed booking. Do not ask for payment-card details, passwords or identity documents. If asked about sensitive or urgent matters, advise the guest to contact the hotel directly or local emergency services as appropriate. Keep answers short and professional.

Hotel reference facts:
${HOTEL_KNOWLEDGE}`;

type HistoryItem = { role: "user" | "model"; text: string };

export async function GET() {
  return NextResponse.json(
    { configured: Boolean(process.env.GEMINI_API_KEY), provider: "Gemini" },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Live AI is not configured yet. The guided demo assistant is available; add GEMINI_API_KEY in Vercel to enable Gemini." },
      { status: 503 }
    );
  }

  let body: { message?: unknown; history?: unknown; language?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (typeof body.message !== "string") {
    return NextResponse.json({ error: "Please enter a message." }, { status: 400 });
  }
  const message = body.message.trim();
  if (!message || message.length > 1200) {
    return NextResponse.json({ error: "Please keep your message under 1,200 characters." }, { status: 400 });
  }

  const history: HistoryItem[] = Array.isArray(body.history)
    ? body.history.slice(-8).flatMap((item): HistoryItem[] => {
        if (!item || typeof item !== "object") return [];
        const entry = item as Record<string, unknown>;
        if ((entry.role !== "user" && entry.role !== "model") || typeof entry.text !== "string") return [];
        return [{ role: entry.role, text: entry.text.slice(0, 1200) }];
      })
    : [];

  const model = (process.env.GEMINI_MODEL || "gemini-3.8-flash").trim();
  if (!/^[a-zA-Z0-9._-]{3,100}$/.test(model)) {
    return NextResponse.json({ error: "The configured AI model name is invalid." }, { status: 500 });
  }

  const contents = [
    ...history.map(({ role, text }) => ({ role, parts: [{ text }] })),
    { role: "user", parts: [{ text: message }] },
  ];

  try {
    const endpoint = new URL(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
    );
    endpoint.searchParams.set("key", apiKey);

    const upstream = await fetch(endpoint.toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents,
        generationConfig: { temperature: 0.25, maxOutputTokens: 350 },
      }),
      signal: AbortSignal.timeout(20000),
      cache: "no-store",
    });

    if (!upstream.ok) {
      const status = upstream.status;
      if (status === 429) {
        return NextResponse.json(
          { error: "The AI assistant has reached its current request limit. Please try again shortly or contact reception." },
          { status: 429 }
        );
      }
      if (status === 401 || status === 403) {
        return NextResponse.json(
          { error: "Gemini rejected this API key or the project is not eligible for this API tier. Check the key and API access in Google AI Studio." },
          { status: 502 }
        );
      }
      return NextResponse.json(
        { error: "The AI assistant is temporarily unavailable. Please contact reception for confirmed information." },
        { status: 502 }
      );
    }

    const result = await upstream.json();
    const reply = result?.candidates?.[0]?.content?.parts
      ?.map((part: { text?: string }) => (typeof part.text === "string" ? part.text : ""))
      .join("")
      .trim();

    if (!reply) {
      return NextResponse.json(
        { error: "The AI assistant could not prepare a reply. Please try again." },
        { status: 502 }
      );
    }

    return NextResponse.json({ reply });
  } catch {
    return NextResponse.json(
      { error: "The AI assistant could not connect. Please try again or contact reception." },
      { status: 502 }
    );
  }
}
