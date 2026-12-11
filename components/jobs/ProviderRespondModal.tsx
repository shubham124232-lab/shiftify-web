"use client";

// Booking flow v3 (Part A, front end 1): Provider Respond is one click on the posted terms. "Respond with details"
// opens a small sheet with a note and a proposed rate. The Provider picks its worker after the offer is accepted.
import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { ModalShell, ShiftPassPrompt } from "@/components/jobs/post/shared";
import { Button } from "@/components/ui/button";
import { RespondAllowanceLine } from "@/components/jobs/RespondAllowanceLine";

interface JobSummary {
  id: string;
  title: string;
  suburb: string;
  state: string;
  scheduledStartAt: string;
  scheduledEndAt?: string | null;
  // From the Provider's job view (Part B). When false the Respond button is hidden and the reason shown.
  ndiaEligible?: { eligible: boolean; reason: string | null } | null;
}

// One response per Provider per request. Only a rejected (DECLINED) or withdrawn response lets them respond again.
export const canRespondAgain = (status?: string | null) => !status || status === "DECLINED" || status === "WITHDRAWN";

export function ProviderRespondModal({ job, onClose, onSuccess }: { job: JobSummary; onClose: () => void; onSuccess: () => void }) {
  const [showDetails, setShowDetails] = useState(false);
  const [note, setNote] = useState("");
  const [rate, setRate] = useState("");
  const [rateReason, setRateReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limitBlocked, setLimitBlocked] = useState(false);
  const ineligibleReason = job.ndiaEligible && !job.ndiaEligible.eligible ? (job.ndiaEligible.reason ?? "You can't respond to this request.") : null;

  async function submit(withDetails: boolean) {
    setSubmitting(true);
    setError(null);
    setLimitBlocked(false);
    try {
      // An empty body means "respond on the posted terms".
      const body = withDetails
        ? { ...(note.trim() ? { note: note.trim() } : {}), ...(rate ? { proposedRate: Number(rate), ...(rateReason.trim() ? { counterReason: rateReason.trim() } : {}) } : {}) }
        : {};
      await api.post(`/jobs/${job.id}/apply`, body);
      onSuccess();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.code === "SUBSCRIPTION_LIMIT") setLimitBlocked(true);
      // Organisation roles without Respond permission (Intake, Workforce, Read-only) are refused by the server.
      else if (err instanceof ApiError && err.status === 403) setError("Your role in this organisation can't respond to requests. Ask your owner or an Administrator.");
      else setError(err instanceof Error ? err.message : "Could not send your response. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const rateValid = !rate || (Number(rate) >= 0 && Number(rate) <= 9999);

  return (
    <ModalShell title="Respond" subtitle={job.title} onClose={() => { if (!submitting) onClose(); }}>
      <div className="flex flex-col gap-4 px-6 py-5">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
          <div>📍 {job.suburb}, {job.state}</div>
          <div>📅 {new Date(job.scheduledStartAt).toLocaleString("en-AU", { dateStyle: "medium", timeStyle: "short" })}</div>
        </div>

        {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {limitBlocked && <ShiftPassPrompt onPurchased={() => { setLimitBlocked(false); void submit(false); }} onDismiss={() => setLimitBlocked(false)} />}

        {ineligibleReason ? (
          <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{ineligibleReason}</div>
        ) : !showDetails ? (
          <div className="flex flex-col items-center gap-3">
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button size="lg" className="min-h-[44px]" loading={submitting} disabled={submitting} onClick={() => submit(false)}>Respond</Button>
              <Button size="lg" variant="outline" className="min-h-[44px]" disabled={submitting} onClick={() => setShowDetails(true)}>Respond with details</Button>
            </div>
            <RespondAllowanceLine />
          </div>
        ) : (
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4">
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold text-slate-700">Proposed rate per hour (optional)</span>
              <input type="number" min={0} max={9999} step="0.01" value={rate} onChange={(e) => setRate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              {!rateValid && <span className="mt-1 block text-xs text-red-600">Enter a rate between 0 and 9999.</span>}
            </label>
            {rate && (
              <label className="block text-sm">
                <span className="mb-1 block text-xs font-semibold text-slate-700">Reason for your rate (optional, max 500)</span>
                <textarea rows={2} maxLength={500} value={rateReason} onChange={(e) => setRateReason(e.target.value)}
                  placeholder="Only the poster sees this."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              </label>
            )}
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold text-slate-700">Note (optional, max 500)</span>
              <textarea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            </label>
            <p className="m-0 text-xs text-slate-500">Your Provider commits to cover the whole shift. You choose the worker after the offer is accepted.</p>
            <div className="flex justify-between gap-2">
              <Button variant="ghost" onClick={() => setShowDetails(false)}>Back</Button>
              <Button loading={submitting} disabled={submitting || !rateValid} onClick={() => submit(true)}>Send response</Button>
            </div>
          </div>
        )}
      </div>
    </ModalShell>
  );
}
