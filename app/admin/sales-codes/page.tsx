"use client";

// Sales codes and salesperson wallets (Provider feature guide, 5 Nov 2026 — "Salesperson code programme").
// Customer: 50% off the first eligible monthly payment. Salesperson: 10% of the actual amount paid on the first
// payment and each successful monthly renewal. Wallet: Pending → Available → Paid out; refunds reverse commission.
// Billing is still simulated (no card is charged); these records show what each payment would be.

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface Wallet { pending: number; available: number; paidOut: number; reversed: number }
interface SalesCode { id: string; code: string; salespersonName: string; salespersonEmail: string | null; active: boolean; createdAt: string; wallet: Wallet }
interface Payment { id: string; kind: string; amountPaidAud: string | number; listAmountAud: string | number; status: string; createdAt: string; code: string | null }
interface Commission { id: string; salesCodeId: string; paymentId: string; amountAud: string | number; status: string; createdAt: string; payment: Payment | null }

const money = (v: number | string) => `$${Number(v).toFixed(2)}`;
const STATUS_CLS: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800", AVAILABLE: "bg-blue-100 text-blue-700",
  PAID_OUT: "bg-green-100 text-green-700", REVERSED: "bg-slate-100 text-slate-600",
};

export default function SalesCodesPage() {
  const [codes, setCodes] = useState<SalesCode[]>([]);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [filter, setFilter] = useState<string>("");
  const [form, setForm] = useState({ code: "", salespersonName: "", salespersonEmail: "" });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [c, m] = await Promise.all([
        api.get<{ codes: SalesCode[] }>("/admin/sales-codes"),
        api.get<{ commissions: Commission[] }>(`/admin/sales-commissions${filter ? `?salesCodeId=${encodeURIComponent(filter)}` : ""}`),
      ]);
      setCodes(c.codes ?? []); setCommissions(m.commissions ?? []);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load sales codes"); }
  }, [filter]);
  useEffect(() => { void load(); }, [load]);

  async function act(key: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(key); setError(null); setNotice(null);
    try { await fn(); setNotice(ok); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Something went wrong"); }
    finally { setBusy(null); }
  }

  const codeName = (id: string) => codes.find((c) => c.id === id)?.code ?? "—";
  const inp = "h-10 w-full rounded-md border border-slate-200 px-3 text-sm";

  return (
    <>
      <PageHeader title="Sales codes" description="Salesperson codes, commission wallets and payment reversals. Billing is simulated until Stripe is connected." />
      <div className="container-page space-y-6 py-8">
        {error && <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {notice && <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}

        <Card>
          <CardContent className="space-y-3 p-5">
            <p className="m-0 font-semibold text-slate-900">New sales code</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <input className={inp} placeholder="Code, e.g. SALES10" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} />
              <input className={inp} placeholder="Salesperson name" value={form.salespersonName} onChange={(e) => setForm({ ...form, salespersonName: e.target.value })} />
              <input className={inp} placeholder="Salesperson email (optional)" value={form.salespersonEmail} onChange={(e) => setForm({ ...form, salespersonEmail: e.target.value })} />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button size="sm" disabled={busy === "create"} onClick={() => void act("create", () => api.post("/admin/sales-codes", form), `Sales code ${form.code} created.`).then(() => setForm({ code: "", salespersonName: "", salespersonEmail: "" }))}>Create code</Button>
              <Button size="sm" variant="outline" disabled={busy === "renew"} onClick={() => void act("renew", () => api.post("/admin/billing/run-renewals", {}), "Simulated monthly renewals processed.")}>Run simulated renewals now</Button>
              <p className="m-0 text-xs text-slate-500">Customer gets 50% off the first monthly payment; salesperson earns 10% of each successful payment. Annual plans, Shift Pass and Pay-as-you-go are excluded.</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-200 bg-slate-50">
                  <tr>{["Code", "Salesperson", "Pending", "Available", "Paid out", "Reversed", "Status", ""].map((h) => <th key={h} className="px-4 py-3 text-left font-medium text-slate-600">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {codes.length === 0 ? <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-500">No sales codes yet.</td></tr> : codes.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3 font-semibold">{c.code}</td>
                      <td className="px-4 py-3">{c.salespersonName}{c.salespersonEmail ? <span className="block text-xs text-slate-500">{c.salespersonEmail}</span> : null}</td>
                      <td className="px-4 py-3">{money(c.wallet.pending)}</td>
                      <td className="px-4 py-3">{money(c.wallet.available)}</td>
                      <td className="px-4 py-3">{money(c.wallet.paidOut)}</td>
                      <td className="px-4 py-3">{money(c.wallet.reversed)}</td>
                      <td className="px-4 py-3">{c.active ? "Active" : "Inactive"}</td>
                      <td className="space-x-2 whitespace-nowrap px-4 py-3 text-right">
                        <Button size="sm" variant="outline" onClick={() => setFilter(filter === c.id ? "" : c.id)}>{filter === c.id ? "All history" : "History"}</Button>
                        <Button size="sm" variant="outline" disabled={busy === c.id} onClick={() => void act(c.id, () => api.patch(`/admin/sales-codes/${c.id}`, { active: !c.active }), `${c.code} ${c.active ? "deactivated" : "activated"}.`)}>{c.active ? "Deactivate" : "Activate"}</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-0">
            <p className="m-0 border-b border-slate-100 px-4 py-3 font-semibold text-slate-900">Commission history{filter ? ` · ${codeName(filter)}` : ""}</p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-200 bg-slate-50">
                  <tr>{["Date", "Code", "Payment", "Customer paid", "Commission", "Status", ""].map((h) => <th key={h} className="px-4 py-3 text-left font-medium text-slate-600">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {commissions.length === 0 ? <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">No commission yet.</td></tr> : commissions.map((m) => (
                    <tr key={m.id}>
                      <td className="px-4 py-3">{new Date(m.createdAt).toLocaleDateString("en-AU")}</td>
                      <td className="px-4 py-3">{codeName(m.salesCodeId)}</td>
                      <td className="px-4 py-3">{m.payment ? `${m.payment.kind === "RENEWAL" ? "Renewal" : "First payment"}${m.payment.status === "REFUNDED" ? " · refunded" : ""}` : "—"}</td>
                      <td className="px-4 py-3">{m.payment ? money(m.payment.amountPaidAud) : "—"}</td>
                      <td className="px-4 py-3 font-semibold">{money(m.amountAud)}</td>
                      <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_CLS[m.status] ?? ""}`}>{m.status.replace("_", " ").toLowerCase()}</span></td>
                      <td className="space-x-2 whitespace-nowrap px-4 py-3 text-right">
                        {m.status === "PENDING" && <Button size="sm" variant="outline" disabled={busy === m.id} onClick={() => void act(m.id, () => api.patch(`/admin/sales-commissions/${m.id}`, { status: "AVAILABLE" }), "Commission marked available.")}>Mark available</Button>}
                        {m.status === "AVAILABLE" && <Button size="sm" variant="outline" disabled={busy === m.id} onClick={() => void act(m.id, () => api.patch(`/admin/sales-commissions/${m.id}`, { status: "PAID_OUT" }), "Commission marked paid out.")}>Mark paid out</Button>}
                        {m.payment && m.payment.status !== "REFUNDED" && <Button size="sm" variant="outline" disabled={busy === `r${m.id}`} onClick={() => { if (window.confirm("Record this payment as refunded? Its commission will be reversed.")) void act(`r${m.id}`, () => api.post(`/admin/subscription-payments/${m.paymentId}/refund`, {}), "Payment refunded; commission reversed."); }}>Refund payment</Button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
        <p className="text-xs text-slate-500">Settlement timing and tax calculation for payouts are still to be configured.</p>
      </div>
    </>
  );
}
