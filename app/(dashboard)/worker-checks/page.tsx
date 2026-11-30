"use client";

// SC "Worker Checks" (worker verification guide, 30 Oct 2026): review each individual worker's specific checks and
// record your own engagement assessment. Only individual worker checks appear here — an organisation's registration
// does not verify every person it supplies. Summaries are scoped: no raw documents, screening numbers or addresses.

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { WorkspacePage, Panel, Chip, OutlineButton, PrimaryButton, Empty, ErrorNote, Avatar } from "@/components/coordinator/workspace-ui";
import { EngagementReviewModal } from "@/components/worker-checks/EngagementReviewModal";
import { fmtDay, statusTone, type WorkerChecksDetail, type WorkerChecksRow } from "@/components/worker-checks/types";
import { useAuth } from "@/hooks/useAuth";

export default function WorkerChecksPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<WorkerChecksRow[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<WorkerChecksDetail | null>(null);
  const [reviewFor, setReviewFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(() => {
    api.get<{ workers: WorkerChecksRow[] }>("/worker-checks").then((r) => {
      setRows(r.workers ?? []);
      setSelected((cur) => cur ?? r.workers?.[0]?.worker.id ?? null);
    }).catch((e) => { setRows([]); setError(e instanceof Error ? e.message : "Could not load worker checks"); });
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!selected) { setDetail(null); return; }
    setDetail(null);
    api.get<WorkerChecksDetail>(`/worker-checks/${selected}`).then(setDetail).catch((e) => setError(e instanceof Error ? e.message : "Could not load checks"));
  }, [selected]);

  return (
    <WorkspacePage title="Worker Checks" providerCrumb="Provider / Worker checks" description="Review the worker's specific checks and record your own engagement assessment.">
      {error && <ErrorNote>{error}</ErrorNote>}
      {notice && <p className="m-0 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      <p className="m-0 text-[13px] text-[#69707e]">Only individual worker checks appear here. An organisation&apos;s registration does not verify every person it supplies.</p>
      {rows === null ? <Empty>Loading…</Empty> : rows.length === 0 ? (
        <Empty>No workers yet. Workers appear here once they respond to your requests, accept an invitation or are saved.</Empty>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
          <Panel title="Workers" bodyClassName="p-2">
            <ul className="m-0 list-none space-y-1 p-0">
              {rows.map((r) => (
                <li key={r.worker.id}>
                  <button type="button" onClick={() => setSelected(r.worker.id)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left ${selected === r.worker.id ? "bg-[#fff0f5]" : "hover:bg-slate-50"}`}>
                    <Avatar name={r.worker.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-[#17181d]">{r.worker.name}</span>
                      <span className="block text-xs text-[#69707e]">{r.summary}{r.lastReview ? (r.lastReview.stale ? " · review out of date" : " · reviewed") : ""}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
          {!detail ? <Empty>Loading checks…</Empty> : (
            <div className="space-y-6">
              <Panel title={detail.worker.name} action={<PrimaryButton onClick={() => setReviewFor(detail.worker.id)}>Record engagement review</PrimaryButton>}>
                <div className="flex flex-wrap items-center gap-2">
                  <Chip tone={detail.coreComplete ? "green" : detail.newWorkRestricted ? "red" : "amber"}>{detail.summary}</Chip>
                  {detail.restrictedServices.map((s) => <Chip key={s} tone="amber">Restricted: {s}</Chip>)}
                  {detail.expiringSoon.length > 0 && <Chip tone="amber">Expiring within 30 days: {detail.expiringSoon.join(", ")}</Chip>}
                </div>
                <p className="m-0 mt-3 text-[13px] text-[#69707e]">Review the scope, dates and suitability for this engagement. Upload alone never counts as checked.</p>
              </Panel>
              <Panel title="Check details">
                <ul className="m-0 list-none space-y-3 p-0">
                  {detail.checks.map((c) => (
                    <li key={c.key} className="rounded-lg border border-[#e4e6ed] p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="m-0 text-sm font-bold text-[#17181d]">{c.label} <span className="text-xs font-semibold text-[#69707e]">· {c.scope === "CORE" ? "Required" : c.appliesTo}</span></p>
                          <p className="m-0 mt-1 text-[13px] text-[#69707e]">{c.explanation}</p>
                          <p className="m-0 mt-1 text-xs text-[#69707e]">
                            {[c.checkedAt ? `Checked ${fmtDay(c.checkedAt)}` : null, c.expiresAt ? `Valid until ${fmtDay(c.expiresAt)}` : null, c.nextAction].filter(Boolean).join(" · ")}
                          </p>
                        </div>
                        <Chip tone={statusTone(c.status)}>{c.statusLabel}</Chip>
                      </div>
                    </li>
                  ))}
                </ul>
              </Panel>
              <Panel title="Engagement review history">
                {detail.reviews.length === 0 ? <p className="m-0 text-sm text-[#69707e]">No engagement review recorded yet.</p> : (
                  <ul className="m-0 list-none space-y-2 p-0 text-sm">
                    {detail.reviews.map((r) => (
                      <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e4e6ed] px-3 py-2">
                        <span>{fmtDay(r.createdAt)} · {r.engagingParty}{r.jobId ? " · for a request" : " · general"}</span>
                        <Chip tone={r.stale ? "amber" : "green"}>{r.stale ? "Checks changed since review" : "Current"}</Chip>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="m-0 mt-3 text-xs text-[#69707e]">A review records your acknowledgement only. It does not perform a check or remove Shiftify&apos;s own duties.</p>
              </Panel>
              <OutlineButton href="/find">Find workers and Providers</OutlineButton>
            </div>
          )}
        </div>
      )}
      {reviewFor && (
        <EngagementReviewModal workerId={reviewFor} defaultParty={user?.name ?? ""} onClose={() => setReviewFor(null)}
          onRecorded={() => { setReviewFor(null); setNotice("Engagement review recorded."); const id = selected; setSelected(null); setTimeout(() => setSelected(id), 0); load(); }} />
      )}
    </WorkspacePage>
  );
}
