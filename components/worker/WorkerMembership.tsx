"use client";

// Support Worker demo "Membership": three plan cards (Free account, Shiftify Basic, Shift Pass), Billing and renewal
// (Billing history, Update payment method, Cancel renewal popups), the referral or sales code, and "Why stay connected?".
// Choose Basic asks monthly or annual, then every purchase shows "Review Shiftify access" before it happens.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { Portal } from "@/components/ui/portal";
import { WorkerAccessStrip } from "@/components/worker/WorkerAccess";
import { BillingHistoryCard } from "@/components/subscription/BillingHistoryCard";

interface Plan { id: string; key: string; name: string; amountAud: number | string; isAddOn?: boolean }
interface Quote { discountAud: number; amountDueAud: number; offer: { code: string } | null }
interface Sub { id: string; currentPeriodEnd: string | null; cancelledAt: string | null; plan: Plan }
type Purchase = { kind: "basic" | "annual" | "pass"; plan?: Plan };

const money = (v: number | string) => `$${Number(v).toFixed(2)}`;
const date = (v: string | null) => (v ? new Date(v).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }) : "the end of the paid period");

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Portal><div className="pd-modal-backdrop" onClick={onClose}><div role="dialog" aria-modal="true" aria-label={title} className="pd-modal" onClick={(e) => e.stopPropagation()}>
      <div className="pd-modal-head"><div><h2>{title}</h2></div><button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button></div>
      <div className="pd-modal-body">{children}</div>
    </div></div></Portal>
  );
}

