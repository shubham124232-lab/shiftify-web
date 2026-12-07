"use client";

// Booking flow v3 (Part A, front end 1): Support Worker Respond keeps today's two-card layout with the acknowledgement
// ticks, the optional note and the earliest-arrival field for Last Min and Urgent. "Respond with details" adds a
// proposed rate and adjusted hours. An empty body responds on the posted terms.
import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { ShiftPassPrompt } from "@/components/jobs/post/shared";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { shiftText } from "@/lib/schedule";
import { RespondAllowanceLine } from "@/components/jobs/RespondAllowanceLine";

interface JobSummary {
  id: string;
  title: string;
  suburb: string;
  state: string;
  scheduledStartAt: string;
  scheduledEndAt?: string | null;
  totalHours?: number | null;
  urgency: string;
  shiftType?: string;
  budgetPerHour?: number | string | null;
  category?: string | null;
}

interface ApplyModalProps {
  job: JobSummary;
  onClose: () => void;
  onSuccess: () => void;
}

// Acknowledgement ticks (kept for Support Workers per the approved screen decisions).
const CONFIRMATIONS = [
  { key: "available",    label: "I have reviewed this request and confirm that I am available and can meet the stated requirements." },
  { key: "shareProfile", label: "I agree to share my permitted profile and contact details with the request initiator." },
] as const;

type ConfirmKey = (typeof CONFIRMATIONS)[number]["key"];

