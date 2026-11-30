"use client";

// Support Coordinator checkout review (SC feature guide, 27 Oct 2026):
//  • choose automatic renewal or a single term (a single term ends at the paid-through date);
//  • a recognised referral or sales code gives 50% off the first eligible monthly Pro payment only — renewals
//    return to the full price; codes don't stack; annual plans, passes and add-ons are excluded;
//  • a failed payment creates no receipt, entitlement or deduction.
// Billing is simulated until Stripe is connected; nothing is charged.

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { ModalShell } from "@/components/jobs/post/shared";

interface Plan { id: string; key: string; name: string; amountAud: number | string; isAddOn?: boolean }
interface Quote { listAmountAud: number; discountAud: number; amountDueAud: number; offer: { source: string; code: string; label: string } | null; offerEligiblePlan: boolean; note: string | null }

const money = (v: number | string) => `$${Number(v).toFixed(2)}`;
const yearly = (k: string) => k.endsWith("_ANNUAL");

export function CoordinatorCheckout({ plan, label, onClose, onDone }: { plan: Plan; label: string; onClose: () => void; onDone: (msg: string) => void }) {
  const [renewal, setRenewal] = useState<"AUTO" | "SINGLE">("AUTO");
  const [code, setCode] = useState("");
  const [applied, setApplied] = useState<string | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [outcome, setOutcome] = useState<"APPROVED" | "DECLINED">("APPROVED");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [codeMsg, setCodeMsg] = useState<string | null>(null);
  const isAddOn = !!plan.isAddOn;
  const annual = yearly(plan.key);

  useEffect(() => {
    api.post<{ quote: Quote }>("/subscriptions/quote", { planId: plan.id }).then((r) => setQuote(r.quote)).catch(() => setQuote(null));
  }, [plan.id]);

  async function applyCode() {
    setErr(null); setCodeMsg(null);
    if (!code.trim()) { setErr("Enter a referral or sales code first."); return; }
    try {
      const r = await api.post<{ quote: Quote }>("/subscriptions/quote", { planId: plan.id, code: code.trim() });
      setQuote(r.quote); setApplied(code.trim()); setCodeMsg(r.quote.offer?.label ?? "Code applied.");
    } catch (e) { setApplied(null); setErr(e instanceof Error ? e.message : "That code can't be used."); }
  }

  async function confirm() {
    setBusy(true); setErr(null);
    if (outcome === "DECLINED") { setErr("Demo payment declined. Nothing was charged, no receipt was created and your access is unchanged."); setBusy(false); return; }
    try {
      if (isAddOn) {
        const r = await api.post<{ subscription: { id: string } }>("/subscriptions/add-on", { planId: plan.id });
        if (renewal === "SINGLE" && r.subscription?.id) await api.post(`/subscriptions/add-on/${r.subscription.id}/cancel`, {});
      } else {
        await api.post("/subscriptions/activate", { planId: plan.id, ...(applied ? { code: applied } : {}) });
        if (renewal === "SINGLE") await api.post("/subscriptions/cancel", {});
      }
      onDone(`${label} is active${renewal === "SINGLE" ? " for a single term — it won't renew" : " and renews automatically"}.${quote && quote.discountAud > 0 ? ` You paid ${money(quote.amountDueAud)} today; renewals are ${money(plan.amountAud)}.` : ""}`);
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not complete the purchase."); setBusy(false); }
  }

  const due = quote?.amountDueAud ?? Number(plan.amountAud);
  return (
    <ModalShell title="Checkout review" onClose={onClose}>
      <div className="space-y-4 px-6 py-5 text-sm text-slate-700">
        <p className="m-0 rounded-lg border border-brand-200 bg-brand-50/60 px-4 py-3 text-brand-700">Simulated checkout — no real charge. Do not enter card details.</p>
        <p className="m-0 font-semibold text-slate-900">{label} · {annual ? "annual" : "monthly"}{isAddOn ? " · requires active Pro" : ""}</p>
        <div className="rounded-xl border border-slate-200 px-5 py-4">
          <p className="m-0 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Total today (AUD, incl. GST)</p>
          <p className="m-0 mt-1 text-3xl font-extrabold text-slate-900">{money(due)}</p>
          {quote && quote.discountAud > 0 && <p className="m-0 mt-1 font-semibold text-emerald-700">{quote.offer?.label} · was {money(quote.listAmountAud)}. Renewals return to {money(plan.amountAud)}.</p>}
          {quote?.note && <p className="m-0 mt-1 text-slate-600">{quote.note}</p>}
        </div>
        <fieldset className="m-0 space-y-2 border-0 p-0">
          <legend className="mb-1 font-semibold text-slate-900">Renewal</legend>
          <label className="flex items-start gap-2"><input type="radio" className="mt-1" checked={renewal === "AUTO"} onChange={() => setRenewal("AUTO")} />Automatic renewal — renews {annual ? "yearly" : "monthly"} until you cancel; access continues to the paid-through date.</label>
          <label className="flex items-start gap-2"><input type="radio" className="mt-1" checked={renewal === "SINGLE"} onChange={() => setRenewal("SINGLE")} />Single term — one {annual ? "year" : "month"} only; it won&apos;t renew. Existing matters stay accessible after it ends.</label>
        </fieldset>
        {!isAddOn && !annual && (
          <div>
            <label className="font-semibold text-slate-900">Referral or sales code (optional)</label>
            <div className="mt-1 flex gap-2">
              <input className="h-10 flex-1 rounded-lg border border-slate-200 px-3" value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setApplied(null); setCodeMsg(null); }} />
              <button type="button" className="h-10 rounded-lg border border-slate-200 px-4 font-semibold" onClick={() => void applyCode()}>Apply</button>
            </div>
            {codeMsg && <p className="m-0 mt-2 text-emerald-700">{codeMsg}</p>}
            <p className="m-0 mt-1 text-xs text-slate-500">50% off the first eligible monthly Pro payment only. Codes don&apos;t stack. Annual plans, passes and add-ons are excluded.</p>
          </div>
        )}
        <div>
          <label className="font-semibold text-slate-900">Demo payment outcome</label>
          <select className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" value={outcome} onChange={(e) => setOutcome(e.target.value as "APPROVED" | "DECLINED")}>
            <option value="APPROVED">Approved</option><option value="DECLINED">Declined</option>
          </select>
        </div>
        <p className="m-0 text-xs text-slate-500">Platform receipts cover subscriptions and passes only. Support service fees are arranged outside Shiftify.</p>
        <label className="flex items-start gap-2 text-slate-900"><input type="checkbox" className="mt-1" checked={agree} onChange={(e) => setAgree(e.target.checked)} />I authorise this simulated purchase and accept the displayed price, term and renewal choice.</label>
        {err && <p className="m-0 text-red-600">{err}</p>}
      </div>
      <div className="flex justify-between border-t border-slate-100 px-6 py-4">
        <button type="button" className="h-10 rounded-lg border border-slate-200 px-4 font-semibold" onClick={onClose}>Back</button>
        <button type="button" className="h-10 rounded-lg bg-[#c91355] px-4 font-semibold text-white disabled:opacity-50" disabled={!agree || busy} onClick={() => void confirm()}>{busy ? "Completing…" : `Pay ${money(due)}`}</button>
      </div>
    </ModalShell>
  );
}
