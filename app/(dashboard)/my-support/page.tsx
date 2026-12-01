"use client";

// SW doc Window 31 "My Support" — a worker-only, lifecycle-focused view of agreed work:
// Today / Upcoming / Recurring / Awaiting worker acceptance / Completed / Cancelled.
// Distinct from /jobs/my, which also covers open connections.

import { useState, useEffect } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { PageHeader } from "@/components/dashboard/page-header";
import { JOB_CATEGORIES } from "@/lib/constants/categories";
import { shiftText } from "@/lib/schedule";

interface Job {
  id: string; title: string; category: string; urgency: string;
  suburb: string; state: string; scheduledStartAt: string; scheduledEndAt: string;
  totalHours: number | string | null; status: string; isRecurring?: boolean;
  workerConfirmedAt?: string | null;
  selectedApplicantUserId?: string | null; assignedWorkerUserId?: string | null;
  cancelledAt?: string | null; cancelledByRole?: string | null;
  postedByName?: string | null; postedByRoleLabel?: string | null;
  participantName?: string | null; ownApplicationStatus?: string | null;
}

// Support Worker guide (5 Nov 2026) filters: All · Awaiting acceptance · Upcoming · In progress · Completed · Cancelled.
type Tab = "ALL" | "AWAITING" | "UPCOMING" | "TODAY" | "COMPLETED" | "CANCELLED";

const TABS: { key: Tab; label: string }[] = [
  { key: "ALL",       label: "All" },
  { key: "AWAITING",  label: "Awaiting acceptance" },
  { key: "UPCOMING",  label: "Upcoming" },
  { key: "TODAY",     label: "In progress" },
  { key: "COMPLETED", label: "Completed" },
  { key: "CANCELLED", label: "Cancelled" },
];

export default function MySupportPage() {
  const { user } = useAuth();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab | null>(null);

  useEffect(() => {
    api.get<{ jobs: Job[] }>("/jobs/my")
      .then(r => setJobs(r.jobs ?? []))
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  // Only work the worker has actually been chosen for belongs here — not open connections.
  const mine = jobs.filter(j => j.selectedApplicantUserId === user?.id || j.assignedWorkerUserId === user?.id || j.ownApplicationStatus === "SELECTED");
  const bucket = (j: Job): Tab | null => {
    if (j.status === "CANCELLED") return "CANCELLED";
    if (j.status === "COMPLETED" || j.status === "CONFIRMED") return "COMPLETED";
    // A Provider offer on a multi-worker request stays OPEN until every slot is confirmed.
    if (j.status === "OPEN" && j.ownApplicationStatus === "SELECTED") return "AWAITING";
    if (j.status === "ASSIGNED" && !j.workerConfirmedAt) return "AWAITING";
    if (j.status === "IN_PROGRESS") return "TODAY";
    if (j.status === "ASSIGNED") return "UPCOMING";
    return null;
  };
  const rows = (t: Tab) => mine.filter(j => t === "ALL" ? bucket(j) !== null : bucket(j) === t);
  const counts = Object.fromEntries(TABS.map(t => [t.key, rows(t.key).length])) as Record<Tab, number>;
  // Open on the first tab that has something in it.
  const active: Tab = tab ?? "ALL";
  const shown = rows(active);

  const STATUS: Partial<Record<Tab, string>> = { AWAITING: "Awaiting acceptance", UPCOMING: "Upcoming", TODAY: "In progress", COMPLETED: "Completed", CANCELLED: "Cancelled" };

  return (
    <>
      <PageHeader title="My Support" description="Only accepted arrangements become upcoming work." />
      <div className="ws-page">
        <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Support status">
          {TABS.map(t => (
            <button key={t.key} type="button" role="tab" aria-selected={active === t.key} onClick={() => setTab(t.key)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold ${active === t.key ? "border-[#c91355] bg-[#fff0f5] text-[#c91355]" : "border-[#e4e6ed] bg-white text-[#555a68]"}`}>
              {t.label}{loading ? "" : ` (${counts[t.key]})`}
            </button>
          ))}
        </div>

        {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</div>}

        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Support arrangements</h2></div>
          {loading ? <div className="pd-quiet-empty">Loading…</div> : shown.length === 0 ? <div className="pd-quiet-empty">No support in this view.</div> : (
            <div style={{ padding: "8px 0" }}>
              {shown.map(job => {
                const cat = JOB_CATEGORIES.find(c => c.value === job.category)?.label ?? job.category;
                const status = STATUS[bucket(job)!];
                return (
                  <article key={job.id} className="pd-request-row">
                    <div>
                      <div className="pd-row-title"><strong>{job.participantName ? `${job.participantName} · ${cat}` : cat}</strong><span className={`pd-badge ${status === "Upcoming" ? "pd-badge-green" : ""}`}>{status}</span></div>
                      <div className="pd-row-meta">
                        <span>{shiftText(job.scheduledStartAt, new Date(job.scheduledStartAt).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }))}</span>
                        <span>{job.suburb}, {job.state}</span>
                      </div>
                    </div>
                    <div className="pd-row-end"><Link href={`/jobs/${job.id}`} className="pd-btn pd-btn-sm pd-btn-primary">View</Link></div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
