"use client";
import {useEffect,useState} from "react";
import {useParams} from "next/navigation";
import {getSupabase} from "@/lib/supabase";

export default function AcceptHotelInvitePage(){
 const params=useParams<{token:string}>();
 const token=typeof params.token==="string"?params.token:"";
 const [checking,setChecking]=useState(true);
 const [signedIn,setSignedIn]=useState(false);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("Checking your GuestLoop session…");
 const [accepted,setAccepted]=useState(false);

 async function refreshSession(){
  setChecking(true);
  const {data,error}=await getSupabase().auth.getSession();
  setSignedIn(Boolean(data.session?.user));
  setMessage(error?"Could not check your session.":data.session?.user?"You are signed in. You can accept this hotel invitation.":"Sign in or create an account using the email address this invite was sent to.");
  setChecking(false);
 }

 useEffect(()=>{void refreshSession()},[]);

 async function accept(){
  if(!token||busy)return;
  setBusy(true);setMessage("");
  try{
   const {data:{session},error:sessionError}=await getSupabase().auth.getSession();
   if(sessionError)throw sessionError;
   if(!session?.user)throw new Error("Sign in first, then return to this invitation link.");
   const {data,error}=await getSupabase().rpc("guestloop_accept_team_invite",{p_token:token});
   if(error)throw error;
   setAccepted(true);
   setMessage("Invitation accepted. Your hotel workspace is ready.");
   window.setTimeout(()=>window.location.assign("/workspace"),700);
  }catch(error){
   setMessage(error instanceof Error?error.message:"Could not accept this invitation.");
  }finally{setBusy(false)}
 }

 return <main className="invite-screen">
  <section className="invite-card">
   <div className="invite-mark">G</div>
   <small>GUESTLOOP · HOTEL TEAM</small>
   <h1>{accepted?"You're on the team.":"Join a hotel workspace."}</h1>
   <p>{message}</p>
   {!checking&&!signedIn&&!accepted&&<><a className="action-button" href="/workspace" target="_blank" rel="noreferrer">Open GuestLoop sign in</a><button type="button" className="invite-refresh" onClick={refreshSession}>I have signed in · Refresh status</button></>}
   {!checking&&signedIn&&!accepted&&<button className="action-button" type="button" onClick={accept} disabled={busy}>{busy?"Accepting…":"Accept invitation"}</button>}
   {accepted&&<a className="action-button" href="/workspace">Open workspace</a>}
   <small className="invite-note">Invitations are single-use, expire after 7 days and are tied to the invited email address.</small>
  </section>
 </main>;
}
