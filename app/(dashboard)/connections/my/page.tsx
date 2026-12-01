"use client";

import { WORKER_EXTRAS } from "@/lib/feature-flags";
import { useAuth } from "@/hooks/useAuth";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { shiftText } from "@/lib/schedule";

interface ConnectionJob {
  id: string; title: string; suburb: string; state: string; scheduledStartAt: string;
  budgetPerHour: number | string | null; postedBy: { name: string } | null;
}
interface Invite {
  id: string; createdAt: string; job: ConnectionJob;
}
interface AppRow {
  id: string; status: string; updatedAt: string; job: ConnectionJob;
}
interface ConnectionTabs {
  new: Invite[]; connected: AppRow[]; discussing: AppRow[]; awaitingDecision: AppRow[];
  confirmed: AppRow[]; notProceeding: AppRow[]; withdrawn: AppRow[]; requestFilled: AppRow[];
}

// Support Worker guide (5 Nov 2026): All · Connected · Discussing · Awaiting decision · Confirmed · Withdrawn ·
// Not proceeding · Request filled. New invitations live on the Invitations tab.
type StageKey = Exclude<keyof ConnectionTabs, "new">;
const TABS: { key: StageKey; label: string }[] = [
  { key: "connected", label: "Connected" },
  { key: "discussing", label: "Discussing" },
  { key: "awaitingDecision", label: "Awaiting decision" },
  { key: "confirmed", label: "Confirmed" },
  { key: "withdrawn", label: "Withdrawn" },
  { key: "notProceeding", label: "Not proceeding" },
  { key: "requestFilled", label: "Request filled" },
];

function jobOf(row: Invite | AppRow) {
  return row.job;
}

export default function MyConnectionsPage() {
  const { user } = useAuth();
  const isWorker = user?.activeRole === "SUPPORT_WORKER" && user.accountType !== "MANAGED" && !WORKER_EXTRAS.legacyRequestPage;
  const [tabs, setTabs] = useState<ConnectionTabs | null>(null);
  const [active, setActive] = useState<StageKey | "all">("all");
  const [confirmWithdraw, setConfirmWithdraw] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState<string | null>(null);
  const firstLoaded = useRef(false);

  function load() {
    setLoading(true);
    return api.get<ConnectionTabs>("/jobs/connections/mine")
      .then(t => {
        setTabs(t);
        firstLoaded.current = true;
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, []);

  async function withdraw(jobId: string, applicationId: string) {
    setWithdrawing(applicationId);
    try {
      await api.patch(`/jobs/${jobId}/applications/${applicationId}/withdraw`, {});
      await load();
    } catch (e: any) { setError(e.message); }
    finally { setWithdrawing(null); }
  }

  const stageOfRow = (id: string) => TABS.find((t) => (tabs?.[t.key] as AppRow[] | undefined)?.some((r) => r.id === id))?.label ?? "";
  const rows: (Invite | AppRow)[] = !tabs ? [] : active === "all" ? TABS.flatMap((t) => tabs[t.key] as AppRow[]) : (tabs[active] as AppRow[]);

  return (
    <>
      <PageHeader title="My Connections" description="Interest, discussion and confirmation are separate stages." />
      <div className="ws-page">
        {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</div>}
        <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Connection stage">
          {[{ key: "all" as const, label: "All", n: tabs ? TABS.reduce((n, t) => n + (tabs[t.key] as unknown[]).length, 0) : null }, ...TABS.map((t) => ({ key: t.key, label: t.label, n: tabs ? (tabs[t.key] as unknown[]).length : null }))].map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={active === t.key} onClick={() => setActive(t.key)}
              className={`pd-chip ${active === t.key ? "active" : ""} rounded-full border px-3.5 py-1.5 text-xs font-semibold ${active === t.key ? "border-[#c91355] bg-[#fff0f5] text-[#c91355]" : "border-[#e4e6ed] bg-white text-[#555a68]"}`}>
              {t.label}{t.n != null ? ` (${t.n})` : ""}
            </button>
          ))}
        </div>
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Connections</h2></div>
          {loading ? <div className="pd-quiet-empty">Loading…</div> : rows.length === 0 ? (
            isWorker ? <div className="pd-quiet-empty">No connections in this view. Browse requests to find suitable work.</div>
              : <div className="pd-empty"><h3>Nothing here yet</h3><p>Connect with a request from My Matches, or accept an invitation, to start a conversation.</p></div>
          ) : (
            <div style={{ padding: "8px 0" }}>
              {rows.map((row) => {
                const job = jobOf(row);
                const app = row as AppRow;
                const canWithdraw = !["WITHDRAWN", "DECLINED", "REQUEST_FILLED", "SELECTED"].includes(app.status);
                return (
                  <article key={row.id} className="pd-request-row">
                    <div>
                      <div className="pd-row-title"><strong>{job.title}</strong><span className="pd-badge">{stageOfRow(row.id)}</span></div>
                      <div className="pd-row-meta">
                        {job.postedBy?.name && <span>{job.postedBy.name}</span>}
                        <span>{job.suburb}, {job.state}</span>
                        <span>{shiftText(job.scheduledStartAt, new Date(job.scheduledStartAt).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }))}</span>
                        {job.budgetPerHour != null && <span>${Number(job.budgetPerHour).toFixed(2)}/hr</span>}
                      </div>
                    </div>
                    <div className="pd-row-end">{isWorker ? <Link href={`/jobs/${job.id}?view=connection`} className="pd-btn pd-btn-sm pd-btn-primary">Open</Link> : <div className="pd-buttons">
                      <Link href={`/jobs/${job.id}#job-messages`} className="pd-btn pd-btn-sm">Message</Link>
                      <Link href={`/jobs/${job.id}`} className="pd-btn pd-btn-sm">Full request</Link>
                      {canWithdraw && (confirmWithdraw === row.id ? (
                        <>
                          <button type="button" className="pd-btn pd-btn-sm" style={{ borderColor: "#da2950", color: "#da2950" }} disabled={withdrawing === row.id}
                            onClick={async () => { await withdraw(job.id, row.id); setConfirmWithdraw(null); }}>{withdrawing === row.id ? "…" : "Yes, withdraw interest"}</button>
                          <button type="button" className="pd-btn pd-btn-sm" onClick={() => setConfirmWithdraw(null)}>Keep</button>
                        </>
                      ) : <button type="button" className="pd-btn pd-btn-sm" onClick={() => setConfirmWithdraw(row.id)}>Withdraw interest</button>)}
                    </div>}</div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
        <p className="m-0 text-xs text-[#69707e]">Only the request&apos;s initiator selects their preferred worker. Existing conversations and confirmed support stay accessible if your Connect access ends.</p>
      </div>
    </>
  );
}
