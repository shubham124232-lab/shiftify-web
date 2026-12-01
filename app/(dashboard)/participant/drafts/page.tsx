"use client";

// Participant demo "Draft requests": each saved draft shows its title, service and area, "Draft · not published",
// Continue draft (reopens the posting wizard) and Remove draft (asks first in a popup).
import { useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { Portal } from "@/components/ui/portal";
import { categoryLabel } from "@/components/dashboard/my-requests-card";
import { useParticipantJobs } from "@/components/participant/ParticipantRequestList";
import { PARTICIPANT_EXTRAS } from "@/lib/feature-flags";

export default function ParticipantDraftsPage() {
  const { jobs, error } = useParticipantJobs();
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const drafts = (jobs ?? []).filter((j) => j.status === "DRAFT" && !gone.has(j.id));

  async function act(id: string, kind: "publish" | "remove") {
    setBusy(id); setMsg(null);
    try {
      if (kind === "publish") await api.patch(`/jobs/${id}/publish`, {});
      else await api.delete(`/jobs/${id}`);
      setGone((s) => new Set(s).add(id));
      setConfirmRemove(null);
      setMsg({ ok: true, text: kind === "publish" ? "Request published. Posting is free for participants." : "Draft removed." });
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "That didn't work" }); }
    finally { setBusy(null); }
  }

  return (
    <>
      <PageHeader title="Draft requests" description="Continue a saved request when you are ready." />
      <div className="ws-page">
        {error && <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        {msg && <p className={`mb-4 rounded-md border px-4 py-3 text-sm ${msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}>{msg.text}</p>}
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Saved draft</h2></div>
          {jobs === null ? <div className="pd-quiet-empty">Loading…</div> : drafts.length === 0 ? (
            <div className="pd-empty"><h3>No saved draft</h3><p>Start a request and save it to continue later.</p>
              <Link href="/jobs/post" className="pd-btn pd-btn-sm pd-btn-primary">Post support request</Link></div>
          ) : (
            <div style={{ padding: "8px 0" }}>
              {drafts.map((d) => (
                <article key={d.id} className="pd-request-row">
                  <div>
                    <strong className="block text-[15px] text-[#17181d]">{d.title || "Untitled support request"}</strong>
                    <p className="m-0 text-sm text-[#555a68]">{categoryLabel(d.category)} · {d.suburb || "Area not set"}</p>
                    <p className="m-0 text-sm text-[#69707e]">Draft · not published</p>
                  </div>
                  <div className="pd-row-end"><div className="pd-buttons">
                    <Link href={`/jobs/post?draft=${d.id}`} className="pd-btn pd-btn-sm pd-btn-primary">Continue draft</Link>
                    {PARTICIPANT_EXTRAS.publishFromDraftList && <button type="button" className="pd-btn pd-btn-sm" disabled={busy === d.id} onClick={() => act(d.id, "publish")}>Publish</button>}
                    <button type="button" className="pd-btn pd-btn-sm" onClick={() => setConfirmRemove(d.id)}>Remove draft</button>
                  </div></div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {confirmRemove && (
        <Portal>
          <div className="pd-modal-backdrop" onClick={() => setConfirmRemove(null)}>
            <div role="dialog" aria-modal="true" aria-label="Remove saved draft" className="pd-modal" onClick={(e) => e.stopPropagation()}>
              <div className="pd-modal-head"><div><h2>Remove saved draft</h2></div>
                <button type="button" onClick={() => setConfirmRemove(null)} aria-label="Close" className="rounded-md p-1 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button></div>
              <div className="pd-modal-body">
                <p className="m-0 mb-4 text-sm text-[#17181d]">This removes the saved draft.</p>
                <div className="pd-buttons">
                  <button type="button" className="pd-btn pd-btn-sm" onClick={() => setConfirmRemove(null)}>Keep draft</button>
                  <button type="button" className="pd-btn pd-btn-sm" style={{ color: "#da2950", borderColor: "#da2950" }} disabled={busy === confirmRemove} onClick={() => act(confirmRemove, "remove")}>{busy === confirmRemove ? "Removing…" : "Remove draft"}</button>
                </div>
              </div>
            </div>
          </div>
        </Portal>
      )}
    </>
  );
}
