"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { UnavailableBadge, type Unavailable } from "@/components/jobs/Unavailable";

// Staffing one request from its own page: ask the team who is free, then assign (a booking the Provider holds)
// or send a shift offer (the Provider's own open request). Booked workers are greyed out.
interface Member { key: string; name: string; status: string; unavailable?: Unavailable }
interface Reply { id: string; memberName: string; status: string; conditionsNote?: string | null }
interface AskRequest { id: string; jobId: string | null; replies: Reply[] }

const REPLY_LABEL: Record<string, string> = { PENDING: "No reply yet", AVAILABLE: "Available", CONDITIONS: "Available with conditions", UNAVAILABLE: "Unavailable" };

export function JobTeamCard({ jobId, mode, currentWorkerId, nominatedId, hiddenIds, onChanged }: {
  jobId: string;
  mode: "ASSIGN" | "OFFER";
  currentWorkerId?: string | null;
  nominatedId?: string | null;
  /** Workers outside this administrator's branches. */
  hiddenIds?: Set<string>;
  onChanged: () => void;
}) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [requests, setRequests] = useState<AskRequest[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(() => {
    return api.get<{ members: Member[]; requests: AskRequest[] }>(`/provider-workspace/team-availability?jobId=${jobId}`)
      .then((r) => { setMembers(r.members ?? []); setRequests((r.requests ?? []).filter((q) => q.jobId === jobId)); })
      .catch((e) => { setMembers([]); setError(e instanceof Error ? e.message : "Couldn't load your team."); });
  }, [jobId]);
  useEffect(() => { void load(); }, [load]);

  async function run(key: string, done: string, action: () => Promise<unknown>) {
    setBusy(key); setError(null); setNotice(null);
    try { await action(); setNotice(done); await load(); onChanged(); }
    catch (e) { setError(e instanceof Error ? e.message : "That didn't work."); }
    finally { setBusy(null); }
  }

  const shown = (members ?? []).filter((m) => m.status !== "INVITED" && !hiddenIds?.has(m.key.slice(2)));
  const askable = picked.filter((k) => shown.some((m) => m.key === k && !m.unavailable));
  const assignLabel = currentWorkerId ? "Change to this worker" : "Assign";

  return (
    <Card>
      <CardHeader><CardTitle>{mode === "ASSIGN" ? (currentWorkerId ? "Change worker" : "Allocate to your internal workforce") : "Offer to your team"}</CardTitle></CardHeader>
      <CardContent className="flex flex-col gap-2">
        {members === null ? <div className="h-16 animate-pulse rounded-lg bg-slate-100" />
          : shown.length === 0 ? <p className="m-0 text-sm text-slate-500">No internal workers yet. Add and activate one from Internal Workforce first.</p>
          : shown.map((m) => {
            const id = m.key.slice(2);
            const current = id === currentWorkerId;
            return (
              <div key={m.key} className={`flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 p-3 ${m.unavailable && !current ? "bg-slate-50 opacity-60" : ""}`}>
                <label className="flex min-w-0 flex-1 items-center gap-2.5 text-sm text-slate-800">
                  <input type="checkbox" disabled={!!m.unavailable || current} checked={picked.includes(m.key)}
                    onChange={(e) => setPicked((p) => e.target.checked ? [...p, m.key] : p.filter((k) => k !== m.key))} />
                  <span className="font-semibold">{m.name}</span>
                  {current && <span className="text-xs text-emerald-700">Assigned</span>}
                  {!current && <UnavailableBadge reason={m.unavailable} />}
                  {id === nominatedId && !current && <span className="text-xs text-slate-500">Named in your response</span>}
                </label>
                {!current && (
                  <Button size="sm" disabled={busy !== null || !!m.unavailable}
                    onClick={() => run(m.key,
                      mode === "ASSIGN" ? `${m.name} is assigned.` : `Shift offer sent to ${m.name}.`,
                      () => mode === "ASSIGN"
                        ? api.patch(`/jobs/${jobId}/assign-worker`, { workerUserId: id })
                        : api.post("/provider-workspace/internal-offers", { jobId, memberKey: m.key }))}>
                    {busy === m.key ? "Sending…" : mode === "ASSIGN" ? assignLabel : "Offer shift"}
                  </Button>
                )}
              </div>
            );
          })}

        {shown.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" variant="outline" disabled={busy !== null || askable.length === 0}
              onClick={() => run("ask", "Availability request sent.", async () => {
                await api.post("/provider-workspace/team-availability/requests", { jobId, memberKeys: askable });
                setPicked([]);
              })}>
              {busy === "ask" ? "Sending…" : "Ask availability"}
            </Button>
            <span className="text-xs text-slate-500">Tick the workers to ask.</span>
          </div>
        )}
        {notice && <p className="m-0 text-sm text-emerald-700" role="status">{notice}</p>}
        {error && <p className="m-0 text-sm text-red-600" role="alert">{error}</p>}

        {requests.length > 0 && (
          <div className="mt-2 border-t border-slate-200 pt-3">
            <p className="m-0 text-sm font-semibold text-slate-800">Availability replies</p>
            {requests[0].replies.map((r) => (
              <p key={r.id} className="m-0 mt-1 text-sm text-slate-600">{r.memberName}: {REPLY_LABEL[r.status] ?? r.status}{r.conditionsNote ? ` (${r.conditionsNote})` : ""}</p>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
