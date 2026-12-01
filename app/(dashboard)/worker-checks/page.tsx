"use client";

// "Worker Documents": a plain list of what connected workers have uploaded. Shiftify does not verify documents,
// so there are no statuses or reviews here. Files are opened from an application on the poster's own request.
// The route stays /worker-checks.

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { WorkspacePage, Panel, OutlineButton, Empty, ErrorNote, Avatar } from "@/components/coordinator/workspace-ui";
import { fmtDay, type WorkerDocumentsDetail, type WorkerDocumentsRow } from "@/components/worker-checks/types";
import { useAuth } from "@/hooks/useAuth";
import { EngagerWorkerChecks } from "@/components/checks/WorkerChecksScreens";

const typeName = (v: string) => v.replace(/_/g, " ").toLowerCase().replace(/\b(ndis|wwcc|cpr|abn)\b/g, (w) => w.toUpperCase()).replace(/^./, (c) => c.toUpperCase());
const submitted = (n: number) => (n === 0 ? "No documents submitted" : `${n} document${n === 1 ? "" : "s"} submitted`);

export default function WorkerChecksRoute() {
  const { activeRole } = useAuth();
  // Participant demo "Worker Checks" (engagement reviews). Other roles keep this page until their screens are matched.
  if (activeRole === "PARTICIPANT") return <EngagerWorkerChecks />;
  return <WorkerDocumentsPage />;
}

function WorkerDocumentsPage() {
  const [rows, setRows] = useState<WorkerDocumentsRow[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<WorkerDocumentsDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get<{ workers: WorkerDocumentsRow[] }>("/worker-checks").then((r) => {
      setRows(r.workers ?? []);
      setSelected((cur) => cur ?? r.workers?.[0]?.worker.id ?? null);
    }).catch((e) => { setRows([]); setError(e instanceof Error ? e.message : "Could not load worker documents"); });
  }, []);
  useEffect(() => {
    if (!selected) { setDetail(null); return; }
    setDetail(null);
    api.get<WorkerDocumentsDetail>(`/worker-checks/${selected}`).then(setDetail).catch((e) => setError(e instanceof Error ? e.message : "Could not load documents"));
  }, [selected]);

  return (
    <WorkspacePage title="Worker Documents" providerCrumb="Provider / Worker documents" description="See what each connected worker has submitted.">
      {error && <ErrorNote>{error}</ErrorNote>}
      <p className="m-0 text-[13px] text-[#69707e]">Shiftify does not verify documents. To open a worker&apos;s files, use their application on your request and check them yourself.</p>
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
                      <span className="block text-xs text-[#69707e]">{submitted(r.documentCount)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
          {!detail ? <Empty>Loading documents…</Empty> : (
            <div className="space-y-6">
              <Panel title={detail.worker.name}>
                {detail.documents.length === 0 ? <p className="m-0 text-sm text-[#69707e]">No documents submitted.</p> : (
                  <ul className="m-0 list-none space-y-3 p-0">
                    {detail.documents.map((d) => (
                      <li key={d.id} className="rounded-lg border border-[#e4e6ed] p-4">
                        <p className="m-0 text-sm font-bold text-[#17181d]">{d.title || typeName(d.docType)}</p>
                        <p className="m-0 mt-1 text-xs text-[#69707e]">
                          {[
                            d.title ? typeName(d.docType) : null,
                            `Uploaded ${fmtDay(d.uploadedAt)}`,
                            d.expiryDate ? `Expiry date (entered by applicant): ${fmtDay(d.expiryDate)}` : "No expiry date entered",
                          ].filter(Boolean).join(" · ")}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
              <OutlineButton href="/find">Find workers and Providers</OutlineButton>
            </div>
          )}
        </div>
      )}
    </WorkspacePage>
  );
}
