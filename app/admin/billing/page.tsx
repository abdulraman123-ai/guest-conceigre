"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";

type Hotel = {
  id: string; name: string; slug: string; owner_email: string | null;
  plan_code: string; plan_name: string; subscription_status: string;
  provider: string; current_period_start: string; current_period_end: string;
};
type Plan = { plan_code: string; name: string; monthly_price_cents: number; currency: string };
type Invoice = {
  id: string; invoice_number: string; hotel_id: string; hotel_name: string;
  invoice_type: "setup" | "maintenance"; plan_code: string; plan_name: string;
  amount_kobo: number; currency: string; period_start: string; period_end: string;
  due_date: string; status: string; transfer_reference: string | null;
  customer_note: string | null; admin_note: string | null; submitted_at: string | null;
};
type Bank = { bank_name: string; account_name: string; account_number: string; transfer_instructions: string; configured: boolean };

const dateToday = () => new Date().toISOString().slice(0,10);
const dateAfter = (days:number) => {
  const d=new Date();d.setDate(d.getDate()+days);return d.toISOString().slice(0,10);
};
const money = (kobo:number) => new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN",maximumFractionDigits:0}).format((Number(kobo)||0)/100);
const day = (v:string) => v ? new Date(v+"T00:00:00").toLocaleDateString("en-NG",{day:"numeric",month:"short",year:"numeric"}) : "—";

