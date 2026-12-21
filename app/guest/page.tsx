import Link from "next/link";

export default function GuestPage({searchParams}:{searchParams:Promise<{hotel?:string}>}) {
  return <GuestContent searchParams={searchParams}/>;
}
async function GuestContent({searchParams}:{searchParams:Promise<{hotel?:string}>}) {
 const {hotel}=await searchParams;
 const slug=(hotel||"hotel").replace(/[^a-z0-9-]/gi,"").slice(0,50);
 return <main style={{minHeight:"100vh",background:"#f5f3ed",color:"#243b30",fontFamily:"Arial,sans-serif",padding:"34px 20px"}}>
  <div style={{maxWidth:520,margin:"0 auto",textAlign:"center"}}>
   <div style={{fontFamily:"Georgia,serif",fontSize:26,margin:"20px 0 42px"}}>guestloop</div>
   <div style={{fontSize:10,letterSpacing:3,color:"#b38a52"}}>YOUR DIGITAL GUEST GUIDE</div>
   <h1 style={{fontFamily:"Georgia,serif",fontSize:46,fontWeight:400,lineHeight:1.08}}>Welcome to<br/>your stay.</h1>
   <p style={{color:"#657168",lineHeight:1.8,fontSize:14}}>Everything you need, in one place. Ask a question, find hotel information or let the team know what you need.</p>
   <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,margin:"32px 0"}}>
    {["Ask the concierge","Hotel information","Request assistance","Explore nearby"].map((x,i)=><div key={x} style={{background:"#fff",padding:"24px 12px",border:"1px solid #e5e5dc",borderRadius:8,fontSize:12}}><div style={{fontSize:22,marginBottom:10}}>{["✦","⌂","☷","⌖"][i]}</div>{x}</div>)}
   </div>
   <div style={{background:"#fff8ed",border:"1px solid #f0e4d0",padding:14,borderRadius:8,color:"#8e744c",fontSize:11,lineHeight:1.7}}>This is a product preview for hotel workspace “{slug}”. Live hotel information, AI chat and staff requests will be enabled after the workspace is connected to a secure database.</div>
   <p style={{fontSize:10,color:"#98a098",marginTop:30}}>Powered by GuestLoop</p>
   <Link href="/dashboard" style={{fontSize:11,color:"#39705c"}}>Back to workspace ↗</Link>
  </div>
 </main>;
}
