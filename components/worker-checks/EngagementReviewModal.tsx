"use client";

// "Engagement suitability review" (worker verification guide, 30 Oct 2026). The engaging party records that they
// reviewed this worker's required checks, task competence, participant needs, safety instructions and terms for
// this engagement. It records an acknowledgement only — it does not perform a check or establish legal authority.

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Chip, OutlineButton, PrimaryButton, fieldClass } from "@/components/coordinator/workspace-ui";
import { fmtDay, statusTone, type WorkerChecksDetail } from "./types";

export function EngagementReviewModal({ workerId, jobId, defaultParty, onClose, onRecorded }: {
  workerId: string; jobId?: string | null; defaultParty?: string; onClose: () => void; onRecorded: () => void;
}) {
  const [detail, setDetail] = useState<WorkerChecksDetail | null>(null);
  const [party, setParty] = useState(defaultParty ?? "");
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get<WorkerChecksDetail>(`/worker-checks/${workerId}`).then(setDetail).catch((e) => setError(e instanceof Error ? e.message : "Could not load this worker's checks"));
  }, [workerId]);

  async function record() {
    setBusy(true); setError(null);
    try {
      await api.post(`/worker-checks/${workerId}/reviews`, { jobId: jobId ?? undefined, engagingParty: party, acknowledged: ack });
      onRecorded();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not record the review"); setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#e4e6ed] bg-white" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[#e4e6ed] px-6 py-4">
          <h2 className="m-0 text-lg font-extrabold text-[#17181d]">Engagement suitability review</h2>
          <button type="button" className="text-sm font-semibold text-slate-500" onClick={onClose}>Close</button>
        </div>
        <div className="space-y-4 px-6 py-5 text-sm">
          {!detail ? <p className="m-0 text-slate-500">{error ?? "Loading…"}</p> : (<>
            <p className="m-0 text-slate-700">Worker: <b>{detail.worker.name}</b> · {jobId ? "Review for this request" : "General suitability review"}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone={detail.coreComplete ? "green" : detail.newWorkRestricted ? "red" : "amber"}>{detail.summary}</Chip>
              {detail.restrictedServices.map((s) => <Chip key={s} tone="amber">Restricted: {s}</Chip>)}
            </div>
            <ul className="m-0 list-none space-y-1.5 p-0">
              {detail.checks.filter((c) => c.status !== "NOT_APPLICABLE").map((c) => (
                <li key={c.key} className="flex items-center justify-between gap-3 rounded-lg border border-[#e4e6ed] px-3 py-2">
                  <span><b className="text-[#17181d]">{c.label}</b>{c.expiresAt ? <span className="text-xs text-slate-500"> · valid until {fmtDay(c.expiresAt)}</span> : null}</span>
                  <Chip tone={statusTone(c.status)}>{c.statusLabel}</Chip>
                </li>
              ))}
            </ul>
            {detail.newWorkRestricted && <p className="m-0 rounded-lg border border-red-200 bg-red-50 p-3 text-red-700">A core check is expired, suspended or revoked. This worker can&apos;t be confirmed for new work until it is current.</p>}
            <label className="block font-semibold text-[#17181d]">Engaging person or organisation
              <input className={`${fieldClass} mt-1 w-full`} value={party} onChange={(e) => setParty(e.target.value)} maxLength={200} />
            </label>
            <label className="flex items-start gap-2 text-[#17181d]">
              <input type="checkbox" className="mt-1" checked={ack} onChange={(e) => setAck(e.target.checked)} />
              I am authorised to act for the engaging party. I have reviewed the required checks, task competence, participant needs, safety instructions and terms for this engagement.
            </label>
            <p className="m-0 text-xs text-slate-500">This records your acknowledgement. It does not perform the checks, establish legal authority or remove Shiftify&apos;s own duties.</p>
            {error && <p className="m-0 text-red-600">{error}</p>}
          </>)}
        </div>
        <div className="flex justify-end gap-2 border-t border-[#e4e6ed] px-6 py-4">
          <OutlineButton onClick={onClose}>Cancel</OutlineButton>
          <PrimaryButton disabled={!detail || !ack || party.trim().length < 2 || busy} onClick={() => void record()}>{busy ? "Recording…" : "Record review"}</PrimaryButton>
        </div>
      </div>
    </div>
  );
}
