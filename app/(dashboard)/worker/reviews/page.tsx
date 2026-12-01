"use client";

// Support Worker demo "Feedback & reviews": reviews only when real records exist, then completed support with
// "Leave feedback", which opens the full feedback page.
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { PageHeader } from "@/components/dashboard/page-header";
import { shiftText } from "@/lib/schedule";

interface Job { id: string; title: string; status: string; scheduledStartAt: string; suburb: string; selectedApplicantUserId?: string | null; assignedWorkerUserId?: string | null; ownApplicationStatus?: string | null }
interface Review { id: string; raterUserId: string; revieweeUserId: string; rating: number; comment: string | null; rater: { name: string } }

export default function WorkerReviewsPage() {
  const { user } = useAuth();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [received, setReceived] = useState<Review[]>([]);
  const [given, setGiven] = useState<Set<string>>(new Set());
  const [saved, setSaved] = useState(false);
  useEffect(() => { setSaved(new URLSearchParams(window.location.search).get("saved") === "1"); }, []);

  useEffect(() => {
    if (!user) return;
    api.get<{ jobs: Job[] }>("/jobs/my").then(async (r) => {
      const done = (r.jobs ?? []).filter((j) => ["COMPLETED", "CONFIRMED"].includes(j.status) && (j.selectedApplicantUserId === user.id || j.assignedWorkerUserId === user.id || j.ownApplicationStatus === "SELECTED"));
      setJobs(done);
      const all = await Promise.all(done.map((j) => api.get<{ reviews: Review[] }>(`/jobs/${j.id}/reviews`).then((x) => ({ id: j.id, reviews: x.reviews ?? [] })).catch(() => ({ id: j.id, reviews: [] as Review[] }))));
      setReceived(all.flatMap((a) => a.reviews.filter((v) => v.revieweeUserId === user.id)));
      setGiven(new Set(all.filter((a) => a.reviews.some((v) => v.raterUserId === user.id)).map((a) => a.id)));
    }).catch(() => setJobs([]));
  }, [user]);

  return (
    <>
      <PageHeader title="Feedback & reviews" description="Feedback is shown only when real records exist." />
      <div className="ws-page">
        {saved && <p className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Feedback saved.</p>}
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Reviews</h2></div>
          {received.length === 0 ? <div className="pd-quiet-empty">No published reviews yet.</div> : (
            <div style={{ padding: "8px 0" }}>{received.map((r) => (
              <article key={r.id} className="pd-request-row"><div><strong className="text-[15px] text-[#17181d]">{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</strong><p className="m-0 text-sm text-[#555a68]">{r.comment || "No comment"} · {r.rater.name}</p></div></article>
            ))}</div>
          )}
        </section>
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Completed support</h2></div>
          {jobs === null ? <div className="pd-quiet-empty">Loading…</div> : jobs.length === 0 ? <div className="pd-quiet-empty">Completed arrangements will appear here.</div> : (
            <div style={{ padding: "8px 0" }}>{jobs.map((j) => (
              <article key={j.id} className="pd-request-row">
                <div><strong className="text-[15px] text-[#17181d]">{j.title}</strong><p className="m-0 text-sm text-[#555a68]">{shiftText(j.scheduledStartAt, new Date(j.scheduledStartAt).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }))}</p></div>
                <div className="pd-row-end">{given.has(j.id) ? <span className="pd-badge pd-badge-green">Feedback saved</span> : <Link href={`/worker/reviews/${j.id}`} className="pd-btn pd-btn-sm">Leave feedback</Link>}</div>
              </article>
            ))}</div>
          )}
        </section>
      </div>
    </>
  );
}
