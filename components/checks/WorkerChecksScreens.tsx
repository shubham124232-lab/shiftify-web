"use client";

// Worker Checks screens shared by the client demos.
// - WorkerDocumentsChecks: the Support Worker's "Documents & Checks" (progress, one card per required check with
//   submit and consent, Work and service requirements, Need a correction or review).
// - EngagerWorkerChecks: "Worker Checks" for people engaging a worker (worker select, summary, check details,
//   Record engagement review popup, Engagement review history). Read-only when canReview is false.
// - WorkerChecksBanner: the worker dashboard line "Complete your worker checks" / "Required checks complete".
import { PmModal } from "@/components/pm/pm-shared";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { Portal } from "@/components/ui/portal";

interface Check {
  key: string; label: string; explanation: string; status: string; statusLabel: string; checkedAt: string | null; expiresAt: string | null;
  reviewer: string | null; reason?: string | null; submittedAt: string | null; documentId?: string | null; needsNewEvidence: boolean;
}
interface Requirements { independent: boolean; children: boolean; transport: boolean; professional: boolean; specialist: boolean; qualification: boolean }
interface WorkerChecks { worker: { id: string; name: string }; requirements?: Requirements; checks: Check[]; missing: string[]; ready: boolean; completed: number; total: number; summary: string }
interface Doc { id: string; docType: string; fileName: string }
interface Review { id: string; engagingParty: string; createdAt: string; stale: boolean }

const date = (v: string | null) => (v ? new Date(v).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }) : "");
const tone = (s: string) => (s === "CHECKED" ? "pd-badge pd-badge-green" : ["SUBMITTED", "UNDER_REVIEW"].includes(s) ? "pd-badge pd-badge-routine" : "pd-badge pd-badge-urgent");
const FLAGS: [keyof Requirements, string][] = [["children", "Work with children"], ["transport", "Drive participants"], ["professional", "Offer regulated professional services"], ["specialist", "Offer high intensity or specialist support"], ["qualification", "Display a qualification on my profile"]];

function CheckLine({ c }: { c: Check }) {
  const parts = [c.checkedAt && `Checked ${date(c.checkedAt)}`, c.reviewer, c.expiresAt && `${c.key === "banning" ? "Review due" : "Valid until"} ${date(c.expiresAt)}`].filter(Boolean);
  return <>{parts.length > 0 && <p className="m-0 mt-1 text-xs text-[#69707e]">{parts.join(" · ")}</p>}</>;
}

export function WorkerChecksBanner() {
  const [d, setD] = useState<WorkerChecks | null>(null);
  useEffect(() => { api.get<WorkerChecks>("/worker-checks/me").then(setD).catch(() => {}); }, []);
  if (!d) return null;
  return (
    <div className={`mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${d.ready ? "border-[#cfe9dc] bg-[#effaf4]" : "border-[#f3c1d3] bg-[#fff8fb]"}`}>
      <span><strong className="block">{d.ready ? "Required checks complete" : "Complete your worker checks"}</strong>
        <span className="text-[#555a68]">{d.ready ? "Check scope and dates before offering new services." : "New work actions and profile publication are restricted until required checks are complete."}</span></span>
      <Link href="/documents" className="pd-btn pd-btn-sm">Documents &amp; Checks</Link>
    </div>
  );
}

