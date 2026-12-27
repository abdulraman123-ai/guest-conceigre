"use client";
import { FormEvent, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import InstallAppButton from "../InstallAppButton";
import ManualBillingPanel from "../components/ManualBillingPanel";

type Hotel = { id:string; name:string; slug:string; address:string|null; city:string|null; country:string|null; phone:string|null; contact_email:string|null; checkin_time:string|null; checkout_time:string|null; wifi_name:string|null; wifi_password:string|null;wifi_password_public:string|null; description:string|null; website:string|null; is_published:boolean };
type Faq = { id:string; question:string; answer:string; is_public:boolean; sort_order:number };
type GuestRequest = { id:string; guest_name:string; guest_email:string|null; guest_phone:string|null; room_number:string|null; request_type:string; details:string; status:"New"|"In progress"|"Done"; created_at:string; updated_at?:string };
type Service = {id:string;name:string;category:string;description:string;availability:string|null;contact_phone:string|null;contact_email:string|null;is_public:boolean;sort_order:number};
type Tab = "Overview"|"Analytics"|"Guest requests"|"Hotel services"|"Concierge chat"|"Knowledge base"|"QR codes"|"Team"|"Plans & billing"|"Supabase connection"|"Settings";
type ConciergeMessage = { id:string; role:"user"|"assistant"|"error"; text:string };
type TeamMember = { user_id:string; email:string; role:"owner"|"admin"|"staff"; created_at:string };
type PlanOption = { plan_code:string; name:string; monthly_price_cents:number; currency:string; monthly_ai_messages:number; max_team_members:number; max_properties:number; display_order:number };
const nav:Tab[]=["Overview","Analytics","Guest requests","Hotel services","Concierge chat","Knowledge base","QR codes","Team","Plans & billing","Supabase connection","Settings"];
const slugify=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,42)||"hotel";
const messageOf=(e:unknown)=>e instanceof Error?e.message:"Something went wrong. Please try again.";
const escapeHtml=(value:string)=>value.replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[char]||char));
const formatPlanPrice=(minor:number,currency:string)=>new Intl.NumberFormat("en-NG",{style:"currency",currency:currency||"NGN",maximumFractionDigits:0}).format((minor||0)/100);
const normaliseWebsite=(value:string)=>{const trimmed=value.trim();if(!trimmed)return "";const candidate=/^https?:\/\//i.test(trimmed)?trimmed:"https://"+trimmed;try{const parsed=new URL(candidate);if(!["http:","https:"].includes(parsed.protocol)||!parsed.hostname||parsed.username||parsed.password)return "";return parsed.toString()}catch{return ""}};

export default function HomePage(){
 const [configured]=useState(isSupabaseConfigured()),[checking,setChecking]=useState(true),[user,setUser]=useState<any>(null);
 const [authMode,setAuthMode]=useState("login"),[authEmail,setAuthEmail]=useState(""),[authPassword,setAuthPassword]=useState(""),[authName,setAuthName]=useState(""),[authBusy,setAuthBusy]=useState(false),[authMessage,setAuthMessage]=useState("");
 const [hotels,setHotels]=useState<Hotel[]>([]),[hotelId,setHotelId]=useState(""),[tab,setTab]=useState<Tab>("Overview"),[loading,setLoading]=useState(false),[error,setError]=useState(""),[toast,setToast]=useState("");
 const [mobileMenuOpen,setMobileMenuOpen]=useState(false);
 const [newHotel,setNewHotel]=useState(false),[hotelName,setHotelName]=useState(""),[address,setAddress]=useState(""),[city,setCity]=useState(""),[country,setCountry]=useState(""),[phone,setPhone]=useState(""),[contactEmail,setContactEmail]=useState(""),[website,setWebsite]=useState(""),[description,setDescription]=useState(""),[checkin,setCheckin]=useState(""),[checkout,setCheckout]=useState(""),[wifi,setWifi]=useState(""),[wifiPass,setWifiPass]=useState(""),[wifiPassPublic,setWifiPassPublic]=useState(false);
 const [faqs,setFaqs]=useState<Faq[]>([]),[requests,setRequests]=useState<GuestRequest[]>([]),[question,setQuestion]=useState(""),[answer,setAnswer]=useState(""),[editing,setEditing]=useState(""),[editQ,setEditQ]=useState(""),[editA,setEditA]=useState("");
 const [services,setServices]=useState<Service[]>([]);
 const [serviceDraft,setServiceDraft]=useState({name:"",category:"",description:"",availability:"",contact_phone:"",contact_email:"",is_public:false});
 const [editingService,setEditingService]=useState("");
 const [requestFilter,setRequestFilter]=useState("All"),[search,setSearch]=useState(""),[room,setRoom]=useState(""),[qr,setQr]=useState(""),[websiteQr,setWebsiteQr]=useState("");
 const [qrLocations,setQrLocations]=useState("Room 101\nRoom 102\nReception\nRestaurant");
 const [qrBatch,setQrBatch]=useState<Array<{label:string;url:string;dataUrl:string}>>([]);
  const [qrBatchHotelId,setQrBatchHotelId]=useState("");
 const [qrBatchBusy,setQrBatchBusy]=useState(false);
 const [notificationPermission,setNotificationPermission]=useState("default");
 const [aiQuestion,setAiQuestion]=useState(""),[aiMessages,setAiMessages]=useState<ConciergeMessage[]>([]),[aiBusy,setAiBusy]=useState(false);
 const [aiStatus,setAiStatus]=useState("");
 const [aiConnection,setAiConnection]=useState<{status:"idle"|"checking"|"connected"|"error";message:string;model?:string;latencyMs?:number}>({status:"idle",message:"Not tested"});
 const [geminiKeyStatus,setGeminiKeyStatus]=useState<{configured:boolean;updated_at?:string}>({configured:false});
 const [geminiKeyDraft,setGeminiKeyDraft]=useState("");
 const [geminiKeyBusy,setGeminiKeyBusy]=useState(false);
 const [planSummary,setPlanSummary]=useState<any>(null),[planOptions,setPlanOptions]=useState<PlanOption[]>([]);
 const [team,setTeam]=useState<TeamMember[]>([]),[teamBusy,setTeamBusy]=useState(false),[inviteEmail,setInviteEmail]=useState(""),[inviteRole,setInviteRole]=useState<"admin"|"staff">("staff"),[inviteLink,setInviteLink]=useState("");
 const transcriptRef=useRef<HTMLDivElement|null>(null);
 const mirrorSyncInProgress=useRef(false);
 const hotel=hotels.find(x=>x.id===hotelId)||hotels[0]||null;
 const approvedFaqs=faqs.filter(item=>item.is_public);
 const fresh=requests.filter(x=>x.status==="New").length,open=requests.filter(x=>x.status!=="Done").length,done=requests.filter(x=>x.status==="Done").length;
 const thirtyDaysAgo=Date.now()-30*24*60*60*1000;
 const recentRequests=requests.filter(item=>new Date(item.created_at).getTime()>=thirtyDaysAgo);
 const requestTypeCounts=recentRequests.reduce<Record<string,number>>((acc,item)=>{acc[item.request_type]=(acc[item.request_type]||0)+1;return acc;},{});
 const topRequestTypes=Object.entries(requestTypeCounts).sort((a,b)=>b[1]-a[1]).slice(0,6);
 const completedRequests=recentRequests.filter(item=>item.status==="Done");
 const averageCompletionHours=completedRequests.length?completedRequests.reduce((sum,item)=>sum+Math.max(0,(new Date(item.updated_at||item.created_at).getTime()-new Date(item.created_at).getTime())/3600000),0)/completedRequests.length:null;

 function notify(s:string){setToast(s);window.setTimeout(()=>setToast(""),2600)}
 async function syncConnectedMirror(){
  if(!hotel||mirrorSyncInProgress.current)return;
  mirrorSyncInProgress.current=true;
  try{
   const {data:{session},error:sessionError}=await getSupabase().auth.getSession();
   if(sessionError||!session?.access_token)return;
   const headers={Authorization:"Bearer "+session.access_token};
   const statusResponse=await fetch("/api/supabase-connect/status?hotel_id="+encodeURIComponent(hotel.id),{headers,cache:"no-store"});
   const status=statusResponse.ok?await statusResponse.json().catch(()=>({})):{};
   if(!status?.connected||!status.project_ref)return;
   const response=await fetch("/api/supabase-connect/sync",{method:"POST",headers:{"Content-Type":"application/json",...headers},body:JSON.stringify({hotel_id:hotel.id}),cache:"no-store"});
   if(!response.ok){const data=await response.json().catch(()=>({}));console.warn("[GuestLoop Supabase mirror sync]",data?.error||response.status)}
  }catch(error){console.warn("[GuestLoop Supabase mirror sync]",messageOf(error))}
  finally{mirrorSyncInProgress.current=false}
 }
 async function refreshHotels(current:any){
  if(!current)return;setLoading(true);
  try{
   const db=getSupabase();
   // One joined request replaces the old membership query followed by a hotel query.
   const {data:rows,error:e}=await db.from("guestloop_memberships").select("hotel_id,guestloop_hotels(*)").eq("user_id",current.id);
   if(e)throw e;
   const h=(rows||[]).map((row:any)=>row.guestloop_hotels).filter(Boolean) as Hotel[];
   setHotels(h);
   setHotelId(h[0]?.id||"");
  }catch(e){setError(messageOf(e))}finally{setLoading(false)}
 }
 useEffect(()=>{if(!configured){setChecking(false);return}const db=getSupabase();db.auth.getSession().then(({data,error:e})=>{if(e)setError(e.message);setUser(data.session?.user||null);setChecking(false)});const {data:{subscription}}=db.auth.onAuthStateChange((_event,session)=>setUser(session?.user||null));return()=>subscription.unsubscribe()},[configured]);
 useEffect(()=>{if(user)void refreshHotels(user);else{setHotels([]);setHotelId("")}},[user]);
 useEffect(()=>{if(!hotel){setFaqs([]);setRequests([]);setServices([]);return}setLoading(true);const db=getSupabase();Promise.all([
   db.from("guestloop_faqs").select("*").eq("hotel_id",hotel.id).order("sort_order").limit(120),
   db.from("guestloop_requests").select("*").eq("hotel_id",hotel.id).order("created_at",{ascending:false}).limit(100),
   db.from("guestloop_services").select("*").eq("hotel_id",hotel.id).order("sort_order").limit(100)
  ]).then(([f,r,s])=>{if(f.error)throw f.error;if(r.error)throw r.error;if(s.error)throw s.error;setFaqs((f.data||[]) as Faq[]);setRequests((r.data||[]) as GuestRequest[]);setServices((s.data||[]) as Service[])}).catch(e=>setError(messageOf(e))).finally(()=>setLoading(false))},[hotelId]);
 useEffect(()=>{
  if(!hotel){setPlanSummary(null);setTeam([]);setPlanOptions([]);return}
  let active=true;
  const db=getSupabase();
  Promise.all([
   db.rpc("guestloop_get_plan_summary",{p_hotel_id:hotel.id}),
   db.rpc("guestloop_list_hotel_team",{p_hotel_id:hotel.id}),
   db.from("guestloop_plans").select("plan_code,name,monthly_price_cents,currency,monthly_ai_messages,max_team_members,max_properties,display_order").order("display_order")
  ]).then(([summary,teamResult,plansResult])=>{
   if(!active)return;
   if(summary.error)throw summary.error;
   if(plansResult.error)throw plansResult.error;
   setPlanSummary(summary.data);
   setPlanOptions((plansResult.data||[]) as PlanOption[]);
   if(!teamResult.error)setTeam((teamResult.data||[]) as TeamMember[]);
  }).catch(e=>{if(active)setError(messageOf(e))});
  return()=>{active=false};
 },[hotelId]);
 useEffect(()=>{
  if(!hotel||!user){setGeminiKeyStatus({configured:false});setGeminiKeyDraft("");return}
  let active=true;
  (async()=>{
   try{
    const {data:{session},error:sessionError}=await getSupabase().auth.getSession();
    if(sessionError)throw sessionError;
    if(!session?.access_token)throw new Error("Sign in again to check the hotel Gemini connection.");
    const response=await fetch("/api/hotel-ai-key?hotel_id="+encodeURIComponent(hotel.id),{
     headers:{"Authorization":"Bearer "+session.access_token},cache:"no-store"
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(data?.error||"Could not check Gemini connection.");
    if(active){
     const configuredForHotel=Boolean(data.configured);
     setGeminiKeyStatus({configured:configuredForHotel,updated_at:data.updated_at});
     // First-time hotel owners land directly on Gemini setup instead of searching through the workspace.
     if(!configuredForHotel)setTab("Concierge chat");
    }
   }catch(e){if(active)setError(messageOf(e))}
  })();
  return()=>{active=false};
 },[hotelId,user]);
 useEffect(()=>{setAiMessages([]);setAiQuestion("")},[hotelId]);
 useEffect(()=>{if(typeof window!=="undefined"&&"Notification" in window)setNotificationPermission(Notification.permission)},[]);
 useEffect(()=>{
  if(!hotel)return;
  const db=getSupabase();
  let syncTimer:ReturnType<typeof setTimeout>|null=null;
  const scheduleMirrorSync=()=>{if(syncTimer)clearTimeout(syncTimer);syncTimer=setTimeout(()=>{void syncConnectedMirror()},1200)};
  const channel=db.channel("guestloop-requests-"+hotel.id)
   .on("postgres_changes",{event:"*",schema:"public",table:"guestloop_requests",filter:"hotel_id=eq."+hotel.id},(payload:any)=>{
    const next=(payload.new||{}) as GuestRequest;
    if(payload.eventType==="INSERT"&&next.id){
     setRequests(previous=>[next,...previous.filter(item=>item.id!==next.id)].slice(0,100));
     notify("New guest request · "+(next.room_number?"Room "+next.room_number:"Reception"));
     scheduleMirrorSync();
     if(typeof window!=="undefined"&&"Notification" in window&&Notification.permission==="granted"){
      try{const notice=new Notification("New GuestLoop request",{body:(next.request_type||"Guest request")+" · "+(next.room_number?"Room "+next.room_number:next.guest_name)});notice.onclick=()=>window.focus()}catch{}
     }
    }else if(payload.eventType==="UPDATE"&&next.id){setRequests(previous=>previous.map(item=>item.id===next.id?{...item,...next}:item));scheduleMirrorSync()}
    else if(payload.eventType==="DELETE"&&payload.old?.id){setRequests(previous=>previous.filter(item=>item.id!==payload.old.id))}
   }).subscribe();
  const contentChannel=db.channel("guestloop-mirror-sources-"+hotel.id)
   .on("postgres_changes",{event:"*",schema:"public",table:"guestloop_hotels",filter:"id=eq."+hotel.id},scheduleMirrorSync)
   .on("postgres_changes",{event:"*",schema:"public",table:"guestloop_faqs",filter:"hotel_id=eq."+hotel.id},scheduleMirrorSync)
   .on("postgres_changes",{event:"*",schema:"public",table:"guestloop_services",filter:"hotel_id=eq."+hotel.id},scheduleMirrorSync)
   .subscribe();
  return()=>{if(syncTimer)clearTimeout(syncTimer);void db.removeChannel(channel);void db.removeChannel(contentChannel)};
 },[hotelId]);
 useEffect(()=>{const node=transcriptRef.current;if(node)node.scrollTo({top:node.scrollHeight,behavior:"smooth"})},[aiMessages,aiBusy]);
 useEffect(()=>{if(!hotel)return;setHotelName(hotel.name);setAddress(hotel.address||"");setCity(hotel.city||"");setCountry(hotel.country||"");setPhone(hotel.phone||"");setContactEmail(hotel.contact_email||"");setWebsite(hotel.website||"");setDescription(hotel.description||"");setCheckin(hotel.checkin_time||"15:00");setCheckout(hotel.checkout_time||"11:00");setWifi(hotel.wifi_name||"");setWifiPass(hotel.wifi_password||"");setWifiPassPublic(Boolean(hotel.wifi_password_public))},[hotelId]);
  useEffect(()=>{setQrBatch([]);setQrBatchHotelId("")},[hotelId]);
 useEffect(()=>{if(!hotel||!hotel.is_published||!room.trim()||typeof window==="undefined"){setQr("");return}let cancelled=false;const timeout=window.setTimeout(()=>{QRCode.toDataURL(window.location.origin+"/guest/"+hotel.slug+"?room="+encodeURIComponent(room.trim()),{width:360,margin:2,errorCorrectionLevel:"M"}).then(value=>{if(!cancelled)setQr(value)}).catch(()=>{if(!cancelled)setQr("")})},180);return()=>{cancelled=true;window.clearTimeout(timeout)}},[hotelId,hotel?.is_published,room]);
 useEffect(()=>{if(!hotel?.website){setWebsiteQr("");return}const target=normaliseWebsite(hotel.website);if(!target){setWebsiteQr("");return}let cancelled=false;const timeout=window.setTimeout(()=>{QRCode.toDataURL(target,{width:420,margin:2,errorCorrectionLevel:"H",color:{dark:"#26352b",light:"#ffffff"}}).then(value=>{if(!cancelled)setWebsiteQr(value)}).catch(()=>{if(!cancelled)setWebsiteQr("")})},180);return()=>{cancelled=true;window.clearTimeout(timeout)}},[hotel?.website,hotelId]);

 async function authSubmit(event:FormEvent){event.preventDefault();setAuthBusy(true);setAuthMessage("");try{const db=getSupabase();if(authMode==="signup"){const {data,error:e}=await db.auth.signUp({email:authEmail,password:authPassword,options:{data:{full_name:authName}}});if(e)throw e;if(!data.session)setAuthMessage("Check your email to confirm your account, then sign in.");else setUser(data.user)}else if(authMode==="reset"){const {error:e}=await db.auth.resetPasswordForEmail(authEmail,{redirectTo:window.location.origin});if(e)throw e;setAuthMessage("Password reset email sent.")}else{const {data,error:e}=await db.auth.signInWithPassword({email:authEmail,password:authPassword});if(e)throw e;setUser(data.user)}}catch(e){setAuthMessage(messageOf(e))}finally{setAuthBusy(false)}}
 async function signOut(){await getSupabase().auth.signOut();setUser(null)}
 async function createHotel(event:FormEvent){event.preventDefault();if(!user)return;if(website.trim()&&!normaliseWebsite(website)){setError("Enter a valid hotel website URL.");return}setLoading(true);try{const slug=slugify(hotelName)+"-"+user.id.slice(0,5)+"-"+Math.random().toString(36).slice(2,5);const {data:h,error:e}=await getSupabase().from("guestloop_hotels").insert({name:hotelName,slug,address:address||null,city:city||null,country:country||null,phone:phone||null,contact_email:contactEmail.trim()||null,website:website.trim()?normaliseWebsite(website):null,description:description.trim()||null,checkin_time:checkin.trim()||null,checkout_time:checkout.trim()||null,wifi_name:wifi||null,wifi_password:wifiPass||null,wifi_password_public:wifiPassPublic?(wifiPass||null):null,created_by:user.id}).select("*").single();if(e)throw e;setHotels(p=>[h as Hotel,...p]);setHotelId(h.id);setTab("Concierge chat");setNewHotel(false);notify("Hotel workspace created. Connect this hotel's Gemini account to activate its AI concierge.")}catch(e){setError(messageOf(e))}finally{setLoading(false)}}
 async function addFaq(event:FormEvent){event.preventDefault();if(!hotel)return;const {data,error:e}=await getSupabase().from("guestloop_faqs").insert({hotel_id:hotel.id,question,answer,is_public:false,sort_order:faqs.length}).select("*").single();if(e){setError(messageOf(e));return}setFaqs(p=>[...p,data as Faq]);setQuestion("");setAnswer("");notify("FAQ saved.")}
 async function saveFaq(f:Faq){const {data,error:e}=await getSupabase().from("guestloop_faqs").update({question:editQ,answer:editA}).eq("id",f.id).select("*").single();if(e){setError(messageOf(e));return}setFaqs(p=>p.map(x=>x.id===f.id?data as Faq:x));setEditing("");notify("FAQ updated.")}
 async function removeFaq(f:Faq){const {error:e}=await getSupabase().from("guestloop_faqs").delete().eq("id",f.id);if(e){setError(messageOf(e));return}setFaqs(p=>p.filter(x=>x.id!==f.id));}
 async function setStatus(r:GuestRequest,status:GuestRequest["status"]){const {data,error:e}=await getSupabase().from("guestloop_requests").update({status}).eq("id",r.id).select("id,status,updated_at").single();if(e){setError(messageOf(e));return}setRequests(p=>p.map(x=>x.id===r.id?{...x,status:data.status,updated_at:data.updated_at}:x))}
 async function enableBrowserNotifications(){if(!("Notification" in window)){setError("This browser does not support desktop notifications.");return}const permission=await Notification.requestPermission();setNotificationPermission(permission);notify(permission==="granted"?"Browser alerts enabled while this workspace is open.":permission==="denied"?"Browser alerts are blocked in browser settings.":"Notification permission was not granted.")}
 async function generateQrBatch(){
  if(!hotel)return;
  if(!hotel.is_published){
   setError("Publish this hotel's guest portal before generating QR cards. The QR links cannot work until the portal is live.");
   setTab("Settings");
   return;
  }
  const inputLabels=qrLocations.split(/\r?\n/).map(value=>value.trim()).filter(Boolean);
  if(!inputLabels.length){setError("Enter at least one room or location, one per line.");return;}
  if(inputLabels.length>80){setError("Generate up to 80 QR cards at a time. Remove some locations and try again.");return;}
  const labels:string[]=[];
  const seen=new Set<string>();
  for(const label of inputLabels){
   if(label.length>40){setError('"'+label.slice(0,42)+'" is too long. Keep each room or location name under 40 characters.');return;}
   const key=label.toLocaleLowerCase();
   if(!seen.has(key)){seen.add(key);labels.push(label);}
  }
  if(!labels.length){setError("Enter at least one valid room or location.");return;}
  const targetHotel=hotel;
  setQrBatch([]);
  setQrBatchHotelId("");
  setQrBatchBusy(true);
  setError("");
  try{
   const generated=await Promise.all(labels.map(async label=>{
    const destination=new URL("/guest/"+targetHotel.slug,window.location.origin);
    destination.searchParams.set("room",label);
    const url=destination.toString();
    const dataUrl=await QRCode.toDataURL(url,{
     width:480,
     margin:4,
     errorCorrectionLevel:"H",
     color:{dark:"#26352b",light:"#ffffff"}
    });
    return {label,url,dataUrl};
   }));
   setQrBatch(generated);
   setQrBatchHotelId(targetHotel.id);
   notify(generated.length+" printable QR codes generated.");
  }catch(error){
   setQrBatch([]);
   setQrBatchHotelId("");
   setError(messageOf(error));
  }finally{
   setQrBatchBusy(false);
  }
 }
 function printQrBatch(){
  if(!qrBatch.length||!hotel||qrBatchHotelId!==hotel.id){setError("Generate QR cards for the selected hotel before printing.");return;}
  const popup=window.open("","guestloop-qr-print","width=1000,height=800");
  if(!popup){setError("Allow pop-ups for GuestLoop to print the QR cards.");return;}
  const cards=qrBatch.map(card=>'<article class="card"><img src="'+card.dataUrl+'" alt="QR code for '+escapeHtml(card.label)+'"><h2>'+escapeHtml(card.label)+'</h2><p>Scan for hotel information and guest requests</p><small>'+escapeHtml(hotel.name)+'</small></article>').join("");
  popup.document.open();
  popup.document.write('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+escapeHtml(hotel.name)+' · GuestLoop QR cards</title><style>*{box-sizing:border-box}body{font-family:Arial,sans-serif;margin:20px;color:#26352b}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.card{border:1px solid #dce3d6;border-radius:12px;padding:14px;text-align:center;break-inside:avoid;page-break-inside:avoid}.card img{display:block;width:100%;max-width:210px;height:auto;margin:0 auto}.card h2{font-size:18px;margin:8px 0}.card p,.card small{font-size:11px;color:#63715f}@media(max-width:650px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media print{body{margin:8mm}.grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:8mm}.card{padding:4mm}}</style></head><body><h1>'+escapeHtml(hotel.name)+' · QR cards</h1><div class="grid">'+cards+'</div><script>window.onload=()=>window.print()</script></body></html>');
  popup.document.close();
 }
 async function saveProfile(event:FormEvent){event.preventDefault();if(!hotel)return;if(website.trim()&&!normaliseWebsite(website)){setError("Enter a valid hotel website URL.");return}const {data,error:e}=await getSupabase().from("guestloop_hotels").update({name:hotelName,address:address||null,city:city||null,country:country||null,phone:phone||null,contact_email:contactEmail||null,website:website.trim()?normaliseWebsite(website):null,description:description.trim()||null,checkin_time:checkin.trim()||null,checkout_time:checkout.trim()||null,wifi_name:wifi||null,wifi_password:wifiPass||null,wifi_password_public:wifiPassPublic?(wifiPass||null):null}).eq("id",hotel.id).select("*").single();if(e){setError(messageOf(e));return}setHotels(p=>p.map(x=>x.id===data.id?data as Hotel:x));notify("Profile saved.")}
 async function publish(){if(!hotel)return;const ready=Boolean((hotel.address||hotel.city||hotel.country)&&(hotel.phone||hotel.contact_email));if(!hotel.is_published&&!ready){setError("Add a real hotel location and at least one contact method before publishing.");setTab("Settings");return}const value=!hotel.is_published;const {error:e}=await getSupabase().from("guestloop_hotels").update({is_published:value}).eq("id",hotel.id);if(e){setError(messageOf(e));return}setHotels(p=>p.map(x=>x.id===hotel.id?{...x,is_published:value}:x));notify(value?"Guest portal published.":"Guest portal unpublished.")}
 async function saveService(event:FormEvent){
  event.preventDefault();if(!hotel)return;
  const payload={hotel_id:hotel.id,name:serviceDraft.name.trim(),category:serviceDraft.category,description:serviceDraft.description.trim(),availability:serviceDraft.availability.trim()||null,contact_phone:serviceDraft.contact_phone.trim()||null,contact_email:serviceDraft.contact_email.trim()||null,is_public:serviceDraft.is_public};
  if(!payload.name||!payload.description)return;
  if(editingService){
   const {data,error:e}=await getSupabase().from("guestloop_services").update(payload).eq("id",editingService).select("*").single();
   if(e){setError(messageOf(e));return}
   setServices(p=>p.map(x=>x.id===editingService?data as Service:x));setEditingService("");notify("Service updated.");
  }else{
   const {data,error:e}=await getSupabase().from("guestloop_services").insert({...payload,sort_order:services.length}).select("*").single();
   if(e){setError(messageOf(e));return}
   setServices(p=>[...p,data as Service]);notify("Service added to the guest portal.");
  }
  setServiceDraft({name:"",category:"",description:"",availability:"",contact_phone:"",contact_email:"",is_public:false});
 }
 function startEditService(item:Service){
  setEditingService(item.id);setServiceDraft({name:item.name,category:item.category,description:item.description,availability:item.availability||"",contact_phone:item.contact_phone||"",contact_email:item.contact_email||"",is_public:item.is_public});
  setTab("Hotel services");
 }
 async function removeService(item:Service){
  const {error:e}=await getSupabase().from("guestloop_services").delete().eq("id",item.id);
  if(e){setError(messageOf(e));return}
  setServices(p=>p.filter(x=>x.id!==item.id));if(editingService===item.id){setEditingService("");setServiceDraft({name:"",category:"",description:"",availability:"",contact_phone:"",contact_email:"",is_public:false})}notify("Service removed.");
 }
 async function askAI(event:FormEvent){
  event.preventDefault();
  const currentQuestion=aiQuestion.trim();
  if(!hotel||!currentQuestion||aiBusy)return;
  const userId="user-"+Date.now();
  const localAssistantId="assistant-"+(Date.now()+1);
  const greeting=/^(hi|hello|hey|good morning|good afternoon|good evening|how are you)[!.\s]*$/i.test(currentQuestion);
  const thanks=/^(thanks|thank you|thx|thank you so much)[!.\s]*$/i.test(currentQuestion);
  if(greeting||thanks){
   const instantText=greeting?"Hello! Welcome to "+hotel.name+". What can I help you with?":"You're welcome! Is there anything else I can help you with?";
   setAiQuestion("");
   setAiMessages(previous=>[...previous,{id:userId,role:"user",text:currentQuestion},{id:localAssistantId,role:"assistant",text:instantText}]);
   return;
  }
  const assistantId="assistant-"+(Date.now()+1);
  setAiQuestion("");
  setAiBusy(true);
  setAiStatus("Thinking…");
  setAiMessages(previous=>[...previous,{id:userId,role:"user",text:currentQuestion}]);
  let assistantText="";
  try{
   const db=getSupabase();
   const {data:{session},error:sessionError}=await db.auth.getSession();
   if(sessionError)throw sessionError;
   if(!session?.access_token)throw new Error("Your sign-in session has expired. Sign in again to continue.");
   const history=aiMessages
    .filter(message=>message.role==="user"||message.role==="assistant")
    .slice(-8)
    .map(message=>({role:message.role==="assistant"?"model":"user",text:message.text}));
   const response=await fetch("/api/concierge",{
    method:"POST",
    headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},
    body:JSON.stringify({slug:hotel.slug,message:currentQuestion,history,stream:true}),
    cache:"no-store"
   });
   if(!response.ok){
    const data=await response.json().catch(()=>({}));
    throw new Error(typeof data?.error==="string"?data.error:"The concierge could not answer. Please try again.");
   }

   const contentType=response.headers.get("content-type")||"";
   if(contentType.includes("application/json")){
    const data=await response.json();
    if(typeof data?.reply!=="string"||!data.reply.trim())throw new Error("The concierge returned an empty answer.");
    setAiMessages(previous=>[...previous,{id:assistantId,role:"assistant",text:data.reply.trim()}]);
    setAiStatus("");
    return;
   }

   if(!response.body)throw new Error("The concierge connection closed before a reply arrived.");
   const reader=response.body.getReader();
   const decoder=new TextDecoder();
   let pending="";
   let streamFinished=false;
   const consumeEvent=(block:string)=>{
    const raw=block.split(/\r?\n/).filter(line=>line.startsWith("data:")).map(line=>line.slice(5).trim()).join("\n");
    if(!raw)return;
    const event=JSON.parse(raw);
    if(event.type==="status"){setAiStatus(typeof event.message==="string"?event.message:"Connecting to Gemini…");return}
    if(event.type==="delta"&&typeof event.text==="string"){
     assistantText+=event.text;
     setAiStatus("Gemini is replying…");
     setAiMessages(previous=>{
      const existing=previous.findIndex(item=>item.id===assistantId);
      if(existing<0)return [...previous,{id:assistantId,role:"assistant",text:assistantText}];
      return previous.map((item,index)=>index===existing?{...item,text:assistantText}:item);
     });
     return;
    }
    if(event.type==="done"){streamFinished=true;setAiStatus("");return}
    if(event.type==="error")throw new Error(typeof event.error==="string"?event.error:"Gemini could not complete this reply.");
   };

   while(true){
    const chunk=await reader.read();
    if(chunk.done)break;
    pending+=decoder.decode(chunk.value,{stream:true});
    const blocks=pending.split(/\r?\n\r?\n/);
    pending=blocks.pop()||"";
    for(const block of blocks)consumeEvent(block);
   }
   pending+=decoder.decode();
   if(pending.trim())consumeEvent(pending);
   if(!streamFinished&&!assistantText.trim())throw new Error("The connection ended before Gemini returned a reply. Please try again.");
   if(!streamFinished&&assistantText.trim())throw new Error("The connection ended before Gemini finished its reply. Your partial answer is kept; resend to get a complete reply.");
  }catch(error){
   setAiMessages(previous=>[...previous,{id:"assistant-"+Date.now(),role:"assistant",text:messageOf(error)}]);
  }finally{
   setAiStatus("");
   setAiBusy(false);
  }
 }

 async function inviteTeamMember(event:FormEvent){
  event.preventDefault();
  if(!hotel||!inviteEmail.trim()||teamBusy)return;
  setTeamBusy(true);setInviteLink("");
  try{
   const {data,error:e}=await getSupabase().rpc("guestloop_create_team_invite",{
    p_hotel_id:hotel.id,p_email:inviteEmail.trim(),p_role:inviteRole
   });
   if(e)throw e;
   const link=window.location.origin+"/invite/"+data;
   setInviteLink(link);setInviteEmail("");
   notify("Invitation link created. Send it to the invited email address.");
  }catch(e){setError(messageOf(e))}
  finally{setTeamBusy(false)}
 }

 async function removeTeamMember(member:TeamMember){
  if(!hotel||!window.confirm("Remove "+member.email+" from this hotel?"))return;
  try{
   const {error:e}=await getSupabase().rpc("guestloop_remove_team_member",{
    p_hotel_id:hotel.id,p_user_id:member.user_id
   });
   if(e)throw e;
   setTeam(p=>p.filter(item=>item.user_id!==member.user_id));
   notify("Team member removed.");
  }catch(e){setError(messageOf(e))}
 }

 async function saveGeminiKey(event:FormEvent){
  event.preventDefault();
  if(!hotel||!geminiKeyDraft.trim()||geminiKeyBusy)return;
  setGeminiKeyBusy(true);
  try{
   const {data:{session},error:sessionError}=await getSupabase().auth.getSession();
   if(sessionError)throw sessionError;
   if(!session?.access_token)throw new Error("Sign in again to connect Gemini.");
   const response=await fetch("/api/hotel-ai-key",{
    method:"POST",
    headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},
    body:JSON.stringify({hotel_id:hotel.id,api_key:geminiKeyDraft.trim()}),
    cache:"no-store"
   });
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(data?.error||"Could not save this hotel's Gemini key.");
   setGeminiKeyStatus({configured:true,updated_at:new Date().toISOString()});
   setGeminiKeyDraft("");
   setAiConnection({status:"connected",message:"Google verified and connected this hotel's API key.",model:data.model});
   notify("This hotel's Gemini key is connected.");
  }catch(e){setError(messageOf(e))}
  finally{setGeminiKeyBusy(false)}
 }

 async function removeGeminiKey(){
  if(!hotel||geminiKeyBusy)return;
  if(!window.confirm("Disconnect this hotel's Gemini API key? Its open-ended AI concierge will stop until another key is connected."))return;
  setGeminiKeyBusy(true);
  try{
   const {data:{session},error:sessionError}=await getSupabase().auth.getSession();
   if(sessionError)throw sessionError;
   if(!session?.access_token)throw new Error("Sign in again to disconnect Gemini.");
   const response=await fetch("/api/hotel-ai-key",{
    method:"DELETE",
    headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},
    body:JSON.stringify({hotel_id:hotel.id}),
    cache:"no-store"
   });
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(data?.error||"Could not disconnect Gemini.");
   setGeminiKeyStatus({configured:false});
   setAiConnection({status:"idle",message:"This hotel's Gemini key is disconnected."});
   notify("Gemini disconnected for this hotel.");
  }catch(e){setError(messageOf(e))}
  finally{setGeminiKeyBusy(false)}
 }

 async function runGeminiTest(){
  if(!hotel||aiBusy||aiConnection.status==="checking")return;
  setAiConnection({status:"checking",message:"Checking Gemini with a real API request…"});
  try{
   const db=getSupabase();
   const {data:{session},error:sessionError}=await db.auth.getSession();
   if(sessionError)throw sessionError;
   if(!session?.access_token)throw new Error("Sign in again before testing Gemini.");
   const started=Date.now();
   const response=await fetch("/api/concierge",{
    method:"POST",
    headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token},
    body:JSON.stringify({slug:hotel.slug,message:"Check the Gemini connection.",mode:"diagnostic"}),
    cache:"no-store"
   });
   const data=await response.json().catch(()=>({}));
   if(!response.ok||data?.ok!==true)throw new Error(typeof data?.error==="string"?data.error:"Gemini connection test failed.");
   setAiConnection({status:"connected",message:"Gemini responded successfully.",model:data.model,latencyMs:typeof data.latencyMs==="number"?data.latencyMs:Date.now()-started});
  }catch(error){
   setAiConnection({status:"error",message:messageOf(error)});
  }
 }

 if(!configured)return <main className="setup-screen"><div className="ambient"/><section className="setup-card"><div className="brand"><span className="brand-symbol">G</span><span><b>guestloop</b><small>HOTEL OPERATIONS</small></span></div><p className="eyebrow">DATABASE CONNECTION REQUIRED</p><h1>Connect your workspace<span>.</span></h1><p>Supabase public credentials are not configured in Vercel yet.</p></section></main>;
 if(checking)return <main className="setup-screen"><div className="ambient"/><div className="loading-mark">G</div><p className="loading-copy">Opening your workspace…</p></main>;
 if(!user)return <main className="auth-screen"><div className="ambient"/><div className="auth-orbit orbit-a"/><div className="auth-orbit orbit-b"/><div className="auth-side-copy"><div className="brand"><span className="brand-symbol">G</span><span><b>guestloop</b><small>HOTEL OPERATIONS</small></span></div><p className="eyebrow">THE GUEST EXPERIENCE, REIMAGINED</p><h1>Make every<br/>stay feel <em>effortless.</em></h1><p className="auth-lede">One calm workspace for guest requests, hotel information and a smarter digital front desk.</p></div><section className="auth-card"><small>YOUR HOTEL WORKSPACE</small><h2>{authMode==="signup"?"Create your account.":authMode==="reset"?"Reset your password.":"Welcome back."}</h2><form onSubmit={authSubmit}>{authMode==="signup"&&<label>Full name<input value={authName} onChange={e=>setAuthName(e.target.value)} required/></label>}<label>Email address<input value={authEmail} onChange={e=>setAuthEmail(e.target.value)} type="email" required/></label>{authMode!=="reset"&&<label>Password<input value={authPassword} onChange={e=>setAuthPassword(e.target.value)} type="password" required minLength={8}/></label>}{authMessage&&<p className="inline-message">{authMessage}</p>}<button className="action-button wide" disabled={authBusy}>{authBusy?"Please wait…":authMode==="signup"?"Create account":authMode==="reset"?"Send reset link":"Sign in"} </button></form><div className="auth-links">{authMode==="login"?<><button onClick={()=>setAuthMode("signup")}>Create account</button><button onClick={()=>setAuthMode("reset")}>Forgot password?</button></>:<button onClick={()=>setAuthMode("login")}>Back to sign in</button>}</div></section></main>;

 return <main className="app-shell"><div className="ambient"/><div className="ambient-orbit ambient-orbit-a"/><div className="ambient-orbit ambient-orbit-b"/><aside className={mobileMenuOpen?"sidebar sidebar-open":"sidebar"}><a className="brand" href="#"><span className="brand-symbol">G</span><span><b>guestloop</b><small>HOTEL OPERATIONS</small></span></a><div className="property-select"><small>WORKSPACE</small><select value={hotel?.id||""} onChange={e=>setHotelId(e.target.value)}>{hotels.map(h=><option key={h.id} value={h.id}>{h.name}</option>)}</select><button className="add-property" onClick={()=>setNewHotel(true)}>＋ Add property</button></div><p className="nav-label">WORKSPACE</p><nav className="side-nav">{nav.map(n=><button key={n} className={tab===n?"nav-item active":"nav-item"} onClick={()=>{setTab(n);setMobileMenuOpen(false)}}>{n}</button>)}</nav><div className="sidebar-bottom"><div className="system-status">● SECURE WORKSPACE</div><p className="user-email">{user.email}</p><button className="text-link" onClick={signOut}>Sign out </button></div></aside>{mobileMenuOpen&&<button type="button" className="nav-backdrop" aria-label="Close navigation" onClick={()=>setMobileMenuOpen(false)}/>}
 <section className="main-panel"><header className="topbar"><button className="mobile-menu" aria-label="Open navigation" aria-expanded={mobileMenuOpen} onClick={()=>setMobileMenuOpen(value=>!value)}>☰</button><div className="breadcrumb">Workspace <span>/</span> <b>{newHotel?"New property":tab}</b></div><div className="topbar-actions"><InstallAppButton/><span className="secure-pill">{newHotel?"NEW PROPERTY":hotel?.is_published?"GUEST PORTAL PUBLISHED":"GUEST PORTAL PRIVATE"}</span></div></header><div className="page-content">{(error||toast)&&<div className="alert">{error||toast}<button onClick={()=>{setError("");setToast("")}}>×</button></div>}
 {newHotel?<form className="panel property-form" onSubmit={createHotel}><h1>Set up a hotel<span>.</span></h1><div className="form-grid"><label>Hotel name<input value={hotelName} onChange={e=>setHotelName(e.target.value)} required/></label><label>Phone<input value={phone} onChange={e=>setPhone(e.target.value)}/></label><label>Address<input value={address} onChange={e=>setAddress(e.target.value)}/></label><label>Contact email<input type="email" value={contactEmail} onChange={e=>setContactEmail(e.target.value)}/></label><label>City<input value={city} onChange={e=>setCity(e.target.value)}/></label><label>Country<input value={country} onChange={e=>setCountry(e.target.value)}/></label><label>Hotel website URL<input type="text" inputMode="url" autoComplete="url" value={website} onChange={e=>setWebsite(e.target.value)} placeholder="Paste the official hotel website link"/><small className="field-hint">The website QR code is created automatically after the profile is saved.</small></label><label>Hotel description<textarea rows={3} value={description} onChange={e=>setDescription(e.target.value)} placeholder="A short description shown on the guest portal."/></label><label>Check-in<input type="time" value={checkin} onChange={e=>setCheckin(e.target.value)}/></label><label>Check-out<input type="time" value={checkout} onChange={e=>setCheckout(e.target.value)}/></label><label>Wi-Fi network<input value={wifi} onChange={e=>setWifi(e.target.value)}/></label><label>Wi-Fi password<input type="text" autoComplete="off" value={wifiPass} onChange={e=>setWifiPass(e.target.value)}/></label><label className="guest-visibility-toggle"><input type="checkbox" checked={wifiPassPublic} onChange={e=>setWifiPassPublic(e.target.checked)}/> Show this Wi-Fi password on the guest portal</label></div><button className="action-button" disabled={loading}>Create hotel workspace </button></form>:!hotel?<div className="empty-onboarding"><small>YOUR FIRST PROPERTY</small><h1>Let's set up your hotel<span>.</span></h1><p>Create a workspace for your hotel to begin.</p><button className="action-button" onClick={()=>setNewHotel(true)}>Create my hotel workspace </button></div>:<>
 <div className="page-heading"><div><small>{hotel.is_published?"GUEST PORTAL PUBLISHED":"YOUR HOTEL AT A GLANCE"}</small><h1>{tab==="Overview"?"Good morning":tab}<span>.</span></h1><p>{tab==="Overview"?"Here is your "+hotel.name+" workspace today.":tab}</p></div>{tab==="Overview"&&<a className="action-button" href={"/guest/"+hotel.slug} target="_blank">Preview guest portal </a>}</div>
 {tab==="Overview"&&<><div className="stat-grid"><div className="stat-card"><small>OPEN REQUESTS</small><strong>{open}</strong></div><div className="stat-card"><small>NEW REQUESTS</small><strong>{fresh}</strong></div><div className="stat-card"><small>COMPLETED</small><strong>{done}</strong></div><div className="stat-card"><small>KNOWLEDGE BASE</small><strong>{faqs.length}</strong></div></div><div className="content-grid"><section className="panel"><h2>Latest guest requests</h2>{requests.slice(0,5).map(r=><div className="request-row" key={r.id}><span><b>{r.request_type}</b><small>{r.guest_name} · Room {r.room_number||"—"}</small></span><em>{r.status}</em></div>)}{!requests.length&&<p className="muted">Guest submissions will appear here.</p>}<button className="text-link" onClick={()=>setTab("Guest requests")}>Open request inbox </button></section><section className="panel spotlight"><small>DIGITAL FRONT DESK</small><h2>Make every guest feel looked after.</h2><p>Guests scan their room code, browse hotel answers and send requests to your team.</p><button className="action-button" onClick={()=>setTab("QR codes")}>Set up guest access </button></section></div></>}
 {tab==="Analytics"&&<div className="analytics-layout"><div className="stat-grid"><div className="stat-card"><small>REQUESTS · LAST 30 DAYS</small><strong>{recentRequests.length}</strong></div><div className="stat-card"><small>COMPLETED · LAST 30 DAYS</small><strong>{completedRequests.length}</strong></div><div className="stat-card"><small>COMPLETION RATE</small><strong>{recentRequests.length?Math.round(completedRequests.length/recentRequests.length*100)+"%":"—"}</strong></div><div className="stat-card"><small>AVG. COMPLETION TIME</small><strong>{averageCompletionHours===null?"—":averageCompletionHours<24?averageCompletionHours.toFixed(1)+"h":(averageCompletionHours/24).toFixed(1)+"d"}</strong></div></div><section className="panel"><div className="section-head"><div><h2>Most requested services</h2><p className="muted">Based on the latest 100 request records loaded for this hotel.</p></div></div>{topRequestTypes.length?topRequestTypes.map(([type,count])=><div key={type} style={{display:"grid",gridTemplateColumns:"minmax(120px,1fr) 3fr auto",gap:12,alignItems:"center",margin:"14px 0"}}><b>{type}</b><div style={{height:10,background:"#edf0e8",borderRadius:99,overflow:"hidden"}}><div style={{height:"100%",width:(count/Math.max(1,topRequestTypes[0][1])*100)+"%",background:"#809b70",borderRadius:99}}/></div><span>{count}</span></div>):<p className="muted">There are no guest requests in the loaded records yet. Real request activity will appear here once guests use the portal.</p>}</section><section className="panel"><h2>Request status</h2><div className="stat-grid"><div className="stat-card"><small>NEW</small><strong>{recentRequests.filter(item=>item.status==="New").length}</strong></div><div className="stat-card"><small>IN PROGRESS</small><strong>{recentRequests.filter(item=>item.status==="In progress").length}</strong></div><div className="stat-card"><small>DONE</small><strong>{completedRequests.length}</strong></div></div><p className="muted">Analytics use real requests stored by this hotel. QR scan counts are not collected yet.</p></section></div>}
 {tab==="Hotel services"&&<div className="services-layout"><section className="panel services-list-panel"><div className="section-head"><div><h2>Hotel services</h2><p className="muted">Only services marked visible are shown to guests.</p></div><span className="count-pill">{services.length} SERVICES</span></div>{services.map(item=><article className="service-admin-card" key={item.id}><div className="service-admin-top"><div><small>{item.category.toUpperCase()}</small><b>{item.name}</b></div><span className={item.is_public?"service-state public":"service-state private"}>{item.is_public?"VISIBLE":"HIDDEN"}</span></div><p>{item.description}</p>{item.availability&&<small className="service-meta">Hours / availability: {item.availability}</small>}<div className="service-admin-actions"><button type="button" className="text-link" onClick={()=>startEditService(item)}>Edit</button><button type="button" className="text-link danger-link" onClick={()=>removeService(item)}>Remove</button></div></article>)}{!services.length&&<div className="empty-list"><b>No hotel services added yet.</b><p>This is the directory for services your hotel actually offers. Add real services here. Guests only see services that your team chooses to make visible.</p></div>}</section><form className="panel service-form" onSubmit={saveService}><small>{editingService?"EDIT HOTEL SERVICE":"BUILD YOUR GUEST DIRECTORY"}</small><h2>{editingService?"Update this service.":"Add a service."}</h2><label>Service name<input value={serviceDraft.name} onChange={e=>setServiceDraft(p=>({...p,name:e.target.value}))} required maxLength={100} placeholder="Enter the actual service name"/></label><label>Category<select required value={serviceDraft.category} onChange={e=>setServiceDraft(p=>({...p,category:e.target.value}))}><option value="">Choose a category</option>{["Dining","Wellness","Transport","Housekeeping","Reception","Amenities","Other"].map(x=><option key={x}>{x}</option>)}</select></label><label>Description<textarea rows={4} value={serviceDraft.description} onChange={e=>setServiceDraft(p=>({...p,description:e.target.value}))} required maxLength={800} placeholder="Describe what guests can actually use."/></label><label>Hours / availability<input value={serviceDraft.availability} onChange={e=>setServiceDraft(p=>({...p,availability:e.target.value}))} placeholder="Enter confirmed hours, or leave blank"/></label><label>Contact phone<input value={serviceDraft.contact_phone} onChange={e=>setServiceDraft(p=>({...p,contact_phone:e.target.value}))}/></label><label>Contact email<input type="email" value={serviceDraft.contact_email} onChange={e=>setServiceDraft(p=>({...p,contact_email:e.target.value}))}/></label><label className="guest-visibility-toggle"><input type="checkbox" checked={serviceDraft.is_public} onChange={e=>setServiceDraft(p=>({...p,is_public:e.target.checked}))}/> Show this service to guests</label><div className="service-form-actions"><button className="action-button">{editingService?"Save service":"Add service "}</button>{editingService&&<button type="button" className="secondary-button" onClick={()=>{setEditingService("");setServiceDraft({name:"",category:"",description:"",availability:"",contact_phone:"",contact_email:"",is_public:false})}}>Cancel edit</button>}</div></form></div>}{tab==="Guest requests"&&<section className="panel"><div className="section-head"><div><h2>Request inbox</h2><p className="muted">New requests update live while this workspace is open.</p></div><button type="button" className="secondary-button" onClick={enableBrowserNotifications}>{notificationPermission==="granted"?"Browser alerts enabled":notificationPermission==="denied"?"Browser alerts blocked":"Enable browser alerts"}</button></div><div className="table-tools"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search guests, rooms or requests"/><select value={requestFilter} onChange={e=>setRequestFilter(e.target.value)}><option>All</option><option>New</option><option>In progress</option><option>Done</option></select></div>{requests.filter(r=>(requestFilter==="All"||r.status===requestFilter)&&(!search||[r.guest_name,r.details,r.request_type,r.room_number||""].join(" ").toLowerCase().includes(search.toLowerCase()))).map(r=><div className="request-table-row" key={r.id}><div><b>{r.guest_name}</b><small>Room {r.room_number||"—"} · {r.guest_email||r.guest_phone||"No contact"}</small>{r.guest_phone&&<a href={"https://wa.me/"+r.guest_phone.replace(/[^0-9]/g,"")+"?text="+encodeURIComponent("Hello "+r.guest_name+", this is "+(hotel?.name||"the hotel")+" following up on your "+r.request_type+" request.")} target="_blank" rel="noreferrer" className="text-link">Reply on WhatsApp ↗</a>}</div><div><b>{r.request_type}</b><small>{r.details}</small></div><select value={r.status} onChange={e=>setStatus(r,e.target.value as GuestRequest["status"])}><option>New</option><option>In progress</option><option>Done</option></select></div>)}{!requests.length&&<p className="muted">No guest requests yet. Publish the portal to receive requests.</p>}</section>}
 {tab==="Knowledge base"&&<div className="knowledge-layout"><section className="panel"><h2>Hotel FAQs</h2><p className="muted">Only approved answers appear on the guest portal.</p>{faqs.map(f=><div className="faq-card" key={f.id}>{editing===f.id?<><input value={editQ} onChange={e=>setEditQ(e.target.value)}/><textarea value={editA} onChange={e=>setEditA(e.target.value)}/><button className="small-action" onClick={()=>saveFaq(f)}>Save changes</button></>:<><b>{f.question}</b><p>{f.answer}</p><button className="text-link" onClick={()=>{setEditing(f.id);setEditQ(f.question);setEditA(f.answer)}}>Edit</button><button className="text-link danger-link" onClick={()=>removeFaq(f)}>Remove</button></>}</div>)}{!faqs.length&&<p className="muted">Add your first verified hotel answer.</p>}</section><form className="panel add-faq-panel" onSubmit={addFaq}><small>TRAIN YOUR CONCIERGE</small><h2>Add an answer.</h2><label>Guest question<input value={question} onChange={e=>setQuestion(e.target.value)} required/></label><label>Approved hotel answer<textarea rows={6} value={answer} onChange={e=>setAnswer(e.target.value)} required/></label><button className="action-button wide">＋ Save answer</button></form></div>}
 {tab==="Concierge chat"&&<div className="ai-layout concierge-layout">
  <section className="panel concierge-chat-panel">
   <header className="concierge-chat-header">
    <div><small>GUESTLOOP CONCIERGE</small><h2>{hotel.name}</h2><p>{hotel.is_published?"Your guest portal is live.":"Private workspace preview. Guests cannot access this portal yet."}</p></div>
    <div className="concierge-chat-actions">
     <span className={hotel.is_published?"concierge-status live":"concierge-status draft"}>{hotel.is_published?"LIVE":"DRAFT"}</span>
     <button type="button" className="text-link" onClick={runGeminiTest} disabled={aiBusy||aiConnection.status==="checking"}>{aiConnection.status==="checking"?"Testing…":"Test Gemini"}</button>
     <button type="button" className="text-link" onClick={()=>setAiMessages([])} disabled={!aiMessages.length&&!aiBusy}>Clear chat</button>
    </div>
   </header>
   <div className="concierge-transcript" ref={transcriptRef} aria-live="polite" aria-label="Concierge conversation">
    <div className="concierge-message assistant">
     <span className="concierge-avatar">G</span>
     <div className="concierge-message-content"><small>GUESTLOOP CONCIERGE</small><div className="concierge-bubble"><p>I can answer using this hotel's saved profile, guest-visible services and approved FAQs. If a detail is missing from the hotel's records, I'll tell you rather than guess.</p></div></div>
    </div>
    {aiMessages.map(message=><div key={message.id} className={"concierge-message "+message.role}>
     <span className="concierge-avatar">{message.role==="user"?"Y":"G"}</span>
     <div className="concierge-message-content"><small>{message.role==="user"?"YOU":message.role==="error"?"MESSAGE NOT SENT":"GUESTLOOP CONCIERGE"}</small><div className="concierge-bubble"><p>{message.text}</p></div></div>
    </div>)}
    {aiBusy&&<div className="concierge-message assistant"><span className="concierge-avatar">G</span><div className="concierge-message-content"><small>GUESTLOOP CONCIERGE</small><div className="concierge-bubble concierge-typing"><span></span><span></span><span></span><p>{aiStatus||"Preparing your reply…"}</p></div></div></div>}
   </div>
   <form className="concierge-composer" onSubmit={askAI}>
    <textarea value={aiQuestion} onChange={event=>setAiQuestion(event.target.value)} onKeyDown={event=>{if(event.key==="Enter"&&!event.shiftKey){event.preventDefault();event.currentTarget.form?.requestSubmit()}}} required maxLength={800} rows={2} placeholder="Message your concierge…" aria-label="Message your concierge"/>
    <button className="action-button" disabled={aiBusy||!aiQuestion.trim()}>{aiBusy?"Sending…":"Send message"}</button>
    <small>Enter to send. Shift + Enter for a new line. Replies use approved hotel information only.</small>
   </form>
  </section>
  <aside className="panel ai-explainer concierge-knowledge-panel">
   <small>YOUR KNOWLEDGE BASE</small><h2>Verified hotel answers.</h2>
   <div className="concierge-faq-count"><strong>{approvedFaqs.length}</strong><span>published FAQ answers</span></div>
   {approvedFaqs.length?<p>Your concierge can refer to the {approvedFaqs.length} approved {approvedFaqs.length===1?"answer":"answers"} published by your team.</p>:<p>No FAQ answers have been published yet. The concierge can still answer from saved hotel profile details such as Wi-Fi, check-in/out and contact information. Publish FAQs to add more verified hotel answers.</p>}
   <div className="concierge-portal-state"><span className={hotel.is_published?"is-live":"is-draft"}></span><div><b>{hotel.is_published?"Guest portal is live":"Guest portal is in draft"}</b><small>{hotel.is_published?"Guests can open the published portal.":"Only signed-in workspace owners can preview it."}</small></div></div>
   <div className={"concierge-ai-check "+aiConnection.status} role="status" aria-live="polite"><b>{aiConnection.status==="connected"?"Gemini connection verified":aiConnection.status==="error"?"Gemini connection needs attention":aiConnection.status==="checking"?"Testing Gemini":"Gemini connection not tested"}</b><small>{aiConnection.message}{aiConnection.model?" Model: "+aiConnection.model:""}{typeof aiConnection.latencyMs==="number"?" · "+(aiConnection.latencyMs/1000).toFixed(1)+"s":""}</small></div>
   <section className="gemini-key-card">
    <div className="gemini-key-card-head"><div><small>THIS HOTEL'S AI ACCOUNT</small><h3>Connect Google Gemini</h3></div><span className={geminiKeyStatus.configured?"key-connected":"key-not-connected"}>{geminiKeyStatus.configured?"CONNECTED":"NOT CONNECTED"}</span></div>
    <p>Connect this hotel's own Google Gemini account. GuestLoop encrypts the key on the server and never displays it again; AI requests use the hotel's Google account, not the GuestLoop owner's Gemini quota.</p>
    {!geminiKeyStatus.configured&&<p className="gemini-setup-instructions"><b>First, create a key.</b> Open Google AI Studio in a new tab, sign in with the hotel's Google account, select <b>Create API key</b>, then copy the key. Return here and paste it below. Your GuestLoop workspace will stay open.</p>}
    <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">{geminiKeyStatus.configured?"Manage this hotel's Gemini API key":"Create this hotel's Gemini API key in Google AI Studio ↗"}</a>
    <form onSubmit={saveGeminiKey}>
     <label htmlFor="hotel-gemini-api-key">{geminiKeyStatus.configured?"Replace Gemini API key":"Paste Gemini API key"}</label>
     <input id="hotel-gemini-api-key" type="password" autoComplete="off" spellCheck={false} value={geminiKeyDraft} onChange={event=>setGeminiKeyDraft(event.target.value)} placeholder="Paste the hotel's Google Gemini API key" minLength={20} maxLength={256} required/>
     <div className="gemini-key-actions"><button className="action-button" disabled={geminiKeyBusy||!planSummary?.can_manage_billing||geminiKeyDraft.trim().length<20}>{geminiKeyBusy?"Verifying and saving…":geminiKeyStatus.configured?"Replace key":"Verify and connect Gemini"}</button>{geminiKeyStatus.configured&&<button type="button" className="secondary-button" disabled={geminiKeyBusy} onClick={removeGeminiKey}>Disconnect</button>}</div>
    </form>
    {!planSummary?.can_manage_billing&&<small>Only this hotel's owner or admin can change its Gemini connection.</small>}
    {geminiKeyStatus.configured&&geminiKeyStatus.updated_at&&<small>Key last connected: {new Date(geminiKeyStatus.updated_at).toLocaleString()}</small>}
    <small>Never paste a Google account password here. Use an API key created for this hotel. Google may require billing for some projects; any Google usage or billing is on the hotel's own Google account, not yours.</small>
   </section>
   <button type="button" className="text-link" onClick={()=>setTab("Knowledge base")}>Manage approved answers</button>
  </aside>
 </div>}
 {tab==="QR codes"&&<div className="qr-layout"><section className="panel qr-panel"><h2>Room QR code</h2><label>Room or location<input value={room} onChange={e=>setRoom(e.target.value)} placeholder="Room number or location"/></label>{qr?<><img className="qr-image" src={qr} alt="GuestLoop guest request portal QR code"/><div className="qr-actions"><a className="secondary-button" href={"/guest/"+hotel.slug+"?room="+encodeURIComponent(room.trim())} target="_blank" rel="noreferrer">Open request portal</a><button type="button" className="secondary-button" onClick={()=>{void navigator.clipboard.writeText(window.location.origin+"/guest/"+hotel.slug+"?room="+encodeURIComponent(room.trim())).then(()=>notify("Guest portal link copied.")).catch(()=>setError("Could not copy the link. Select and copy it manually."))}}>Copy portal link</button></div></>:<p className="qr-empty-state">Enter a real room number or location. Its request portal QR appears after the guest portal is published.</p>}<button className="action-button wide" disabled={!qr||!hotel.is_published} onClick={()=>{const a=document.createElement("a");a.href=qr;a.download="guestloop-"+slugify(room)+".png";a.click()}}>Download request portal QR </button><p className="muted">Scan this QR to open the live guest portal, view hotel details, chat with the concierge and submit a request for this room/location.</p>{!hotel.is_published&&<p className="notice-box">Publish the guest portal before sharing this QR code.</p>}</section><section className="panel qr-panel"><h2>Hotel website QR code</h2><p className="muted">Generated automatically from the website link saved in the hotel profile.</p>{hotel.website?<><img className="qr-image" src={websiteQr} alt="Hotel website QR code"/><a className="text-link" href={normaliseWebsite(hotel.website)} target="_blank" rel="noreferrer">Open hotel website </a><button className="action-button wide" disabled={!websiteQr} onClick={()=>{const a=document.createElement("a");a.href=websiteQr;a.download=slugify(hotel.name)+"-website-qr.png";a.click()}}>Download hotel website QR </button></>:<div className="empty-list"><b>No hotel website link saved.</b><p>Add the real hotel website in Settings. Its QR code will appear here automatically after saving.</p><button className="text-link" onClick={()=>setTab("Settings")}>Add hotel website </button></div>}</section><section className="panel qr-panel qr-bulk-panel">
  <h2>Bulk QR print centre</h2>
  <p className="muted">Enter one room or hotel location per line. GuestLoop generates a different live guest-request QR for every location.</p>
  <div className="qr-bulk-content">
   <label className="qr-bulk-label" htmlFor="qr-bulk-locations">Rooms and locations
    <textarea id="qr-bulk-locations" className="qr-bulk-textarea" rows={5}
     value={qrLocations}
     onChange={event=>{setQrLocations(event.target.value);setQrBatch([]);setQrBatchHotelId("");}}
     placeholder={"Room 101\nRoom 102\nReception\nRestaurant"}
     aria-describedby="qr-bulk-help"/>
   </label>
   <small id="qr-bulk-help" className="qr-bulk-help">One location per line · up to 80 cards · duplicate names are automatically combined.</small>
   {!hotel.is_published&&<div className="qr-bulk-notice" role="status">
    <div><b>Publish the guest portal to enable QR generation.</b><p>These QR codes open the live guest request portal. Publish the hotel portal before generating and printing cards.</p></div>
    <button type="button" className="secondary-button" onClick={()=>setTab("Settings")}>Open publishing settings</button>
   </div>}
   <div className="qr-bulk-actions">
    <button type="button" className="action-button" onClick={generateQrBatch} disabled={qrBatchBusy||!hotel.is_published||!qrLocations.trim()}>{qrBatchBusy?"Generating QR codes…":!hotel.is_published?"Publish portal to enable QR cards":"Generate printable QR cards"}</button>
    <button type="button" className="secondary-button" onClick={printQrBatch} disabled={!qrBatch.length||qrBatchHotelId!==hotel.id}>Print all cards</button>
   </div>
   {qrBatch.length>0&&qrBatchHotelId===hotel.id&&<div className="qr-bulk-results">
    <div className="qr-bulk-results-heading"><b>{qrBatch.length} QR cards ready</b><span>Download individually or print the full sheet.</span></div>
    <div className="qr-bulk-grid">{qrBatch.map(item=><article className="qr-bulk-card" key={item.label}>
     <img src={item.dataUrl} alt={"Guest QR for "+item.label}/>
     <b>{item.label}</b>
     <button type="button" className="text-link" onClick={()=>{const link=document.createElement("a");link.href=item.dataUrl;link.download="guestloop-"+slugify(item.label)+".png";link.click();}}>Download PNG</button>
    </article>)}</div>
   </div>}
  </div>
 </section></div>}
 {tab==="Team"&&<div className="team-layout">
  <section className="panel team-panel">
   <div className="section-head"><div><small>PROPERTY ACCESS</small><h2>Hotel team</h2><p className="muted">Each teammate signs in with their own account. Access is restricted to this hotel.</p></div><span className="count-pill">{team.length}/{planSummary?.max_team_members||1} MEMBERS</span></div>
   {team.length?team.map(member=><div className="team-member-row" key={member.user_id}>
    <div className="team-avatar">{(member.email||"U").slice(0,1).toUpperCase()}</div>
    <div className="team-member-details"><b>{member.email||"Team member"}</b><small>{member.role.toUpperCase()} · Joined {new Date(member.created_at).toLocaleDateString()}</small></div>
    {member.role!=="owner"&&planSummary?.can_manage_billing&&<button type="button" className="text-link danger-link" onClick={()=>removeTeamMember(member)}>Remove</button>}
   </div>):<p className="muted">No team members found, or your role does not allow team administration.</p>}
  </section>
  <form className="panel team-invite-panel" onSubmit={inviteTeamMember}>
   <small>INVITE A TEAMMATE</small><h2>Give your team secure access.</h2>
   <p className="muted">The teammate must create or use a GuestLoop account with the exact email address you invite.</p>
   <label>Team member email<input type="email" value={inviteEmail} onChange={e=>setInviteEmail(e.target.value)} placeholder="name@hotel.com" required/></label>
   <label>Access role<select value={inviteRole} onChange={e=>setInviteRole(e.target.value as "admin"|"staff")}><option value="staff">Staff · manage requests</option><option value="admin">Admin · manage hotel settings</option></select></label>
   <button className="action-button wide" disabled={teamBusy||!planSummary?.can_manage_billing||team.length>=(planSummary?.max_team_members||1)}>{teamBusy?"Creating invite…":"Create invitation link"}</button>
   {team.length>=(planSummary?.max_team_members||1)&&<p className="notice-box">Your plan has reached its team-seat limit. Upgrade to invite more teammates.</p>}
   {inviteLink&&<div className="invite-link-box"><b>Invitation link created</b><input readOnly value={inviteLink}/><button type="button" className="secondary-button" onClick={()=>{void navigator.clipboard.writeText(inviteLink).then(()=>notify("Invitation link copied."))}}>Copy invite link</button><small>Send this link privately to the invited teammate. It expires after 7 days and only works for the invited email.</small></div>}
   {!planSummary?.can_manage_billing&&<p className="muted">Only this hotel's owner or an admin can invite teammates.</p>}
  </form>
 </div>}
 {tab==="Plans & billing"&&<div className="billing-layout">
  <section className="panel billing-overview">
   <div className="billing-overview-top"><div><small>SUBSCRIPTION</small><h2>{planSummary?.plan_name||"Loading plan…"}</h2><p className="muted">{planSummary?.status?("Status: "+planSummary.status.replace("_"," ")): "Loading subscription details…"}</p></div><span className="count-pill">{planSummary?.provider==="manual"?"BANK TRANSFER":"GUESTLOOP PLAN"}</span></div>
   <div className="usage-metric"><div><b>AI concierge usage</b><span>{planSummary?.messages_used??0} / {planSummary?.monthly_ai_messages??0} messages this month</span></div><strong>{planSummary?.messages_remaining??0} left</strong></div>
   <div className="usage-track"><span style={{width:Math.min(100,((planSummary?.messages_used||0)/Math.max(1,planSummary?.monthly_ai_messages||1))*100)+"%"}}/></div>
   <div className="billing-facts"><span>Team seats <b>{planSummary?.team_members??team.length} / {planSummary?.max_team_members??1}</b></span><span>Properties <b>{planSummary?.max_properties??1} included</b></span><span>Service until <b>{planSummary?.current_period_end||"Not set"}</b></span></div>
   <div className="billing-actions"><button type="button" className="text-link" onClick={()=>{void getSupabase().rpc("guestloop_get_plan_summary",{p_hotel_id:hotel.id}).then(({data,error:e})=>{if(e)setError(messageOf(e));else setPlanSummary(data)})}}>Refresh plan and usage</button></div>
  </section>
  <section className="manual-plan-intro panel">
   <b>One-time setup, then monthly maintenance</b>
   <p>GuestLoop is configured individually for each hotel. The setup invoice is agreed with you before the build. Monthly maintenance covers the continued service, hosting and support. Pay by Nigerian bank transfer; your plan is extended after the payment is verified.</p>
  </section>
  <div className="plan-cards-grid">
   {planOptions.filter(plan=>plan.plan_code!=="free").map(plan=><article className={"panel plan-card "+(plan.plan_code===planSummary?.plan_code?"current":"")} key={plan.plan_code}>
    <small>{plan.plan_code===planSummary?.plan_code?"CURRENT PLAN":"MONTHLY MAINTENANCE"}</small>
    <h3>{plan.name}</h3>
    <div className="plan-price">{formatPlanPrice(plan.monthly_price_cents,plan.currency)}<span> / month</span></div>
    <p>{plan.monthly_ai_messages.toLocaleString()} AI messages per month</p>
    <p>Up to {plan.max_team_members} team members</p>
    <p>Up to {plan.max_properties} properties</p>
    <small className="manual-plan-note">{plan.plan_code===planSummary?.plan_code?"Your current maintenance plan":"Plan changes are arranged through GuestLoop and a written invoice."}</small>
   </article>)}
  </div>
  <ManualBillingPanel hotelId={hotel.id} planSummary={planSummary}/>
 </div>}{tab==="Supabase connection"&&<section className="panel"><small>OPTIONAL CUSTOMER-OWNED DATA</small><h2>Connect this hotel's Supabase project.</h2><p className="muted">The hotel owner can authorize one project with Supabase OAuth. GuestLoop will mirror the hotel profile, published FAQs, services and guest requests into that project. GuestLoop login and billing remain in the current workspace.</p><a className="action-button" href={"/workspace/supabase?hotel_id="+encodeURIComponent(hotel.id)}>Open Supabase connection settings ↗</a><p className="muted" style={{marginTop:12}}>Requires GuestLoop's Supabase OAuth app to be registered and its client credentials configured in Vercel.</p></section>}
 {tab==="Settings"&&<div className="settings-layout"><form className="panel property-form" onSubmit={saveProfile}><h2>Hotel profile</h2><div className="form-grid"><label>Hotel name<input value={hotelName} onChange={e=>setHotelName(e.target.value)} required/></label><label>Phone<input value={phone} onChange={e=>setPhone(e.target.value)}/></label><label>Address<input value={address} onChange={e=>setAddress(e.target.value)}/></label><label>Contact email<input value={contactEmail} onChange={e=>setContactEmail(e.target.value)}/></label><label>City<input value={city} onChange={e=>setCity(e.target.value)}/></label><label>Country<input value={country} onChange={e=>setCountry(e.target.value)}/></label><label>Hotel website URL<input type="text" inputMode="url" autoComplete="url" value={website} onChange={e=>setWebsite(e.target.value)} placeholder="Paste the official hotel website link"/><small className="field-hint">Save the real hotel website here. GuestLoop will create its QR code automatically.</small></label><label className="full-span">Guest portal description<textarea rows={3} value={description} onChange={e=>setDescription(e.target.value)}/></label><label>Wi-Fi network<input value={wifi} onChange={e=>setWifi(e.target.value)}/></label><label>Wi-Fi password<input type="text" autoComplete="off" value={wifiPass} onChange={e=>setWifiPass(e.target.value)}/></label><label className="guest-visibility-toggle"><input type="checkbox" checked={wifiPassPublic} onChange={e=>setWifiPassPublic(e.target.checked)}/> Show this Wi-Fi password on the guest portal</label><label>Check-in<input type="time" value={checkin} onChange={e=>setCheckin(e.target.value)}/></label><label>Check-out<input type="time" value={checkout} onChange={e=>setCheckout(e.target.value)}/></label></div><button className="action-button">Save hotel profile</button></form><section className="panel publish-panel"><small>PUBLIC GUEST EXPERIENCE</small><h2>{hotel.is_published?"Your portal is live.":"Publish your guest portal."}</h2><p className="muted">Publish to let guests open the QR code page and submit requests.</p>{!hotel.is_published&&<p className="notice-box">Before publishing, add a real hotel location and either a phone number or contact email. Guest access stays private until then.</p>}<button className="action-button wide" disabled={!hotel.is_published&&!Boolean((hotel.address||hotel.city||hotel.country)&&(hotel.phone||hotel.contact_email))} onClick={publish}>{hotel.is_published?"Unpublish portal":"Publish portal"}</button></section></div>}
 </>}</div><nav className="mobile-app-nav" aria-label="Main navigation"><button className={tab==="Overview"?"active":""} onClick={()=>{setTab("Overview");setMobileMenuOpen(false)}}><span>▦</span><small>Home</small></button><button className={tab==="Guest requests"?"active":""} onClick={()=>{setTab("Guest requests");setMobileMenuOpen(false)}}><span>▤</span><small>Requests</small></button><button className={tab==="Hotel services"?"active":""} onClick={()=>{setTab("Hotel services");setMobileMenuOpen(false)}}><span>◇</span><small>Services</small></button><button className={tab==="Concierge chat"?"active":""} onClick={()=>{setTab("Concierge chat");setMobileMenuOpen(false)}}><span>✧</span><small>Concierge</small></button><button onClick={()=>setMobileMenuOpen(true)}><span>☰</span><small>More</small></button></nav><footer className="app-footer"><span>GUESTLOOP · HOTEL OPERATIONS</span><button onClick={signOut}>Sign out </button></footer></section>{toast&&<div className="toast-pop">{toast}</div>}</main>;
}
