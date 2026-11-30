"use client";

// Plan Manager "Provider Responses" (client guide, 5 Nov 2026): view, shortlist, compare two or three, message,
// Propose to participant, or decline. A response or an accepted invitation never confirms support.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Inbox } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { Notice, PmModal, STAGE_LABEL, type PmResponse } from "@/components/pm/pm-shared";
import { ApplicantDocuments, canOpenApplicantDocuments } from "@/components/jobs/ApplicantDocuments";

export default function PmResponsesPage() {
  const [rows, setRows] = useState<PmResponse[] | null>(null);
  const [referral, setReferral] = useState<string>("");
  const [picked, setPicked] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => { setReferral(new URLSearchParams(window.location.search).get("referral") ?? ""); }, []);
  const load = () => api.get<{ responses: PmResponse[] }>("/pm/workspace/responses").then((r) => setRows(r.responses ?? [])).catch((e) => { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load responses" }); setRows([]); });
  useEffect(() => { void load(); }, []);

  async function act(r: PmResponse, kind: "shortlist" | "decline" | "propose") {
    setBusy(`${kind}:${r.id}`); setMsg(null);
    try {
      if (kind === "propose") await api.patch(`/pm/referrals/${r.referral.id}/responses/${r.id}/propose`, {});
      else await api.patch(`/jobs/${r.referral.id}/applications/${r.id}/${kind}`, {});
      setMsg({ ok: true, text: { shortlist: `${r.professional.name} shortlisted.`, decline: `${r.professional.name} declined.`, propose: `Proposed to the participant. They decide before the professional is asked to accept the handoff.` }[kind] });
      await load();
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "That action failed" }); }
    finally { setBusy(null); }
  }

  const referrals = useMemo(() => [...new Map((rows ?? []).map((r) => [r.referral.id, r.referral.title])).entries()], [rows]);
  const shown = (rows ?? []).filter((r) => (!referral || r.referral.id === referral) && r.status !== "WITHDRAWN");
  const compareRows = (rows ?? []).filter((r) => picked.includes(r.id));
  return (
    <>
      <PageHeader title="Provider Responses" description="Check suitability and current capabilities before proposing an option to the participant."
        actions={<button type="button" className="pd-btn" disabled={picked.length < 2} onClick={() => setComparing(true)}>Compare {picked.length ? `(${picked.length})` : ""}</button>} />
      <div className="ws-page">
        <Notice msg={msg} />
        <section className="pd-panel">
          <div className="pd-toolbar">
            <select value={referral} onChange={(e) => setReferral(e.target.value)} aria-label="Filter by referral"><option value="">All referrals</option>{referrals.map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select>
            <span className="text-xs text-[#69707e]">Tick two or three responses to compare them.</span>
          </div>
          <div className="pd-panel-head"><h2>Responses</h2></div>
          {rows === null ? <div className="pd-quiet-empty">Loading…</div> : shown.length === 0 ? (
            <div className="pd-empty"><Inbox /><h3>No responses yet</h3><p>Responses to your referrals appear here, linked to the original referral.</p></div>
          ) : (
            <div style={{ padding: "8px 0" }}>
              {shown.map((r) => {
                const inactive = ["DECLINED", "REQUEST_FILLED"].includes(r.status);
                return (
                  <article key={r.id} className="pd-request-row">
                    <div className="flex items-start gap-3">
                      <input type="checkbox" className="mt-1" aria-label={`Compare ${r.professional.name}`} checked={picked.includes(r.id)} disabled={!picked.includes(r.id) && picked.length >= 3}
                        onChange={(e) => setPicked((p) => e.target.checked ? [...p, r.id] : p.filter((x) => x !== r.id))} />
                      <div>
                        <div className="pd-row-title"><strong>{r.professional.name}</strong><span className="pd-badge">{r.applicantRole === "PROVIDER" ? "Provider" : "Independent worker"}</span>
                          <span className="pd-badge">{inactive ? (r.status === "DECLINED" ? "Declined" : "Request filled") : r.status === "SHORTLISTED" && r.handoff.stage === "RESPONSE" ? "Shortlisted" : STAGE_LABEL[r.handoff.stage]}</span></div>
                        <div className="pd-row-meta"><span>{r.referral.title}</span>{r.proposedRate != null && <span>${r.proposedRate.toFixed(2)}/hr</span>}<span>{new Date(r.createdAt).toLocaleDateString("en-AU", { day: "numeric", month: "short" })}</span></div>
                        {r.introduction && <p className="m-0 mt-1 line-clamp-2 text-sm text-[#69707e]">{r.introduction}</p>}
                        {canOpenApplicantDocuments(r.status) && <ApplicantDocuments jobId={r.referral.id} applicationId={r.id} />}
                      </div>
                    </div>
                    <div className="pd-row-end"><div className="pd-buttons">
                      <Link href={`/jobs/${r.referral.id}#job-messages`} className="pd-btn pd-btn-sm">Message</Link>
                      {!inactive && r.handoff.stage === "RESPONSE" && r.status !== "SHORTLISTED" && <button type="button" className="pd-btn pd-btn-sm" disabled={busy !== null} onClick={() => act(r, "shortlist")}>Shortlist</button>}
                      {!inactive && (r.handoff.stage === "RESPONSE" || r.handoff.stage === "GAP_REOPENED") && <button type="button" className="pd-btn pd-btn-sm pd-btn-primary" disabled={busy !== null} onClick={() => act(r, "propose")}>Propose to participant</button>}
                      {!inactive && r.handoff.stage === "RESPONSE" && <button type="button" className="pd-btn pd-btn-sm" disabled={busy !== null} onClick={() => act(r, "decline")}>Decline</button>}
                      {r.handoff.stage !== "RESPONSE" && <Link href={`/pm/handoffs?app=${r.id}`} className="pd-btn pd-btn-sm">Open handoff</Link>}
                    </div></div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
      {comparing && (
        <PmModal title="Compare responses" wide onClose={() => setComparing(false)} footer={<button type="button" className="pd-btn" onClick={() => setComparing(false)}>Close</button>}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr><th className="p-2 text-[#69707e]"></th>{compareRows.map((r) => <th key={r.id} className="p-2 text-[#17181d]">{r.professional.name}</th>)}</tr></thead>
              <tbody>
                {[["Type", (r: PmResponse) => r.applicantRole === "PROVIDER" ? "Provider" : "Independent worker"],
                  ["Referral", (r: PmResponse) => r.referral.title],
                  ["Proposed rate", (r: PmResponse) => r.proposedRate != null ? `$${r.proposedRate.toFixed(2)}/hr` : "To be agreed"],
                  ["Services", (r: PmResponse) => (r.professional.services ?? []).slice(0, 5).join(", ").replace(/_/g, " ").toLowerCase() || "—"],
                  ["Stage", (r: PmResponse) => STAGE_LABEL[r.handoff.stage]],
                  ["Introduction", (r: PmResponse) => r.introduction ?? "—"]].map(([label, fn]) => (
                  <tr key={label as string} className="border-t border-[#eef0f4]"><td className="p-2 font-semibold text-[#69707e]">{label as string}</td>{compareRows.map((r) => <td key={r.id} className="p-2 align-top text-[#17181d]">{(fn as (r: PmResponse) => string)(r)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </PmModal>
      )}
    </>
  );
}
