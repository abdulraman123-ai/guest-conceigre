import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function verifySignature(rawBody: string, signatureHeader: string, secret: string) {
  const parts = signatureHeader.split(";").map(part => part.trim().split("="));
  const timestamp = parts.find(([key]) => key === "ts")?.[1] || "";
  const signatures = parts.filter(([key]) => key === "h1").map(([,value]) => value).filter(Boolean);
  const seconds = Number(timestamp);
  if (!timestamp || !Number.isFinite(seconds) || Math.abs(Date.now()/1000 - seconds) > 5 || !signatures.length) return false;
  const expected = createHmac("sha256",secret).update(timestamp+":"+rawBody).digest();
  return signatures.some(value=>{
    try{
      const supplied=Buffer.from(value,"hex");
      return supplied.length===expected.length&&timingSafeEqual(supplied,expected);
    }catch{return false}
  });
}

export async function POST(request: NextRequest) {
  const secret=process.env.PADDLE_WEBHOOK_SECRET;
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!secret||!url||!serviceKey){
    return NextResponse.json({error:"Billing webhook is not configured."},{status:503});
  }

  const rawBody=await request.text();
  const signature=request.headers.get("paddle-signature")||"";
  if(!verifySignature(rawBody,signature,secret)){
    return NextResponse.json({error:"Invalid webhook signature."},{status:401});
  }

  try{
    const event=JSON.parse(rawBody);
    const eventId=typeof event?.event_id==="string"?event.event_id:"";
    const eventType=typeof event?.event_type==="string"?event.event_type:"";
    const data=event?.data||{};
    if(!eventId||!eventType)return NextResponse.json({error:"Invalid Paddle event."},{status:400});

    const admin=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
    const subscriptionEvent=eventType.startsWith("subscription.");
    const transactionCompleted=eventType==="transaction.completed";
    if(subscriptionEvent||transactionCompleted){
      const paddleSubscriptionId=subscriptionEvent?data.id:data.subscription_id;
      let hotelId=typeof data?.custom_data?.guestloop_hotel_id==="string"?data.custom_data.guestloop_hotel_id:"";
      let planCode=typeof data?.custom_data?.guestloop_plan_code==="string"?data.custom_data.guestloop_plan_code:"";

      if(!hotelId&&paddleSubscriptionId){
        const {data:existing}=await admin.from("guestloop_subscriptions").select("hotel_id,plan_code")
          .eq("provider_subscription_id",paddleSubscriptionId).maybeSingle();
        if(existing){hotelId=existing.hotel_id;if(!planCode)planCode=existing.plan_code;}
      }

      if(hotelId&&paddleSubscriptionId){
        const allowedPlans=["starter","growth","scale"];
        const normalizedPlan=allowedPlans.includes(planCode)?planCode:"";
        if(subscriptionEvent&&!normalizedPlan){
          return NextResponse.json({error:"Paddle subscription is missing GuestLoop plan metadata."},{status:422});
        }
        const rawStatus=typeof data.status==="string"?data.status:"active";
        const status=["active","trialing","past_due","paused","canceled"].includes(rawStatus)?rawStatus:
          eventType==="subscription.canceled"?"canceled":
          eventType==="subscription.paused"?"paused":
          eventType==="subscription.past_due"?"past_due":"active";

        const period=data.current_billing_period||{};
        const update:Record<string,unknown>={
          hotel_id:hotelId,
          plan_code:normalizedPlan||planCode||"starter",
          status,
          provider:"paddle",
          provider_customer_id:typeof data.customer_id==="string"?data.customer_id:null,
          provider_subscription_id:paddleSubscriptionId,
          cancel_at_period_end:Boolean(data.scheduled_change?.action==="cancel"),
          updated_at:new Date().toISOString(),
        };
        if(typeof data.customer?.email==="string")update.billing_email=data.customer.email;
        if(typeof period.starts_at==="string")update.current_period_start=period.starts_at.slice(0,10);
        if(typeof period.ends_at==="string")update.current_period_end=period.ends_at.slice(0,10);

        const {error:updateError}=await admin.from("guestloop_subscriptions").upsert(update,{onConflict:"hotel_id"});
        if(updateError){
          console.error("[GuestLoop subscription sync failed]",{code:updateError.code});
          return NextResponse.json({error:"Could not update the hotel subscription."},{status:500});
        }
      }
    }

    const {error:eventError}=await admin.from("guestloop_billing_events").upsert(
      {event_id:eventId,event_type:eventType,provider:"paddle"},
      {onConflict:"event_id",ignoreDuplicates:true}
    );
    if(eventError){
      console.error("[GuestLoop billing event record failed]",{code:eventError.code});
      return NextResponse.json({error:"Could not record billing event."},{status:500});
    }
    return NextResponse.json({received:true},{headers:{"Cache-Control":"no-store"}});
  }catch(error){
    console.error("[GuestLoop Paddle webhook failed]",{name:error instanceof Error?error.name:"UnknownError"});
    return NextResponse.json({error:"Webhook processing failed."},{status:500});
  }
}
