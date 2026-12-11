'use client';
// /subscription — role-aware plan, add-on, Shift Pass and cancellation screen.
// Source of truth: Pricing & Subscription Specification V2 (20 Aug 2026).
//   Support Worker      → "Power Ups & Billing"   (SW v3.0 nav)
//   Support Coordinator → "Subscription"          (SC nav)
//   Provider            → "Subscription & Billing" (Provider PR-D04)

import { PmMembership } from "@/components/pm/PmMembership";
import { PM_EXTRAS } from "@/lib/feature-flags";
import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { useAuthStore } from '@/lib/store/auth.store';
import { UserRole, UserStatus } from '@/lib/types';
import { api } from '@/lib/api';
import { PageHeader } from '@/components/dashboard/page-header';
import { BillingHistoryCard } from '@/components/subscription/BillingHistoryCard';
import { ProviderBilling } from '@/components/subscription/ProviderBilling';
import { CoordinatorCheckout } from '@/components/subscription/CoordinatorCheckout';
import {
  WorkspacePage, Panel, SubTabs, Chip, ErrorNote, OutlineButton as WsOutline, PrimaryButton as WsPrimary,
} from '@/components/coordinator/workspace-ui';
import { WorkerMembership } from "@/components/worker/WorkerMembership";

interface ApiPlan {
  id: string; key: string; name: string; role: string;
  amountAud: number | string; features?: string[]; isAddOn?: boolean;
}
interface Sub {
  id: string; planId: string; status: string;
  startedAt: string; currentPeriodEnd: string | null; autoRenew: boolean;
  cancelledAt: string | null; expiresAt: string | null;
  plan: ApiPlan;
}
interface Allowance {
  applies: boolean; limit: number; used: number; remaining: number;
  exhausted: boolean; unconsumedShiftPass: boolean; shiftPassPriceAud: number | null;
}

type Billing = 'MONTHLY' | 'ANNUAL';

const PAGE_COPY: Record<string, { title: string; description: string }> = {
  SUPPORT_WORKER: { title: 'Membership', description: 'Choose ongoing access or a single Shift Pass. Basic includes My Schedule and Available Now.' },
  COORDINATOR:    { title: 'Subscription',        description: 'Manage your plan, add-ons and one-time passes.' },
  PROVIDER:       { title: 'Subscription & Billing', description: 'Manage your organisation plan, passes and billing.' },
};

// Pricing V2 §6 — what one Shift Pass pays for, by role.
const SHIFT_PASS_COPY: Record<string, string> = {
  SUPPORT_WORKER: 'One additional Connect action.',
  COORDINATOR:    'One new Participant support request or agreed chargeable action.',
  PROVIDER:       'Publish one external staffing request, or respond to one Participant/Coordinator opportunity.',
};

const ADD_ON_REQUIRES: Record<string, string> = {
  SUPPORT_WORKER: 'Shiftify Basic',
  COORDINATOR:    'Shiftify Pro',
};

const isAnnual = (key: string) => key.endsWith('_ANNUAL');
const isFree = (p: ApiPlan) => p.key.endsWith('_FREE') || Number(p.amountAud) === 0;
const money = (v: number | string) => `$${Number(v).toFixed(2)}`;

function fmtDate(d: string | null) {
  if (!d) return 'N/A';
  return new Date(d).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
}

const card: React.CSSProperties = { background: 'var(--td-white)', border: '1px solid var(--td-border)', borderRadius: 14, padding: 24 };
const eyebrow: React.CSSProperties = { fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, color: 'var(--clr-muted)', marginBottom: 16 };

export default function SubscriptionRoute() {
  const { activeRole, user } = useAuth();
  // Support Worker demo Membership (independent workers).
  if (activeRole === "SUPPORT_WORKER" && user?.accountType !== "MANAGED") return <WorkerMembership />;
  // Plan Manager demo "Subscription & Billing".
  if (activeRole === "PLAN_MANAGER" && !PM_EXTRAS.legacyAccountPages) return <PmMembership />;
  return <SubscriptionPage />;
}

