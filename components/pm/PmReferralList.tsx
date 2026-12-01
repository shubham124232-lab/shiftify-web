"use client";

// Plan Manager demo "Active Referrals" and "Service Gaps": search, status filter, referral rows (Manage / Continue draft)
// and, on Active Referrals, "Approach a professional".
import { inScope, usePmScope } from "@/components/pm/PmParticipantSwitcher";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { Notice, type PmReferral } from "@/components/pm/pm-shared";
import { ApproachPanel, REFERRAL_STATUSES, ReferralRow, demoStatus } from "@/components/pm/PmReferralBits";

export function PmReferralList({ gaps = false }: { gaps?: boolean }) {
  const [rows, setRows] = useState<PmReferral[] | null>(null);
  const [scope] = usePmScope();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("All");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    api.get<{ referrals: PmReferral[] }>("/pm/workspace/referrals").then((r) => setRows(r.referrals ?? []))
      .catch((e) => { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load referrals" }); setRows([]); });
  }, []);

  const needle = q.trim().toLowerCase();
  const shown = (rows ?? []).filter((r) => inScope(scope, r.forParticipantUserId)).filter((r) => {
    const s = demoStatus(r);
    return (!gaps || s === "Service gap") && (status === "All" || s === status)
      && (!needle || [r.title, r.participantShort ?? "", r.suburb].join(" ").toLowerCase().includes(needle));
  });
  return (
    <>
      <PageHeader title={gaps ? "Service Gaps" : "Active Referrals"}
        description={gaps ? "Unresolved needs remain visible until an outcome is recorded." : "Track participant-linked sourcing and connection handoff."}
        actions={<Link href="/referrals/post" className="pd-btn pd-btn-primary">Post Referral Request</Link>} />
      <div className="ws-page">
        <Notice msg={msg} />
        <div className="pd-toolbar mb-4">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search referral, participant or area" aria-label="Search referrals" />
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Referral status">{REFERRAL_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        </div>
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>{gaps ? "Unresolved service gaps" : "Your referrals"}</h2></div>
          {rows === null ? <div className="pd-quiet-empty">Loading…</div> : shown.length === 0 ? <div className="pd-quiet-empty">No matching referrals.</div> : (
            <div style={{ padding: "8px 0" }}>{shown.map((r) => <ReferralRow key={r.id} r={r} />)}</div>
          )}
        </section>
        {!gaps && <ApproachPanel onDone={(text) => setMsg({ ok: true, text })} />}
      </div>
    </>
  );
}
