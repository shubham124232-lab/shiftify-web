"use client";

// Support Worker demo full pages: "Request a change", "Cancel support" and "Feedback" for one arrangement.
// The original arrangement stays in place until a change is agreed.
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { PageHeader } from "@/components/dashboard/page-header";
import { categoryLabel } from "@/components/dashboard/my-requests-card";
import { shiftText } from "@/lib/schedule";

interface Job { id: string; category: string; suburb: string; scheduledStartAt: string }
interface Review { raterUserId: string }

const CANCEL: [string, string][] = [["ILLNESS", "Illness"], ["EMERGENCY", "Emergency"], ["TRANSPORT", "Transport"], ["SCHEDULING_CONFLICT", "Scheduling conflict"], ["UNSAFE_OR_UNSUITABLE", "Unsafe or unsuitable"], ["OTHER", "Other"]];
const CHANGE: [string, string][] = [["TIME", "Time"], ["DURATION", "Duration"], ["DATE", "Date"], ["RECURRENCE", "Recurrence"], ["RATE", "Rate"], ["OTHER", "Other"]];
const RATINGS = ["5 — Excellent", "4 — Good", "3 — Okay", "2 — Poor", "1 — Very poor"];

function useJob(id: string) {
  const [job, setJob] = useState<Job | null | undefined>(undefined);
  useEffect(() => { api.get<{ job: Job }>(`/jobs/${id}`).then((r) => setJob(r.job)).catch(() => setJob(null)); }, [id]);
  return job;
}

function Shell({ title, description, back, backLabel, job, panel, error, children }: {
  title: string; description: string; back: string; backLabel: string; job: Job | null | undefined; panel: string; error: string | null; children: ReactNode;
}) {
  return (
    <>
      <PageHeader title={title} description={description} actions={<Link href={back} className="pd-btn">{backLabel}</Link>} />
      <div className="ws-page">
        {error && <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        {!job ? <div className="pd-quiet-empty">{job === undefined ? "Loading…" : "Record unavailable"}</div> : (
          <section className="pd-panel max-w-3xl">
            <div className="pd-panel-head">
              <div><h2>{panel}</h2><p className="m-0 mt-1 text-sm text-[#69707e]">{categoryLabel(job.category)} · {shiftText(job.scheduledStartAt, new Date(job.scheduledStartAt).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }))} · {job.suburb}</p></div>
            </div>
            <div className="p-5">{children}</div>
          </section>
        )}
      </div>
    </>
  );
}

export function WorkerChangeForm({ id, cancel }: { id: string; cancel: boolean }) {
  const router = useRouter();
  const job = useJob(id);
  const [type, setType] = useState(cancel ? "ILLNESS" : "TIME");
  const [details, setDetails] = useState("");
  const [replacement, setReplacement] = useState("Yes");
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true); setError(null);
    const text = details.trim();
    try {
      if (cancel) await api.patch(`/jobs/${id}/cancel`, { reasonCategory: type, reason: text || undefined, notifyReplacements: replacement === "Yes" });
      else await api.post(`/jobs/${id}/change-request`, { changeType: type, reason: text.slice(0, 500), alternative: { details: text } });
      router.push(`/jobs/${id}?done=${cancel ? "cancel" : "change"}`);
    } catch (e) { setError(e instanceof Error ? e.message : "That didn't work"); setBusy(false); }
  }

  return (
    <Shell title={cancel ? "Cancel support" : "Request a change"} description="The original arrangement remains until a change is agreed."
      back={`/jobs/${id}`} backLabel="Back to support" job={job} panel={cancel ? "Cancellation details" : "Proposed change"} error={error}>
      <label className="pd-form-field">{cancel ? "Reason" : "Change type"}
        <select value={type} onChange={(e) => setType(e.target.value)}>{(cancel ? CANCEL : CHANGE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <label className="pd-form-field">{cancel ? "Optional message" : "Proposed details / explanation *"}<textarea rows={4} value={details} onChange={(e) => setDetails(e.target.value)} /></label>
      {cancel && <label className="pd-form-field">Notify suitable replacement workers?<select value={replacement} onChange={(e) => setReplacement(e.target.value)}><option>Yes</option><option>No</option></select></label>}
      <p className="pd-info-banner">{cancel ? "Review the agreed cancellation arrangement. No fee or replacement guarantee is assumed." : "Your proposal does not overwrite the accepted arrangement."}</p>
      <label className="pd-checkline"><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />{cancel ? "I understand this will cancel the selected support." : "I confirm these are proposed changes."}</label>
      <button type="button" className="pd-btn pd-btn-primary mt-2" style={cancel ? { background: "#da2950", borderColor: "#da2950" } : undefined}
        disabled={busy || !ack || (!cancel && !details.trim())} onClick={submit}>{busy ? "Sending…" : cancel ? "Confirm cancellation" : "Send change request"}</button>
    </Shell>
  );
}

export function WorkerFeedbackForm({ id }: { id: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const job = useJob(id);
  const [given, setGiven] = useState(false);
  const [rating, setRating] = useState(RATINGS[0]);
  const [comment, setComment] = useState("");
  const [priv, setPriv] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    api.get<{ reviews: Review[] }>(`/jobs/${id}/reviews`).then((r) => setGiven((r.reviews ?? []).some((v) => v.raterUserId === user.id))).catch(() => {});
  }, [id, user]);

  async function submit() {
    setBusy(true); setError(null);
    try {
      await api.post(`/jobs/${id}/reviews`, { rating: Number(rating[0]), ...(priv ? { privateConcern: comment.trim() || undefined } : { comment: comment.trim() || undefined }) });
      router.push("/worker/reviews?saved=1");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save feedback"); setBusy(false); }
  }

  return (
    <Shell title="Feedback" description="Share useful feedback about the support arrangement." back="/worker/reviews" backLabel="All feedback" job={job} panel="Your review" error={error}>
      {given ? <p className="pd-info-banner m-0">Your feedback for this support is already saved.</p> : (
        <>
          <label className="pd-form-field">Overall rating<select value={rating} onChange={(e) => setRating(e.target.value)}>{RATINGS.map((r) => <option key={r}>{r}</option>)}</select></label>
          <label className="pd-form-field">Communication, accuracy and respect (optional)<textarea rows={4} value={comment} onChange={(e) => setComment(e.target.value)} /></label>
          <label className="pd-checkline"><input type="checkbox" checked={priv} onChange={(e) => setPriv(e.target.checked)} />Keep my concern private to Shiftify.</label>
          <div className="pd-buttons mt-3"><button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={submit}>{busy ? "Saving…" : "Submit feedback"}</button><Link href="/worker/reviews" className="pd-btn">Skip</Link></div>
        </>
      )}
    </Shell>
  );
}
