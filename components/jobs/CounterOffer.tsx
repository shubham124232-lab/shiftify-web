"use client";

// Counter offers on the rate. A response can propose its own hourly rate; the poster
// accepts or declines it. After a decline the responder takes the posted rate or withdraws.
// The decision is stored by the server in applicationData.counter.
import { useState } from "react";
import { api } from "@/lib/api";

type CounterStatus = "ACCEPTED" | "DECLINED" | "POSTED_RATE_ACCEPTED";
export type CounterApp = { id: string; status: string; proposedRate?: number | string | null; applicationData?: unknown };

const money = (v: unknown) => (v == null || v === "" || Number.isNaN(Number(v)) ? null : `$${Number(v).toFixed(2)}/hr`);
export const counterStatusOf = (a: CounterApp): CounterStatus | null =>
  ((a.applicationData as { counter?: { status?: CounterStatus } } | null | undefined)?.counter?.status) ?? null;

/** The rate an offer to this response should use: its counter, unless the poster declined it. */
export const offerRateFor = (a: CounterApp) => (a.proposedRate != null && counterStatusOf(a) !== "DECLINED" ? a.proposedRate : null);

const box = "mt-2 rounded-lg border px-3 py-2 text-sm";
const btn = "rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-50";

/** Poster's view of one response's counter offer. Renders nothing when there is none. */
export function CounterOfferControls({ jobId, app, postedRate, jobOpen, onDone }: { jobId: string; app: CounterApp; postedRate?: number | string | null; jobOpen: boolean; onDone: (msg: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const st = counterStatusOf(app);
  const counter = money(app.proposedRate);
  const posted = money(postedRate) ?? "the posted rate";
  if (st === "POSTED_RATE_ACCEPTED") return <p className={`${box} border-[#cfe9dc] bg-[#effaf4] text-[#1e7a4c]`}>Agreed to your posted rate ({posted}) after you declined their counter.</p>;
  if (!counter) return null;
  if (st === "ACCEPTED") return <p className={`${box} border-[#cfe9dc] bg-[#effaf4] text-[#1e7a4c]`}>Counter offer accepted: {counter}. An offer to them uses this rate.</p>;
  if (st === "DECLINED") return <p className={`${box} border-[#f3dcc0] bg-[#fff8ee] text-[#8a5a00]`}>Counter offer of {counter} declined. Waiting for them to accept {posted} or withdraw.</p>;
  const canAnswer = jobOpen && ["INTERESTED", "SHORTLISTED"].includes(app.status);
  async function answer(decision: "ACCEPT" | "DECLINE") {
    setBusy(true); setErr(null);
    try {
      await api.patch(`/jobs/${jobId}/applications/${app.id}/counter`, { decision });
      onDone(decision === "ACCEPT" ? `Counter offer of ${counter} accepted.` : "Counter offer declined. They can accept your posted rate or withdraw.");
    } catch (e) { setErr(e instanceof Error ? e.message : "That didn't work"); }
    finally { setBusy(false); }
  }
  return (
    <div className={`${box} border-[#e4e6ed] bg-[#f8f9fb]`}>
      <p className="m-0 text-[#17181d]"><strong>Counter offer:</strong> {counter}{money(postedRate) ? ` (you posted ${posted})` : ""}</p>
      {canAnswer && (
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => void answer("ACCEPT")} className={`${btn} border-[#1e7a4c] text-[#1e7a4c]`}>Accept counter</button>
          <button type="button" disabled={busy} onClick={() => void answer("DECLINE")} className={`${btn} border-[#b91c1c] text-[#b91c1c]`}>Decline counter</button>
        </div>
      )}
      {err && <p className="m-0 mt-1 text-xs text-[#b91c1c]">{err}</p>}
    </div>
  );
}

/** Responder's choice after the poster declined their counter. Renders nothing otherwise. */
export function CounterDeclinedChoice({ jobId, app, postedRate, onDone }: { jobId: string; app: CounterApp; postedRate?: number | string | null; onDone: (msg: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (counterStatusOf(app) !== "DECLINED" || !["INTERESTED", "SHORTLISTED"].includes(app.status)) return null;
  const posted = money(postedRate) ?? "the posted rate";
  async function act(kind: "ACCEPT" | "WITHDRAW") {
    setBusy(true); setErr(null);
    try {
      if (kind === "ACCEPT") await api.patch(`/jobs/${jobId}/applications/${app.id}/accept-posted-rate`, {});
      else await api.patch(`/jobs/${jobId}/applications/${app.id}/withdraw`, {});
      onDone(kind === "ACCEPT" ? `You accepted the posted rate (${posted}).` : "Response withdrawn.");
    } catch (e) { setErr(e instanceof Error ? e.message : "That didn't work"); }
    finally { setBusy(false); }
  }
  return (
    <div className="mb-4 rounded-lg border border-[#f3dcc0] bg-[#fff8ee] px-4 py-3 text-sm text-[#5c3d00]">
      <p className="m-0"><strong>Your counter offer of {money(app.proposedRate)} was declined.</strong> Accept the posted rate of {posted} to stay in the running, or withdraw your response.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => void act("ACCEPT")} className={`${btn} border-[#1e7a4c] bg-white text-[#1e7a4c]`}>Accept posted rate</button>
        <button type="button" disabled={busy} onClick={() => void act("WITHDRAW")} className={`${btn} border-[#b91c1c] bg-white text-[#b91c1c]`}>Withdraw</button>
      </div>
      {err && <p className="m-0 mt-1 text-xs text-[#b91c1c]">{err}</p>}
    </div>
  );
}
