"use client";

// Plan Manager "Reports" (Plan Manager demo): four tiles, open needs by participant and a CSV export.
// Only cases where the participant approved viewing are counted.
import { useEffect, useState } from "react";
import { BarChart2 } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { Notice } from "@/components/pm/pm-shared";

interface Report {
  totals: { openReferrals: number; unresolvedGaps: number; pendingReadiness: number; connected: number };
  openNeeds: { participantId: string; name: string; openReferrals: number; gaps: number }[];
  rows: { title: string; participant: string; service: string; status: string; area: string }[];
}

const csvCell = (v: string) => `"${String(v).replace(/"/g, '""')}"`;

export default function PmReportPage() {
  const [report, setReport] = useState<Report | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    api.get<{ report: Report }>("/pm/workspace/report").then((r) => setReport(r.report)).catch((e) => setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load the report" }));
  }, []);

  function exportCsv() {
    if (!report) return;
    const lines = [["Referral", "Participant", "Service", "Status", "Area"], ...report.rows.map((r) => [r.title, r.participant, r.service, r.status, r.area])];
    const blob = new Blob([lines.map((l) => l.map(csvCell).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "plan-manager-referrals.csv"; a.click();
    URL.revokeObjectURL(a.href);
  }

  const tiles: [string, number][] = report ? [
    ["Open referrals", report.totals.openReferrals], ["Unresolved gaps", report.totals.unresolvedGaps],
    ["Pending readiness", report.totals.pendingReadiness], ["Connected", report.totals.connected],
  ] : [];

  return (
    <>
      <PageHeader title="Reports" description="Referral activity across the participant cases you can view." />
      <div className="ws-page">
        <Notice msg={msg} />
        <div className="pd-stats">{tiles.map(([label, n]) => (
          <div key={label} className="pd-stat"><div className="pd-stat-top"><span>{label}</span><BarChart2 /></div><p className="pd-stat-num">{n}</p></div>
        ))}</div>
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Open needs by participant</h2><button type="button" className="pd-btn pd-btn-sm" disabled={!report?.rows.length} onClick={exportCsv}>Export CSV</button></div>
          {!report ? <div className="pd-quiet-empty">Loading…</div> : report.openNeeds.length === 0 ? (
            <div className="pd-empty"><BarChart2 /><h3>No approved cases yet</h3><p>Figures appear once participants approve viewing.</p></div>
          ) : (
            <div style={{ padding: "8px 0" }}>{report.openNeeds.map((n) => (
              <article key={n.participantId} className="pd-request-row">
                <div><div className="pd-row-title"><strong>{n.name}</strong></div>
                  <div className="pd-row-meta"><span>{n.openReferrals} open referral{n.openReferrals === 1 ? "" : "s"}</span><span>{n.gaps} service gap{n.gaps === 1 ? "" : "s"}</span></div></div>
              </article>
            ))}</div>
          )}
        </section>
      </div>
    </>
  );
}