const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export function ApplyModal({ job, onClose, onSuccess }: ApplyModalProps) {
  const [confirmed, setConfirmed] = useState<Record<ConfirmKey, boolean>>({ available: false, shareProfile: false });
  const [message, setMessage] = useState("");
  // Last Min (RAPID) and Urgent requests ask for the earliest time the worker can arrive.
  const asksArrival = job.urgency === "RAPID" || job.urgency === "URGENT";
  const [arrival, setArrival] = useState("");
  const arrivalOk = !asksArrival || (!!arrival && new Date(arrival).getTime() > Date.now());
  const [showDetails, setShowDetails] = useState(false);
  const [rate, setRate] = useState("");
  const [hoursStart, setHoursStart] = useState(toLocalInput(job.scheduledStartAt));
  const [hoursEnd, setHoursEnd] = useState(job.scheduledEndAt ? toLocalInput(job.scheduledEndAt) : "");
  const hoursOk = !showDetails || (!!hoursStart && !!hoursEnd && new Date(hoursEnd).getTime() > new Date(hoursStart).getTime());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limitBlocked, setLimitBlocked] = useState(false);

  const allConfirmed = CONFIRMATIONS.every((c) => confirmed[c.key]) && arrivalOk;
  const startStr = shiftText(job.scheduledStartAt, new Date(job.scheduledStartAt).toLocaleString("en-AU", { dateStyle: "medium", timeStyle: "short" }));
  const endStr = job.scheduledEndAt ? shiftText(job.scheduledEndAt, new Date(job.scheduledEndAt).toLocaleString("en-AU", { dateStyle: "medium", timeStyle: "short" })) : null;

  async function submit(withDetails: boolean) {
    if (!allConfirmed || (withDetails && !hoursOk)) return;
    setSubmitting(true);
    setError(null);
    setLimitBlocked(false);
    try {
      const details = withDetails
        ? {
            ...(message.trim() ? { note: message.trim() } : {}),
            ...(rate ? { proposedRate: Number(rate) } : {}),
            proposedStartAt: new Date(hoursStart).toISOString(),
            proposedEndAt: new Date(hoursEnd).toISOString(),
          }
        : {};
      await api.post(`/jobs/${job.id}/apply`, {
        ...details,
        ...(asksArrival ? { applicationData: { earliestArrivalAt: new Date(arrival).toISOString() } } : {}),
      });
      onSuccess();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.code === "SUBSCRIPTION_LIMIT") setLimitBlocked(true);
      else setError(err instanceof Error ? err.message : "Could not send your response. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="flex max-h-[92vh] w-full flex-col overflow-hidden bg-white shadow-2xl sm:max-w-md sm:rounded-2xl rounded-t-2xl">
        <div className="flex shrink-0 items-start justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Respond to this request</h2>
            <p className="mt-0.5 text-xs text-slate-400">Your saved profile, services, document status, availability and preferred rate will be shared with the initiator.</p>
          </div>
          <button onClick={onClose} className="mt-0.5 text-xl leading-none text-slate-400 hover:text-slate-700">×</button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          {limitBlocked && <ShiftPassPrompt onPurchased={() => { setLimitBlocked(false); void submit(showDetails); }} onDismiss={() => setLimitBlocked(false)} />}

          {/* Card 1: the request, as posted */}
          <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
            <div className="font-semibold text-slate-800">{job.title}</div>
            <div className="text-slate-500">🗓 Timing: {startStr}{endStr ? ` → ${endStr}` : ""}</div>
            <div className="text-slate-500">⏱ Duration: {job.totalHours ? `${job.totalHours} hours` : "To be agreed"}</div>
            {job.shiftType && <div className="text-slate-500">🤝 Arrangement: {job.shiftType}</div>}
            {job.category && <div className="text-slate-500">🧭 Support: {job.category.replace(/_/g, " ").toLowerCase()}</div>}
            <div className="text-slate-500">📍 Location: {job.suburb}, {job.state}</div>
            <div className="text-slate-500">💲 Rate: {job.budgetPerHour ? `$${Number(job.budgetPerHour)}/hour` : "To be agreed"}</div>
            <div className="text-slate-500">📇 Contact: shared after the offer is accepted</div>
          </div>

          {/* Card 2: your response */}
          <div className="space-y-3 rounded-xl border border-slate-200 p-4">
            <div className="space-y-2">
              {CONFIRMATIONS.map((c) => (
                <label key={c.key} className={cn("flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 text-sm transition-colors", confirmed[c.key] ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-200 text-slate-700")}>
                  <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-brand-600"
                    checked={confirmed[c.key]} onChange={(e) => setConfirmed((prev) => ({ ...prev, [c.key]: e.target.checked }))} />
                  <span>{c.label}</span>
                </label>
              ))}
            </div>

            {asksArrival && (
              <label className="block text-sm">
                <span className="mb-1 block text-xs font-semibold text-slate-700">Earliest feasible arrival *</span>
                <input type="datetime-local" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400"
                  value={arrival} onChange={(e) => setArrival(e.target.value)} />
                {arrival && !arrivalOk && <span className="mt-1 block text-xs text-red-600">Choose a time in the future.</span>}
              </label>
            )}

            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold text-slate-700">Note (optional, max 500)</span>
              <textarea rows={3} maxLength={500} value={message} onChange={(e) => setMessage(e.target.value)}
                placeholder="Anything you'd like the initiator to know before you respond..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400" />
            </label>

            {!showDetails ? (
              <button type="button" className="min-h-[44px] text-sm font-semibold text-brand-700 underline-offset-2 hover:underline" onClick={() => setShowDetails(true)}>
                Respond with details
              </button>
            ) : (
              <div className="space-y-3 rounded-lg bg-slate-50 p-3">
                <label className="block text-sm">
                  <span className="mb-1 block text-xs font-semibold text-slate-700">Your rate per hour (optional)</span>
                  <input type="number" min={0} max={9999} step="0.01" value={rate} onChange={(e) => setRate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-xs font-semibold text-slate-700">Hours you can cover: start</span>
                  <input type="datetime-local" value={hoursStart} onChange={(e) => setHoursStart(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-xs font-semibold text-slate-700">Hours you can cover: end</span>
                  <input type="datetime-local" value={hoursEnd} onChange={(e) => setHoursEnd(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" />
                </label>
                {!hoursOk && <span className="block text-xs text-red-600">The end time must be after the start time.</span>}
                <p className="m-0 text-xs text-slate-500">If your hours don&apos;t cover the whole shift, your response is marked partial.</p>
              </div>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-col gap-2 border-t border-slate-100 px-6 py-4">
          <div className="flex justify-between">
            <Button variant="ghost" onClick={onClose}>Go back</Button>
            {showDetails ? (
              <Button loading={submitting} disabled={!allConfirmed || !hoursOk || submitting} onClick={() => submit(true)}>Send response</Button>
            ) : (
              <Button loading={submitting} disabled={!allConfirmed || submitting} onClick={() => submit(false)}>Respond</Button>
            )}
          </div>
          <RespondAllowanceLine />
        </div>
      </div>
    </div>
  );
}