export default function PlatformBillingAdmin() {
  const [checking,setChecking]=useState(true);
  const [isAdmin,setIsAdmin]=useState(false);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [success,setSuccess]=useState("");
  const [hotels,setHotels]=useState<Hotel[]>([]);
  const [plans,setPlans]=useState<Plan[]>([]);
  const [invoices,setInvoices]=useState<Invoice[]>([]);
  const [selectedHotel,setSelectedHotel]=useState("");
  const [bank,setBank]=useState<Bank>({bank_name:"",account_name:"",account_number:"",transfer_instructions:"",configured:false});
  const [operatorEmail,setOperatorEmail]=useState("");
  const [invoiceType,setInvoiceType]=useState<"setup"|"maintenance">("setup");
  const [planCode,setPlanCode]=useState("");
  const [amountNaira,setAmountNaira]=useState("");
  const [periodStart,setPeriodStart]=useState(dateToday());
  const [periodEnd,setPeriodEnd]=useState(dateAfter(30));
  const [dueDate,setDueDate]=useState(dateToday());
  const [invoiceNote,setInvoiceNote]=useState("");

  const chosenPlan=useMemo(()=>plans.find(p=>p.plan_code===planCode)||null,[plans,planCode]);

  async function refresh() {
    setLoading(true);setError("");
    try{
      const db=getSupabase();
      const [hotelResult,invoiceResult,bankResult,planResult]=await Promise.all([
        db.rpc("guestloop_admin_list_hotels"),
        db.rpc("guestloop_admin_list_manual_invoices"),
        db.rpc("guestloop_admin_get_manual_payment_settings"),
        db.from("guestloop_plans").select("plan_code,name,monthly_price_cents,currency").eq("is_active",true).order("display_order")
      ]);
      for(const result of [hotelResult,invoiceResult,bankResult,planResult])if(result.error)throw result.error;
      const hotelData=(hotelResult.data||[]) as Hotel[];
      setHotels(hotelData);setInvoices((invoiceResult.data||[]) as Invoice[]);
      setBank(bankResult.data as Bank);setPlans((planResult.data||[]) as Plan[]);
      setSelectedHotel(current=>current||hotelData[0]?.id||"");
    }catch(cause){setError(cause instanceof Error?cause.message:"Could not refresh the billing admin data.");}
    finally{setLoading(false)}
  }

  useEffect(()=>{
    let active=true;
    async function checkAccess(){
      if(!isSupabaseConfigured()){setChecking(false);setError("Supabase is not configured.");return}
      try{
        const {data,error:rpcError}=await getSupabase().rpc("guestloop_is_platform_admin");
        if(rpcError)throw rpcError;
        if(!active)return;
        setIsAdmin(Boolean(data));
        if(data)void refresh();
      }catch(cause){
        if(active)setError(cause instanceof Error?cause.message:"Could not verify platform administrator access.");
      }finally{
        if(active)setChecking(false);
      }
    }
    void checkAccess();
    return()=>{active=false};
  },[]);

  async function saveBank(event:FormEvent){
    event.preventDefault();setLoading(true);setError("");setSuccess("");
    try{
      const {error:rpcError}=await getSupabase().rpc("guestloop_admin_set_manual_payment_settings",{
        p_bank_name:bank.bank_name,p_account_name:bank.account_name,p_account_number:bank.account_number,
        p_transfer_instructions:bank.transfer_instructions
      });
      if(rpcError)throw rpcError;
      setSuccess("The receiving bank details are saved and visible to hotel owners.");
      await refresh();
    }catch(cause){setError(cause instanceof Error?cause.message:"Could not save the bank details.");}
    finally{setLoading(false)}
  }

  async function addOperator(event:FormEvent){
    event.preventDefault();setLoading(true);setError("");setSuccess("");
    try{
      const {error:rpcError}=await getSupabase().rpc("guestloop_admin_add_operator",{p_email:operatorEmail.trim()});
      if(rpcError)throw rpcError;
      setSuccess("Platform billing access granted. The operator can now sign in and open this admin page.");
      setOperatorEmail("");
    }catch(cause){setError(cause instanceof Error?cause.message:"Could not add the operator.");}
    finally{setLoading(false)}
  }

  async function createInvoice(event:FormEvent){
    event.preventDefault();setLoading(true);setError("");setSuccess("");
    try{
      const {data,error:rpcError}=await getSupabase().rpc("guestloop_admin_create_manual_invoice",{
        p_hotel_id:selectedHotel,p_invoice_type:invoiceType,p_plan_code:planCode,
        p_amount_kobo:Math.round(Number(amountNaira)*100),p_period_start:periodStart,
        p_period_end:periodEnd,p_due_date:dueDate,p_note:invoiceNote
      });
      if(rpcError)throw rpcError;
      setSuccess("Invoice "+(data?.invoice_number||"") +" created. It is now visible in the hotel's Billing page.");
      setInvoiceNote("");
      await refresh();
    }catch(cause){setError(cause instanceof Error?cause.message:"Could not create the invoice.");}
    finally{setLoading(false)}
  }

  async function reviewInvoice(invoice:Invoice,decision:"paid"|"reject"){
    setLoading(true);setError("");setSuccess("");
    try{
      const {data,error:rpcError}=await getSupabase().rpc("guestloop_admin_review_manual_invoice",{
        p_invoice_id:invoice.id,p_decision:decision,
        p_admin_note:decision==="paid"?"Bank transfer verified by GuestLoop administrator.":"Transfer could not be matched. Please check the reference and contact GuestLoop."
      });
      if(rpcError)throw rpcError;
      setSuccess(decision==="paid"?
        "Payment verified. "+invoice.hotel_name+" is active through "+day(data?.service_until||invoice.period_end)+"."
        :"Payment submission rejected. The hotel owner can submit a corrected reference.");
      await refresh();
    }catch(cause){setError(cause instanceof Error?cause.message:"Could not update the invoice.");}
    finally{setLoading(false)}
  }

  if(checking)return <main className="manual-admin-shell"><p>Checking platform access…</p></main>;
  if(!isAdmin)return <main className="manual-admin-shell"><section className="manual-admin-card"><h1>Platform billing</h1><p>This page is restricted to GuestLoop platform operators.</p><Link href="/workspace">Return to workspace</Link></section></main>;

  return <main className="manual-admin-shell">
    <header className="manual-admin-header">
      <div><Link href="/workspace" className="manual-admin-back">Back to workspace</Link><small>GUESTLOOP · PLATFORM ADMIN</small><h1>Bank transfer billing</h1><p>Set the receiving account, invoice each hotel and verify transfers before extending service.</p></div>
      <button type="button" onClick={()=>void refresh()} disabled={loading}>Refresh records</button>
    </header>
    {error&&<div className="manual-admin-alert error" role="alert">{error}</div>}
    {success&&<div className="manual-admin-alert success" role="status">{success}</div>}

    <section className="manual-admin-card">
      <div className="manual-admin-card-heading"><div><small>PAYMENT DESTINATION</small><h2>Receiving bank account</h2></div><span className={bank.configured?"manual-configured":"manual-unconfigured"}>{bank.configured?"PUBLISHED TO HOTEL OWNERS":"NOT CONFIGURED"}</span></div>
      <p>This is the account hotels will transfer their one-time setup fee and recurring monthly maintenance payments to. Enter the actual account details supplied by your friend. GuestLoop does not invent or prefill bank information.</p>
      <form className="manual-admin-form-grid" onSubmit={saveBank}>
        <label>Bank name<input required value={bank.bank_name} onChange={e=>setBank(b=>({...b,bank_name:e.target.value}))} placeholder="Enter the receiving bank"/></label>
        <label>Account holder name<input required value={bank.account_name} onChange={e=>setBank(b=>({...b,account_name:e.target.value}))} placeholder="Exact bank account name"/></label>
        <label>Account number<input required inputMode="numeric" minLength={8} maxLength={20} value={bank.account_number} onChange={e=>setBank(b=>({...b,account_number:e.target.value.replace(/[^0-9]/g,"")}))} placeholder="Enter the real account number"/></label>
        <label className="manual-admin-full">Payment instructions<textarea rows={2} value={bank.transfer_instructions} onChange={e=>setBank(b=>({...b,transfer_instructions:e.target.value}))} placeholder="Ask customers to use their invoice number as the transfer narration."/></label>
        <button type="submit" className="manual-admin-primary" disabled={loading}>Save bank details</button>
      </form>
    </section>

    <section className="manual-admin-card">
      <div className="manual-admin-card-heading"><div><small>TEAM ACCESS</small><h2>Add your friend as a billing operator</h2></div></div>
      <p>Your friend must first create a GuestLoop account. Enter the exact email used for that account to grant access to this admin page.</p>
      <form className="manual-admin-operator" onSubmit={addOperator}>
        <input type="email" required value={operatorEmail} onChange={e=>setOperatorEmail(e.target.value)} placeholder="Friend's registered GuestLoop email"/>
        <button type="submit" className="manual-admin-secondary" disabled={loading}>Grant admin access</button>
      </form>
    </section>

    <section className="manual-admin-card">
      <div className="manual-admin-card-heading"><div><small>ISSUE A PAYMENT REQUEST</small><h2>Create hotel invoice</h2></div></div>
      <p>Use a custom amount for the one-time setup. Maintenance invoices should use the hotel's agreed monthly plan and service dates.</p>
      <form className="manual-admin-form-grid" onSubmit={createInvoice}>
        <label>Hotel<select required value={selectedHotel} onChange={e=>setSelectedHotel(e.target.value)}><option value="">Select a hotel</option>{hotels.map(h=><option key={h.id} value={h.id}>{h.name} · {h.owner_email||"No owner email"}</option>)}</select></label>
        <label>Invoice type<select value={invoiceType} onChange={e=>{const v=e.target.value as "setup"|"maintenance";setInvoiceType(v);if(v==="maintenance"&&chosenPlan)setAmountNaira(String(chosenPlan.monthly_price_cents/100));}}><option value="setup">One-time setup</option><option value="maintenance">Monthly maintenance</option></select></label>
        <label>Plan after payment<select required value={planCode} onChange={e=>{const code=e.target.value;setPlanCode(code);const p=plans.find(x=>x.plan_code===code);if(p&&invoiceType==="maintenance")setAmountNaira(String(p.monthly_price_cents/100));}}><option value="">Choose plan</option>{plans.filter(p=>p.plan_code!=="free").map(p=><option key={p.plan_code} value={p.plan_code}>{p.name} · {money(p.monthly_price_cents)}/month</option>)}</select></label>
        <label>Invoice amount (NGN)<input required type="number" min="1" step="1" value={amountNaira} onChange={e=>setAmountNaira(e.target.value)} placeholder="Enter agreed setup or maintenance amount"/></label>
        <label>Service starts<input required type="date" value={periodStart} onChange={e=>setPeriodStart(e.target.value)}/></label>
        <label>Service ends<input required type="date" min={periodStart} value={periodEnd} onChange={e=>setPeriodEnd(e.target.value)}/></label>
        <label>Payment due date<input required type="date" value={dueDate} onChange={e=>setDueDate(e.target.value)}/></label>
        <label className="manual-admin-full">Invoice note<input value={invoiceNote} onChange={e=>setInvoiceNote(e.target.value)} maxLength={1000} placeholder="Describe the agreed build, setup or monthly maintenance scope"/></label>
        <button type="submit" className="manual-admin-primary" disabled={loading||!selectedHotel||!planCode||Number(amountNaira)<=0}>Create invoice</button>
      </form>
    </section>

    <section className="manual-admin-card">
      <div className="manual-admin-card-heading"><div><small>HOTEL ACCOUNTS</small><h2>Customer service periods</h2></div><span>{hotels.length} hotels</span></div>
      <div className="manual-admin-table-wrap"><table className="manual-admin-table"><thead><tr><th>Hotel</th><th>Owner account</th><th>Plan</th><th>Service until</th><th>Status</th></tr></thead><tbody>
        {hotels.map(h=><tr key={h.id}><td>{h.name}</td><td>{h.owner_email||"Not available"}</td><td>{h.plan_name||h.plan_code||"—"}</td><td>{day(h.current_period_end)}</td><td>{h.current_period_end<dateToday()?"Renewal due":h.subscription_status}</td></tr>)}
      </tbody></table></div>
    </section>

    <section className="manual-admin-card">
      <div className="manual-admin-card-heading"><div><small>TRANSFER VERIFICATION</small><h2>Invoices and submitted payments</h2></div><span>{invoices.filter(i=>i.status==="payment_submitted").length} awaiting verification</span></div>
      <div className="manual-admin-invoices">
        {invoices.length===0?<p>No invoices have been created yet.</p>:invoices.map(invoice=><article className="manual-admin-invoice" key={invoice.id}>
          <div><small>{invoice.invoice_type==="setup"?"ONE-TIME SETUP":"MONTHLY MAINTENANCE"} · {invoice.invoice_number}</small><h3>{invoice.hotel_name}</h3><strong>{money(invoice.amount_kobo)}</strong><p>Plan: {invoice.plan_name} · Service: {day(invoice.period_start)} to {day(invoice.period_end)} · Due: {day(invoice.due_date)}</p></div>
          <div className="manual-admin-invoice-status"><span className={"manual-invoice-status "+invoice.status}>{invoice.status.replaceAll("_"," ")}</span>{invoice.transfer_reference&&<small>Ref: {invoice.transfer_reference}</small>}{invoice.customer_note&&<small>{invoice.customer_note}</small>}{invoice.admin_note&&<small>{invoice.admin_note}</small>}
            {invoice.status==="payment_submitted"&&<div className="manual-admin-review"><button type="button" className="manual-admin-primary" onClick={()=>void reviewInvoice(invoice,"paid")} disabled={loading}>Verify payment</button><button type="button" className="manual-admin-reject" onClick={()=>void reviewInvoice(invoice,"reject")} disabled={loading}>Reject</button></div>}
          </div>
        </article>)}
      </div>
    </section>
    <footer className="manual-admin-footer"><Link href="/workspace">Return to GuestLoop</Link><span>Only confirmed transfers should be marked as paid.</span></footer>
  </main>;
}
