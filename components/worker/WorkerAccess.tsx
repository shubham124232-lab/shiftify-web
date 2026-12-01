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

/** Support Worker demo slim access strip: Basic, the introductory balance, or the choice once all 10 are used. */
export function WorkerAccessStrip() {
  const { basic, loading, allowance } = useWorkerAccess();
  // Wait for the allowance too, so a free account never flashes "all used" while it loads.
  if (loading || (!basic && !allowance)) return null;
  const limit = allowance?.limit ?? 10;
  const left = allowance?.remaining ?? 0;
  const exhausted = !basic && left <= 0;
  return (
    <div className={`mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm text-[#17181d] ${exhausted ? "border-[#f3c1d3] bg-[#fff8fb]" : "border-[#e4e6ed] bg-white"}`}>
      <span>
        <strong className="block">{basic ? "Basic active · Unlimited Connect" : exhausted ? `${limit} / ${limit} free actions used` : `${left} / ${limit} free actions left`}</strong>
        <span className="text-[#69707e]">{basic ? "Subscription access" : exhausted ? (allowance?.unconsumedShiftPass ? "1 Shift Pass available" : "Choose access for your next public Connect") : "Once only · No expiry"}</span>
      </span>
      <span className="pd-buttons">
        <Link href="/subscription" className="pd-btn pd-btn-sm">{basic ? "Manage" : exhausted ? "Choose Basic" : "View access"}</Link>
        {exhausted ? <Link href="/subscription?pass=1" className="pd-btn pd-btn-sm">Shift Pass ${(allowance?.shiftPassPriceAud ?? 9.99).toFixed(2)}</Link>
          : !basic && <Link href="/worker/action-guide" className="pd-btn pd-btn-sm">Details</Link>}
      </span>
    </div>
  );
}
