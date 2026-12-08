"use client";

// Booking flow v3 (Part F, front end 5): "Raise a concern" with the Provider on a confirmed Provider booking.
import { useState } from "react";
import { api } from "@/lib/api";
import { ModalShell } from "@/components/jobs/post/shared";
import { Button } from "@/components/ui/button";

const CATEGORIES = [
  { v: "WORKER", l: "Worker" },
  { v: "TIMING", l: "Timing" },
  { v: "SAFETY", l: "Safety" },
  { v: "OTHER",  l: "Something else" },
] as const;

export function RaiseConcernDialog({ jobId, onClose, onRaised, onFlagIncident }: {
  jobId: string;
  onClose: () => void;
  onRaised: () => void;
  // Optional: pages without an incident form (the Participant demo page) just close after sending.
  onFlagIncident?: () => void;
}) {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]["v"]>("WORKER");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offerIncident, setOfferIncident] = useState(false);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const r = await api.post<{ offerIncidentReport: boolean }>(`/jobs/${jobId}/concerns`, { category, message: message.trim() });
      const offer = !!r.offerIncidentReport && !!onFlagIncident;
      setOfferIncident(offer);
      onRaised();
      if (!offer) onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send your concern.");
    } finally {
      setBusy(false);
    }
  }

  if (offerIncident) {
    return (
      <ModalShell title="Concern sent" onClose={onClose}>
        <div className="px-6 py-5">
          <p className="m-0 text-sm text-slate-600">Your concern was sent to the Provider. Because it is a safety concern, you can also flag an incident report.</p>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>Done</Button>
            <Button onClick={onFlagIncident}>Flag an incident</Button>
          </div>
        </div>
      </ModalShell>
    );
  }

  return (
    <ModalShell title="Raise a concern" subtitle="Sent to the Provider in this request's messages. No approval step." onClose={() => { if (!busy) onClose(); }}>
      <div className="flex flex-col gap-4 px-6 py-5">
        {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Concern type">
          {CATEGORIES.map((c) => (
            <button key={c.v} type="button" role="radio" aria-checked={category === c.v} onClick={() => setCategory(c.v)}
              className={`min-h-[44px] rounded-full border px-4 text-sm font-semibold ${category === c.v ? "border-brand-600 bg-brand-50 text-brand-700" : "border-slate-200 text-slate-700"}`}>
              {c.l}
            </button>
          ))}
        </div>
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-semibold text-slate-700">What's happening? *</span>
          <textarea rows={4} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
        </label>
        <div className="flex justify-between gap-2">
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button loading={busy} disabled={busy || !message.trim()} onClick={send}>Send concern</Button>
        </div>
      </div>
    </ModalShell>
  );
}
