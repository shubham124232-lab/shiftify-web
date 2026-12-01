"use client";

// Plan Manager demo pieces shared by Referrals, Service Gaps, Responses, Find and the referral page:
// demo status names, the referral row, the connection row, and "Approach a professional" (Send direct offer).
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api";
import { TierBadge } from "@/components/provider/timing";
import { PmModal, STAGE_LABEL, type PmReferral, type PmResponse } from "@/components/pm/pm-shared";
import { BasicRequired } from "@/components/pm/PmCaseFlows";
import { isScheduleTbc, shiftText } from "@/lib/schedule";
import { undoable } from "@/lib/undoable";

/** Demo referral status names. */
export const REFERRAL_STATUSES = ["All", "Draft", "Live", "Service gap", "Paused", "Awaiting participant decision", "Awaiting professional acceptance", "Connected", "Closed externally", "Cancelled"];
export function demoStatus(r: Pick<PmReferral, "display" | "closedReasonCategory">): string {
  if (r.display === "Closed") return r.closedReasonCategory === "FILLED_EXTERNALLY" ? "Closed externally" : r.closedReasonCategory === "PM_SERVICE_GAP" ? "Service gap" : "Cancelled";
  return ({ "Gap reopened": "Service gap", "Service gap": "Service gap", "Proposed to participant": "Awaiting participant decision", "Offer sent": "Awaiting professional acceptance" } as Record<string, string>)[r.display] ?? r.display;
}
export function statusCls(s: string) {
  if (s === "Connected") return "pd-badge pd-badge-green";
  if (s === "Live") return "pd-badge pd-badge-routine";
  if (s === "Service gap") return "pd-badge pd-badge-rapid";
  if (s.startsWith("Awaiting")) return "pd-badge pd-badge-urgent";
  return "pd-badge";
}
export const fmtDate = (v: string | null | undefined) => shiftText(v, (v ? new Date(v).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }) : "—"));
export const CATEGORY_LABEL = (c: string) => c.replace(/_/g, " ").toLowerCase().replace(/^\w/, (x) => x.toUpperCase());

/** Demo "recordRow": status, timing and recurring badges; title; participant · area · start; responses · service. */
export function ReferralRow({ r }: { r: PmReferral }) {
  const s = demoStatus(r);
  return (
    <article className="pd-request-row">
      <div>
        <div className="pd-row-title"><span className={statusCls(s)}>{s}</span>{isScheduleTbc(r.scheduledStartAt) ? <span className="pd-badge">Discovery</span> : <TierBadge urgency={r.urgency} />}{r.isRecurring && <span className="pd-badge pd-badge-routine">Recurring</span>}</div>
        <h3 className="m-0 mt-2 text-[15px] font-bold text-[#17181d]">{r.title}</h3>
        <div className="pd-row-meta"><span>{[r.participantShort, r.suburb, fmtDate(r.scheduledStartAt)].filter(Boolean).join(" · ")}</span></div>
        <div className="pd-row-meta"><span>{r.responses} response{r.responses === 1 ? "" : "s"} · {CATEGORY_LABEL(r.category)}</span></div>
      </div>
      <div className="pd-row-end"><Link href={r.status === "DRAFT" ? `/referrals/post?edit=${r.id}` : `/pm/referrals/${r.id}`} className={`pd-btn pd-btn-sm${r.status === "DRAFT" ? " pd-btn-primary" : ""}`}>{r.status === "DRAFT" ? "Continue draft" : "Manage"}</Link></div>
    </article>
  );
}

export const AGREEMENT_LABEL: Record<string, string> = {
  NOT_REQUESTED: "Not requested", REQUESTED: "Requested", SENT_TO_PARTICIPANT: "Sent to participant", AWAITING_SIGNATURE: "Awaiting participant signature",
  ARRANGED: "Arranged directly", DISCOVERY_EXCEPTION: "Not required for discovery",
};
export const BILLING_LABEL: Record<string, string> = { NOT_CONFIRMED: "Not confirmed", CONTACT_REQUESTED: "Contact requested", CONFIRMED: "Confirmed directly" };
/** Demo connection status names. */
export function connectionStatus(h: PmResponse) {
  return ({ PROPOSED: "Awaiting participant decision", PARTICIPANT_APPROVED: "Awaiting professional acceptance", PROFESSIONAL_ACCEPTED: "Connected", CONNECTED: "Connected",
    PARTICIPANT_DECLINED: "Declined", PROFESSIONAL_DECLINED: "Declined", GAP_REOPENED: "Closed" } as Record<string, string>)[h.handoff.stage] ?? STAGE_LABEL[h.handoff.stage] ?? h.handoff.stage;
}

