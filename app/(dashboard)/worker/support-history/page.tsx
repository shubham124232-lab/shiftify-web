"use client";

// Support Worker "Support history" and "Feedback" (client demo, 5 Nov 2026): completed arrangements with their record,
// coordination note and conversation. No earnings ledger, invoice or payment workflow — fees, invoicing and
// collection are handled directly between the parties.
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { PageHeader } from "@/components/dashboard/page-header";
import { shiftText } from "@/lib/schedule";

interface Job {
  id: string; title: string; status: string; scheduledStartAt: string; scheduledEndAt?: string | null; suburb: string;
  selectedApplicantUserId?: string | null; assignedWorkerUserId?: string | null; ownApplicationStatus?: string | null; postedByName?: string | null;
}

export default function WorkerSupportHistoryPage() {
  const { user } = useAuth();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.get<{ jobs: Job[] }>("/jobs/my").then((r) => setJobs(r.jobs ?? [])).catch((e) => { setError(e instanceof Error ? e.message : "Could not load your history"); setJobs([]); });
  }, []);
  const done = (jobs ?? []).filter((j) => ["COMPLETED", "CONFIRMED"].includes(j.status)
    && (j.selectedApplicantUserId === user?.id || j.assignedWorkerUserId === user?.id || j.ownApplicationStatus === "SELECTED"))
    .sort((a, b) => b.scheduledStartAt.localeCompare(a.scheduledStartAt));
  return (
    <>
      <PageHeader title="Support history" description="Review completed support and related conversations." />
      <div className="ws-page">
        {error && <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Completed support</h2></div>
          {jobs === null ? <div className="pd-quiet-empty">Loading…</div> : done.length === 0 ? (
            <div className="pd-empty"><h3>No completed support yet</h3><p>Completed arrangements appear here with their support record.</p></div>
          ) : (
            <div style={{ padding: "8px 0" }}>
              {done.map((j) => (
                <article key={j.id} className="pd-request-row">
                  <div>
                    <div className="pd-row-title"><strong>{j.title}</strong><span className="pd-badge">Completed</span></div>
                    <div className="pd-row-meta"><span>{shiftText(j.scheduledStartAt, new Date(j.scheduledStartAt).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }))}</span><span>{j.suburb}</span>{j.postedByName && <span>{j.postedByName}</span>}</div>
                  </div>
                  <div className="pd-row-end"><div className="pd-buttons">
                    <Link href={`/jobs/${j.id}`} className="pd-btn pd-btn-sm pd-btn-primary">View support record</Link>
                  </div></div>
                </article>
              ))}
            </div>
          )}
        </section>
        <p className="m-0 text-xs text-[#69707e]">Shiftify does not process support payments or create invoices. Agree support charges and payment arrangements directly with the relevant party.</p>
      </div>
    </>
  );
}
