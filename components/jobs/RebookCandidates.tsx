"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

// Booking flow spec: after a cancellation the poster can book an applicant they passed over, if that person is
// still free for the shift. Only still-free applicants are listed (the API filters them). Booking is at once.
interface Candidate { id: string; applicantUserId: string; applicantRole: string; name: string; status: string }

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
          <p className="text-xs text-slate-500 mt-0.5">Only people still free for this shift are shown. Booking is immediate.</p>
        </div>
        {candidates.length === 0 && !error && (
          <p className="text-sm text-slate-500">Nobody you passed over is free for this shift.</p>
        )}
        {candidates.map((c) => (
          <div key={c.id} className="flex items-center justify-between gap-3 border border-slate-200 rounded-lg p-3">
            <span className="text-sm text-slate-800">{c.name}</span>
            <Button size="sm" disabled={busyId !== null} onClick={() => book(c)}>
              {busyId === c.id ? "Booking…" : "Book"}
            </Button>
          </div>
        ))}
        {error && <p className="text-xs text-red-600">{error}</p>}
      </CardContent>
    </Card>
  );
}
