"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { respondByLabel } from "./offer-window";
import { HelpTip } from "@/components/a11y/HelpTip";

/** "Respond by …" chip that refreshes every 30 seconds and turns red once the offer has expired. */
export function RespondBy({ deadline, className = "" }: { deadline: string | Date | null | undefined; className?: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(t); }, []);
  if (!deadline) return null;
  const expired = new Date(deadline) <= now;
  return (
    <span
      role="status"
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-semibold ${expired ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"} ${className}`}
    >
      <Clock size={14} aria-hidden="true" />
      {respondByLabel(deadline, now)}
    </span>
  );
}

/** Respond-by chip with its "What does this mean?" tip. */
export function RespondByWithHelp({ deadline }: { deadline: string | Date | null | undefined }) {
  if (!deadline) return null;
  return (
    <span className="inline-flex items-center">
      <RespondBy deadline={deadline} />
      <HelpTip term="Respond by" />
    </span>
  );
}