export function WorkerDocumentsChecks() {
  const [d, setD] = useState<WorkerChecks | null>(null);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [open, setOpen] = useState<Check | null>(null);
  const [doc, setDoc] = useState("");
  const [consent, setConsent] = useState(false);
  const [req, setReq] = useState<Requirements | null>(null);
  const [review, setReview] = useState({ checkId: "", reason: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.get<WorkerChecks>("/worker-checks/me").then((r) => { setD(r); setReq(r.requirements ?? null); setReview((x) => ({ ...x, checkId: x.checkId || r.checks[0]?.key || "" })); }).catch(() => {}), []);
  useEffect(() => {
    void load();
    api.get<{ documents: Doc[] }>("/users/me/documents").then((r) => setDocs(r.documents ?? [])).catch(() => {});
  }, [load]);

  async function run(fn: () => Promise<unknown>, text: string) {
    setBusy(true); setMsg(null);
    try { await fn(); setMsg({ ok: true, text }); setOpen(null); setConsent(false); setDoc(""); await load(); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "That didn't work" }); }
    finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="Documents & Checks" description="Complete the checks required for your services before offering work through Shiftify."
        actions={<Link href="/documents?upload=1" className="pd-btn pd-btn-primary">Add document</Link>} />
      <div className="ws-page">
        {msg && <p className={`mb-4 rounded-md border px-4 py-3 text-sm ${msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}>{msg.text}</p>}
        {!d ? <div className="pd-quiet-empty">Loading…</div> : (
          <>
            <section className="pd-panel pd-panel-pad">
              <strong className="text-[15px]">{d.completed} of {d.total} requirements complete</strong>
              <div className="mt-2 h-1.5 max-w-md rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-[#c91355]" style={{ width: `${d.total ? (d.completed / d.total) * 100 : 0}%` }} /></div>
              <p className="m-0 mt-2 text-sm text-[#555a68]">{d.summary}. Submission does not establish verification.</p>
            </section>
            <div className="grid gap-4 md:grid-cols-2">
              {d.checks.map((c) => (
                <article key={c.key} className="rounded-xl border border-[#e4e6ed] bg-white p-4">
                  <div className="flex items-start justify-between gap-2"><strong className="text-[15px] text-[#17181d]">{c.label}</strong><span className={tone(c.status)}>{c.statusLabel}</span></div>
                  <p className="m-0 mt-1 text-sm text-[#555a68]">{c.explanation}</p>
                  <CheckLine c={c} />
                  {c.reason && <p className="m-0 mt-1 text-xs text-[#b96608]">{c.reason}</p>}
                  <div className="mt-3">
                    {c.status === "CHECKED" && !c.needsNewEvidence ? null : ["SUBMITTED", "UNDER_REVIEW"].includes(c.status)
                      ? <button type="button" className="pd-btn pd-btn-sm" onClick={() => setOpen(c)}>View submission</button>
                      : <button type="button" className="pd-btn pd-btn-sm pd-btn-primary" onClick={() => { setOpen(c); setConsent(false); setDoc(""); }}>{c.status === "NOT_SUBMITTED" ? "Submit" : "Submit new evidence"}</button>}
                  </div>
                </article>
              ))}
            </div>
            {req && (
              <section className="pd-panel"><div className="pd-panel-head"><h2>Work and service requirements</h2></div>
                <div className="p-6">
                  <label className="pd-form-field">Work arrangement<select value={req.independent ? "1" : "0"} onChange={(e) => setReq({ ...req, independent: e.target.value === "1" })}><option value="1">Independent worker</option><option value="0">Organisation employed worker</option></select></label>
                  {FLAGS.map(([k, l]) => <label key={k} className="pd-checkline"><input type="checkbox" checked={req[k]} onChange={(e) => setReq({ ...req, [k]: e.target.checked })} />{l}</label>)}
                  <button type="button" className="pd-btn pd-btn-primary mt-3" disabled={busy} onClick={() => run(() => api.put("/worker-checks/me/requirements", req), "Service requirements saved.")}>Save service requirements</button>
                </div>
              </section>
            )}
            <section className="pd-panel"><div className="pd-panel-head"><h2>Need a correction or review</h2></div>
              <div className="p-6">
                <label className="pd-form-field">Check<select value={review.checkId} onChange={(e) => setReview({ ...review, checkId: e.target.value })}>{d.checks.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></label>
                <label className="pd-form-field">Reason<textarea rows={3} maxLength={300} value={review.reason} onChange={(e) => setReview({ ...review, reason: e.target.value })} /></label>
                <button type="button" className="pd-btn" disabled={busy || !review.reason.trim()} onClick={() => run(() => api.post("/worker-checks/me/review-request", review), "Review requested. The check status does not change until it is reviewed.")}>Request review</button>
              </div>
            </section>
          </>
        )}
      </div>
      {open && (
        <Portal><div className="pd-modal-backdrop" onClick={() => setOpen(null)}><div role="dialog" aria-modal="true" aria-label={open.label} className="pd-modal" onClick={(e) => e.stopPropagation()}>
          <div className="pd-modal-head"><div><h2>{open.label}</h2><p>{open.explanation}</p></div><button type="button" onClick={() => setOpen(null)} aria-label="Close" className="rounded-md p-1 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button></div>
          <div className="pd-modal-body">
            {["SUBMITTED", "UNDER_REVIEW"].includes(open.status) ? (
              <p className="m-0 text-sm">{open.statusLabel}{open.submittedAt ? ` · submitted ${date(open.submittedAt)}` : ""}. Submission does not establish verification.</p>
            ) : (
              <>
                <label className="pd-form-field">Evidence document<select value={doc} onChange={(e) => setDoc(e.target.value)}><option value="">Choose an uploaded document</option>{docs.map((x) => <option key={x.id} value={x.id}>{x.fileName} · {x.docType.replace(/_/g, " ").toLowerCase()}</option>)}</select>
                  <small className="font-normal text-[#69707e]">Upload new evidence with Add document first if it isn&apos;t listed.</small></label>
                <label className="pd-checkline"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />I authorise the described check and understand the purpose and access information.</label>
                <button type="button" className="pd-btn pd-btn-primary mt-2" disabled={busy || !consent} onClick={() => run(() => api.post(`/worker-checks/me/checks/${open.key}/submit`, { consent: true, documentId: doc || null }), "Submitted for review. Submission does not establish verification.")}>Submit for review</button>
              </>
            )}
          </div>
        </div></div></Portal>
      )}
    </>
  );
}

export function EngagerWorkerChecks({ canReview = true }: { canReview?: boolean }) {
  const [list, setList] = useState<{ worker: { id: string; name: string }; ready: boolean; summary: string }[] | null>(null);
  const [wid, setWid] = useState("");
  const [d, setD] = useState<(WorkerChecks & { reviews: Review[] }) | null>(null);
  const [popup, setPopup] = useState(false);
  const [viewing, setViewing] = useState(false);
  const [party, setParty] = useState("");
  const [ack, setAck] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get<{ workers: { worker: { id: string; name: string }; ready: boolean; summary: string }[] }>("/worker-checks").then((r) => { setList(r.workers ?? []); setWid(r.workers?.[0]?.worker.id ?? ""); }).catch(() => setList([]));
  }, []);
  const load = useCallback(() => { if (wid) api.get<WorkerChecks & { reviews: Review[] }>(`/worker-checks/${wid}`).then(setD).catch(() => setD(null)); }, [wid]);
  useEffect(() => { setD(null); load(); }, [load]);

  async function record() {
    setBusy(true); setMsg(null);
    try { await api.post(`/worker-checks/${wid}/reviews`, { engagingParty: party.trim(), acknowledged: true }); setPopup(false); setParty(""); setAck(false); setMsg({ ok: true, text: "Engagement review recorded." }); load(); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not record the review" }); }
    finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="Worker Checks" description="Review a worker's required checks before engaging them." />
      <div className="ws-page">
        {msg && <p className={`mb-4 rounded-md border px-4 py-3 text-sm ${msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}>{msg.text}</p>}
        {list === null ? <div className="pd-quiet-empty">Loading…</div> : list.length === 0 ? (
          <section className="pd-panel pd-panel-pad"><p className="m-0 text-sm text-[#555a68]">Workers who respond to your requests, or who you connect with, appear here.</p></section>
        ) : (
          <>
            <section className="pd-panel pd-panel-pad">
              <label className="pd-form-field" style={{ maxWidth: 420 }}>Worker<select value={wid} onChange={(e) => setWid(e.target.value)}>{list.map((w) => <option key={w.worker.id} value={w.worker.id}>{w.worker.name}</option>)}</select></label>
              {d && (
                <>
                  <span className={d.ready ? "pd-badge pd-badge-green" : "pd-badge pd-badge-urgent"}>{d.ready ? "Required checks complete" : "Checks need attention"}</span>
                  {!d.ready && d.missing.length > 0 && <p className="m-0 mt-2 text-sm text-[#555a68]">Missing: {d.missing.join(", ")}</p>}
                  <button type="button" className="pd-btn pd-btn-sm ml-2" onClick={() => setViewing(true)}>View worker checks</button>
                  {canReview ? <button type="button" className="pd-btn pd-btn-primary mt-3 block" disabled={!d.ready} onClick={() => setPopup(true)}>Record engagement review</button>
                    : <p className="m-0 mt-3 text-xs text-[#69707e]">For referral information only.</p>}
                </>
              )}
            </section>
            {d && (
              <>
                <section className="pd-panel"><div className="pd-panel-head"><h2>Check details</h2></div>
                  <div style={{ padding: "8px 0" }}>{d.checks.map((c) => (
                    <article key={c.key} className="pd-request-row"><div><strong className="text-[15px]">{c.label}</strong><CheckLine c={c} /></div><div className="pd-row-end"><span className={tone(c.status)}>{c.statusLabel}</span></div></article>
                  ))}</div>
                </section>
                {canReview && (
                  <section className="pd-panel"><div className="pd-panel-head"><h2>Engagement review history</h2></div>
                    {d.reviews.length === 0 ? <div className="pd-quiet-empty">No engagement reviews recorded yet.</div> : (
                      <div style={{ padding: "8px 0" }}>{d.reviews.map((r) => (
                        <article key={r.id} className="pd-request-row"><div><strong className="text-[15px]">{r.engagingParty}</strong><p className="m-0 text-sm text-[#555a68]">{date(r.createdAt)}</p></div>
                          <div className="pd-row-end"><span className={r.stale ? "pd-badge pd-badge-urgent" : "pd-badge pd-badge-green"}>{r.stale ? "Checks changed — review again before proceeding" : "Check snapshot current"}</span></div></article>
                      ))}</div>
                    )}
                  </section>
                )}
              </>
            )}
          </>
        )}
      </div>
      {viewing && d && (
        <PmModal title={`Worker checks — ${d.worker.name}`} onClose={() => setViewing(false)}
          footer={<>
            {canReview && <button type="button" className="pd-btn pd-btn-primary" disabled={!d.ready} onClick={() => { setViewing(false); setPopup(true); }}>Record engagement review</button>}
            <button type="button" className="pd-btn" onClick={() => setViewing(false)}>Close</button>
          </>}>
          {d.checks.map((c) => (
            <div key={c.key} className="flex items-start justify-between gap-3 border-b border-[#eef0f4] py-2.5"><div><strong className="text-sm">{c.label}</strong><CheckLine c={c} /></div><span className={tone(c.status)}>{c.statusLabel}</span></div>
          ))}
          <p className="m-0 mt-3 text-sm text-[#555a68]">Current checks do not establish suitability for every engagement.</p>
        </PmModal>
      )}
      {popup && (
        <Portal><div className="pd-modal-backdrop" onClick={() => setPopup(false)}><div role="dialog" aria-modal="true" aria-label="Record engagement review" className="pd-modal" onClick={(e) => e.stopPropagation()}>
          <div className="pd-modal-head"><div><h2>Record engagement review</h2></div><button type="button" onClick={() => setPopup(false)} aria-label="Close" className="rounded-md p-1 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button></div>
          <div className="pd-modal-body">
            <label className="pd-form-field">Engaging person or organisation *<input maxLength={100} value={party} onChange={(e) => setParty(e.target.value)} /></label>
            <label className="pd-checkline"><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />I am authorised to act for the engaging party. I have reviewed the required checks, task competence, participant needs, safety instructions and terms for this engagement.</label>
            <button type="button" className="pd-btn pd-btn-primary mt-2" disabled={busy || !party.trim() || !ack} onClick={record}>Record review</button>
          </div>
        </div></div></Portal>
      )}
    </>
  );
}
