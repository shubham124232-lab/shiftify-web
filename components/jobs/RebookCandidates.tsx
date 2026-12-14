"use client";

import { UnavailableBadge, type Unavailable } from "@/components/jobs/Unavailable";
import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

// Booking flow spec: after a cancellation the poster can book an applicant they passed over, if that person is
// still free for the shift. Anyone who has since taken other work is greyed out. Booking is at once.
interface Candidate { id: string; applicantUserId: string; applicantRole: string; name: string; status: string; unavailable?: Unavailable }

export function RebookCandidates({ jobId, onBooked }: { jobId: string; onBooked: () => void }) {
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get<{ candidates: Candidate[] }>(`/jobs/${jobId}/rebook-candidates`)
      .then((r) => setCandidates(r.candidates ?? []))
      .catch((e) => { setCandidates([]); setError(e instanceof ApiError ? e.message : "Couldn't load applicants."); });
  }, [jobId]);

  async function book(c: Candidate) {
    setBusyId(c.id);
    setError(null);
    try {
      await api.patch(`/jobs/${jobId}/applications/${c.id}/rebook`, {});
      onBooked();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "This applicant can't be booked right now.");
      setBusyId(null);
    }
  }

  if (candidates === null) return null;
  return (
    <Card>
      <CardContent className="pt-5 flex flex-col gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-800">Book an applicant you passed over</p>
          <p className="text-xs text-slate-500 mt-0.5">Greyed-out people are no longer free for this shift. Booking is immediate.</p>
        </div>
        {candidates.length === 0 && !error && (
          <p className="text-sm text-slate-500">You didn't pass over any applicants for this shift.</p>
        )}
        {candidates.map((c) => (
          <div key={c.id} className={`flex items-center justify-between gap-3 border border-slate-200 rounded-lg p-3 ${c.unavailable ? "bg-slate-50 opacity-60" : ""}`}>
            <span className="text-sm text-slate-800">{c.name}<UnavailableBadge reason={c.unavailable} /></span>
            <Button size="sm" disabled={busyId !== null || !!c.unavailable} onClick={() => book(c)}>
              {busyId === c.id ? "Booking…" : "Book"}
            </Button>
          </div>
        ))}
        {error && <p className="text-xs text-red-600">{error}</p>}
      </CardContent>
    </Card>
  );
}
