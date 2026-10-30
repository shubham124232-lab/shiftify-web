"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

interface SubRow { cancelledAt: string | null; plan: { key: string; name: string; amountAud: number | string; isAddOn?: boolean } }

/** Which paid plan / add-ons the signed-in coordinator holds (null until loaded). */
export function useCoordinatorPlan(): { hasPro: boolean; hasSpeed: boolean; hasGrowth: boolean } | null {
  const [plan, setPlan] = useState<{ hasPro: boolean; hasSpeed: boolean; hasGrowth: boolean } | null>(null);
  useEffect(() => {
    api.get<{ subscriptions: SubRow[] }>("/subscriptions/me/all")
      .then((r) => {
        const subs = r.subscriptions ?? [];
        const addOn = (re: RegExp) => subs.some((s) => s.plan.isAddOn && re.test(s.plan.name) && !s.cancelledAt);
        setPlan({
          hasPro: subs.some((s) => !s.plan.isAddOn && Number(s.plan.amountAud) > 0 && !s.cancelledAt),
          hasSpeed: addOn(/speed/i),
          hasGrowth: addOn(/growth/i),
        });
      })
      .catch(() => setPlan({ hasPro: false, hasSpeed: false, hasGrowth: false }));
  }, []);
  return plan;
}
