"use client";

// Support Coordinator "Add-ons": each optional tool on its own card (Growth, Speed from the plan
// catalogue), plus Shift Blast SMS, which has no package or price yet.

import { useCallback, useEffect, useState } from "react";
import { CoordinatorCheckout } from "@/components/subscription/CoordinatorCheckout";
import { api } from "@/lib/api";
import {
  WorkspacePage, Panel, Chip, PrimaryButton, OutlineButton, Empty, ErrorNote, BORDER,
} from "@/components/coordinator/workspace-ui";

interface ApiPlan { id: string; key: string; name: string; amountAud: number | string; features?: string[]; isAddOn?: boolean }
interface Sub { id: string; cancelledAt: string | null; plan: ApiPlan }

const isAnnual = (key: string) => key.endsWith("_ANNUAL");
const isFree = (p: ApiPlan) => p.key.endsWith("_FREE") || Number(p.amountAud) === 0;
const money = (v: number | string) => `$${Number(v).toFixed(2)}`;
const stem = (key: string) => key.replace(/_ANNUAL$/, "");

export default function AddOnsPage() {
  const [plans, setPlans] = useState<ApiPlan[] | null>(null);
  const [subs, setSubs] = useState<Sub[]>([]);
  const [working, setWorking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [p, s] = await Promise.all([
      api.get<{ plans: ApiPlan[] }>("/subscriptions/plans?role=COORDINATOR").catch(() => ({ plans: [] as ApiPlan[] })),
      api.get<{ subscriptions: Sub[] }>("/subscriptions/me/all").catch(() => ({ subscriptions: [] as Sub[] })),
    ]);
    setPlans(p.plans ?? []);
    setSubs(s.subscriptions ?? []);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const base = subs.find((s) => !s.plan.isAddOn);
  const hasPro = !!base && !isFree(base.plan) && !base.cancelledAt;
  const owned = new Set(subs.filter((s) => s.plan.isAddOn).map((s) => stem(s.plan.key)));
  // Demo order and wording: Growth first, then Speed.
  const COPY: Record<string, { name: string; blurb: string; note: string }> = {
    growth: { name: "Growth", blurb: "Direct Invite, expanded professional network access and enhanced profile visibility.", note: "" },
    speed: { name: "Speed", blurb: "Available Now filtering, a focused replacement desk and urgent sourcing preferences.", note: " Matching and replacement remain core functions." },
  };
  const copyOf = (p: ApiPlan) => (/speed/i.test(p.name) ? COPY.speed : COPY.growth);
  const monthly = (plans ?? []).filter((p) => p.isAddOn && !isAnnual(p.key))
    .sort((a, b) => Number(/speed/i.test(a.name)) - Number(/speed/i.test(b.name)));
  const annualOf = (p: ApiPlan) => (plans ?? []).find((a) => a.key === `${p.key}_ANNUAL`);

  const [checkoutPlan, setCheckoutPlan] = useState<ApiPlan | null>(null);
  async function add(plan: ApiPlan) {
    setWorking(plan.id); setError(null); setNotice(null);
    try { await api.post("/subscriptions/add-on", { planId: plan.id }); await load(); setNotice(`${plan.name} added.`); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not add this add-on."); }
    finally { setWorking(null); }
  }

  return (
    <WorkspacePage title="Add-ons" description="Choose each optional tool separately. All require active Pro.">
      {error && <ErrorNote>{error}</ErrorNote>}
      {notice && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-800">{notice}</div>}

      {plans === null ? <Panel><Empty>Loading…</Empty></Panel> : (
        <div className="grid gap-6 md:grid-cols-2">
          {monthly.map((p) => {
            const annual = annualOf(p);
            const isOwned = owned.has(stem(p.key));
            const c = copyOf(p);
            return (
              <section key={p.id} className={`flex flex-col rounded-xl border ${isOwned ? "border-[#c91355]" : BORDER} bg-white p-6`}>
                <h2 className="text-base">{c.name}</h2>
                <p className="mt-1 font-display text-[29px] font-extrabold leading-tight">{money(p.amountAud)}<span className="text-xs font-normal text-[#69707e]"> / month</span></p>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-[#17181d]">{c.blurb}</p>
                <p className="mt-3 text-sm text-[#69707e]">{annual ? `Annual: ${money(annual.amountAud)}. ` : ""}Requires Pro.{c.note}</p>
                <div className="mt-5">
                  {isOwned ? (/speed/i.test(p.name) ? <OutlineButton href="/find/replacement-desk">Open replacement desk</OutlineButton> : <Chip tone="green">Active</Chip>)
                    : <PrimaryButton onClick={() => setCheckoutPlan(p)} disabled={!hasPro || !!working}>{working === p.id ? "Adding…" : `Add ${c.name}`}</PrimaryButton>}
                </div>
              </section>
            );
          })}
          {!monthly.length && <Panel><Empty>No add-ons are available for your account right now.</Empty></Panel>}
        </div>
      )}

      <section className={`flex flex-wrap items-center justify-between gap-5 rounded-xl border ${BORDER} bg-white p-6`}>
        <div className="max-w-[750px]">
          <p className="text-xs font-bold uppercase tracking-[1px] text-[#69707e]">Speed tools · Separate optional add-on</p>
          <h2 className="my-2 text-[22px]">Shift Blast SMS</h2>
          <p className="text-[13px] leading-relaxed text-[#17181d]">Send an active request to selected eligible Support Workers, Providers or both.</p>
          <div className="mt-2 flex flex-wrap gap-2"><Chip tone={{ bg: "#fff0f5", color: "#c91355" }}>Pro subscribers</Chip><Chip tone="blue">Packages &amp; rates to be decided</Chip></div>
          <p className="mt-2 text-[13px] text-[#69707e]">Separate from the existing Speed add-on. No Speed purchase is required. Ordinary matching continues without SMS.</p>
        </div>
        <PrimaryButton href="/shift-blast">Explore Shift Blast</PrimaryButton>
      </section>

      <p className="text-xs text-[#69707e]">Prices shown include GST. Shift Blast has no final package or price. Pro, Growth and Speed are separate subscriptions; an add-on never grants participant authority.</p>
    {checkoutPlan && (
        <CoordinatorCheckout plan={checkoutPlan} label={copyOf(checkoutPlan).name} onClose={() => setCheckoutPlan(null)}
          onDone={(msg) => { setCheckoutPlan(null); setNotice(msg); void load(); }} />
      )}
    </WorkspacePage>
  );
}
