"use client";

// Demo "?" help button: a short plain-language meaning shown under the field or notice that uses the term.
import { useState } from "react";

const GLOSSARY = {
  "NDIS": "National Disability Insurance Scheme. Check the support and funding requirements for this person.",
  "SIL": "Supported Independent Living: support with daily life at home. It is separate from the accommodation.",
  "SDA": "Specialist Disability Accommodation: suitable housing for eligible people, separate from support services.",
  "NDIA-managed": "The NDIA manages these funds. The relevant service must meet the applicable provider requirements.",
  "Plan-managed": "A plan manager handles eligible provider invoices. Shiftify does not process support invoices or payments.",
} as const;

export function TermHelp({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  // Same rule as the demo: the first glossary term found in the field's text (its label, options or note).
  const term = (Object.keys(GLOSSARY) as (keyof typeof GLOSSARY)[]).find((t) => text.toLowerCase().includes(t.toLowerCase()));
  if (!term) return null;
  return (
    <span className="mt-1 block font-normal">
      {/* preventDefault keeps a click inside a <label> from also moving focus to its field. */}
      <button type="button" aria-label={`What does ${term} mean?`} aria-expanded={open} onClick={(e) => { e.preventDefault(); setOpen((v) => !v); }}
        className="inline-grid h-6 w-6 place-items-center rounded-full border border-[#d9dce4] bg-white text-xs font-bold text-[#555a68]">?</button>
      {open && <span className="mt-1 block rounded-md border border-[#e4e6ed] bg-[#f8f9fb] px-3 py-2 text-xs text-[#555a68]">{GLOSSARY[term]}</span>}
    </span>
  );
}
