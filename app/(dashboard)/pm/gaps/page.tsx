"use client";

// Plan Manager "Service Gaps" (client guide, 5 Nov 2026): unresolved needs stay visible. A replacement starts a new
// referral draft under current authority with revised requirements.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { TierBadge } from "@/components/provider/timing";
import { Notice, type PmReferral } from "@/components/pm/pm-shared";

export default function PmGapsPage() {
  const router = useRouter();
  const [rows, setRows] = useState<PmReferral[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    api.get<{ referrals: PmReferral[] }>("/pm/workspace/referrals")
      // Gaps: declined or failed handoffs, and live referrals past their start with no connection.
      .then((r) => setRows((r.referrals ?? []).filter((x) => x.display === "Service gap" || (x.status === "OPEN" && x.display === "Live" && new Date(x.scheduledStartAt) < new Date()))))
      .catch((e) => { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load service gaps" }); setRows([]); });
  }, []);
  async function replacement(id: string) {
    setBusy(id); setMsg(null);
    try { const r = await api.post<{ job: { id: string } }>(`/jobs/${id}/duplicate`, {}); router.push(`/jobs/${r.job.id}`); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not start a replacement draft" }); setBusy(null); }
  }
  return (
    <>
      <PageHeader title="Service Gaps" description="Unresolved needs stay visible until a connection is recorded. A replacement creates a new referral draft." />
      <div className="ws-page">
        <Notice msg={msg} />
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Open gaps</h2></div>
          {rows === null ? <div className="pd-quiet-empty">Loading…</div> : rows.length === 0 ? (
            <div className="pd-empty"><AlertTriangle /><h3>No unresolved service gaps</h3><p>When a participant declines or a professional can&apos;t continue, the need appears here.</p></div>
          ) : (
            <div style={{ padding: "8px 0" }}>{rows.map((r) => (
              <article key={r.id} className="pd-request-row">
                <div><div className="pd-row-title"><TierBadge urgency={r.urgency} /><strong>{r.title}</strong><span className="pd-badge pd-badge-rapid">Service gap</span></div>
                  <div className="pd-row-meta">{r.participantShort && <span>{r.participantShort}</span>}<span>{r.suburb}</span><span>{r.responses} response{r.responses === 1 ? "" : "s"}</span></div></div>
                <div className="pd-row-end"><div className="pd-buttons">
                  <Link href={`/pm/responses?referral=${r.id}`} className="pd-btn pd-btn-sm">Review responses</Link>
                  <button type="button" className="pd-btn pd-btn-sm pd-btn-primary" disabled={busy !== null} onClick={() => replacement(r.id)}>{busy === r.id ? "Creating…" : "Create replacement draft"}</button>
                </div></div>
              </article>
            ))}</div>
          )}
        </section>
      </div>
    </>
  );
}
