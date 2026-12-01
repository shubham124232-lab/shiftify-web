"use client";

// Support Worker demo "Feedback & reviews": reviews only when real records exist, then completed support with
// "Leave feedback" (Overall rating, optional comment, "Keep my concern private to Shiftify").
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { PageHeader } from "@/components/dashboard/page-header";
import { Portal } from "@/components/ui/portal";

interface Job { id: string; title: string; status: string; scheduledStartAt: string; suburb: string; selectedApplicantUserId?: string | null; assignedWorkerUserId?: string | null; ownApplicationStatus?: string | null }
interface Review { id: string; raterUserId: string; revieweeUserId: string; rating: number; comment: string | null; rater: { name: string } }
const RATINGS = ["5 — Excellent", "4 — Good", "3 — Okay", "2 — Poor", "1 — Very poor"];

export default function WorkerReviewsPage() {
  const { user } = useAuth();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [received, setReceived] = useState<Review[]>([]);
  const [given, setGiven] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<Job | null>(null);
  const [rating, setRating] = useState(RATINGS[0]);
  const [comment, setComment] = useState("");
  const [priv, setPriv] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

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

  async function submit() {
    if (!open) return;
    setBusy(true); setMsg(null);
    try {
      await api.post(`/jobs/${open.id}/reviews`, { rating: Number(rating[0]), ...(priv ? { privateConcern: comment.trim() || undefined } : { comment: comment.trim() || undefined }) });
      setGiven((g) => new Set(g).add(open.id)); setOpen(null); setComment(""); setPriv(false);
      setMsg({ ok: true, text: "Feedback saved." });
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not save feedback" }); }
    finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="Feedback & reviews" description="Feedback is shown only when real records exist." />
      <div className="ws-page">
        {msg && <p className={`mb-4 rounded-md border px-4 py-3 text-sm ${msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}>{msg.text}</p>}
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
                <div><strong className="text-[15px] text-[#17181d]">{j.title}</strong><p className="m-0 text-sm text-[#555a68]">{new Date(j.scheduledStartAt).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</p></div>
                <div className="pd-row-end">{given.has(j.id) ? <span className="pd-badge pd-badge-green">Feedback saved</span> : <button type="button" className="pd-btn pd-btn-sm" onClick={() => { setOpen(j); setRating(RATINGS[0]); setComment(""); setPriv(false); }}>Leave feedback</button>}</div>
              </article>
            ))}</div>
          )}
        </section>
      </div>
      {open && (
        <Portal>
          <div className="pd-modal-backdrop" onClick={() => setOpen(null)}>
            <div role="dialog" aria-modal="true" aria-label="Feedback" className="pd-modal" onClick={(e) => e.stopPropagation()}>
              <div className="pd-modal-head"><div><h2>Feedback</h2><p>Share useful feedback about the support arrangement.</p></div><button type="button" onClick={() => setOpen(null)} aria-label="Close" className="rounded-md p-1 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button></div>
              <div className="pd-modal-body">
                <label className="pd-form-field">Overall rating<select value={rating} onChange={(e) => setRating(e.target.value)}>{RATINGS.map((r) => <option key={r}>{r}</option>)}</select></label>
                <label className="pd-form-field">Communication, accuracy and respect (optional)<textarea rows={4} value={comment} onChange={(e) => setComment(e.target.value)} /></label>
                <label className="pd-checkline"><input type="checkbox" checked={priv} onChange={(e) => setPriv(e.target.checked)} />Keep my concern private to Shiftify.</label>
                <div className="pd-buttons mt-3"><button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={submit}>{busy ? "Saving…" : "Submit feedback"}</button><button type="button" className="pd-btn" onClick={() => setOpen(null)}>Skip</button></div>
              </div>
            </div>
          </div>
        </Portal>
      )}
    </>
  );
}
