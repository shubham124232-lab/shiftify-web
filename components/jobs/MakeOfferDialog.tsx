"use client";

// Booking flow v3 (front end 3): the poster's offer dialog. Prefilled from the response's proposed rate and hours,
// editable, with the final terms visible before sending.
import { useState } from "react";
import { ModalShell } from "@/components/jobs/post/shared";
import { Button } from "@/components/ui/button";

export type OfferTermsValues = { offerRate?: number; offerStartAt?: string; offerEndAt?: string };

const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export function MakeOfferDialog({ direct = false, applicantName, postedStart, postedEnd, postedRate, proposedStartAt, proposedEndAt, proposedRate, onConfirm, onClose, busy }: {
  /** Participant and Coordinator picks book at once, so the dialog says "Book" instead of "Make offer". */
  direct?: boolean;
  applicantName: string;
  postedStart: string;
  postedEnd: string;
  postedRate?: number | string | null;
  proposedStartAt?: string | null;
  proposedEndAt?: string | null;
  proposedRate?: number | string | null;
  onConfirm: (terms: OfferTermsValues) => void;
  onClose: () => void;
  busy: boolean;
}) {
  const [start, setStart] = useState(toLocalInput(proposedStartAt ?? postedStart));
  const [end, setEnd] = useState(toLocalInput(proposedEndAt ?? postedEnd));
  const [rate, setRate] = useState(String(proposedRate ?? postedRate ?? ""));
  const valid = !!start && !!end && new Date(end).getTime() > new Date(start).getTime();
  const hours = valid ? Math.round(((new Date(end).getTime() - new Date(start).getTime()) / 3600000) * 100) / 100 : null;
  const changed = (proposedStartAt || proposedEndAt || proposedRate) != null;

  return (
    <ModalShell title={direct ? `Book ${applicantName}` : `Make offer to ${applicantName}`} subtitle={changed ? `They proposed different terms. Check the final terms before ${direct ? "booking" : "sending"}.` : "Posted terms."} onClose={() => { if (!busy) onClose(); }}>
      <div className="flex flex-col gap-4 px-6 py-5">
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-semibold text-slate-700">Start</span>
          <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-semibold text-slate-700">End</span>
          <input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-semibold text-slate-700">Rate per hour</span>
          <input type="number" min={0} max={9999} step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
        </label>
        <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
          <strong>Final terms:</strong> {valid ? `${hours} hours` : "check the times"}{rate ? ` · $${Number(rate)}/hour` : ""}
        </div>
        {!valid && <span className="text-xs text-red-600">The end time must be after the start time.</span>}
        <div className="flex justify-between gap-2">
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button loading={busy} disabled={!valid || busy}
            onClick={() => onConfirm({ offerStartAt: new Date(start).toISOString(), offerEndAt: new Date(end).toISOString(), ...(rate ? { offerRate: Number(rate) } : {}) })}>
            {direct ? "Confirm booking" : "Send offer"}
          </Button>
        </div>
      </div>
    </ModalShell>
  );
}
