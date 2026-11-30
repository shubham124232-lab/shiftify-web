"use client";

// Billing "Contact Shiftify" support case (approved Provider demo). It is saved as a platform-support ticket.

import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { ModalShell, inp } from "@/components/jobs/post/shared";

const CATEGORIES = ["Billing", "Account access", "Verification", "Staffing", "Housing", "Other"];
const label = "block text-sm font-semibold text-slate-900";

export function SupportCaseDialog({ onClose }: { onClose: () => void }) {
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [reference, setReference] = useState("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function submit() {
    setBusy(true); setError(null);
    try {
      const r = await api.post<{ ticket: { reference: string } }>("/support-tickets", {
        subject: subject.trim(), category, impact: "General question", relatedRef: reference.trim() || null, description: details.trim(),
      });
      setDone(r.ticket.reference);
    } catch (e) { setError(e instanceof ApiError ? e.message : "Could not send your support case"); }
    finally { setBusy(false); }
  }

  if (done) return (
    <ModalShell title="Changes saved" onClose={onClose}>
      <div className="px-6 py-5"><p className="m-0 text-sm text-slate-600">Support case {done} was created. You can follow it in Help &amp; Tickets.</p></div>
      <div className="pd-modal-foot"><span /><button type="button" className="pd-btn pd-btn-primary" onClick={onClose}>Done</button></div>
    </ModalShell>
  );

  return (
    <ModalShell title="Support case" onClose={onClose}>
      <div className="pd-modal-body space-y-4">
        <label className={label}>Subject *
          <input className={`${inp} mt-1 w-full`} value={subject} maxLength={150} onChange={(e) => setSubject(e.target.value)} /></label>
        <label className={label}>Category
          <select className={`${inp} mt-1 w-full`} value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className={label}>Request / listing reference
          <input className={`${inp} mt-1 w-full`} value={reference} maxLength={100} onChange={(e) => setReference(e.target.value)} /></label>
        <label className={label}>Details *
          <textarea className={`${inp} mt-1 h-auto w-full py-2`} rows={4} value={details} maxLength={4000} onChange={(e) => setDetails(e.target.value)} /></label>
        {error && <p className="m-0 text-sm text-red-600">{error}</p>}
      </div>
      <div className="pd-modal-foot">
        <button type="button" className="pd-btn" onClick={onClose}>Cancel</button>
        <button type="button" className="pd-btn pd-btn-primary" disabled={busy || !subject.trim() || !details.trim()} onClick={() => void submit()}>{busy ? "Saving…" : "Save and continue"}</button>
      </div>
    </ModalShell>
  );
}
