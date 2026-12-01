"use client";

// Plan Manager demo "Participant view": switch the workspace between All participants and one participant.
// The choice is kept in this browser and narrows cases, referrals, responses, connections, follow-ups, messages, the dashboard and reports.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Users, ChevronDown } from "lucide-react";
import { api } from "@/lib/api";
import { caseStatus } from "@/components/pm/PmCaseFlows";
import type { PmCaseRow } from "@/components/pm/pm-shared";

const KEY = "pm-participant-view";
const EVENT = "pm-participant-view-change";

/** "all" or the participant's user id. */
export function usePmScope(): [string, (v: string) => void] {
  const [scope, setScope] = useState("all");
  useEffect(() => {
    const read = () => setScope(localStorage.getItem(KEY) || "all");
    read();
    window.addEventListener(EVENT, read);
    window.addEventListener("storage", read);
    return () => { window.removeEventListener(EVENT, read); window.removeEventListener("storage", read); };
  }, []);
  const set = (v: string) => { localStorage.setItem(KEY, v); window.dispatchEvent(new Event(EVENT)); };
  return [scope, set];
}

/** True when a row for this participant belongs in the current view. */
export const inScope = (scope: string, participantId: string | null | undefined) => scope === "all" || participantId === scope;

export function PmParticipantSwitcher() {
  const [scope, setScope] = usePmScope();
  const [cases, setCases] = useState<PmCaseRow[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { api.get<{ cases: PmCaseRow[] }>("/pm/cases").then((r) => setCases(r.cases ?? [])).catch(() => setCases([])); }, []);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  // A participant who is no longer connected falls back to the whole portfolio.
  useEffect(() => { if (scope !== "all" && cases.length && !cases.some((c) => c.participant.id === scope)) setScope("all"); }, [scope, cases]); // eslint-disable-line react-hooks/exhaustive-deps

  const selected = cases.find((c) => c.participant.id === scope) ?? null;
  const pick = (v: string) => { setScope(v); setOpen(false); };
  const sub = (c: PmCaseRow) => [c.participant.suburb, caseStatus(c).label].filter(Boolean).join(" · ");
  const avatar = (c: PmCaseRow | null) => (
    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#fde8ef] text-sm font-bold text-[#c91355]">{c ? c.participant.name.charAt(0).toUpperCase() : <Users className="h-4 w-4" />}</span>
  );
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-haspopup="listbox" aria-expanded={open} aria-label={`Participant view: ${selected?.participant.name ?? "All participants"}`}
        onClick={() => setOpen((v) => !v)} className="flex items-center gap-2 rounded-lg border border-[#e4e6ed] bg-white px-3 py-1.5 text-left">
        {avatar(selected)}
        <span className="leading-tight"><small className="block text-[11px] text-[#69707e]">Participant view</small><strong className="block text-sm text-[#17181d]">{selected?.participant.name ?? "All participants"}</strong></span>
        <ChevronDown className="h-4 w-4 text-[#69707e]" />
      </button>
      {open && (
        <div role="listbox" className="absolute right-0 z-30 mt-2 w-72 rounded-xl border border-[#e4e6ed] bg-white p-2 shadow-lg">
          <div className="px-2 pb-2 pt-1 text-xs font-semibold text-[#69707e]">Switch participant view</div>
          <button type="button" role="option" aria-selected={!selected} onClick={() => pick("all")} className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left ${!selected ? "bg-[#fff0f5]" : "hover:bg-[#fafbfc]"}`}>
            {avatar(null)}
            <span className="flex-1 leading-tight"><strong className="block text-sm text-[#17181d]">All participants</strong><small className="text-xs text-[#69707e]">{cases.length} participant{cases.length === 1 ? "" : "s"} · Whole portfolio</small></span>
            {!selected && <span aria-hidden="true">✓</span>}
          </button>
          <div className="my-1 border-t border-[#eef0f4]" />
          {cases.map((c) => (
            <button key={c.connectionId} type="button" role="option" aria-selected={c.participant.id === scope} onClick={() => pick(c.participant.id)}
              className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left ${c.participant.id === scope ? "bg-[#fff0f5]" : "hover:bg-[#fafbfc]"}`}>
              {avatar(c)}
              <span className="flex-1 leading-tight"><strong className="block text-sm text-[#17181d]">{c.participant.name}</strong><small className="text-xs text-[#69707e]">{sub(c)}</small></span>
              {c.participant.id === scope && <span aria-hidden="true">✓</span>}
            </button>
          ))}
          <Link href="/pm/cases" onClick={() => setOpen(false)} className="mt-1 block rounded-lg px-2 py-2 text-sm font-semibold text-[#c91355] hover:bg-[#fafbfc]">Manage participants →</Link>
        </div>
      )}
    </div>
  );
}
