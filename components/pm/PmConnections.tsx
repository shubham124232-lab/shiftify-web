"use client";

// Plan Manager demo "Connections", "Post-connection checklist" and the provider connection page (stage grid, rows,
// Message professional, Update checklist, Request participant decision, Request professional acceptance, Reopen
// service gap, checklist panel, private follow-up notes, activity, Offer expired / Reissue handoff offer).
// A recorded connection is an introduction and administrative handoff, never a booking, funding approval or payment.
import { inScope, usePmScope } from "@/components/pm/PmParticipantSwitcher";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { Notice, PmModal, type PmReferral, type PmResponse } from "@/components/pm/pm-shared";
import { AGREEMENT_LABEL, BILLING_LABEL, ConnectionRow, connectionStatus, fmtDate } from "@/components/pm/PmReferralBits";

const INVOICE_ROUTES = ["Invoice directly to plan manager", "Confirm billing route with provider", "Participant handles service details; provider invoices plan manager"];
interface RecordNote { id: string; text: string; at: string }
interface Record_ { followUpAt: string | null; notes: RecordNote[] }
const toLocalInput = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");
const decided = (h: PmResponse) => ["PARTICIPANT_APPROVED", "PROFESSIONAL_ACCEPTED", "PROFESSIONAL_DECLINED", "CONNECTED"].includes(h.handoff.stage);
const accepted = (h: PmResponse) => ["PROFESSIONAL_ACCEPTED", "CONNECTED"].includes(h.handoff.stage);
const checklist = (h: PmResponse): [string, boolean][] => {
  const r = h.handoff.readiness ?? {};
  return [["Agreement", r.agreement === "ARRANGED" || r.agreement === "DISCOVERY_EXCEPTION"], ["Billing route and contact", r.billingStatus === "CONFIRMED" && !!r.billingContact?.trim()],
    ["Documents reviewed", !!r.documentsReviewed], ["Handover contact", !!r.handoverContact?.trim()]];
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex justify-between gap-4 border-b border-[#eef0f4] py-3 text-sm last:border-0"><span className="text-[#69707e]">{label}</span><span className="text-right font-semibold text-[#17181d]">{children || "—"}</span></div>;
}
const InfoNote = ({ children }: { children: React.ReactNode }) => <p className="pd-info-banner my-3">{children}</p>;

/** Demo connection list ("Connections") or outstanding list ("Post-connection checklist"). */
export function PmConnectionList({ readiness = false }: { readiness?: boolean }) {
  const [rows, setRows] = useState<PmResponse[] | null>(null);
  const [scope] = usePmScope();
  const [names, setNames] = useState<Record<string, string>>({});
  const [app, setApp] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(() => Promise.all([
    api.get<{ handoffs: PmResponse[] }>("/pm/workspace/handoffs").then((r) => setRows(r.handoffs ?? [])),
    api.get<{ referrals: PmReferral[] }>("/pm/workspace/referrals").then((r) => setNames(Object.fromEntries((r.referrals ?? []).map((x) => [x.id, x.participantShort ?? ""])))),
  ]).catch((e) => { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load connections" }); setRows((x) => x ?? []); }), []);
  useEffect(() => { setApp(new URLSearchParams(window.location.search).get("app")); void load(); }, [load]);

  const current = app ? rows?.find((h) => h.id === app) : null;
  if (app && rows && current) return <ConnectionPage h={current} participant={names[current.referral.id] ?? ""} reload={load} />;
  const shown = (rows ?? []).filter((h) => inScope(scope, h.referral.forParticipantUserId)).filter((h) => !readiness || connectionStatus(h) !== "Connected");
  return (
    <>
      <PageHeader title={readiness ? "Post-connection checklist" : "Connections"} description={readiness ? "Track external paperwork and billing-contact arrangements." : "Provider selection, participant choice and connection outcomes."} />
      <div className="ws-page">
        <Notice msg={msg} />
        <section className="pd-panel"><div className="pd-panel-head"><h2>{readiness ? "Outstanding administration" : "Provider connection records"}</h2></div>
          {rows === null ? <div className="pd-quiet-empty">Loading…</div> : shown.length === 0 ? <div className="pd-quiet-empty">Nothing to show yet.</div> : (
            <div style={{ padding: "8px 0" }}>{shown.map((h) => <ConnectionRow key={h.id} h={h} participant={names[h.referral.id]} />)}</div>
          )}
        </section>
      </div>
    </>
  );
}

function ConnectionPage({ h, participant, reload }: { h: PmResponse; participant: string; reload: () => Promise<unknown> }) {
  const [record, setRecord] = useState<Record_ | null>(null);
  const [dialog, setDialog] = useState<null | "readiness" | "decision" | "handoff" | "reopen">(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const r0 = h.handoff.readiness ?? {};
  const [form, setForm] = useState({ agreement: "", billing: "", billingContact: "", invoiceRoute: INVOICE_ROUTES[0], safetyContact: "", followUp: "", documents: false, note: "" });
  const loadRecord = useCallback(() => api.get<{ record: Record_ }>(`/pm/referrals/${h.referral.id}/record`).then((r) => setRecord(r.record)).catch(() => setRecord(null)), [h.referral.id]);
  useEffect(() => { void loadRecord(); }, [loadRecord]);

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true); setMsg(null);
    try { await fn(); setDialog(null); setMsg({ ok: true, text: ok }); await Promise.all([reload(), loadRecord()]); }
    catch (e) { setDialog(null); setMsg({ ok: false, text: e instanceof Error ? e.message : "That didn't work" }); }
    finally { setBusy(false); }
  }
  function openReadiness() {
    setForm({ agreement: r0.agreement ?? "NOT_REQUESTED", billing: r0.billingStatus ?? "NOT_CONFIRMED", billingContact: r0.billingContact ?? "",
      invoiceRoute: r0.billingRoute && INVOICE_ROUTES.includes(r0.billingRoute) ? r0.billingRoute : INVOICE_ROUTES[0], safetyContact: r0.handoverContact ?? "",
      followUp: toLocalInput(record?.followUpAt ?? null), documents: !!r0.documentsReviewed, note: "" });
    setDialog("readiness");
  }
  const saveReadiness = () => run(async () => {
    await api.patch(`/pm/referrals/${h.referral.id}/responses/${h.id}/readiness`, { agreement: form.agreement, billingStatus: form.billing, billingContact: form.billingContact.trim(),
      billingRoute: form.invoiceRoute, handoverContact: form.safetyContact.trim(), documentsReviewed: form.documents });
    await api.put(`/pm/referrals/${h.referral.id}/record`, { followUpAt: form.followUp ? new Date(form.followUp).toISOString() : null });
    if (form.note.trim()) await api.post(`/pm/referrals/${h.referral.id}/record/notes`, { text: form.note.trim() });
  }, "Administrative readiness updated.");
  const copy = (path: string) => { void navigator.clipboard?.writeText(`${window.location.origin}${path}`); setMsg({ ok: true, text: "Link copied." }); };

  const status = connectionStatus(h);
  const expired = h.handoff.stage === "PARTICIPANT_APPROVED" && !!h.respondBy && new Date(h.respondBy) <= new Date();
  const events: [string, string | undefined][] = [["Proposed to participant", h.handoff.proposedAt], [h.handoff.stage === "PARTICIPANT_DECLINED" ? "Participant declined the proposed option" : "Participant decision approved", h.handoff.participantDecisionAt],
    [h.handoff.stage === "PROFESSIONAL_DECLINED" ? "Professional declined the handoff" : "Professional accepted the handoff", h.handoff.professionalDecisionAt], ["Connection recorded", h.handoff.connectedAt]];
  const grid: [string, string][] = [
    ["Participant decision", h.handoff.stage === "PARTICIPANT_DECLINED" ? "Declined" : decided(h) ? "Approved" : "Pending"],
    ["Professional handoff", h.handoff.stage === "PROFESSIONAL_DECLINED" ? "Declined" : accepted(h) ? "Accepted" : "Pending"],
    ["Agreement", AGREEMENT_LABEL[r0.agreement ?? "NOT_REQUESTED"] ?? "Not requested"], ["Billing route", BILLING_LABEL[r0.billingStatus ?? "NOT_CONFIRMED"] ?? "Not confirmed"],
  ];
  return (
    <>
      <PageHeader title="Provider connection" description={[participant, h.professional.name].filter(Boolean).join(" · ")} actions={<Link href="/pm/handoffs" className="pd-btn">All connections</Link>} />
      <div className="ws-page">
        <Notice msg={msg} />
        <section className="pd-panel"><div className="pd-panel-head"><h2>Connection progress</h2></div>
          <div className="px-6 pb-6">
            <div className="mb-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{grid.map(([n, v]) => (
              <div key={n} className="rounded-lg border border-[#e4e6ed] bg-[#fafbfc] p-3"><span className="block text-xs text-[#69707e]">{n}</span><strong className="text-sm text-[#17181d]">{v}</strong></div>
            ))}</div>
            <Row label="Status"><span className={status === "Connected" ? "pd-badge pd-badge-green" : "pd-badge pd-badge-urgent"}>{status}</span></Row>
            <Row label="Referral"><Link href={`/pm/referrals/${h.referral.id}`} className="text-[#c91355]">{h.referral.title}</Link></Row>
            <Row label="Participant decision recorded by">{decided(h) ? `Participant or authorised representative · ${fmtDate(h.handoff.participantDecisionAt)}` : "Awaiting participant or authorised representative"}</Row>
            <Row label="Private billing contact">{r0.billingContact}</Row>
            <Row label="External invoice route">{r0.billingRoute}</Row>
            <Row label="Authorised support contact">{r0.handoverContact}</Row>
            <Row label="Next follow-up">{fmtDate(record?.followUpAt)}</Row>
            <InfoNote>A recorded provider connection is an introduction and administrative handoff. It does not confirm a worker assignment, service delivery, approved funding or a payment.</InfoNote>
            <div className="pd-buttons">
              <Link href={`/jobs/${h.referral.id}#job-messages`} className="pd-btn">Message professional</Link>
              <button type="button" className="pd-btn pd-btn-primary" onClick={openReadiness}>Update checklist</button>
              <button type="button" className="pd-btn" onClick={() => setDialog("decision")}>Request participant decision</button>
              {h.handoff.stage === "PARTICIPANT_APPROVED" && <button type="button" className="pd-btn" onClick={() => setDialog("handoff")}>Request professional acceptance</button>}
              {status === "Connected" && <button type="button" className="pd-btn" style={{ color: "#da2950", borderColor: "#da2950" }} onClick={() => { setReason(""); setDialog("reopen"); }}>Reopen service gap</button>}
            </div>
          </div>
        </section>

        <section className="pd-panel"><div className="pd-panel-head"><h2>Post-connection checklist</h2></div>
          <div className="px-6 pb-6">
            {checklist(h).map(([label, done]) => <Row key={label} label={label}>{done ? "Complete" : "To complete"}</Row>)}
            <InfoNote>These administrative follow-ups do not block a connection. Service delivery still needs the parties’ agreement and appropriate readiness.</InfoNote>
          </div>
        </section>

        <section className="pd-panel"><div className="pd-panel-head"><h2>Private follow-up notes</h2></div>
          <div className="px-6 pb-6">
            {(record?.notes ?? []).map((n) => <p key={n.id} className="m-0 py-1.5 text-sm text-[#17181d]">{n.text} <span className="text-[#69707e]">· {fmtDate(n.at)}</span></p>)}
            <label className="pd-form-field mt-3">Private note *<textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></label>
            <button type="button" className="pd-btn" disabled={busy || !note.trim()} onClick={() => run(async () => { await api.post(`/pm/referrals/${h.referral.id}/record/notes`, { text: note.trim() }); setNote(""); }, "Note saved.")}>Save note</button>
          </div>
        </section>

        <section className="pd-panel"><div className="pd-panel-head"><h2>Activity</h2></div>
          <div className="px-6 pb-6 text-sm text-[#17181d]">{events.filter(([, at]) => at).map(([t, at]) => <p key={t} className="m-0 py-1">• {t} · {fmtDate(at)}</p>)}</div>
        </section>

        {expired && (
          <section className="pd-panel"><div className="pd-panel-head"><h2>Offer expired</h2></div>
            <div className="px-6 pb-6"><button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={() => run(() => api.patch(`/pm/referrals/${h.referral.id}/responses/${h.id}/reissue`, {}), "Handoff offer reissued to the professional.")}>Reissue handoff offer</button></div>
          </section>
        )}
      </div>

      {dialog === "readiness" && (
        <PmModal title="Update administrative readiness" onClose={() => setDialog(null)}
          footer={<button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={saveReadiness}>{busy ? "Saving…" : "Save readiness"}</button>}>
          <label className="pd-form-field">External service agreement<select value={form.agreement} onChange={(e) => setForm({ ...form, agreement: e.target.value })}>{Object.entries(AGREEMENT_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label className="pd-form-field">Billing route readiness<select value={form.billing} onChange={(e) => setForm({ ...form, billing: e.target.value })}>{Object.entries(BILLING_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label className="pd-form-field">Authorised external billing contact<input type="email" value={form.billingContact} onChange={(e) => setForm({ ...form, billingContact: e.target.value })} /></label>
          <label className="pd-form-field">External invoice route<select value={form.invoiceRoute} onChange={(e) => setForm({ ...form, invoiceRoute: e.target.value })}>{INVOICE_ROUTES.map((x) => <option key={x}>{x}</option>)}</select></label>
          <label className="pd-form-field">Participant / coordinator support handover contact<input value={form.safetyContact} onChange={(e) => setForm({ ...form, safetyContact: e.target.value })} /></label>
          <label className="pd-form-field">Next follow-up<input type="datetime-local" value={form.followUp} onChange={(e) => setForm({ ...form, followUp: e.target.value })} /></label>
          <label className="pd-checkline"><input type="checkbox" checked={form.documents} onChange={(e) => setForm({ ...form, documents: e.target.checked })} />Required provider administration documents have been reviewed.</label>
          <label className="pd-form-field">Private readiness note<textarea rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
          <InfoNote>Record status only. This does not sign a service agreement, issue or approve an invoice, approve funding or transfer money.</InfoNote>
        </PmModal>
      )}
      {dialog === "decision" && (
        <PmModal title="Participant decision request" onClose={() => setDialog(null)} footer={<button type="button" className="pd-btn" onClick={() => copy(`/jobs/${h.referral.id}`)}>Copy decision link</button>}>
          <InfoNote>The participant or authorised representative reviews the proposed option in their own account. A Plan Manager cannot approve their own proposal.</InfoNote>
        </PmModal>
      )}
      {dialog === "handoff" && (
        <PmModal title="Professional handoff request" onClose={() => setDialog(null)} footer={<button type="button" className="pd-btn" onClick={() => copy(`/jobs/${h.referral.id}`)}>Copy recipient link</button>}>
          <InfoNote>The addressed professional accepts or declines the referral handoff. No worker shift is assigned by this action.</InfoNote>
        </PmModal>
      )}
      {dialog === "reopen" && (
        <PmModal title="Reopen unresolved service gap" onClose={() => setDialog(null)}
          footer={<button type="button" className="pd-btn pd-btn-primary" disabled={busy || !reason.trim()} onClick={() => run(() => api.patch(`/pm/referrals/${h.referral.id}/responses/${h.id}/reopen`, { reason: reason.trim() }), "Unresolved gap recorded. The referral is open for new responses.")}>Record unresolved gap</button>}>
          <label className="pd-form-field">Private continuity / replacement reason *<textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        </PmModal>
      )}
    </>
  );
}