function SubscriptionPage() {
  const router = useRouter();
  const { activeRole } = useAuth();
  const setUser = useAuthStore(s => s.updateProfile);

  const [subs,       setSubs]       = useState<Sub[]>([]);
  const [plans,      setPlans]      = useState<ApiPlan[]>([]);
  const [allowance,  setAllowance]  = useState<Allowance | null>(null);
  const [loading,    setLoading]    = useState(true);
  const [billing,    setBilling]    = useState<Billing>('MONTHLY');
  const [working,    setWorking]    = useState<string | null>(null);
  const [error,      setError]      = useState<string | null>(null);
  const [notice,     setNotice]     = useState<string | null>(null);
  const [manageOpen, setManageOpen] = useState(false);
  const [salesCode,  setSalesCode]  = useState('');
  const [codeBusy,   setCodeBusy]   = useState(false);

  const load = useCallback(async () => {
    if (!activeRole) return;
    const [subRes, planRes, allowRes] = await Promise.all([
      api.get<{ subscriptions: Sub[] }>('/subscriptions/me/all').catch(() => ({ subscriptions: [] as Sub[] })),
      api.get<{ plans: ApiPlan[] }>(`/subscriptions/plans?role=${activeRole}`).catch(() => ({ plans: [] as ApiPlan[] })),
      api.get<{ allowance: Allowance }>('/subscriptions/me/allowance').catch(() => ({ allowance: null })),
    ]);
    setSubs((subRes as { subscriptions: Sub[] }).subscriptions ?? []);
    setPlans((planRes as { plans: ApiPlan[] }).plans ?? []);
    setAllowance((allowRes as { allowance: Allowance | null }).allowance ?? null);
  }, [activeRole]);

  useEffect(() => {
    if (!activeRole) return;
    load().finally(() => setLoading(false));
  }, [activeRole, load]);

  async function run(key: string, fn: () => Promise<void>, ok?: string) {
    setWorking(key); setError(null); setNotice(null);
    try { await fn(); await load(); if (ok) setNotice(ok); }
    catch (err: unknown) { setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.'); }
    finally { setWorking(null); }
  }

  // Coordinators go through a checkout review (renewal choice, codes, payment outcome) instead of instant activation.
  const [checkoutPlan, setCheckoutPlan] = useState<ApiPlan | null>(null);

  const selectPlan = (plan: ApiPlan) => run(plan.id, async () => {
    await api.post('/subscriptions/activate', { planId: plan.id });
    setUser({ status: UserStatus.ACTIVE } as any); // hides the activation banner immediately
  }, `${plan.name} is now your plan.`);

  const selectAddOn = (plan: ApiPlan) => run(plan.id, async () => {
    await api.post('/subscriptions/add-on', { planId: plan.id });
  }, `${plan.name} added.`);

  const buyShiftPass = () => run('shift-pass', async () => {
    await api.post('/subscriptions/shift-pass', {});
  }, 'Shift Pass purchased. It is applied to your next chargeable action.');

  const base = subs.find(s => !s.plan.isAddOn) ?? null;
  const addOns = subs.filter(s => s.plan.isAddOn);
  const cancelled = !!base?.cancelledAt;
  const paidBase = !!base && !isFree(base.plan);
  const copy = PAGE_COPY[activeRole ?? ''] ?? { title: 'Subscription', description: 'Manage your plan and billing.' };

  function cancelRenewal() {
    if (!base) return;
    const until = fmtDate(base.currentPeriodEnd);
    if (!window.confirm(
      `Cancel renewal? Your plan stays active until ${until}. Existing applications, connections, messages and confirmed work remain accessible.`,
    )) return;
    run('cancel', async () => { await api.post('/subscriptions/cancel', {}); },
      `Renewal cancelled. You keep access until ${until}.`);
  }

  if (loading && activeRole === 'COORDINATOR') {
    return <WorkspacePage title="Subscription & Billing" description="Choose the access that fits your coordination work."><Panel><p className="py-10 text-center text-sm text-slate-500">Loading…</p></Panel></WorkspacePage>;
  }
  if (loading) {
    return (
      <>
        <PageHeader title={copy.title} description={copy.description} />
        <div style={{ maxWidth: 680, margin: '0 auto', padding: '32px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {[1, 2].map(i => (
            <div key={i} style={{ height: 100, background: 'var(--td-grey)', borderRadius: 12, animation: 'pulse 1.5s ease-in-out infinite' }} />
          ))}
        </div>
      </>
    );
  }

  // Participants are always free (Pricing V2 §1.1)
  if (activeRole === 'PARTICIPANT') {
    return (
      <>
        <PageHeader title="Subscription" description="Manage your plan and billing." />
        <div style={{ maxWidth: 680, margin: '0 auto', padding: '32px 20px' }}>
          <div style={{ ...card, padding: 36, textAlign: 'center' }}>
            <div style={{ width: 56, height: 56, background: 'rgba(183,37,88,0.08)', borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
              <i className="bi bi-gift-fill" style={{ color: 'var(--clr-primary)', fontSize: 24 }} />
            </div>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 600, color: 'var(--clr-text)', margin: '0 0 10px' }}>Free for Participants</h2>
            <p style={{ fontSize: 14, color: 'var(--clr-muted)', lineHeight: 1.7, maxWidth: 360, margin: '0 auto' }}>
              Shiftify is completely free for participants and authorised representatives. Post support requests, browse workers and providers, and manage your bookings at no cost.
            </p>
          </div>
        </div>
      </>
    );
  }

  // Provider: organisation capacity layout from the approved demo.
  if (activeRole === 'PROVIDER') return <ProviderBilling />;

  // Plans for the chosen billing period. Free plans have no annual variant, so they show in both views.
  const wantAnnual = billing === 'ANNUAL';
  const hasAnnual = plans.some(p => isAnnual(p.key));
  const visible = (p: ApiPlan) => isFree(p) || (hasAnnual ? isAnnual(p.key) === wantAnnual : true);
  const basePlans = plans.filter(p => !p.isAddOn && visible(p));
  // Support Worker guide (5 Nov 2026): Workers have no paid add-ons — Available Now is part of Basic.
  const addOnPlans = activeRole === 'SUPPORT_WORKER' ? [] : plans.filter(p => p.isAddOn && visible(p));
  const ownedAddOnStems = new Set(addOns.map(a => a.plan.key.replace(/_ANNUAL$/, '')));
  const periodWord = wantAnnual ? 'year' : 'month';

  // Workers see "N of 10 left" (U8); once on a paid Basic plan the counter no longer applies.
  // A paid base plan gives unlimited core actions, so the once-only counter no longer applies.
  const onPaidBase = subs.some(s => s.plan && !s.plan.isAddOn && !isFree(s.plan));
  const showAllowance = !!allowance?.applies && !onPaidBase && (
    activeRole === 'COORDINATOR' || activeRole === 'SUPPORT_WORKER'
  );
  const shiftPassCopy = SHIFT_PASS_COPY[activeRole ?? ''];
  const canBuyPass = allowance?.shiftPassPriceAud != null && shiftPassCopy;

  // Support Coordinator workspace layout (approved SC demo) — same plan / add-on / Shift Pass actions as below.
  if (activeRole === 'COORDINATOR') {
    // Demo copy per plan; DB feature strings are not the approved wording.
    const DEMO_COPY: Record<string, string[]> = {
      pro: ['Unlimited genuine support-request posts', 'Multiple-participant workspace', 'Response review, shortlists and messaging', 'Core matching and replacement management', 'Weekly calendar and coordination tools'],
      growth: ['Request-specific Direct Invite', 'Broader professional sourcing workflow', 'Expanded public profile presentation'],
      speed: ['Available Now discovery filter', 'Focused replacement workspace', 'Saved urgent sourcing preferences'],
    };
    const stem = (p: ApiPlan) => (/growth/i.test(p.name) ? 'growth' : /speed/i.test(p.name) ? 'speed' : 'pro');
    const short = (p: ApiPlan) => (/growth/i.test(p.name) ? 'Growth' : /speed/i.test(p.name) ? 'Speed' : 'Shiftify Pro');
    const ORDER = ['pro', 'growth', 'speed'];
    const ownedSub = (plan: ApiPlan) => addOns.find(a => a.plan.key.replace(/_ANNUAL$/, '') === plan.key.replace(/_ANNUAL$/, ''));
    const removeAddOn = (sub: Sub) => run('rm-' + sub.id, async () => { await api.post(`/subscriptions/add-on/${sub.id}/cancel`, {}); },
      `${sub.plan.name} will end at the close of its paid period.`);
    const planCard = (plan: ApiPlan, kind: 'BASE' | 'ADD_ON') => {
      const isCurrent = kind === 'BASE' ? base?.plan.key === plan.key && !cancelled : ownedAddOnStems.has(plan.key.replace(/_ANNUAL$/, ''));
      const locked = kind === 'ADD_ON' && (!paidBase || cancelled);
      return (
        <div key={plan.id} className={`flex flex-col rounded-xl border bg-white p-6 ${isCurrent ? 'border-brand-600' : 'border-[#e4e6ed]'}`}>
          <p className="text-xs font-bold uppercase tracking-[1px] text-[#69707e]">
            {kind === 'BASE' ? 'Core membership' : 'Optional · requires Pro'}
          </p>
          <p className="mt-2 text-xl font-semibold text-[#17181d]">{short(plan)}</p>
          <p className="mt-1 text-[32px] font-semibold leading-tight text-[#17181d]">
            {money(plan.amountAud)}
            <span className="text-xs font-normal text-[#69707e]"> / {isAnnual(plan.key) ? 'year' : 'month'}</span>
          </p>
          <ul className="mt-4 flex-1 space-y-1.5 text-[13px] text-[#69707e]">
            {DEMO_COPY[stem(plan)].map(f => <li key={f} className="flex gap-2"><span className="text-brand-600">✓</span>{f}</li>)}
          </ul>
          <div className="mt-5">
            {isCurrent
              ? (kind === 'BASE' && paidBase
                  ? <WsOutline onClick={() => setManageOpen(true)} className="w-full">Manage subscription</WsOutline>
                  : kind === 'ADD_ON' && ownedSub(plan)
                    ? (ownedSub(plan)!.cancelledAt
                        ? <Chip tone="slate">Ends {fmtDate(ownedSub(plan)!.currentPeriodEnd)}</Chip>
                        : <WsOutline onClick={() => removeAddOn(ownedSub(plan)!)} disabled={working === 'rm-' + ownedSub(plan)!.id} className="w-full">{working === 'rm-' + ownedSub(plan)!.id ? 'Removing…' : 'Remove at renewal'}</WsOutline>)
                    : <Chip tone="green">Active</Chip>)
              : <WsPrimary
                  className="w-full"
                  disabled={!!working || locked}
                  onClick={() => setCheckoutPlan(plan)}
                >
                  {working === plan.id ? 'Working…' : kind === 'ADD_ON' ? `Add ${short(plan)}` : 'Choose Pro'}
                </WsPrimary>}
          </div>
        </div>
      );
    };
    const paidPlans = [...basePlans.filter(p => !isFree(p)), ...addOnPlans].sort((x, y) => ORDER.indexOf(stem(x)) - ORDER.indexOf(stem(y)));
    const currentLabel = !base || isFree(base.plan)
      ? (allowance && allowance.remaining <= 0 && allowance.unconsumedShiftPass ? 'Pay-as-you-go' : 'Introductory')
      : base.plan.name;

    return (
      <WorkspacePage title="Subscription & Billing" description="Choose the access that fits your coordination work.">
        {error && <ErrorNote>{error}</ErrorNote>}
        {notice && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}

        {paidBase && base && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-100 bg-brand-50 px-3 py-2.5 text-[13px] text-slate-800">
            <span>{base.status === 'EXPIRED' ? 'Subscription ended' : `${base.plan.name} · ${isAnnual(base.plan.key) ? 'Annual' : 'Monthly'} membership`}</span>
            <span className="flex items-center gap-3"><span>How it works</span><WsOutline href="/subscription">{base.status === 'EXPIRED' ? 'View plans' : 'Manage plan'}</WsOutline></span>
          </div>
        )}
        {allowance && showAllowance && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-100 bg-brand-50 px-3 py-2.5 text-[13px] text-slate-800">
            <span>{allowance.remaining <= 0 && allowance.unconsumedShiftPass
              ? `Pay-as-you-go · ${money(allowance.shiftPassPriceAud ?? 19.99)} per request`
              : `${allowance.remaining} / ${allowance.limit} free support-request posts remaining · No expiry`}</span>
            <span className="flex items-center gap-3"><span>How it works</span><WsOutline href="/subscription">View plans</WsOutline></span>
          </div>
        )}

        {hasAnnual && (
          <SubTabs items={(['MONTHLY', 'ANNUAL'] as Billing[]).map(b => ({ label: b === 'MONTHLY' ? 'Monthly' : 'Annual · save 35%', active: billing === b, onClick: () => setBilling(b) }))} />
        )}

        {paidPlans.length > 0 && (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
            {paidPlans.map(p => planCard(p, p.isAddOn ? 'ADD_ON' : 'BASE'))}
          </div>
        )}
        <p className="text-xs leading-relaxed text-slate-500">
          Prices include GST. Available Now is self-reported worker status, not a paid worker ranking. Last Minute matching and ordinary replacement support are core features. Add-ons do not guarantee a match or faster care.
        </p>

        <Panel title="Pay as you go" action={<WsOutline href="/jobs/post">Start support request</WsOutline>}>
          <p className="text-base font-semibold text-[#17181d]">Shift Pass · {money(allowance?.shiftPassPriceAud ?? 19.99)}</p>
          <p className="mt-1 text-sm text-[#69707e]">Publish one new participant support request after the free actions are used. Request responses, messaging and resulting support management remain accessible.</p>
        </Panel>

        <Panel title="Current membership">
          <dl className="grid grid-cols-1 gap-3 text-[13px] sm:grid-cols-2">
            <div><dt className="text-[#69707e]">Access</dt><dd className="text-[#17181d]">{currentLabel}</dd></div>
            <div><dt className="text-[#69707e]">Billing cycle</dt><dd className="text-[#17181d]">{base && paidBase && isAnnual(base.plan.key) ? 'annual' : 'monthly'}</dd></div>
            <div><dt className="text-[#69707e]">Paid through</dt><dd className="text-[#17181d]">{paidBase ? fmtDate(base!.currentPeriodEnd) : 'Not subscribed'}</dd></div>
            <div><dt className="text-[#69707e]">Renewal</dt><dd className="text-[#17181d]">{paidBase && !cancelled ? 'Automatic renewal' : 'No scheduled renewal'}</dd></div>
            <div><dt className="text-[#69707e]">Add-ons</dt><dd className="text-[#17181d]">{addOns.length ? addOns.map(a => a.plan.name).join(', ') : 'None'}</dd></div>
          </dl>
          {paidBase && <div className="mt-4"><WsOutline onClick={() => setManageOpen(true)}>Manage renewal</WsOutline></div>}
        </Panel>

        <Panel title="Platform receipts">
          <p className="text-[13px] text-[#69707e]">Platform subscription and pass receipts will appear here. Support-service payments are arranged outside Shiftify.</p>
          <div className="mt-3"><BillingHistoryCard /></div>
        </Panel>

        <div className="rounded-xl border border-[#e4e6ed] bg-white p-6">
          <p className="text-xs font-bold uppercase tracking-[1px] text-[#69707e]">Speed tools · separate optional add-on</p>
          <h2 className="m-0 mt-2 text-[22px] font-semibold text-[#17181d]">Shift Blast SMS</h2>
          <p className="mt-2 text-[13px] text-[#17181d]">Send an active request to selected eligible Support Workers, Providers or both.</p>
          <div className="mt-2 flex flex-wrap gap-2"><Chip tone={{ bg: "#fff0f5", color: "#c91355" }}>Pro subscribers</Chip><Chip tone="blue">Packages &amp; rates to be decided</Chip></div>
          <p className="mt-2 text-[13px] text-[#69707e]">Separate from the existing Speed add-on. No Speed purchase is required. Ordinary matching continues without SMS.</p>
          <div className="mt-4"><WsPrimary href="/shift-blast">Explore Shift Blast</WsPrimary></div>
        </div>

        {activeRole === UserRole.COORDINATOR && (
          <Panel title="Referral or sales code">
            <p className="text-[13px] text-[#69707e]">New customers can apply one valid code at their first eligible monthly Pro checkout: 50% off that payment, then normal-price renewal. Annual plans, add-ons and Shift Pass are excluded.</p>
            <label className="mt-3 block text-[13px] font-medium text-[#17181d]">Code for your first monthly Pro checkout
              <input value={salesCode} onChange={(e) => setSalesCode(e.target.value)} className="mt-1.5 block h-11 w-full max-w-sm rounded-lg border border-[#e4e6ed] px-3 font-normal" />
            </label>
            <div className="mt-3">
              <WsOutline onClick={() => {
                setError(null); setNotice(null);
                const monthly = plans.filter(p => !p.isAddOn && !isFree(p) && !isAnnual(p.key)).sort((a, b) => Number(a.amountAud) - Number(b.amountAud))[0];
                if (!salesCode.trim()) { setError('Enter a referral or sales code first.'); return; }
                if (!monthly) { setError('No monthly plan is available right now.'); return; }
                setCodeBusy(true);
                api.post<{ quote: { offer?: { label?: string } } }>('/subscriptions/quote', { planId: monthly.id, code: salesCode.trim() })
                  .then((r) => setNotice(`${r.quote.offer?.label ?? 'Code saved'}. It will be applied at your first monthly Pro checkout.`))
                  .catch((e) => setError(e instanceof Error ? e.message : "That code can't be used."))
                  .finally(() => setCodeBusy(false));
              }} disabled={codeBusy}>Save code</WsOutline>
            </div>
          </Panel>
        )}

        <Panel title="Add-on renewal dates">
          <p className="text-[13px] text-[#69707e]">{addOns.length ? addOns.map(a => `${a.plan.name.replace(/ add-on$/i, '')} · ${a.cancelledAt ? `Ends ${fmtDate(a.currentPeriodEnd)}` : 'Active · Existing paid term'}`).join(' | ') : 'No active add-ons.'}</p>
        </Panel>
        <p className="text-[11px] text-slate-500">Test mode — changes take effect immediately. Stripe billing will be connected in Phase 2.</p>

        {manageOpen && (
          <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/40 p-4" onClick={() => setManageOpen(false)}>
            <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-xl border border-[#e4e6ed] bg-white p-6" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-base font-semibold text-slate-900">Manage renewal</h3>
                <button type="button" aria-label="Close" className="text-xl leading-none text-slate-500" onClick={() => setManageOpen(false)}>×</button>
              </div>
              <p className="mt-3 text-sm text-slate-600">Changes take effect at the end of the paid period. Access continues until then, and existing requests, messages and confirmed support stay accessible.</p>
              <div className="mt-4 divide-y divide-[#e4e6ed] text-sm">
                {base && paidBase && (
                  <div className="flex items-center justify-between gap-3 py-3">
                    <span><strong>{base.plan.name}</strong><br /><span className="text-xs text-slate-500">{cancelled ? `Ends ${fmtDate(base.currentPeriodEnd)}` : 'Automatic renewal'}</span></span>
                    {!cancelled && <WsOutline onClick={() => { setManageOpen(false); cancelRenewal(); }}>Cancel everything</WsOutline>}
                  </div>
                )}
                {addOns.map(a => (
                  <div key={a.id} className="flex items-center justify-between gap-3 py-3">
                    <span><strong>{a.plan.name}</strong><br /><span className="text-xs text-slate-500">{a.cancelledAt ? `Ends ${fmtDate(a.currentPeriodEnd)}` : 'Automatic renewal'}</span></span>
                    {!a.cancelledAt && <WsOutline onClick={() => { setManageOpen(false); removeAddOn(a); }}>Remove at renewal</WsOutline>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
        {checkoutPlan && (
          <CoordinatorCheckout plan={checkoutPlan} label={short(checkoutPlan)} onClose={() => setCheckoutPlan(null)}
            onDone={(msg) => { setCheckoutPlan(null); if (!checkoutPlan.isAddOn) setUser({ status: UserStatus.ACTIVE } as any); setNotice(msg); void load(); }} />
        )}
      </WorkspacePage>
    );
  }

  return (
    <>
      <PageHeader title={copy.title} description={copy.description} />
      <div style={{ maxWidth: 680, margin: '0 auto', padding: '32px 20px', display: 'flex', flexDirection: 'column', gap: 20 }}>
        <button type="button" onClick={() => router.back()}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: 'var(--clr-muted)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, width: 'fit-content' }}>
          <i className="bi bi-arrow-left" /> Back
        </button>

        {error && (
          <div style={{ background: 'var(--td-pink-tint)', border: '1px solid var(--td-pink)', borderRadius: 10, padding: '10px 14px', fontSize: 13, color: 'var(--td-pink-hover)' }}>
            <i className="bi bi-exclamation-circle" style={{ marginRight: 6 }} />{error}
          </div>
        )}
        {notice && (
          <div style={{ background: 'var(--td-grey-tint)', border: '1px solid var(--td-border)', borderRadius: 10, padding: '10px 14px', fontSize: 13, color: 'var(--td-dark-text)' }}>
            <i className="bi bi-check-circle-fill" style={{ marginRight: 6 }} />{notice}
          </div>
        )}

        {/* ── Current plan ─────────────────────────────────────────────── */}
        <div style={card}>
          <div style={eyebrow}>Current Plan</div>
          {base ? (
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 600, color: 'var(--clr-text)', marginBottom: 4 }}>{base.plan.name}</div>
                <div style={{ fontSize: 14, color: 'var(--clr-muted)' }}>
                  {isFree(base.plan) ? 'Free' : `${money(base.plan.amountAud)}/${isAnnual(base.plan.key) ? 'year' : 'month'}`}
                </div>
                {paidBase && (
                  <div style={{ display: 'flex', gap: 20, marginTop: 12, fontSize: 13, color: 'var(--clr-muted)', flexWrap: 'wrap' }}>
                    <span><i className="bi bi-calendar-check" style={{ marginRight: 5 }} />Started {fmtDate(base.startedAt)}</span>
                    {cancelled
                      ? <span><i className="bi bi-hourglass-split" style={{ marginRight: 5 }} />Paid through {fmtDate(base.currentPeriodEnd)} — will not renew</span>
                      : <span><i className="bi bi-arrow-repeat" style={{ marginRight: 5 }} />Renews {fmtDate(base.currentPeriodEnd)}</span>}
                  </div>
                )}
              </div>
              <span style={{ background: 'var(--td-grey)', color: 'var(--td-ink-700)', fontSize: 12, fontWeight: 700, borderRadius: 100, padding: '5px 14px', flexShrink: 0 }}>
                {cancelled ? 'Ending' : 'Active'}
              </span>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--td-pink)' }}>No active plan</div>
                <div style={{ fontSize: 13, color: 'var(--clr-muted)', marginTop: 4 }}>
                  Choose a plan below. Existing applications, connections, messages and confirmed work stay accessible.
                </div>
              </div>
            </div>
          )}

          {addOns.length > 0 && (
            <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {addOns.map(a => (
                <div key={a.id} style={{ fontSize: 13, color: 'var(--clr-muted)' }}>
                  + {a.plan.name} — {money(a.plan.amountAud)}/{isAnnual(a.plan.key) ? 'year' : 'month'}
                  {a.cancelledAt ? ` (paid through ${fmtDate(a.currentPeriodEnd)})` : ''}
                </div>
              ))}
            </div>
          )}

          {paidBase && !cancelled && (
            <button type="button" onClick={cancelRenewal} disabled={working === 'cancel'}
              style={{ marginTop: 16, fontSize: 13, fontWeight: 600, background: 'none', border: 'none', color: 'var(--td-pink)', cursor: 'pointer', padding: 0 }}>
              {working === 'cancel' ? 'Cancelling…' : 'Cancel renewal'}
            </button>
          )}
        </div>

        {/* ── Introductory actions (Worker + Coordinator + Provider) ───────────── */}
        {showAllowance && allowance && (
          <div style={card}>
            <div style={eyebrow}>Introductory actions</div>
            <div style={{ fontSize: 14, color: 'var(--clr-text)', fontWeight: 600 }}>
              {activeRole === 'SUPPORT_WORKER'
                ? `${allowance.remaining} of ${allowance.limit} once-only introductory Connect actions left`
                : `${allowance.used} of ${allowance.limit} once-only introductory actions used`}
            </div>
            <p style={{ fontSize: 13, color: 'var(--clr-muted)', marginTop: 6, lineHeight: 1.6 }}>
              They never reset and never expire.
              {allowance.exhausted &&
                ' Choose a subscription or buy a Shift Pass to continue. Existing requests, connections, messages and confirmed work stay accessible.'}
            </p>
          </div>
        )}

        {/* ── Plan options ─────────────────────────────────────────────── */}
        {basePlans.length > 0 && (
          <div style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
              <div style={{ ...eyebrow, marginBottom: 0 }}>{base ? 'Change Plan' : 'Choose a Plan'}</div>
              {hasAnnual && (
                <div style={{ display: 'inline-flex', border: '1.5px solid var(--td-border)', borderRadius: 100, overflow: 'hidden' }}>
                  {(['MONTHLY', 'ANNUAL'] as Billing[]).map(b => (
                    <button key={b} type="button" onClick={() => setBilling(b)}
                      style={{ fontSize: 12, fontWeight: 700, padding: '6px 14px', border: 'none', cursor: 'pointer',
                        background: billing === b ? 'var(--clr-primary)' : 'transparent', color: billing === b ? '#fff' : 'var(--clr-muted)' }}>
                      {b === 'MONTHLY' ? 'Monthly' : 'Annual — 35% off'}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {basePlans.map(plan => {
                const isCurrent = base?.plan.key === plan.key && !cancelled;
                return (
                  <div key={plan.id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px', borderRadius: 10,
                    border: isCurrent ? '2px solid var(--clr-primary)' : '1.5px solid var(--td-border)',
                    background: isCurrent ? 'rgba(183,37,88,0.03)' : 'var(--td-white)' }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--clr-text)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        {plan.name}
                        {isCurrent && <span style={{ background: 'rgba(183,37,88,0.1)', color: 'var(--clr-primary)', fontSize: 10, fontWeight: 600, borderRadius: 100, padding: '2px 8px' }}>Current</span>}
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--clr-muted)', marginTop: 3 }}>
                        {isFree(plan) ? 'Free' : `${money(plan.amountAud)}/${isAnnual(plan.key) ? 'year' : 'month'}`}
                      </div>
                      {plan.features && plan.features.length > 0 && (
                        <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 12, color: 'var(--clr-muted)', lineHeight: 1.6 }}>
                          {plan.features.filter(f => !/^Billed annually/.test(f)).map(f => <li key={f}>{f}</li>)}
                        </ul>
                      )}
                    </div>
                    {!isCurrent && (
                      <button type="button" onClick={() => selectPlan(plan)} disabled={!!working}
                        style={{ height: 36, padding: '0 20px', fontSize: 13, fontWeight: 700, opacity: working ? 0.6 : 1, cursor: working ? 'not-allowed' : 'pointer', flexShrink: 0 }}>
                        {working === plan.id ? 'Activating…' : base ? 'Switch' : 'Select'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            {!basePlans.every(isFree) && (
              <p style={{ fontSize: 12, color: 'var(--clr-muted)', marginTop: 14, lineHeight: 1.6 }}>
                Plans renew automatically each {periodWord} until cancelled. You can cancel at any time — cancellation takes effect at the end of the paid period and access continues until then.
                Paying provides access to Shiftify&apos;s technology and marketplace; it does not guarantee applications, responses or a confirmed worker, participant or shift.
              </p>
            )}
          </div>
        )}

        {/* ── Add-ons ──────────────────────────────────────────────────── */}
        {addOnPlans.length > 0 && (
          <div style={card}>
            <div style={eyebrow}>Add-ons</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {addOnPlans.map(plan => {
                const owned = ownedAddOnStems.has(plan.key.replace(/_ANNUAL$/, ''));
                const locked = !paidBase || cancelled;
                const requires = ADD_ON_REQUIRES[activeRole ?? ''];
                return (
                  <div key={plan.id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px', borderRadius: 10, border: '1.5px solid var(--td-border)' }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--clr-text)' }}>{plan.name}</div>
                      <div style={{ fontSize: 13, color: 'var(--clr-muted)', marginTop: 3 }}>{money(plan.amountAud)}/{isAnnual(plan.key) ? 'year' : 'month'}</div>
                      {plan.features && (
                        <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 12, color: 'var(--clr-muted)', lineHeight: 1.6 }}>
                          {plan.features.filter(f => !/^(Billed annually|Requires)/.test(f)).map(f => <li key={f}>{f}</li>)}
                        </ul>
                      )}
                      {locked && !owned && requires && (
                        <div style={{ fontSize: 12, color: 'var(--td-pink)', marginTop: 8 }}>Requires an active {requires} subscription.</div>
                      )}
                    </div>
                    {owned
                      ? <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--td-ink-700)' }}>Active</span>
                      : (
                        <button type="button" onClick={() => selectAddOn(plan)} disabled={!!working || locked}
                          style={{ height: 36, padding: '0 20px', fontSize: 13, fontWeight: 700, opacity: working || locked ? 0.5 : 1, cursor: working || locked ? 'not-allowed' : 'pointer', flexShrink: 0 }}>
                          {working === plan.id ? 'Adding…' : 'Add'}
                        </button>
                      )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Pay-As-You-Go Shift Pass (Pricing V2 §6) ─────────────────── */}
        {canBuyPass && (
          <div style={card}>
            <div style={eyebrow}>Pay as you go</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--clr-text)' }}>Shift Pass — {money(allowance!.shiftPassPriceAud!)}</div>
                <div style={{ fontSize: 13, color: 'var(--clr-muted)', marginTop: 3 }}>{shiftPassCopy}</div>
                <div style={{ fontSize: 12, color: 'var(--clr-muted)', marginTop: 6 }}>
                  One-time payment, no subscription. Activity that follows from the action stays free.
                </div>
              </div>
              <button type="button" onClick={buyShiftPass} disabled={!!working}
                style={{ height: 36, padding: '0 20px', fontSize: 13, fontWeight: 700, opacity: working ? 0.6 : 1, cursor: working ? 'not-allowed' : 'pointer', flexShrink: 0 }}>
                {working === 'shift-pass' ? 'Purchasing…' : 'Buy Shift Pass'}
              </button>
            </div>
          </div>
        )}

        <BillingHistoryCard />

        <p style={{ fontSize: 11, color: 'var(--clr-muted)', lineHeight: 1.5 }}>
          Test mode — changes take effect immediately. Stripe billing will be connected in Phase 2.
        </p>
      </div>
    </>
  );
}
