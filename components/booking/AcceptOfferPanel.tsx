"use client";

// Offer acceptance (client demos, 18 Nov 2026): Job posted → Offer made → Offer accepted = booking confirmed.
// - An independent worker accepts personally.
// - A Provider chooses an eligible, available employee it is authorised to roster in the same step (best match
//   preselected). The employee is notified of the confirmed assignment and does not accept separately.
import { useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { RespondByWithHelp } from "./RespondBy";
import { HelpTip } from "@/components/a11y/HelpTip";

interface RosterWorker { id: string; name: string; eligible: boolean; reasons: string[] }

export function AcceptOfferPanel({ jobId, respondBy, isProvider, onAccepted, extraActions }: {
  jobId: string;
  respondBy?: string | null;
  isProvider: boolean;
  onAccepted: () => void;
  extraActions?: ReactNode;
}) {
  const [workers, setWorkers] = useState<RosterWorker[] | null>(null);
  const [picked, setPicked] = useState("");
  const [authority, setAuthority] = useState(false);
  const [handover, setHandover] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const expired = !!respondBy && new Date(respondBy) <= new Date();

  useEffect(() => {
    if (!isProvider) return;
    api.get<{ workers: RosterWorker[]; bestMatchId: string | null }>(`/jobs/${jobId}/rosterable-workers`)
      .then((r) => { setWorkers(r.workers ?? []); if (r.bestMatchId) setPicked(r.bestMatchId); })
      .catch((e) => { setWorkers([]); setError(e instanceof Error ? e.message : "Could not load your team."); });
  }, [isProvider, jobId]);

  async function accept() {
    setBusy(true); setError(null);
    try {
      await api.patch(`/jobs/${jobId}/confirm-assignment`, isProvider ? { workerUserId: picked, rosterAuthorityConfirmed: authority, handoverConfirmed: handover } : {});
      onAccepted();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not accept this offer."); }
    finally { setBusy(false); }
  }

  const eligible = (workers ?? []).filter((w) => w.eligible);
  const canAccept = !expired && !busy && (!isProvider || (!!picked && authority && handover));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <RespondByWithHelp deadline={respondBy} />
        <span className="text-[13px] text-slate-500">Accepting confirms the booking straight away.</span>
      </div>

      {isProvider && (
        <fieldset className="m-0 flex flex-col gap-2 rounded-xl border border-slate-200 p-3">
          <legend className="px-1 text-[15px] font-semibold text-slate-800">Who will attend?</legend>
          {workers === null ? (
            <p className="m-0 text-sm text-slate-500">Loading your team…</p>
          ) : eligible.length === 0 ? (
            <p className="m-0 text-sm text-slate-600">
              None of your employees is eligible and available for this shift. Update their checks or roster, or decline the offer.
              Independent workers can't be assigned here — they accept offers themselves.
            </p>
          ) : (
            <>
              <label htmlFor="roster-worker" className="text-sm text-slate-700">Eligible, available employees (best match first)</label>
              <select id="roster-worker" value={picked} onChange={(e) => setPicked(e.target.value)}
                className="min-h-[44px] rounded-lg border border-slate-300 px-3 text-[16px]">
                {(workers ?? []).map((w) => (
                  <option key={w.id} value={w.id} disabled={!w.eligible}>
                    {w.name}{w.eligible ? "" : ` — not available (${w.reasons[0] ?? "not eligible"})`}
                  </option>
                ))}
              </select>
              <label className="flex min-h-[44px] items-start gap-2.5 text-[15px] text-slate-800">
                <input type="checkbox" className="mt-1 h-5 w-5" checked={authority} onChange={(e) => setAuthority(e.target.checked)} />
                <span>I&apos;m authorised to roster this employee onto the shift under their current work arrangements. <HelpTip term="roster authority" /></span>
              </label>
              <label className="flex min-h-[44px] items-start gap-2.5 text-[15px] text-slate-800">
                <input type="checkbox" className="mt-1 h-5 w-5" checked={handover} onChange={(e) => setHandover(e.target.checked)} />
                <span>The agreement, safety, handover and suitability steps for this shift are complete.</span>
              </label>
            </>
          )}
        </fieldset>
      )}

      {error && <p role="alert" className="m-0 text-sm text-red-700">{error}</p>}
      {expired && <p role="alert" className="m-0 text-sm text-red-700">This offer has expired and can no longer be accepted.</p>}

      <div className="flex flex-wrap gap-2.5">
        <Button size="lg" className="min-h-[44px]" disabled={!canAccept} onClick={accept}>
          {busy ? "Accepting…" : isProvider ? "Accept offer and assign" : "Accept offer"}
        </Button>
        {extraActions}
      </div>
    </div>
  );
}
