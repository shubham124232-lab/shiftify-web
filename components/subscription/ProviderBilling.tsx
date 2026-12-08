"use client";

// Provider "Subscription and billing" — organisation capacity plans, pay-as-you-go, receipts (client-approved demo).
// Test mode: activating a plan records it immediately, no card is taken.

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/lib/store/auth.store";
import { UserStatus } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { ModalShell } from "@/components/jobs/post/shared";
import { Check } from "lucide-react";
import { ProviderAreaTabs } from "@/components/provider/ProviderAreaTabs";
import { ShiftBlastCard } from "@/components/provider/ShiftBlastCard";
import { SupportCaseDialog } from "@/components/subscription/SupportCaseDialog";
import { useSessionCap } from "@/components/provider/ProviderIdentity";

interface ApiPlan { id: string; key: string; name: string; amountAud: number | string; features?: string[]; isAddOn?: boolean }
interface Sub { id: string; status: string; startedAt: string; currentPeriodEnd: string | null; cancelledAt: string | null; plan: ApiPlan }
interface Allowance { applies?: boolean; limit?: number; used?: number; shiftPassPriceAud: number | null }
interface Capacity {
  administrators: { used: number; max: number | null };
  teamMembers: { used: number; max: number | null };
  branches: { used: number; max: number | null };
}
interface HistoryItem { kind: string; label: string; amountAud: number | null; at: string; detail: string }
interface Quote { listAmountAud: number; discountAud: number; amountDueAud: number; offer: { source: string; code: string; label: string } | null; offerEligiblePlan: boolean; note: string | null }

