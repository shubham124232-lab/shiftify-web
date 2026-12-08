"use client";

// Booking flow v3: "Uses 1 of your free actions (7 left)" / "Uses a Shift Pass" under the Respond button.
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

// freeTier false = a paid plan, so responding uses no introductory action.
interface Allowance { applies: boolean; limit: number; used: number; remaining: number; exhausted: boolean; freeTier?: boolean }

export function RespondAllowanceLine() {
  const [allowance, setAllowance] = useState<Allowance | null>(null);
  useEffect(() => {
    api.get<{ allowance: Allowance | null }>("/subscriptions/me/allowance")
      .then((r) => setAllowance(r.allowance ?? null))
      .catch(() => setAllowance(null));
  }, []);
  if (!allowance || !allowance.applies || allowance.freeTier === false) return null;
  const text = allowance.exhausted
    ? "Uses a Shift Pass"
    : `Uses 1 of your free actions (${allowance.remaining} left)`;
  return <p className="m-0 text-center text-xs text-slate-500">{text}</p>;
}
