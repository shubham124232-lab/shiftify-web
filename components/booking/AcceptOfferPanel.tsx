"use client";

// Booking flow v3 (front end 2): one Accept offer button. The offer carries the final rate and hours, shown above the
// button. Accepting confirms the booking. A Provider assigns its worker afterwards (the booking card), so there is no
// worker picker or checkbox here.
import { useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { RespondByWithHelp } from "./RespondBy";

export type OfferTerms = { rate: number | null; startAt: string; endAt: string; hours: number };

export function AcceptOfferPanel({ jobId, respondBy, onAccepted, extraActions, offerTerms }: {
  jobId: string;
  respondBy?: string | null;
  isProvider: boolean;
  onAccepted: () => void;
  extraActions?: ReactNode;
  offerTerms?: OfferTerms | null;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const expired = !!respondBy && new Date(respondBy) <= new Date();

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      await api.patch(`/jobs/${jobId}/confirm-assignment`, {});
      onAccepted();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not accept this offer.");
    } finally {
      setBusy(false);
    }
  }

  const fmt = (iso: string) => new Date(iso).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

  return (
    <div className="flex flex-col gap-3">
      {offerTerms && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[14px] text-slate-700">
          <div className="font-semibold text-slate-800">Final terms</div>
          <div>🗓 {fmt(offerTerms.startAt)} → {new Date(offerTerms.endAt).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" })}</div>
          <div>⏱ {offerTerms.hours} hours</div>
          <div>💲 {offerTerms.rate != null ? `$${offerTerms.rate}/hour` : "Rate to be agreed"}</div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <RespondByWithHelp deadline={respondBy} />
        <span className="text-[13px] text-slate-500">Accepting confirms the booking straight away.</span>
      </div>

      {error && <p role="alert" className="m-0 text-sm text-red-700">{error}</p>}
      {expired && <p role="alert" className="m-0 text-sm text-red-700">This offer has expired and can no longer be accepted.</p>}

      <div className="flex flex-wrap gap-2.5">
        <Button size="lg" className="min-h-[44px]" disabled={expired || busy} onClick={accept}>
          {busy ? "Accepting…" : "Accept offer"}
        </Button>
        {extraActions}
      </div>
    </div>
  );
}