/** Demo "connectionRow". */
export function ConnectionRow({ h, participant }: { h: PmResponse; participant?: string }) {
  const s = connectionStatus(h);
  return (
    <article className="pd-request-row">
      <div>
        <span className={s === "Connected" ? "pd-badge pd-badge-green" : "pd-badge pd-badge-urgent"}>{s}</span>
        <h3 className="m-0 mt-2 text-[15px] font-bold text-[#17181d]">{h.professional.name}</h3>
        <div className="pd-row-meta"><span>{[participant, h.referral.title].filter(Boolean).join(" · ")}</span></div>
        <div className="pd-row-meta"><span>Agreement: {AGREEMENT_LABEL[h.handoff.readiness?.agreement ?? "NOT_REQUESTED"] ?? "Not requested"} · Billing route: {BILLING_LABEL[h.handoff.readiness?.billingStatus ?? "NOT_CONFIRMED"] ?? "Not confirmed"}</span></div>
      </div>
      <div className="pd-row-end"><Link href={`/pm/handoffs?app=${h.id}`} className="pd-btn pd-btn-sm">Open connection</Link></div>
    </article>
  );
}

interface Saved { professional: { id: string; name: string; roles: { role: string }[] } }

/** Demo "Approach a professional" panel and its "Propose a direct referral" popup. */
export function ApproachPanel({ onDone }: { onDone?: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const [refs, setRefs] = useState<PmReferral[]>([]);
  const [pros, setPros] = useState<Saved[]>([]);
  const [form, setForm] = useState({ referral: "", professional: "" });
  const [err, setErr] = useState<string | null>(null);
  const [basic, setBasic] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    api.get<{ referrals: PmReferral[] }>("/pm/workspace/referrals").then((r) => {
      const list = (r.referrals ?? []).filter((x) => x.status === "OPEN" && ["Live", "Service gap", "Gap reopened"].includes(x.display));
      setRefs(list); setForm((f) => ({ ...f, referral: f.referral || list[0]?.id || "" }));
    }).catch(() => setRefs([]));
    api.get<{ saved: Saved[] }>("/saved-professionals").then((r) => {
      const list = (r.saved ?? []).filter((s) => s.professional.roles.some((x) => x.role === "PROVIDER" || x.role === "SUPPORT_WORKER"));
      setPros(list); setForm((f) => ({ ...f, professional: f.professional || list[0]?.professional.id || "" }));
    }).catch(() => setPros([]));
  }, [open]);

  async function send() {
    setBusy(true); setErr(null);
    try {
      await undoable(() => api.post(`/jobs/${form.referral}/direct-offer`, { userId: form.professional }));
      setOpen(false); onDone?.("Sent for participant decision. The professional receives the handoff only after the participant approves.");
    } catch (e) {
      if (e instanceof ApiError && (e.code === "SUBSCRIPTION_REQUIRED" || e.code === "SUBSCRIPTION_LIMIT")) { setOpen(false); setBasic(true); }
      else setErr(e instanceof Error ? e.message : "Could not send the proposal");
    } finally { setBusy(false); }
  }

  return (
    <>
      <section className="pd-panel"><div className="pd-panel-head"><h2>Approach a professional</h2></div>
        <div className="px-6 pb-6"><button type="button" className="pd-btn pd-btn-primary" onClick={() => setOpen(true)}>Send direct offer</button></div>
      </section>
      {basic && <BasicRequired onClose={() => setBasic(false)} />}
      {open && (
        <PmModal title="Propose a direct referral" onClose={() => setOpen(false)}
          footer={<button type="button" className="pd-btn pd-btn-primary" disabled={busy || !refs.length || !form.referral || !form.professional} onClick={send}>{busy ? "Sending…" : "Request participant approval"}</button>}>
          {err && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
          <label className="pd-form-field">Referral<select value={form.referral} onChange={(e) => setForm({ ...form, referral: e.target.value })}>{refs.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</select></label>
          <label className="pd-form-field">Professional<select value={form.professional} onChange={(e) => setForm({ ...form, professional: e.target.value })}>{pros.map((p) => <option key={p.professional.id} value={p.professional.id}>{p.professional.name}</option>)}</select></label>
          <p className="m-0 text-sm text-[#555a68]">The participant must approve this option before the professional receives the handoff.</p>
        </PmModal>
      )}
    </>
  );
}
