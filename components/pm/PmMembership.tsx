"use client";

// Plan Manager demo "Subscription & Billing": Basic status strip, the Basic plan card (Activate Basic / Manage renewal),
// "Your membership" and Shiftify membership receipts. Activate opens "Review Basic membership" with a consent tick;
// Manage opens "Manage Basic membership" (Cancel future renewal / Resume renewal).
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { Notice, PmModal } from "@/components/pm/pm-shared";
import { BillingHistoryCard } from "@/components/subscription/BillingHistoryCard";

interface Plan { id: string; key: string; amountAud: number | string; isAddOn?: boolean }
interface Sub { id: string; currentPeriodEnd: string | null; cancelledAt: string | null; plan: Plan }
const fmt = (v: string | null | undefined) => (v ? new Date(v).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }) : "Not active");

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex justify-between gap-4 border-b border-[#eef0f4] py-2.5 text-sm last:border-0"><span className="text-[#69707e]">{label}</span><span className="text-right font-semibold text-[#17181d]">{children}</span></div>;
}

export function PmMembership() {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [sub, setSub] = useState<Sub | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [dialog, setDialog] = useState<null | "checkout" | "manage">(null);
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [p, s] = await Promise.all([
      api.get<{ plans: Plan[] }>("/subscriptions/plans?role=PLAN_MANAGER").catch(() => ({ plans: [] as Plan[] })),
      api.get<{ subscriptions: Sub[] }>("/subscriptions/me/all").catch(() => ({ subscriptions: [] as Sub[] })),
    ]);
    setPlan((p.plans ?? []).find((x) => x.key === "PLAN_MANAGER_BASIC") ?? null);
    setSub((s.subscriptions ?? []).find((x) => !x.plan.isAddOn && x.plan.key.startsWith("PLAN_MANAGER")) ?? null);
    setLoaded(true);
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function run(fn: () => Promise<unknown>, text: string) {
    setBusy(true); setErr(null);
    try { await fn(); setDialog(null); setMsg({ ok: true, text }); await load(); }
    catch (e) { setErr(e instanceof Error ? e.message : "That didn't work"); }
    finally { setBusy(false); }
  }
  const active = !!sub;
  const renewal = active && !sub.cancelledAt;
  const price = Number(plan?.amountAud ?? 19.99).toFixed(2);
  return (
    <>
      <PageHeader title="Subscription & Billing" description="One Basic plan for Plan Managers." />
      <div className="ws-page">
        <Notice msg={msg} />
        {loaded && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e4e6ed] bg-white px-4 py-3 text-sm text-[#17181d]">
            <span>{active ? `Basic membership · ${renewal ? "Active" : "Renewal cancelled"}` : "Basic membership · Inactive"}</span>
          </div>
        )}
        {!loaded ? <div className="pd-quiet-empty">Loading…</div> : <div className="mb-5 grid gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-[#c91355] bg-white p-5">
            <span className="text-xs font-bold uppercase tracking-wide text-[#c91355]">Plan Manager membership</span>
            <h2 className="m-0 mt-1 text-lg font-extrabold text-[#17181d]">Basic</h2>
            <div className="mt-1 text-2xl font-extrabold text-[#17181d]">${price}<small className="text-sm font-normal text-[#69707e]"> / month incl. GST</small></div>
            <ul className="my-3 space-y-1 pl-5 text-sm text-[#555a68]">
              {["Unlimited genuine participant and professional connections", "Authorised participant cases and referral sourcing", "Provider network, responses and messaging", "Relevant shared activity from connected users", "Agreement and billing-contact readiness"].map((i) => <li key={i}>{i}</li>)}
            </ul>
            {active
              ? <button type="button" className="pd-btn" onClick={() => { setErr(null); setDialog("manage"); }}>Manage renewal</button>
              : <button type="button" className="pd-btn pd-btn-primary" disabled={!plan} onClick={() => { setErr(null); setConsent(false); setDialog("checkout"); }}>Activate Basic</button>}
          </section>
          <section className="pd-panel m-0"><div className="pd-panel-head"><h2>Your membership</h2></div>
            <div className="px-6 pb-6">
              <Row label="Plan">Basic</Row>
              <Row label="Billing">Monthly</Row>
              <Row label="Paid through">{active ? fmt(sub.currentPeriodEnd) : "Not active"}</Row>
              <Row label="Renewal">{renewal ? "Automatic monthly renewal" : active ? "Future renewal cancelled" : "Not active"}</Row>
              <p className="pd-info-banner my-3">Participant consent and professional suitability still apply. Membership provides relevant shared activity, not unrestricted access to participant records or a contact database.</p>
            </div>
          </section>
        </div>}
        <section className="pd-panel"><div className="pd-panel-head"><h2>Shiftify membership receipts</h2></div>
          <div className="px-6 pb-6"><BillingHistoryCard /><p className="m-0 mt-2 text-xs text-[#69707e]">Platform membership only. Support-service invoicing and payments stay outside Shiftify.</p></div>
        </section>
      </div>

      {dialog === "checkout" && plan && (
        <PmModal title="Review Basic membership" onClose={() => setDialog(null)}
          footer={<button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={() => {
            if (!consent) { setErr("Agree to the Basic amount and monthly renewal."); return; }
            void run(() => api.post("/subscriptions/activate", { planId: plan.id }), "Basic membership activated.");
          }}>{busy ? "Activating…" : "Activate Basic"}</button>}>
          {err && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
          <Row label="Plan">Plan Manager Basic</Row>
          <Row label="Charge">${price} per month incl. GST</Row>
          <Row label="Renewal">Monthly automatic renewal</Row>
          <label className="pd-checkline mt-3"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />I agree to the amount and monthly renewal. I can cancel future renewal at any time; access continues through the paid term.</label>
        </PmModal>
      )}
      {dialog === "manage" && sub && (
        <PmModal title="Manage Basic membership" onClose={() => setDialog(null)}
          footer={renewal
            ? <button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={() => run(() => api.post("/subscriptions/cancel", {}), "Future renewal cancelled. Access continues through the paid term.")}>Cancel future renewal</button>
            : <button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={() => run(() => api.post("/subscriptions/resume", {}), "Renewal resumed.")}>Resume renewal</button>}>
          {err && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
          <Row label="Paid through">{fmt(sub.currentPeriodEnd)}</Row>
          <Row label="Renewal">{renewal ? "Automatic monthly" : "Cancelled"}</Row>
          <p className="pd-info-banner my-3">Cancelling stops future renewal. Existing authorised records remain accessible after the paid term; new sourcing and connections require active Basic.</p>
        </PmModal>
      )}
    </>
  );
}
