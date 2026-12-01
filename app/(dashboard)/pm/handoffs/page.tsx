"use client";

// Plan Manager "Connections" (client demos, 18 Nov 2026): Referral posted → Offer made (proposed to the participant,
// who approves) → Professional accepts = Connected immediately. Agreement, billing, documents and handover are a
// post-connection checklist that never blocks the connection. A connection creates no worker assignment, funding
// approval, invoice or payment and does not mean support is booked.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Link2 } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { Notice, PmModal, STAGE_LABEL, type PmResponse, type Readiness } from "@/components/pm/pm-shared";
import { RespondBy } from "@/components/booking/RespondBy";
import { HelpTip } from "@/components/a11y/HelpTip";

const FILTERS = ["All", "Proposed to participant", "Offer sent", "Connected", "Declined or reopened"];
const matchesFilter = (f: string, s: string) => f === "All" || STAGE_LABEL[s] === f || (f === "Declined or reopened" && ["PARTICIPANT_DECLINED", "PROFESSIONAL_DECLINED", "GAP_REOPENED"].includes(s));
const isExpired = (r: PmResponse) => r.handoff.stage === "PARTICIPANT_APPROVED" && !!r.respondBy && new Date(r.respondBy) <= new Date();

export default function PmHandoffsPage() {
  const [rows, setRows] = useState<PmResponse[] | null>(null);
  const [filter, setFilter] = useState("All");
  const [open, setOpen] = useState<PmResponse | null>(null);
  const [ready, setReady] = useState<Readiness>({});
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = async () => {
    try {
      const r = await api.get<{ handoffs: PmResponse[] }>("/pm/workspace/handoffs");
      setRows(r.handoffs ?? []);
      const want = new URLSearchParams(window.location.search).get("app");
      if (want && !open) { const h = (r.handoffs ?? []).find((x) => x.id === want); if (h) { setOpen(h); setReady(h.handoff.readiness ?? {}); } }
      return r.handoffs ?? [];
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load connections" }); setRows([]); return []; }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, []);

  async function run(fn: () => Promise<unknown>, ok: string, close = false) {
    if (!open) return;
    setBusy(true); setMsg(null);
    try {
      await fn();
      const list = await load();
      setMsg({ ok: true, text: ok });
      const fresh = list.find((x) => x.id === open.id);
      if (close || !fresh) setOpen(null); else { setOpen(fresh); setReady(fresh.handoff.readiness ?? {}); }
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "That didn't work" }); }
    finally { setBusy(false); }
  }

  const shown = (rows ?? []).filter((r) => matchesFilter(filter, r.handoff.stage));
  // The checklist can be filled in at any point before or after connection; it never blocks it.
  const canEditReadiness = open && !["PARTICIPANT_DECLINED", "PROFESSIONAL_DECLINED", "GAP_REOPENED"].includes(open.handoff.stage);
  return (
    <>
      <PageHeader title="Connections" description="The participant approves your proposal, then the professional's acceptance connects them immediately. Finish the post-connection checklist afterwards." />
      <div className="ws-page">
        <Notice msg={msg} />
        <div className="mb-4 flex flex-wrap gap-2">{FILTERS.map((f) => (
          <button key={f} type="button" onClick={() => setFilter(f)} className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold ${filter === f ? "border-[#c91355] bg-[#fff0f5] text-[#c91355]" : "border-[#e4e6ed] bg-white text-[#555a68]"}`}>{f}</button>
        ))}</div>
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Handoffs</h2></div>
          {rows === null ? <div className="pd-quiet-empty">Loading…</div> : shown.length === 0 ? (
            <div className="pd-empty"><Link2 /><h3>No handoffs in this view</h3><p>Propose a response to the participant from Provider Responses to start a handoff.</p><Link href="/pm/responses" className="pd-btn pd-btn-primary">Provider responses</Link></div>
          ) : (
            <div style={{ padding: "8px 0" }}>{shown.map((r) => (
              <article key={r.id} className="pd-request-row">
                <div>
                  <div className="pd-row-title"><strong>{r.professional.name}</strong><span className={`pd-badge${r.handoff.stage === "CONNECTED" ? " pd-badge-green" : ""}`}>{STAGE_LABEL[r.handoff.stage]}</span></div>
                  <div className="pd-row-meta"><span>{r.referral.title}</span>{r.handoff.stage === "PARTICIPANT_APPROVED" && <RespondBy deadline={r.respondBy} />}{r.handoff.stage === "CONNECTED" && r.missing.length > 0 && <span>{r.missing.length} checklist item{r.missing.length === 1 ? "" : "s"} to complete</span>}</div>
                </div>
                <div className="pd-row-end"><button type="button" className="pd-btn pd-btn-md" onClick={() => { setOpen(r); setReady(r.handoff.readiness ?? {}); setReason(""); }}>Open record</button></div>
              </article>
            ))}</div>
          )}
        </section>
      </div>

      {open && (
        <PmModal title={open.professional.name} subtitle={`${open.referral.title} · ${STAGE_LABEL[open.handoff.stage]}`} wide onClose={() => setOpen(null)}
          footer={<>
            <button type="button" className="pd-btn" onClick={() => setOpen(null)}>Close</button>
            <div className="pd-buttons">
              {isExpired(open) && <button type="button" className="pd-btn pd-btn-primary" disabled={busy}
                onClick={() => run(() => api.patch(`/pm/referrals/${open.referral.id}/responses/${open.id}/reissue`, {}), "Handoff offer reissued to the professional.")}>Reissue handoff offer</button>}
              {canEditReadiness && <button type="button" className="pd-btn" disabled={busy} onClick={() => run(() => api.patch(`/pm/referrals/${open.referral.id}/responses/${open.id}/readiness`, ready), "Checklist saved.")}>Update checklist</button>}
            </div>
          </>}>
          <ol className="m-0 mb-5 grid list-none gap-2 p-0 sm:grid-cols-3">
            {[["Participant decision", ["PARTICIPANT_APPROVED", "PROFESSIONAL_ACCEPTED", "CONNECTED"].includes(open.handoff.stage), open.handoff.stage === "PARTICIPANT_DECLINED"],
              ["Professional accepts → Connected", ["PROFESSIONAL_ACCEPTED", "CONNECTED"].includes(open.handoff.stage), open.handoff.stage === "PROFESSIONAL_DECLINED"],
              ["Post-connection checklist", open.missing.length === 0, false]].map(([label, done, failed]) => (
              <li key={label as string} className={`rounded-lg border p-3 text-sm ${done ? "border-emerald-200 bg-emerald-50 text-emerald-800" : failed ? "border-red-200 bg-red-50 text-red-700" : "border-[#e4e6ed] text-[#17181d]"}`}>
                <strong className="block">{label as string}</strong>{done ? "Done" : failed ? "Declined" : "Waiting"}
              </li>
            ))}
          </ol>
          {open.handoff.stage === "PARTICIPANT_APPROVED" && <div className="mb-4"><RespondBy deadline={open.respondBy} /></div>}
          {open.handoff.reason && <p className="m-0 mb-4 rounded-md bg-[#f5f6f9] p-3 text-sm text-[#17181d]">Reason recorded: {open.handoff.reason}</p>}
          {canEditReadiness && (
            <>
              <h3 className="m-0 mb-1 text-[15px] font-bold text-[#17181d]">Post-connection checklist <HelpTip term="connection" /></h3>
              <p className="m-0 mb-3 text-sm text-[#69707e]">These administrative follow-ups don&apos;t block the connection. Service delivery still needs the parties&apos; own agreement and readiness.</p>
              <label className="pd-checkline"><input type="checkbox" checked={!!ready.documentsReviewed} onChange={(e) => setReady({ ...ready, documentsReviewed: e.target.checked })} />Administration documents reviewed</label>
              <label className="pd-form-field">External agreement
                <select value={ready.agreement ?? ""} onChange={(e) => setReady({ ...ready, agreement: e.target.value || null })}>
                  <option value="">Not requested</option>
                  {[["REQUESTED", "Requested"], ["SENT_TO_PARTICIPANT", "Sent to participant"], ["AWAITING_SIGNATURE", "Awaiting signature"], ["ARRANGED", "External agreement arranged"], ["DISCOVERY_EXCEPTION", "Valid discovery exception"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select></label>
              <label className="pd-form-field">Billing readiness
                <select value={ready.billingStatus ?? ""} onChange={(e) => setReady({ ...ready, billingStatus: e.target.value || null })}>
                  <option value="">Not confirmed</option><option value="CONTACT_REQUESTED">Contact requested</option><option value="CONFIRMED">Confirmed directly</option>
                </select></label>
              <div className="grid gap-x-4 sm:grid-cols-2">
                <label className="pd-form-field">Billing route<input value={ready.billingRoute ?? ""} onChange={(e) => setReady({ ...ready, billingRoute: e.target.value })} placeholder="e.g. Plan-managed invoices to us" /></label>
                <label className="pd-form-field">Authorised billing contact<input value={ready.billingContact ?? ""} onChange={(e) => setReady({ ...ready, billingContact: e.target.value })} /></label>
              </div>
              <label className="pd-form-field">Authorised support handover contact<input value={ready.handoverContact ?? ""} onChange={(e) => setReady({ ...ready, handoverContact: e.target.value })} /></label>
              {open.missing.length > 0 && <p className="m-0 text-sm text-[#b96608]">To complete: {open.missing.join("; ")}.</p>}
            </>
          )}
          {["PARTICIPANT_DECLINED", "PROFESSIONAL_DECLINED", "CONNECTED"].includes(open.handoff.stage) && (
            <div className="mt-4 rounded-lg border border-[#e4e6ed] p-4">
              <p className="m-0 mb-2 text-sm text-[#17181d]">{open.handoff.stage === "CONNECTED" ? "If the connection didn't proceed, reopen the gap. The earlier record is kept." : "The service gap stays unresolved. Reopen it with a private reason to look for another option."}</p>
              <label className="pd-form-field">Private reason<input value={reason} onChange={(e) => setReason(e.target.value)} /></label>
              <button type="button" className="pd-btn" disabled={busy || !reason.trim()} onClick={() => run(() => api.patch(`/pm/referrals/${open.referral.id}/responses/${open.id}/reopen`, { reason }), "Gap reopened. The referral is open for new responses.", true)}>Reopen gap</button>
            </div>
          )}
          <p className="m-0 mt-4 text-xs text-[#69707e]">Providers confirm their own staffing suitability and worker consent outside this record. Agreements, invoicing, claims and payments stay with the parties.</p>
        </PmModal>
      )}
    </>
  );
}
