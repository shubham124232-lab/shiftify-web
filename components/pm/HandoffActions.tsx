"use client";

// Participant decision view and professional handoff view on a Plan Manager referral (client guide, 5 Nov 2026).
// The participant (or verified representative) decides on a proposed option; the professional's acceptance connects them.
// Neither step confirms support, creates an assignment or processes any payment.
import { RespondBy } from "@/components/booking/RespondBy";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { undoable } from "@/lib/undoable";

interface Action { appId: string; role: "PARTICIPANT" | "PROFESSIONAL"; stage: string; pending: boolean; professional: string; respondBy?: string | null }

export function HandoffActions({ jobId, onAnswered }: { jobId: string; onAnswered?: () => void }) {
  const [actions, setActions] = useState<Action[]>([]);
  const [reason, setReason] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(() => api.get<{ actions: Action[] }>(`/pm/handoff/${jobId}/mine`).then((r) => setActions(r.actions ?? [])).catch(() => setActions([])), [jobId]);
  useEffect(() => { void load(); }, [load]);

  async function answer(a: Action, yes: boolean) {
    setBusy(a.appId); setMsg(null);
    try {
      if (a.role === "PARTICIPANT") await undoable(() => api.patch(`/pm/handoff/${jobId}/${a.appId}/participant`, { approve: yes, reason: reason[a.appId] ?? "" }));
      else await undoable(() => api.patch(`/pm/handoff/${jobId}/${a.appId}/professional`, { accept: yes, reason: reason[a.appId] ?? "" }));
      setMsg({ ok: true, text: a.role === "PARTICIPANT" ? (yes ? "Thanks — the offer has been sent. You're connected as soon as the professional accepts." : "Recorded. Your Plan Manager keeps looking for another option.")
        : (yes ? "Handoff accepted — you're now connected. Confirm your own staffing and service agreement directly." : "Recorded. The Plan Manager has been told you can't continue.") });
      await load();
      onAnswered?.();
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "That didn't work" }); }
    finally { setBusy(null); }
  }

  const pending = actions.filter((a) => a.pending);
  if (pending.length === 0 && !msg) return null;
  return (
    <div className="rounded-xl border border-[#f3c5d6] bg-[#fff7fa] p-5">
      {msg && <p className={`m-0 mb-3 text-sm ${msg.ok ? "text-emerald-700" : "text-red-700"}`}>{msg.text}</p>}
      {pending.map((a) => (
        <div key={a.appId} className="mb-3 last:mb-0">
          <strong className="block text-[15px] text-[#17181d]">{a.role === "PARTICIPANT" ? `Your Plan Manager proposed ${a.professional}` : "The participant chose you — accept the handoff?"}</strong>
          <p className="m-0 mt-1 text-sm text-[#69707e]">{a.role === "PARTICIPANT"
            ? "Choose whether to go ahead. Approving sends the offer to the professional; you're connected when they accept. A connection doesn't mean support is booked yet."
            : "Accepting connects you immediately. Confirm your own staffing suitability and worker consent directly; Shiftify creates no assignment, invoice or payment."}</p>
          {a.role === "PROFESSIONAL" && a.respondBy && <div className="mt-2"><RespondBy deadline={a.respondBy} /></div>}
          <input className="mt-2 w-full rounded-lg border border-[#e4e6ed] px-3 py-2 text-sm" placeholder="Optional reason (shared privately)" value={reason[a.appId] ?? ""} onChange={(e) => setReason({ ...reason, [a.appId]: e.target.value })} />
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className="pd-btn pd-btn-sm pd-btn-primary" disabled={busy !== null} onClick={() => answer(a, true)}>{a.role === "PARTICIPANT" ? "Approve" : "Accept and connect"}</button>
            <button type="button" className="pd-btn pd-btn-sm" disabled={busy !== null} onClick={() => answer(a, false)}>{a.role === "PARTICIPANT" ? "Decline" : "I can't continue"}</button>
          </div>
        </div>
      ))}
    </div>
  );
}
