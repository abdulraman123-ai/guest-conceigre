"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase";

type Bank = {
  bank_name: string;
  account_name: string;
  account_number: string;
  transfer_instructions: string;
  configured: boolean;
};

type Invoice = {
  id: string;
  invoice_number: string;
  invoice_type: "setup" | "maintenance";
  plan_code: string;
  plan_name: string;
  amount_kobo: number;
  currency: string;
  period_start: string;
  period_end: string;
  due_date: string;
  status: "awaiting_transfer" | "payment_submitted" | "paid" | "rejected" | "cancelled";
  transfer_reference: string | null;
  customer_note: string | null;
  admin_note: string | null;
  created_at: string;
};

type Context = {
  is_platform_admin: boolean;
  bank: Bank;
  invoices: Invoice[];
};

const money = (kobo: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format((Number(kobo) || 0) / 100);

const day = (value: string) => {
  if (!value) return "Not set";
  const parsed = new Date(value + "T00:00:00");
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
};

const label = (status: Invoice["status"]) => ({
  awaiting_transfer: "Awaiting transfer",
  payment_submitted: "Transfer submitted",
  paid: "Paid and verified",
  rejected: "Needs a new submission",
  cancelled: "Cancelled",
}[status]);

export default function ManualBillingPanel({
  hotelId,
  planSummary,
}: {
  hotelId: string;
  planSummary: any;
}) {
  const [context, setContext] = useState<Context | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [references, setReferences] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    if (!hotelId) return;
    setLoading(true);
    setError("");
    try {
      const { data, error: rpcError } = await getSupabase().rpc("guestloop_get_manual_billing_context", {
        p_hotel_id: hotelId,
      });
      if (rpcError) throw rpcError;
      setContext(data as Context);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load bank-transfer billing.");
    } finally {
      setLoading(false);
    }
  }, [hotelId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function requestMaintenanceInvoice() {
    if (busy) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const { data, error: rpcError } = await getSupabase().rpc("guestloop_request_manual_maintenance_invoice", {
        p_hotel_id: hotelId,
      });
      if (rpcError) throw rpcError;
      setSuccess(data?.created
        ? "Maintenance invoice created. Transfer to the account below, then submit the reference."
        : "You already have an open maintenance invoice. Use the invoice below.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create a maintenance invoice.");
    } finally {
      setBusy(false);
    }
  }

  async function submitTransfer(event: FormEvent, invoice: Invoice) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const { error: rpcError } = await getSupabase().rpc("guestloop_submit_manual_transfer", {
        p_invoice_id: invoice.id,
        p_transfer_reference: references[invoice.id] || "",
        p_customer_note: notes[invoice.id] || "",
      });
      if (rpcError) throw rpcError;
      setSuccess("Transfer submitted for verification. Your service period changes after the payment is confirmed.");
      setReferences((current) => ({ ...current, [invoice.id]: "" }));
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not submit the bank transfer.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="manual-billing-panel">
      <div className="manual-billing-heading">
        <div>
          <small>GUESTLOOP BILLING</small>
          <h2>Bank transfer in Nigerian naira</h2>
          <p>Setup is billed once. Ongoing service, hosting and maintenance are renewed monthly.</p>
        </div>
        <span className="manual-payment-badge">MANUAL PAYMENT</span>
      </div>

      {error && <div className="manual-billing-alert error" role="alert">{error}</div>}
      {success && <div className="manual-billing-alert success" role="status">{success}</div>}

      <div className="manual-bank-card">
        <div className="manual-bank-title"><b>Transfer to this account</b><span>NGN bank transfer</span></div>
        {loading ? (
          <p className="manual-muted">Loading payment instructions…</p>
        ) : context?.bank?.configured ? (
          <>
            <div className="manual-bank-grid">
              <div><small>BANK</small><b>{context.bank.bank_name}</b></div>
              <div><small>ACCOUNT NAME</small><b>{context.bank.account_name}</b></div>
              <div className="manual-bank-number"><small>ACCOUNT NUMBER</small><b>{context.bank.account_number}</b>
                <button type="button" className="manual-copy" onClick={() => {
                  void navigator.clipboard?.writeText(context.bank.account_number);
                  setSuccess("Account number copied.");
                }}>Copy account number</button>
              </div>
            </div>
            {context.bank.transfer_instructions && <p className="manual-bank-instructions">{context.bank.transfer_instructions}</p>}
          </>
        ) : (
          <div className="manual-bank-missing">
            <b>Bank details are not published yet.</b>
            <p>The GuestLoop administrator is adding the receiving account. Do not transfer money to an unverified personal account. Contact GuestLoop for the official invoice and bank details.</p>
          </div>
        )}
      </div>

      <div className="manual-billing-summary">
        <div><small>CURRENT PLAN</small><b>{planSummary?.plan_name || "Loading…"}</b></div>
        <div><small>MONTHLY MAINTENANCE</small><b>{planSummary?.monthly_price_cents ? money(planSummary.monthly_price_cents) : "Setup required"}</b></div>
        <div><small>SERVICE UNTIL</small><b>{day(planSummary?.current_period_end || "")}</b></div>
        <div><small>STATUS</small><b>{planSummary?.status === "past_due" ? "Renewal due" : planSummary?.status || "Loading…"}</b></div>
      </div>

      <div className="manual-billing-actions">
        <div>
          <b>Monthly maintenance</b>
          <p>Request your next invoice, transfer the amount, and submit the bank reference. The GuestLoop team verifies it before extending the service period.</p>
        </div>
        <button type="button" className="action-button" disabled={busy || loading || planSummary?.plan_code === "free" || !context?.bank?.configured} onClick={requestMaintenanceInvoice}>
          {busy ? "Processing…" : "Request maintenance invoice"}
        </button>
      </div>

      <div className="manual-invoices-title"><h3>Invoices for this hotel</h3><button type="button" onClick={() => void load()} disabled={loading}>Refresh</button></div>
      {loading ? <p className="manual-muted">Loading invoices…</p> : !context?.invoices?.length ? (
        <div className="manual-empty">No invoices have been issued for this hotel yet. Setup invoices are issued by GuestLoop after the scope and setup price are agreed.</div>
      ) : (
        <div className="manual-invoice-list">
          {context.invoices.map((invoice) => (
            <article className="manual-invoice" key={invoice.id}>
              <div className="manual-invoice-top">
                <div><small>{invoice.invoice_type === "setup" ? "ONE-TIME SETUP" : "MONTHLY MAINTENANCE"}</small><b>{invoice.invoice_number}</b></div>
                <span className={"manual-invoice-status " + invoice.status}>{label(invoice.status)}</span>
              </div>
              <div className="manual-invoice-amount">{money(invoice.amount_kobo)}</div>
              <p className="manual-invoice-period">Service period: {day(invoice.period_start)} to {day(invoice.period_end)} · Due {day(invoice.due_date)}</p>
              {invoice.admin_note && <p className="manual-invoice-note">{invoice.admin_note}</p>}
              {invoice.transfer_reference && <p className="manual-invoice-period">Transfer reference: {invoice.transfer_reference}</p>}
              {(invoice.status === "awaiting_transfer" || invoice.status === "rejected") && (
                <form className="manual-transfer-form" onSubmit={(event) => void submitTransfer(event, invoice)}>
                  <label>Bank transfer reference
                    <input required minLength={3} maxLength={200} value={references[invoice.id] || ""} onChange={(event) => setReferences((current) => ({ ...current, [invoice.id]: event.target.value }))} placeholder="Enter the reference shown by your bank" />
                  </label>
                  <label>Optional note
                    <input maxLength={1000} value={notes[invoice.id] || ""} onChange={(event) => setNotes((current) => ({ ...current, [invoice.id]: event.target.value }))} placeholder="Transfer date or payment note" />
                  </label>
                  <button type="submit" disabled={busy || !context?.bank?.configured}>{busy ? "Submitting…" : "I have transferred the money"}</button>
                </form>
              )}
              {invoice.status === "payment_submitted" && <p className="manual-submitted-note">Your transfer is awaiting manual verification. Keep your bank receipt.</p>}
              {invoice.status === "paid" && <p className="manual-paid-note">Payment verified. The service period above is active.</p>}
            </article>
          ))}
        </div>
      )}

      {context?.is_platform_admin && (
        <div className="manual-admin-link">
          <span>Managing GuestLoop billing?</span>
          <Link href="/admin/billing">Open platform billing admin</Link>
        </div>
      )}
    </section>
  );
}
