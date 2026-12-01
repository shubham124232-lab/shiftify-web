"use client";

// Plan Manager demo "Participant Cases": search, case cards (initial, name, suburb, status, Plan-managed, needs),
// Open case / Source providers, and "Add or connect participant" (choose Connect existing or Add authorised case, then the case form).
import { inScope, usePmScope } from "@/components/pm/PmParticipantSwitcher";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { Notice, type PmCaseRow } from "@/components/pm/pm-shared";
import { AddParticipantFlow, caseStatus } from "@/components/pm/PmCaseFlows";

export default function PmCasesPage() {
  const [rows, setRows] = useState<PmCaseRow[] | null>(null);
  const [scope] = usePmScope();
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = () => api.get<{ cases: PmCaseRow[] }>("/pm/cases").then((r) => setRows(r.cases ?? [])).catch((e) => { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load cases" }); setRows([]); });
  useEffect(() => { void load(); }, []);

  const needle = q.trim().toLowerCase();
  const shown = (rows ?? []).filter((r) => inScope(scope, r.participant.id)).filter((r) => !needle || [r.participant.name, r.participant.suburb ?? ""].join(" ").toLowerCase().includes(needle));
  return (
    <>
      <PageHeader title="Participant Cases" description="Authority, service gaps and administration in one participant view."
        actions={<button type="button" className="pd-btn pd-btn-primary" onClick={() => setAdding(true)}>Add or connect participant</button>} />
      <div className="ws-page">
        <Notice msg={msg} />
        <div className="pd-toolbar mb-4">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search preferred name or area" aria-label="Search participant cases" />
        </div>
        {rows === null ? <div className="pd-quiet-empty">Loading…</div> : shown.length === 0 ? (
          <section className="pd-panel"><div className="pd-quiet-empty">Nothing to show yet.</div></section>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {shown.map((r) => {
              const st = caseStatus(r);
              const approved = r.permissionStatus === "APPROVED" && !r.archived;
              return (
                <article key={r.connectionId} className="pd-panel pd-panel-pad m-0 flex flex-col">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#fde8ef] font-bold text-[#c91355]">{r.participant.name.charAt(0).toUpperCase()}</span>
                    <div><h3 className="m-0 text-[15px] font-bold text-[#17181d]">{r.participant.name}</h3><small className="text-[#69707e]">{r.participant.suburb ?? ""}</small></div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2"><span className={st.cls}>{st.label}</span>{approved && <span className="pd-badge pd-badge-routine">Plan-managed</span>}</div>
                  <p className="m-0 mt-3 flex-1 text-sm text-[#555a68]">{approved ? (r.needs || "") : "Approval is required before opening private case details or sourcing on this participant’s behalf."}</p>
                  <div className="pd-buttons mt-4">
                    <Link href={`/pm/cases/${r.participant.id}`} className="pd-btn pd-btn-sm">Open case</Link>
                    {approved && r.approvedPermissions.includes("SOURCE") && <Link href={`/referrals/post?participant=${r.participant.id}`} className="pd-btn pd-btn-sm pd-btn-primary">Source providers</Link>}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
      {adding && <AddParticipantFlow onClose={() => setAdding(false)} onSaved={(text) => { setAdding(false); setMsg({ ok: true, text }); void load(); }} />}
    </>
  );
}