const isAnnual = (k: string) => k.endsWith("_ANNUAL");
const stem = (k: string) => k.replace(/_ANNUAL$/, "");
const shortName = (n: string) => n.replace(/\s*\(Annual\)$/, "");
const money = (v: number | string) => `$${Number(v).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-AU", { day: "numeric", month: "short" }) : "N/A");
const BULLETS = ["Unlimited genuine core actions", "Internal and external matching", "Direct Connect included"];
// Plan limits read the way the approved demo words them.
const planLine = (f: string) => f.replace(/\bTeam Members\b/, (m, i, str) => (/[Ii]nternal/.test(str) ? m : "internal Team Members")).replace(/\bBranches\b/, "Branch Workspaces");

export function ProviderBilling() {
  const setUser = useAuthStore((s) => s.updateProfile);
  const userName = useAuthStore((s) => s.user?.name ?? "");
  const authUser = useAuthStore((s) => s.user);
  // Owner, or an Administrator with billing access. Others see the plan read-only (the server blocks changes too).
  const canBill = useSessionCap(authUser?.id, authUser?.activeRole as string | undefined, "BIL");
  const [subs, setSubs] = useState<Sub[]>([]);
  const [plans, setPlans] = useState<ApiPlan[]>([]);
  const [cap, setCap] = useState<Capacity | null>(null);
  const [allowance, setAllowance] = useState<Allowance | null>(null);
  const [annual, setAnnual] = useState(false);
  const [checkout, setCheckout] = useState<ApiPlan | null>(null);
  const [dialog, setDialog] = useState<"settings" | "receipts" | "failed" | "cancel" | "support" | null>(null);
  const [org, setOrg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [code, setCode] = useState("");
  // "Preview failed payment" (demo): the access card switches to a grace-period state; nothing real changes.
  const [failedPreview, setFailedPreview] = useState(false);

  const load = useCallback(async () => {
    const [s, p, c, a] = await Promise.all([
      api.get<{ subscriptions: Sub[] }>("/subscriptions/me/all").catch(() => ({ subscriptions: [] as Sub[] })),
      api.get<{ plans: ApiPlan[] }>("/subscriptions/plans?role=PROVIDER").catch(() => ({ plans: [] as ApiPlan[] })),
      api.get<{ capacity: Capacity | null }>("/provider-org/capacity").catch(() => ({ capacity: null })),
      api.get<{ allowance: Allowance | null }>("/subscriptions/me/allowance").catch(() => ({ allowance: null })),
    ]);
    setSubs(s.subscriptions ?? []); setPlans(p.plans ?? []); setCap(c.capacity ?? null); setAllowance(a.allowance ?? null);
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { api.get<{ organisation: string | null }>("/provider-org/identity").then((r) => setOrg(r.organisation)).catch(() => setOrg(null)); }, []);

  const base = subs.find((x) => !x.plan.isAddOn && Number(x.plan.amountAud) > 0) ?? null;
  const cancelled = !!base?.cancelledAt;
  const orgPlans = plans.filter((p) => !p.isAddOn && Number(p.amountAud) > 0 && isAnnual(p.key) === annual);
  const passPrice = allowance?.shiftPassPriceAud ?? 19.99;

  async function run(key: string, fn: () => Promise<void>, ok: string) {
    setBusy(key); setError(null); setNotice(null);
    try { await fn(); await load(); setNotice(ok); }
    catch (e) { setError(e instanceof Error ? e.message : "Something went wrong. Please try again."); }
    finally { setBusy(null); }
  }

  function cancelRenewal() {
    if (!base) return;
    setDialog("cancel");
  }
  function confirmCancelRenewal() {
    if (!base) return;
    setDialog(null);
    void run("cancel", async () => { await api.post("/subscriptions/cancel", {}); }, `Renewal cancelled. You keep access until ${day(base.currentPeriodEnd)}.`);
  }

  return (
    <div className="pd-workspace">
      <div className="pd-content">
      <div className="pd-breadcrumb">Provider / Billing</div>
      <div className="pd-page-head">
        <ProviderAreaTabs />
        <div>
          <h1>Subscription and billing</h1>
          <p>Organisation-wide access. Matching and internal assignments are included.</p>
        </div>
        <div className="pd-buttons" />
      </div>

      {!canBill && <p className="mb-6 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">You can view this organisation&apos;s plan. Billing changes are made by the Owner or an administrator with billing access.</p>}
      {error && <p className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {notice && <p className="mb-6 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</p>}

      {base ? (
        <div className="pd-billing-summary">
          <div>
            <div className="pd-eyebrow">Current access</div>
            <h2 style={{ margin: "5px 0 0", fontSize: 20, fontWeight: 600 }}>{shortName(base.plan.name)} · {isAnnual(base.plan.key) ? "annual" : "monthly"}</h2>
            <div className="pd-small pd-muted">{failedPreview ? `Payment issue · demo grace period · ${day(base.currentPeriodEnd)}` : cancelled ? `Paid through ${day(base.currentPeriodEnd)} · will not renew` : `Paid through ${day(base.currentPeriodEnd)}`}</div>
          </div>
          <div>
            <strong style={{ fontSize: 16 }}>{money(base.plan.amountAud)}</strong>
            <div className="pd-small pd-muted">per {isAnnual(base.plan.key) ? "year" : "month"}</div>
          </div>
          {!cancelled && canBill && <button type="button" className="pd-btn" disabled={busy === "cancel"} onClick={cancelRenewal}>Cancel future renewal</button>}
        </div>
      ) : (
        <div className="pd-billing-summary">
          <div>
            <div className="pd-eyebrow">Current access</div>
            <h2 style={{ margin: "5px 0 0", fontSize: 20, fontWeight: 600 }}>Pay-As-You-Go</h2>
            {allowance?.applies && allowance.limit != null && (
              <div className="pd-small pd-muted">{Math.max(0, allowance.limit - (allowance.used ?? 0))} introductory actions remaining</div>
            )}
          </div>
          <div>
            <strong style={{ fontSize: 16 }}>{money(passPrice)} / action</strong>
            <div className="pd-small pd-muted">Existing matters remain accessible</div>
          </div>
        </div>
      )}

      {cap && (
        <div className="pd-capacity">
          {([["Administrators", cap.administrators], ["Internal Team Members", cap.teamMembers], ["Branches", cap.branches]] as const).map(([label, v]) => (
            <div key={label} className="pd-meter">
              <div className="pd-small pd-muted">{label}</div>
              <strong>{v.used} <span className="pd-muted">/ {v.max ?? "∞"}</span></strong>
              <div className="pd-progress"><span style={{ width: `${v.max ? Math.min(100, (v.used / v.max) * 100) : 0}%` }} /></div>
              <small className="pd-muted">Unique people count once Provider-wide.</small>
            </div>
          ))}
        </div>
      )}

      {cap && ([["Administrators", cap.administrators], ["Internal Team Members", cap.teamMembers], ["Branches", cap.branches]] as const)
        .filter(([, v]) => v.max != null && v.used > v.max)
        .map(([label, v]) => (
          <p key={label} className="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            {label} are over your plan limit ({v.used} of {v.max}). Choose a larger plan, or contact Shiftify for more capacity.
          </p>
        ))}

      <div className="pd-page-head" id="plans">
        <div>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>Choose the right organisation capacity</h2>
          <p>Unlimited genuine Provider posts and responses, plus Direct Connect, in every paid plan.</p>
        </div>
        <div className="pd-toggle">
          <button type="button" onClick={() => setAnnual(false)} className={!annual ? "active" : ""}>Monthly</button>
          <button type="button" onClick={() => setAnnual(true)} className={annual ? "active" : ""}>Annual · save 35%</button>
        </div>
      </div>

      <div className="pd-plans">
        {orgPlans.map((p) => {
          // The current plan reads "Manage …" on both the monthly and the annual view.
          const current = !!base && stem(base.plan.key) === stem(p.key) && !cancelled;
          const recommended = stem(p.key).endsWith("_TEAM");
          const lines = (p.features ?? []).filter((f) => !/^Billed annually/.test(f)).map(planLine).concat(BULLETS);
          return (
            <article key={p.id} className={`pd-plan${current || recommended ? " recommended" : ""}`}>
              {recommended && <span className="pd-plan-ribbon">GROWING TEAMS</span>}
              <h2>{shortName(p.name)}</h2>
              <div className="pd-price">{money(p.amountAud)}<small>/{annual ? "year" : "month"}</small></div>
              <div className="pd-small pd-muted">{annual ? "Billed annually · 35% off" : "Billed monthly"}</div>
              <ul>
                {lines.map((f) => <li key={f}><Check />{f}</li>)}
              </ul>
              {canBill ? (
                <button type="button" className="pd-btn pd-btn-primary" disabled={!!busy} onClick={() => (current ? setDialog("settings") : setCheckout(p))}>
                  {current ? `Manage ${shortName(p.name)}` : `Choose ${shortName(p.name)}`}
                </button>
              ) : current ? <span className="pd-badge pd-badge-green">Current plan</span> : null}
            </article>
          );
        })}
      </div>

      <div className="pd-info-banner">
        More capacity
        <button type="button" className="pd-btn pd-btn-sm" onClick={() => setDialog("support")}>Contact Shiftify</button>
        No public Enterprise plan or separate capacity add-ons.
      </div>

      <div className="pd-grid2">
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Pay as you go</h2></div>
          <div className="pd-panel-pad">
            <div className="pd-money">{money(passPrice)} <small className="pd-muted">/ action</small></div>
            <p className="pd-card-body">Publish one external staffing request or submit one Provider-initiated response. Resulting applications, messages and confirmed work remain accessible.</p>
            {canBill && (
              <button type="button" className="pd-btn pd-btn-primary" disabled={!!busy} onClick={() => run("pass", async () => { await api.post("/subscriptions/shift-pass", {}); }, "Shift Pass purchased. It is applied to your next chargeable action.")}>
                {busy === "pass" ? "Purchasing…" : "Post using a Shift Pass"}
              </button>
            )}
          </div>
        </section>
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Payment method and receipts</h2></div>
          <div className="pd-panel-pad">
            <div className="pd-buttons" style={{ margin: "12px 0" }}>
              {canBill && <button type="button" className="pd-btn pd-btn-sm" onClick={() => setDialog("settings")}>Payment settings</button>}
              <button type="button" className="pd-btn pd-btn-sm" onClick={() => setDialog("receipts")}>View receipts</button>
            </div>
          </div>
        </section>
      </div>

      <ShiftBlastCard />

      {canBill && <section className="pd-panel">
        <div className="pd-panel-head"><h2>Referral or sales code</h2></div>
        <div className="pd-panel-body">
          <label className="pd-field">Code optional
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Enter a referral or salesperson's code"
              style={{ height: 44, border: "1px solid var(--pd-line)", borderRadius: 8, padding: "0 12px", fontWeight: 400 }} />
          </label>
          <div className="pd-buttons" style={{ marginTop: 12 }}>
            <button type="button" className="pd-btn" disabled={busy === "code"} onClick={() => {
              setError(null); setNotice(null);
              const monthly = plans.filter((p) => !p.isAddOn && Number(p.amountAud) > 0 && !isAnnual(p.key)).sort((a, b) => Number(a.amountAud) - Number(b.amountAud))[0];
              if (!code.trim()) { setError("Enter a referral or sales code first."); return; }
              if (!monthly) { setError("No monthly plan is available right now."); return; }
              setBusy("code");
              api.post<{ quote: Quote }>("/subscriptions/quote", { planId: monthly.id, code: code.trim() })
                .then((r) => setNotice(`${r.quote.offer?.label ?? "Code accepted"}. It will be applied when you choose a monthly plan.`))
                .catch((e) => setError(e instanceof Error ? e.message : "That code can't be used."))
                .finally(() => setBusy(null));
            }}>Apply code</button>
          </div>
          <p className="pd-small pd-muted" style={{ margin: "12px 0 0" }}>Introductory offers apply only to a new customer’s first monthly subscription. Annual plans, Shift Pass and Pay-as-you-go are excluded. Use one referral or sales code; discounts cannot be combined.</p>
        </div>
      </section>}
      </div>

      {checkout && (
        <CheckoutDialog plan={checkout} contact={userName} org={org} initialCode={code} onClose={() => setCheckout(null)}
          onConfirm={async (applied) => {
            await api.post("/subscriptions/activate", { planId: checkout.id, ...(applied ? { code: applied } : {}) });
            setUser({ status: UserStatus.ACTIVE } as never);
            await load();
          }} />
      )}
      {dialog === "cancel" && base && (
        <ModalShell title="Cancel future renewal" onClose={() => setDialog(null)}>
          <div className="pd-modal-body">
            <p className="m-0">Access continues until {day(base.currentPeriodEnd)}. Existing matters and safety-critical information remain accessible. This is different from closing your account.</p>
          </div>
          <div className="pd-modal-foot">
            <button type="button" className="pd-btn" onClick={() => setDialog(null)}>Back</button>
            <button type="button" className="pd-btn pd-btn-primary" disabled={busy === "cancel"} onClick={confirmCancelRenewal}>Cancel renewal</button>
          </div>
        </ModalShell>
      )}
      {dialog === "settings" && (
        <ModalShell title="Payment settings" onClose={() => setDialog(null)}>
          <div className="pd-modal-body">
            <div className="space-y-4">
              <div><p className="m-0 text-base font-semibold text-slate-900">Billing contact</p><p className="m-0 mt-2 text-base text-slate-500">{[userName, org].filter(Boolean).join(" · ") || "Organisation owner"}</p></div>
              <div><p className="m-0 text-base font-semibold text-slate-900">Payment issue preview</p><p className="m-0 mt-2 text-base text-slate-500">Use the access-state preview to review payment failure and preserved confirmed-work access.</p></div>
            </div>
          </div>
          <div className="pd-modal-foot">
            <button type="button" className="pd-btn" onClick={() => setDialog(null)}>Close</button>
            <button type="button" className="pd-btn pd-btn-primary" onClick={() => { setFailedPreview(true); setDialog(null); }}>Preview failed payment</button>
          </div>
        </ModalShell>
      )}
      {dialog === "receipts" && <ReceiptsDialog onClose={() => setDialog(null)} />}
      {dialog === "support" && <SupportCaseDialog onClose={() => setDialog(null)} />}
    </div>
  );
}

function CheckoutDialog({ plan, contact, org, initialCode, onClose, onConfirm }: { plan: ApiPlan; contact: string; org: string | null; initialCode?: string; onClose: () => void; onConfirm: (code: string | null) => Promise<void> }) {
  const [name, setName] = useState(contact);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [outcome, setOutcome] = useState("APPROVED");
  const [code, setCode] = useState(isAnnual(plan.key) ? "" : (initialCode ?? ""));
  const [done, setDone] = useState(false);
  // Live price: the automatic referral offer (if any), or the referral/sales code the payer applied.
  const [quote, setQuote] = useState<Quote | null>(null);
  const [appliedCode, setAppliedCode] = useState<string | null>(null);
  const [codeMsg, setCodeMsg] = useState<string | null>(null);
  const yearly = isAnnual(plan.key);
  useEffect(() => {
    const first = !yearly && initialCode?.trim() ? initialCode.trim() : null;
    api.post<{ quote: Quote }>("/subscriptions/quote", { planId: plan.id, ...(first ? { code: first } : {}) })
      .then((r) => { setQuote(r.quote); if (first && r.quote.offer) setAppliedCode(first); })
      .catch(() => api.post<{ quote: Quote }>("/subscriptions/quote", { planId: plan.id }).then((r) => setQuote(r.quote)).catch(() => setQuote(null)));
  }, [plan.id, yearly, initialCode]);
  async function applyCode() {
    setCodeMsg(null); setErr(null);
    if (!code.trim()) { setErr("Enter a referral or sales code first."); return; }
    try {
      const r = await api.post<{ quote: Quote }>("/subscriptions/quote", { planId: plan.id, code: code.trim() });
      setQuote(r.quote); setAppliedCode(code.trim()); setCodeMsg(r.quote.offer?.label ?? "Code applied.");
    } catch (e) { setAppliedCode(null); setErr(e instanceof Error ? e.message : "That code can't be used."); }
  }
  const due = quote?.amountDueAud ?? Number(plan.amountAud);
  const start = new Date();
  const renew = new Date(start); renew.setFullYear(start.getFullYear() + (yearly ? 1 : 0)); if (!yearly) renew.setMonth(start.getMonth() + 1);
  const fmt = (d: Date) => d.toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });
  if (done) return (
    <ModalShell title="Subscription active" onClose={onClose}>
      <div className="space-y-3 px-6 py-5 text-sm text-slate-600">
        <p className="m-0 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-800">{shortName(plan.name)} is now your plan. This was a simulated purchase and nothing was charged.</p>
        <p className="m-0"><b className="text-slate-900">Receipt:</b> {shortName(plan.name)} · {yearly ? "annual" : "monthly"} · {money(due)} AUD{quote && quote.discountAud > 0 ? ` (${money(quote.discountAud)} off with ${quote.offer?.code})` : ""}</p>
        {quote && quote.discountAud > 0 && <p className="m-0">Later renewals are charged at the full price of {money(plan.amountAud)}.</p>}
        <p className="m-0"><b className="text-slate-900">Paid through:</b> {fmt(renew)}</p>
        <p className="m-0">Your organisation capacity is available now. Payment does not mark an unverified business as verified.</p>
      </div>
      <div className="border-t border-slate-100 px-6 py-4"><Button onClick={onClose}>Done</Button></div>
    </ModalShell>
  );
  return (
    <ModalShell title="Demo checkout" onClose={onClose}>
      <div className="pd-modal-body space-y-4">
        <p className="m-0 rounded-lg border border-brand-200 bg-brand-50/60 px-4 py-3 text-sm text-brand-700">No real charge. Do not enter card details.</p>
        <p className="m-0 font-semibold text-slate-900">{shortName(plan.name)} Provider plan · {yearly ? "annual" : "monthly"}</p>
        <div className="rounded-xl border border-brand-100 bg-brand-50/40 px-5 py-4">
          <p className="m-0 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Total AUD</p>
          <p className="m-0 mt-1 text-3xl font-semibold text-slate-900">{money(due)}</p>
          {quote && quote.discountAud > 0 && (
            <p className="m-0 mt-1 text-sm font-semibold text-emerald-700">{quote.offer?.label} · was {money(quote.listAmountAud)}. Renewals at full price.</p>
          )}
          {quote?.note && <p className="m-0 mt-1 text-sm text-slate-600">{quote.note}</p>}
          <p className="m-0 mt-1 text-sm text-slate-600">Renews automatically {yearly ? "annually" : "monthly"} at the displayed price. Cancel future renewal at any time; access continues through the paid period.</p>
        </div>
        <div className="grid gap-x-6 gap-y-1 text-sm text-slate-600 sm:grid-cols-2">
          <p className="m-0"><b className="text-slate-900">Organisation:</b> {org ?? "Your organisation"}</p>
          <p className="m-0"><b className="text-slate-900">Authorised payer:</b> {contact || "Organisation owner"}</p>
          <p className="m-0"><b className="text-slate-900">Starts:</b> {fmt(start)}</p>
          <p className="m-0"><b className="text-slate-900">Next renewal:</b> {fmt(renew)}</p>
        </div>
        <div><label className="text-sm font-semibold text-slate-900">Billing contact</label>
          <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-slate-200 px-3 text-sm" /></div>
        <div><label className="text-sm font-semibold text-slate-900">Demo payment outcome</label>
          <select value={outcome} onChange={(e) => setOutcome(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm">
            <option value="APPROVED">Approved</option><option value="DECLINED">Declined</option>
          </select></div>
        <p className="m-0 text-sm text-slate-500">Platform products do not guarantee applicants, a worker, completed support or commercial outcomes. Support payments are agreed separately.</p>
        <label className="flex items-start gap-2 text-sm text-slate-900">
          <input type="checkbox" className="mt-1" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          I authorise this simulated purchase and acknowledge the displayed product, duration and renewal terms.
        </label>
        {!yearly && (
          <div><label className="text-sm font-semibold text-slate-900">Referral or sales code (optional)</label>
            <input value={code} onChange={(e) => { setCode(e.target.value); setAppliedCode(null); setCodeMsg(null); }} className="mt-1 h-11 w-full rounded-lg border border-slate-200 px-3 text-sm" />
            <Button variant="outline" className="mt-2 !h-9 !text-sm" onClick={() => void applyCode()}>Apply code</Button>
            {codeMsg && <p className="m-0 mt-2 text-sm text-emerald-700">{codeMsg}</p>}
            <p className="m-0 mt-2 text-xs text-slate-500">Referral and sales discounts cannot be combined. Annual subscriptions and one-off products are excluded.</p></div>
        )}
        {err && <p className="m-0 text-sm text-red-600">{err}</p>}
      </div>
      <div className="flex justify-between border-t border-slate-100 px-6 py-4">
        <Button variant="outline" onClick={onClose}>Back</Button>
        <Button disabled={!agree || !name.trim() || busy} onClick={async () => {
          setBusy(true); setErr(null);
          if (outcome === "DECLINED") { setErr("Demo payment declined. Your plan was not changed and nothing was charged."); setBusy(false); return; }
          try { await onConfirm(appliedCode); setDone(true); } catch (e) { setErr(e instanceof Error ? e.message : "Could not complete the purchase."); setBusy(false); }
        }}>{busy ? "Completing…" : "Complete demo purchase"}</Button>
      </div>
    </ModalShell>
  );
}

function ReceiptsDialog({ onClose }: { onClose: () => void }) {
  const [items, setItems] = useState<HistoryItem[] | null>(null);
  useEffect(() => { api.get<{ history: HistoryItem[] }>("/subscriptions/me/history").then((r) => setItems(r.history)).catch(() => setItems([])); }, []);
  return (
    <ModalShell title="Demo purchase history" onClose={onClose}>
      <div className="pd-modal-body">
        {items === null ? <p className="m-0 text-sm text-slate-500">Loading…</p>
          : items.length === 0 ? <p className="m-0 py-10 text-center text-base font-semibold text-slate-900">No demo purchases</p>
          : items.map((i, n) => (
            <div key={n} className="flex justify-between gap-3 border-t border-slate-100 py-3 first:border-0 text-sm">
              <div><p className="m-0 font-semibold text-slate-900">{i.label}</p><p className="m-0 text-xs text-slate-500">{new Date(i.at).toLocaleDateString("en-AU")} · {i.detail}</p></div>
              <p className="m-0 font-semibold">{i.amountAud != null ? `$${i.amountAud.toFixed(2)}` : ""}</p>
            </div>
          ))}
      </div>
      <div className="border-t border-slate-100 px-6 py-4"><Button variant="outline" onClick={onClose}>Close</Button></div>
    </ModalShell>
  );
}
