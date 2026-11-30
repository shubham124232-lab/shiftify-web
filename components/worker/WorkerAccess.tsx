"use client";

// Support Worker access helpers (client demo, 5 Nov 2026): Basic includes My Schedule and Available Now; free accounts
// have 10 once-only introductory Connect actions, then Basic or a single $9.99 Shift Pass.
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

interface Allowance { applies: boolean; remaining: number; limit: number; unconsumedShiftPass?: boolean; shiftPassPriceAud?: number | null }

export function useWorkerAccess() {
  const [planKey, setPlanKey] = useState<string | null | undefined>(undefined);
  const [allowance, setAllowance] = useState<Allowance | null>(null);
  useEffect(() => {
    api.get<{ subscriptions: { status?: string; plan?: { key?: string; isAddOn?: boolean } }[] }>("/subscriptions/me/all")
      .then((r) => setPlanKey((r.subscriptions ?? []).map((s) => s.plan?.key ?? "").find((k) => k.startsWith("WORKER_BASIC")) ?? null))
      .catch(() => setPlanKey(null));
    api.get<{ allowance: Allowance }>("/subscriptions/me/allowance").then((r) => setAllowance(r.allowance)).catch(() => {});
  }, []);
  return { basic: !!planKey, loading: planKey === undefined, planKey, allowance };
}

/** The demo's single status line: Basic, introductory balance, or the Basic / Shift Pass choice once used. */
export function WorkerAccessStrip() {
  const { basic, loading, allowance } = useWorkerAccess();
  if (loading) return null;
  let text: ReactNode;
  if (basic) text = <><strong>Basic active</strong> · Unlimited Connect <span className="text-[#69707e]">· Subscription access</span></>;
  else if (allowance && allowance.remaining > 0) text = <><strong>{allowance.remaining} / {allowance.limit}</strong> free actions left <span className="text-[#69707e]">· Once only · No expiry</span></>;
  else text = <><strong>{allowance?.limit ?? 10} / {allowance?.limit ?? 10}</strong> free actions used <span className="text-[#69707e]">· Choose Basic or a ${(allowance?.shiftPassPriceAud ?? 9.99).toFixed(2)} Shift Pass for your next Connect. Browsing, messages and existing support stay available.</span></>;
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e4e6ed] bg-white px-4 py-3 text-sm text-[#17181d]">
      <span>{text}</span>
      <span className="pd-buttons"><Link href="/subscription" className="pd-btn pd-btn-sm">{basic ? "Manage" : "View access"}</Link></span>
    </div>
  );
}

