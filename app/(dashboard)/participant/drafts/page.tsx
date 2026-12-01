"use client";

// Participant "Draft requests" (client demo): saved drafts are not published. Continue a draft or remove it.
import { useState } from "react";
import Link from "next/link";
import { FileText, Plus } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { categoryLabel } from "@/components/dashboard/my-requests-card";
import { useParticipantJobs } from "@/components/participant/ParticipantRequestList";
import { TierBadge } from "@/components/provider/timing";
import { PARTICIPANT_EXTRAS } from "@/lib/feature-flags";

export default function ParticipantDraftsPage() {
  const { jobs, error } = useParticipantJobs();
  const [published, setPublished] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const drafts = (jobs ?? []).filter((j) => j.status === "DRAFT" && !published.has(j.id));

  async function publish(id: string) {
    setBusy(id); setMsg(null);
    try {
      await api.patch(`/jobs/${id}/publish`, {});
      setPublished((s) => new Set(s).add(id));
      setMsg({ ok: true, text: "Request published. Posting is free for participants." });
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not publish this draft" }); }
    finally { setBusy(null); }
  }

  async function remove(id: string) {
    setBusy(id); setMsg(null);
    try {
      await api.delete(`/jobs/${id}`);
      setPublished((s) => new Set(s).add(id));
      setConfirmRemove(null);
      setMsg({ ok: true, text: "Draft removed." });
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not remove this draft" }); }
    finally { setBusy(null); }
  }

  return (
    <>
      <PageHeader title="Draft requests" description="Continue a saved request when you are ready. Drafts are not published."
        actions={<Link href="/jobs/post" className="pd-btn pd-btn-primary"><Plus />Post support request</Link>} />
      <div className="ws-page">
        {error && <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        {msg && <p className={`mb-4 rounded-md border px-4 py-3 text-sm ${msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}>{msg.text}</p>}
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Saved drafts</h2></div>
          {jobs === null ? <div className="pd-quiet-empty">Loading…</div> : drafts.length === 0 ? (
            <div className="pd-empty"><FileText /><h3>No saved draft</h3><p>Start a request and save it to continue later.</p>
              <Link href="/jobs/post" className="pd-btn pd-btn-primary">Post support request</Link></div>
          ) : (
            <div style={{ padding: "8px 0" }}>
              {drafts.map((d) => (
                <article key={d.id} className="pd-request-row">
                  <div>
                    <div className="pd-row-title"><TierBadge urgency={d.urgency} /><strong>{d.title || categoryLabel(d.category)}</strong><span className="pd-badge">Draft</span></div>
                    <div className="pd-row-meta"><span>{d.suburb}</span><span>Saved {new Date(d.postedAt).toLocaleDateString("en-AU", { day: "numeric", month: "short" })}</span></div>
                  </div>
                  <div className="pd-row-end"><div className="pd-buttons">
                    <Link href={`/jobs/${d.id}`} className="pd-btn pd-btn-md">Continue draft</Link>
                    {PARTICIPANT_EXTRAS.publishFromDraftList && <button type="button" className="pd-btn pd-btn-md pd-btn-primary" disabled={busy === d.id} onClick={() => publish(d.id)}>{busy === d.id ? "Publishing…" : "Publish"}</button>}
                    {confirmRemove === d.id
                      ? <><button type="button" className="pd-btn pd-btn-md" style={{ color: "#da2950", borderColor: "#da2950" }} disabled={busy === d.id} onClick={() => remove(d.id)}>{busy === d.id ? "Removing…" : "Remove draft"}</button>
                          <button type="button" className="pd-btn pd-btn-md" onClick={() => setConfirmRemove(null)}>Keep draft</button></>
                      : <button type="button" className="pd-btn pd-btn-md" onClick={() => setConfirmRemove(d.id)}>Remove draft</button>}
                  </div></div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
