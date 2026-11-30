"use client";

// "What does this mean?" help tips for NDIS and Shiftify terms (client demos, 18 Nov 2026).
import { useId, useState } from "react";
import { HelpCircle } from "lucide-react";

export const GLOSSARY: Record<string, string> = {
  NDIS: "The National Disability Insurance Scheme funds supports for people with a permanent and significant disability.",
  "plan-managed": "A plan manager pays providers from the participant's NDIS plan on their behalf.",
  "self-managed": "The participant (or their nominee) pays providers directly and claims the cost back from the NDIS.",
  "NDIA-managed": "Also called agency-managed. The NDIA pays registered providers directly from the plan.",
  "Plan Manager": "A financial intermediary who pays invoices from a participant's NDIS plan. They can also help find providers.",
  "Support Coordinator": "Helps a participant understand their plan and connect with providers.",
  SIL: "Supported Independent Living — help and supervision with daily tasks for people living in shared or individual homes.",
  SDA: "Specialist Disability Accommodation — housing designed for people with very high support needs.",
  "service agreement": "A written agreement between the participant and provider about the supports, costs and how changes are handled.",
  "NDIS rate": "The maximum price set by the NDIS for a support item. Providers can charge up to this amount.",
  "timing band": "How soon support starts: Last Min (within 2 hours), Urgent (2–6 hours), Short Notice (6–48 hours) or Routine (over 48 hours).",
  "Respond by": "Offers have a deadline. Last Min 30 minutes, Urgent 2 hours, Short Notice 12 hours, Routine 24 hours, and never later than the start time.",
  "roster authority": "Permission to assign an employee to a shift under their employment agreement. Only employees can be assigned this way — independent workers accept offers themselves.",
  "worker checks": "Screening and credentials such as the NDIS Worker Screening Check, first aid and Working with Children Check.",
  connection: "A Plan Manager connection introduces a participant and a professional. It isn't a support booking yet.",
};

export function HelpTip({ term, text }: { term: string; text?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const body = text ?? GLOSSARY[term];
  if (!body) return null;
  return (
    <span className="relative inline-flex align-middle">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-[32px] items-center gap-1 rounded-full px-1.5 text-[13px] font-semibold text-[#c91355] hover:bg-[#fff0f5]">
        <HelpCircle size={16} aria-hidden="true" />
        <span className="sr-only">What does {term} mean?</span>
      </button>
      {open && (
        <span id={id} role="note" className="absolute left-0 top-full z-30 mt-1 w-72 rounded-lg border border-slate-200 bg-white p-3 text-[14px] font-normal leading-relaxed text-slate-700 shadow-lg">
          <strong className="block text-slate-900">What does &ldquo;{term}&rdquo; mean?</strong>{body}
        </span>
      )}
    </span>
  );
}

/** Shows a help tip for each glossary term found in a piece of text (case-insensitive). */
export function GlossaryTips({ text }: { text: string }) {
  const found = Object.keys(GLOSSARY).filter((t) => new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text));
  if (found.length === 0) return null;
  return (
    <span className="ml-1 inline-flex flex-wrap items-center gap-1 text-[13px] text-slate-500">
      {found.slice(0, 3).map((t) => <span key={t} className="inline-flex items-center">{t}<HelpTip term={t} /></span>)}
    </span>
  );
}