export function WorkerMembership() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subs, setSubs] = useState<Sub[]>([]);
  const [dialog, setDialog] = useState<null | "billing" | "history" | "payment" | "cancel">(null);
  const [purchase, setPurchase] = useState<Purchase | null>(null);
  const [code, setCode] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [p, s] = await Promise.all([
      api.get<{ plans: Plan[] }>("/subscriptions/plans?role=SUPPORT_WORKER").catch(() => ({ plans: [] as Plan[] })),
      api.get<{ subscriptions: Sub[] }>("/subscriptions/me/all").catch(() => ({ subscriptions: [] as Sub[] })),
    ]);
    setPlans(p.plans ?? []); setSubs(s.subscriptions ?? []);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const monthly = plans.find((p) => p.key === "WORKER_BASIC");
  const annual = plans.find((p) => p.key === "WORKER_BASIC_ANNUAL");
  const base = subs.find((s) => !s.plan.isAddOn && s.plan.key.startsWith("WORKER_BASIC")) ?? null;
  // A saved code comes back from the account, so it is still there after a reload.
  const monthlyId = monthly?.id;
  useEffect(() => {
    if (!monthlyId) return;
    api.post<{ savedCode?: string | null }>("/subscriptions/quote", { planId: monthlyId })
      .then((r) => setCode((c) => c || r.savedCode || "")).catch(() => {});
  }, [monthlyId]);

  async function run(fn: () => Promise<unknown>, text: string) {
    setBusy(true); setMsg(null);
    try { await fn(); setDialog(null); setPurchase(null); setMsg({ ok: true, text }); await load(); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "That didn't work" }); }
    finally { setBusy(false); }
  }
  function confirmPurchase() {
    if (!purchase) return;
    if (purchase.kind === "pass") return run(() => api.post("/subscriptions/shift-pass", {}), "Shift Pass purchased. It is applied to your next public Connect.");
    return run(() => api.post("/subscriptions/activate", { planId: purchase.plan!.id, ...(quote?.offer ? { code: quote.offer.code } : {}) }), "Shiftify Basic is now active.");
  }
  function getQuote(planId: string, entered?: string) {
    setQuoteError(null);
    api.post<{ quote: Quote }>("/subscriptions/quote", { planId, ...(entered ? { code: entered } : {}) })
      .then((r) => setQuote(r.quote))
      .catch((e) => { setQuote(null); setQuoteError(e instanceof Error ? e.message : "Could not apply the code"); });
  }
  // A new review starts unticked; a monthly Basic review shows any offer already on the account or typed on this page.
  useEffect(() => {
    setAgreed(false); setQuote(null); setQuoteError(null);
    if (purchase?.kind === "basic" && purchase.plan) getQuote(purchase.plan.id, code.trim() || undefined);
  }, [purchase]); // eslint-disable-line react-hooks/exhaustive-deps

  const card = (eyebrow: string, title: string, price: ReactNode, items: string[], action: ReactNode, featured = false) => (
    <section className={`rounded-xl border bg-white p-5 ${featured ? "border-[#c91355]" : "border-[#e4e6ed]"}`}>
      <span className="text-xs font-bold uppercase tracking-wide text-[#c91355]">{eyebrow}</span>
      <h2 className="m-0 mt-1 text-lg font-extrabold text-[#17181d]">{title}</h2>
      <div className="mt-1 text-2xl font-extrabold text-[#17181d]">{price}</div>
      <ul className="my-3 space-y-1 pl-5 text-sm text-[#555a68]">{items.map((i) => <li key={i}>{i}</li>)}</ul>
      {action}
    </section>
  );

  return (
    <>
      <PageHeader title="Membership" description="Choose ongoing access or a single Shift Pass." />
      <div className="ws-page">
        {msg && <p className={`mb-4 rounded-md border px-4 py-3 text-sm ${msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}>{msg.text}</p>}
        <WorkerAccessStrip />
        <div className="mb-5 grid gap-4 lg:grid-cols-3">
          {card("Introductory", "Free account", "$0", ["10 public Connect actions, once only", "No expiry or monthly reset", "Browse and save requests", "Existing conversations and support stay accessible"], <Link href="/jobs" className="pd-btn">Browse requests</Link>)}
          {card("Ongoing access", "Shiftify Basic", <>{money(monthly?.amountAud ?? 49.99)}<small className="text-sm font-normal text-[#69707e]"> / month</small></>,
            [`Or ${money(annual?.amountAud ?? 389.92)}/year`, "Unlimited eligible public Connect actions", "My Schedule and Available Now", "Profile discovery and matching notifications", "Messaging and eligible invitations"],
            <button type="button" className="pd-btn pd-btn-primary" onClick={() => (base ? setDialog("cancel") : setDialog("billing"))}>{base ? "Manage Basic" : "Choose Basic"}</button>, true)}
          {card("Occasional use", "Shift Pass", <>$9.99<small className="text-sm font-normal text-[#69707e]"> / use</small></>, ["One additional public Connect action", "No subscription needed", "Used only on successful submission", "Resulting conversation stays accessible"],
            <button type="button" className="pd-btn" onClick={() => setPurchase({ kind: "pass" })}>Buy Shift Pass</button>)}
        </div>

        <section className="pd-panel"><div className="pd-panel-head"><h2>Billing and renewal</h2></div>
          <div className="p-6">
            <p className="m-0 text-sm">Current access: {base ? "Shiftify Basic" : "Free / Pay as you go"}.</p>
            <p className="m-0 mt-1 text-sm text-[#555a68]">{base ? (base.cancelledAt ? `Renewal cancelled · Access until ${date(base.currentPeriodEnd)}` : `Renews ${date(base.currentPeriodEnd)}`) : "Manage your Shiftify platform subscription here."}</p>
            <div className="pd-buttons mt-3">
              <button type="button" className="pd-btn" onClick={() => setDialog("history")}>Billing history</button>
              <button type="button" className="pd-btn" onClick={() => setDialog("payment")}>Update payment method</button>
              {base && !base.cancelledAt && <button type="button" className="pd-btn" style={{ color: "#da2950", borderColor: "#da2950" }} onClick={() => setDialog("cancel")}>Cancel renewal</button>}
            </div>
          </div>
        </section>

        {!base && (
          <section className="pd-panel"><div className="pd-panel-head"><h2>Referral or sales code</h2></div>
            <div className="p-6">
              <p className="m-0 text-sm text-[#555a68]">Apply one valid code at your first monthly Basic checkout: 50% off that payment, then normal-price renewal. Annual plans and Shift Pass are excluded.</p>
              <label className="pd-form-field mt-3">Referral or sales code (optional)<input value={code} onChange={(e) => setCode(e.target.value)} /></label>
              <button type="button" className="pd-btn" disabled={busy || !code.trim() || !monthly} onClick={() => run(() => api.post("/subscriptions/quote", { planId: monthly!.id, code: code.trim(), save: true }), "Code saved. It will be applied at your first monthly Basic checkout.")}>Save code</button>
            </div>
          </section>
        )}

        <section className="pd-panel"><div className="pd-panel-head"><h2>Why stay connected?</h2></div>
          <div className="grid gap-4 p-6 md:grid-cols-3">
            {[["One profile. Easier connections.", "Use saved services, checks, preferences and rates instead of repeating an application questionnaire."],
              ["Become discoverable.", "Publish profile visibility and general availability so eligible users can invite you."],
              ["Keep your work together.", "Track discussions, confirmations, upcoming support and completion records in one workspace."]].map(([h, p]) => (
              <div key={h}><h3 className="m-0 text-[15px] font-bold text-[#17181d]">{h}</h3><p className="m-0 mt-1 text-sm text-[#555a68]">{p}</p></div>
            ))}
          </div>
        </section>
        <p className="m-0 text-xs text-[#69707e]">All displayed prices include GST. Basic has no optional paid add-on. Shiftify connects people; support fees, invoicing and payments are arranged directly between the parties. Membership does not guarantee work.</p>
      </div>

      {dialog === "billing" && (
        <Dialog title="Choose Basic billing" onClose={() => setDialog(null)}>
          <div className="pd-buttons">
            <button type="button" className="pd-btn pd-btn-primary" disabled={!monthly} onClick={() => { setDialog(null); setPurchase({ kind: "basic", plan: monthly }); }}>{money(monthly?.amountAud ?? 49.99)} monthly</button>
            <button type="button" className="pd-btn" disabled={!annual} onClick={() => { setDialog(null); setPurchase({ kind: "annual", plan: annual }); }}>{money(annual?.amountAud ?? 389.92)} annually</button>
          </div>
        </Dialog>
      )}
      {purchase && (() => {
        const price = Number(purchase.kind === "pass" ? 9.99 : purchase.plan?.amountAud ?? 0);
        const discount = quote?.discountAud ?? 0;
        return (
          <Dialog title="Review Shiftify access" onClose={() => setPurchase(null)}>
            <p className="m-0 mb-3 text-sm">{purchase.kind === "pass" ? "One Shift Pass" : purchase.kind === "annual" ? "Basic annual membership" : "Basic monthly membership"}</p>
            <div className="flex justify-between border-b border-[#eef0f4] py-2 text-sm"><span>Normal price</span><strong>{money(price)}</strong></div>
            {discount > 0 && <div className="flex justify-between border-b border-[#eef0f4] py-2 text-sm"><span>50% first-month discount</span><strong>−{money(discount)}</strong></div>}
            <div className="flex justify-between border-b border-[#eef0f4] py-2 text-sm"><span>Amount due</span><strong>{money(quote ? quote.amountDueAud : price)}</strong></div>
            <p className="text-sm">{purchase.kind === "pass" ? "One eligible public Connect action. No recurring subscription." : purchase.kind === "annual" ? `Renews annually at ${money(price)}. Introductory code discounts apply to monthly plans only.` : discount > 0 ? `Renews at ${money(price)} per month after the first month. Cancel future renewal in Membership.` : `Renews at ${money(price)} per month. Cancel future renewal in Membership.`}</p>
            {purchase.kind === "basic" && purchase.plan && (
              <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); getQuote(purchase.plan!.id, code.trim() || undefined); }}>
                <label className="pd-form-field flex-1">Referral or sales code optional<input value={code} onChange={(e) => { setCode(e.target.value); setQuote(null); }} /></label>
                <button type="submit" className="pd-btn pd-btn-sm mb-4">Apply code</button>
              </form>
            )}
            {quoteError && <p role="alert" className="mb-3 text-sm text-red-700">{quoteError}</p>}
            <p className="pd-info-banner">One introductory offer per new paying customer. Discounts cannot stack. Annual plans and Shift Pass are excluded. Shiftify access does not guarantee work.</p>
            <label className="pd-checkline my-3"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />I agree to the displayed price and renewal terms.</label>
            <button type="button" className="pd-btn pd-btn-primary" disabled={busy || !agreed} onClick={confirmPurchase}>{busy ? "Processing…" : "Confirm access purchase"}</button>
          </Dialog>
        );
      })()}
      {dialog === "cancel" && base && (
        <Dialog title="Cancel renewal?" onClose={() => setDialog(null)}>
          <p className="pd-info-banner">Current paid access continues until {date(base.currentPeriodEnd)}. Existing support stays accessible.</p>
          <button type="button" className="pd-btn" style={{ color: "#da2950", borderColor: "#da2950" }} disabled={busy || !!base.cancelledAt} onClick={() => run(() => api.post("/subscriptions/cancel", {}), `Renewal cancelled. You keep access until ${date(base.currentPeriodEnd)}.`)}>Confirm cancellation of renewal</button>
        </Dialog>
      )}
      {dialog === "history" && <Dialog title="Billing history" onClose={() => setDialog(null)}><BillingHistoryCard /></Dialog>}
      {dialog === "payment" && (
        <Dialog title="Update payment method" onClose={() => setDialog(null)}>
          <p className="pd-info-banner m-0">Payment details are entered in the secure payment provider&apos;s form. Online card payments aren&apos;t connected yet, so there is no saved card to update.</p>
        </Dialog>
      )}
    </>
  );
}
