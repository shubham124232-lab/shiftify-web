"use client";

// Plan Manager "Reports" (Plan Manager demo): four tiles, open needs by participant and a CSV export.
// Only cases where the participant approved viewing are counted.
import { inScope, usePmScope } from "@/components/pm/PmParticipantSwitcher";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { Notice } from "@/components/pm/pm-shared";

interface Report {
  totals: { openReferrals: number; unresolvedGaps: number; pendingReadiness: number; connected: number };
  openNeeds: { participantId: string; name: string; openReferrals: number; gaps: number }[];
  rows: { participantId: string; title: string; participant: string; service: string; status: string; area: string }[];
}

const csvCell = (v: string) => `"${String(v).replace(/"/g, '""')}"`;

export default function PmReportPage() {
  const [report, setReport] = useState<Report | null>(null);
  const [scope] = usePmScope();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    api.get<{ report: Report }>("/pm/workspace/report").then((r) => setReport(r.report)).catch((e) => setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load the report" }));
  }, []);

  const scopedRows = (report?.rows ?? []).filter((r) => inScope(scope, r.participantId));
  const count = (...statuses: string[]) => scopedRows.filter((r) => statuses.includes(r.status)).length;

  function exportCsv() {
    if (!report) return;
    const lines = [["Referral", "Participant", "Service", "Status", "Area"], ...scopedRows.map((r) => [r.title, r.participant, r.service, r.status, r.area])];
    const blob = new Blob([lines.map((l) => l.map(csvCell).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "Shiftify_Plan_Manager_Referrals.csv"; a.click();
    URL.revokeObjectURL(a.href);
  }

  const tiles: [string, number][] = report ? [
    ["Open referrals", count("Live")], ["Unresolved gaps", count("Gap reopened")],
    ["Pending readiness", count("Proposed to participant", "Offer sent")], ["Connected", count("Connected")],
  ] : [];

  return (
    <>
      <PageHeader title="Reports" description="Operational referral and administrative activity."
        actions={<button type="button" className="pd-btn" disabled={!scopedRows.length} onClick={exportCsv}>Export CSV</button>} />
      <div className="ws-page">
        <Notice msg={msg} />
        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{tiles.map(([label, n]) => (
          <Link key={label} href="/referrals" className="pd-stat"><div className="pd-stat-top"><span>{label}</span></div><p className="pd-stat-num">{n}</p></Link>
        ))}</div>
        <section className="pd-panel"><div className="pd-panel-head"><h2>Open needs by participant</h2></div>
          {!report ? <div className="pd-quiet-empty">Loading…</div> : (
            <div className="overflow-x-auto px-5 pb-5">
              <table className="w-full text-left text-sm">
                <thead><tr className="text-[#69707e]"><th className="p-2">Participant</th><th className="p-2">Open referrals</th><th className="p-2">Gaps</th><th className="p-2">Action</th></tr></thead>
                <tbody>{report.openNeeds.filter((n) => inScope(scope, n.participantId)).map((n) => (
                  <tr key={n.participantId} className="border-t border-[#eef0f4]"><td className="p-2">{n.name}</td><td className="p-2">{n.openReferrals}</td><td className="p-2">{n.gaps}</td><td className="p-2"><Link href={`/pm/cases/${n.participantId}`} className="pd-btn pd-btn-sm">Case</Link></td></tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
