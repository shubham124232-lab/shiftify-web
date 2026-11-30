"use client";

// Accept or decline an offer straight from its notification (client demos, 18 Nov 2026).
// Independent workers accept in one tap. A Provider must choose the employee who will attend, so it opens the offer.
import { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { RespondBy } from "./RespondBy";

export function OfferQuickActions({ type, data, role }: {
  type: string;
  data?: { jobId?: string; respondBy?: string } | null;
  role: string | null | undefined;
}) {
  const [state, setState] = useState<"idle" | "busy" | "accepted" | "declined">("idle");
  const [error, setError] = useState<string | null>(null);
  const jobId = data?.jobId;
  // Only live offers get one-tap actions: older notifications (sent before offer deadlines existed) or expired ones don't.
  if (type !== "JOB_SELECTED" || !jobId || !data?.respondBy) return null;
  if (state === "idle" && new Date(data.respondBy) <= new Date()) return <p className="m-0 mt-2 text-sm text-slate-500">This offer has expired.</p>;
  if (state === "accepted") return <p role="status" className="m-0 mt-2 text-[15px] font-semibold text-emerald-700">Booking confirmed.</p>;
  if (state === "declined") return <p role="status" className="m-0 mt-2 text-[15px] text-slate-600">Offer declined.</p>;

  async function run(path: string, done: "accepted" | "declined") {
    setState("busy"); setError(null);
    try { await api.patch(`/jobs/${jobId}/${path}`, {}); setState(done); }
    catch (e) { setError(e instanceof Error ? e.message : "That didn't work."); setState("idle"); }
  }

  const btn = "min-h-[44px] rounded-lg px-4 text-[15px] font-semibold disabled:opacity-50";
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2" onClick={(e) => e.stopPropagation()}>
      {data?.respondBy && <RespondBy deadline={data.respondBy} />}
      {role === "PROVIDER" ? (
        <Link href={`/jobs/${jobId}`} className={`${btn} inline-flex items-center bg-brand-600 text-white hover:bg-brand-700`}>Review and accept</Link>
      ) : (
        <button type="button" disabled={state === "busy"} onClick={() => run("confirm-assignment", "accepted")} className={`${btn} bg-brand-600 text-white hover:bg-brand-700`}>
          {state === "busy" ? "Working…" : "Accept"}
        </button>
      )}
      <button type="button" disabled={state === "busy"} onClick={() => run("decline-offer", "declined")} className={`${btn} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`}>Decline</button>
      {error && <span role="alert" className="text-sm text-red-700">{error}</span>}
    </div>
  );
}
