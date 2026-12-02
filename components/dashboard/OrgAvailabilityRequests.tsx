"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface Row {
  id: string;
  status: "PENDING" | "AVAILABLE" | "CONDITIONS" | "UNAVAILABLE";
  request: { id: string; title: string; startsAt: string | null; message: string | null };
}

// A Provider-managed worker answers "are you available?" requests from their organisation.
export function OrgAvailabilityRequests() {
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [replyFor, setReplyFor] = useState<Row | null>(null);
  const [choice, setChoice] = useState<"AVAILABLE" | "UNAVAILABLE" | "CONDITIONS">("AVAILABLE");
  const [note, setNote] = useState("");

  const load = useCallback(() => {
    api.get<{ requests: Row[] }>("/provider-workspace/my-availability-requests")
      .then((r) => setRows(r.requests ?? []))
      .catch(() => setRows([]));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function respond(id: string, status: "AVAILABLE" | "CONDITIONS" | "UNAVAILABLE", conditionsNote?: string) {
    setBusy(id); setError(null);
    try { await api.post(`/provider-workspace/my-availability-requests/${id}/respond`, { status, ...(conditionsNote ? { conditionsNote } : {}) }); setReplyFor(null); load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not send your reply"); }
    finally { setBusy(null); }
  }

  const pending = rows.filter((r) => r.status === "PENDING");
  if (rows.length === 0) return null;

  return (
    <Card>
      <CardHeader><CardTitle>Availability requests{pending.length ? ` (${pending.length})` : ""}</CardTitle></CardHeader>
      <CardContent className="py-2">
        {error && <p className="m-0 py-2 text-sm text-red-600">{error}</p>}
        <ul className="m-0 list-none divide-y divide-slate-100 p-0">
          {rows.slice(0, 6).map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="m-0 text-sm font-semibold text-slate-900">{r.request.title}</p>
                <p className="m-0 mt-0.5 text-xs text-slate-500">
                  {r.request.startsAt ? new Date(r.request.startsAt).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "Time to be confirmed"}
                  {r.request.message ? ` · ${r.request.message}` : ""}
                </p>
              </div>
              {r.status === "PENDING" ? (
                <Button size="sm" disabled={busy === r.id} onClick={() => { setReplyFor(r); setChoice("AVAILABLE"); setNote(""); setError(null); }}>Reply</Button>
              ) : (
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${r.status === "AVAILABLE" ? "bg-emerald-100 text-emerald-700" : r.status === "CONDITIONS" ? "bg-amber-100 text-amber-700" : "bg-red-100 text-red-700"}`}>
                  You replied: {r.status === "AVAILABLE" ? "Available" : r.status === "CONDITIONS" ? "Need clarification" : "Unavailable"}
                </span>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
      {replyFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Reply to availability request" onClick={() => setReplyFor(null)}>
          <form className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => { e.preventDefault(); void respond(replyFor.id, choice, choice === "CONDITIONS" ? note.trim() : undefined); }}>
            <h3 className="m-0 mb-1 text-lg font-bold text-slate-900">Reply to availability request</h3>
            <p className="m-0 mb-4 text-sm text-slate-500">{replyFor.request.title}</p>
            <label className="block text-sm font-semibold text-slate-700">Can you cover this shift?
              <select value={choice} onChange={(e) => setChoice(e.target.value as typeof choice)} className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-normal">
                <option value="AVAILABLE">Available</option>
                <option value="UNAVAILABLE">Unavailable</option>
                <option value="CONDITIONS">Need clarification</option>
              </select>
            </label>
            {choice === "CONDITIONS" && (
              <label className="mt-3 block text-sm font-semibold text-slate-700">What do you need clarified?
                <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-normal" />
              </label>
            )}
            {error && <p className="m-0 mt-3 text-sm text-red-600">{error}</p>}
            <div className="mt-5 flex gap-2">
              <Button type="submit" disabled={busy === replyFor.id || (choice === "CONDITIONS" && !note.trim())}>Send reply</Button>
              <Button type="button" variant="outline" onClick={() => setReplyFor(null)}>Close</Button>
            </div>
          </form>
        </div>
      )}
    </Card>
  );
}
