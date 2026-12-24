import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const authorization = request.headers.get("authorization") || "";
    const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || "";
    if (!token) return NextResponse.json({ error: "Sign in to manage billing." }, { status: 401 });
    const body = await request.json().catch(() => ({}));
    const hotelId = typeof body.hotel_id === "string" ? body.hotel_id : "";
    if (!hotelId) return NextResponse.json({ error: "Hotel is required." }, { status: 400 });

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const paddleKey = process.env.PADDLE_API_KEY;
    if (!url || !key || !paddleKey) return NextResponse.json({ error: "Paddle billing is not configured yet." }, { status: 503 });

    const db = createClient(url,key,{
      auth:{persistSession:false,autoRefreshToken:false},
      global:{headers:{Authorization:"Bearer "+token}},
    });
    const {data:auth,error:authError}=await db.auth.getUser(token);
    if(authError||!auth.user)return NextResponse.json({error:"Your sign-in session has expired."},{status:401});

    const {data:membership,error:membershipError}=await db.from("guestloop_memberships")
      .select("role").eq("hotel_id",hotelId).eq("user_id",auth.user.id).maybeSingle();
    if(membershipError)return NextResponse.json({error:"Could not verify hotel billing access."},{status:503});
    if(!membership||!["owner","admin"].includes(membership.role))return NextResponse.json({error:"Only a hotel owner or admin can manage billing."},{status:403});

    const {data:subscription,error:subscriptionError}=await db.from("guestloop_subscriptions")
      .select("provider_customer_id,provider_subscription_id,provider")
      .eq("hotel_id",hotelId).maybeSingle();
    if(subscriptionError)return NextResponse.json({error:"Could not load the subscription."},{status:503});
    if(subscription?.provider!=="paddle"||!subscription.provider_customer_id){
      return NextResponse.json({error:"This hotel does not have a Paddle customer yet. Choose a paid plan first."},{status:409});
    }

    const base=process.env.PADDLE_ENV==="production"?"https://api.paddle.com":"https://sandbox-api.paddle.com";
    const payload=subscription.provider_subscription_id?{subscription_ids:[subscription.provider_subscription_id]}:{};
    const response=await fetch(base+"/customers/"+encodeURIComponent(subscription.provider_customer_id)+"/portal-sessions",{
      method:"POST",
      headers:{Authorization:"Bearer "+paddleKey,"Content-Type":"application/json","Paddle-Version":"1"},
      body:JSON.stringify(payload),
      cache:"no-store",
      signal:AbortSignal.timeout(12_000),
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok){
      console.error("[GuestLoop Paddle portal failed]",{status:response.status,requestId:data?.meta?.request_id});
      return NextResponse.json({error:"Paddle could not open the billing portal. Check customer portal API permissions."},{status:502});
    }
    const link=data?.data?.urls?.general?.overview;
    if(typeof link!=="string")return NextResponse.json({error:"Paddle did not return a billing portal link."},{status:502});
    return NextResponse.json({url:link},{headers:{"Cache-Control":"no-store"}});
  }catch(error){
    console.error("[GuestLoop billing portal failed]",{name:error instanceof Error?error.name:"UnknownError"});
    return NextResponse.json({error:"Could not open billing. Please try again."},{status:502});
  }
}
