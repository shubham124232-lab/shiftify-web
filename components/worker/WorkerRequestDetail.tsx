"use client";

// Support Worker demo request page, in three states:
// 1. Before connecting: stage line, Request details, Privacy & control, "Apply for this shift" (consent, optional note,
//    earliest arrival for Last Min and Urgent), Save, Report concern.
// 2. Connected: Connection status (Message, Full request, Withdraw interest) and Next steps (Meet-and-greet).
// 3. Offer or agreed support: Agreed arrangement, Essential instructions, Your next action by status, Stay connected.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { Portal } from "@/components/ui/portal";
import { TierBadge } from "@/components/provider/timing";
import { WorkerAccessStrip, useWorkerAccess } from "@/components/worker/WorkerAccess";
import { ShiftPassPrompt } from "@/components/jobs/post/shared";
import { JOB_CATEGORIES } from "@/lib/constants/categories";

interface App { id: string; applicantUserId: string; status: string }
interface Job {
  id: string; title: string; description: string | null; category: string; urgency: string; status: string; suburb: string; state: string;
  scheduledStartAt: string; scheduledEndAt: string | null; totalHours?: number | string | null; isRecurring?: boolean; budgetPerHour?: number | string | null;
  addressLine?: string | null; locationNotes?: string | null; riskSafetyNotes?: string | null; workerConfirmedAt?: string | null; startedAt?: string | null;
  selectedApplicant?: { id: string } | null; assignedWorker?: { id: string } | null; postedByRoleLabel?: string; respondBy?: string | null;
  workerPreferences?: { requirements?: string[] } | null; contactPreferences?: Record<string, unknown> | null; applications?: App[]; saved?: boolean;
}

const label = (c: string) => JOB_CATEGORIES.find((x) => x.value === c)?.label ?? c;
const when = (v?: string | null) => (v ? new Date(v).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—");
const CANCEL: [string, string][] = [["ILLNESS", "Illness"], ["EMERGENCY", "Emergency"], ["TRANSPORT", "Transport"], ["SCHEDULING_CONFLICT", "Scheduling conflict"], ["UNSAFE_OR_UNSUITABLE", "Unsafe or unsuitable"], ["OTHER", "Other"]];
const CHANGE: [string, string][] = [["TIME", "Time"], ["DURATION", "Duration"], ["DATE", "Date"], ["RECURRENCE", "Recurrence"], ["RATE", "Rate"], ["OTHER", "Other"]];

function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return <section className="pd-panel"><div className="pd-panel-head"><h2>{title}</h2>{action}</div><div className="p-5">{children}</div></section>;
}
function KV({ k, v }: { k: string; v: ReactNode }) {
  return <div className="flex gap-6 border-b border-[#eef0f4] py-2.5 text-sm last:border-0"><span className="w-36 shrink-0 text-[#69707e]">{k}</span><strong className="whitespace-pre-wrap font-semibold text-[#17181d]">{v}</strong></div>;
}
function Dialog({ title, sub, onClose, children }: { title: string; sub?: string; onClose: () => void; children: ReactNode }) {
  return (
    <Portal><div className="pd-modal-backdrop" onClick={onClose}><div role="dialog" aria-modal="true" aria-label={title} className="pd-modal" onClick={(e) => e.stopPropagation()}>
      <div className="pd-modal-head"><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div><button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button></div>
      <div className="pd-modal-body">{children}</div>
    </div></div></Portal>
  );
}

export function WorkerRequestDetail({ id }: { id: string }) {
  const { user } = useAuth();
  const { basic, allowance } = useWorkerAccess();
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<null | "withdraw" | "late" | "change" | "cancel" | "complete" | "meet">(null);
  const [consent, setConsent] = useState(false);
  const [note, setNote] = useState("");
  const [arrival, setArrival] = useState("");
  const [limitBlocked, setLimitBlocked] = useState(false);
  const [f, setF] = useState<Record<string, string>>({});
  const [ack, setAck] = useState(false);
  // Opened from Invitations (?invite=<id>): the panel offers "Accept invitation" behind the access disclosure.
  const [inviteId, setInviteId] = useState<string | null>(null);
  const [disclosure, setDisclosure] = useState(false);
  useEffect(() => { setInviteId(new URLSearchParams(window.location.search).get("invite")); }, []);

  const load = useCallback(() => api.get<{ job: Job }>(`/jobs/${id}`).then((r) => setJob(r.job)).catch((e) => setError(e instanceof Error ? e.message : "Record unavailable")), [id]);
  useEffect(() => { void load(); }, [load]);

  async function run(fn: () => Promise<unknown>, done: string) {
    setBusy(true); setError(null);
    try { await fn(); setDialog(null); setF({}); setAck(false); setToast(done); await load(); }
    catch (e) { if (e instanceof ApiError && e.code === "SUBSCRIPTION_LIMIT") setLimitBlocked(true); else setError(e instanceof Error ? e.message : "That didn't work"); }
    finally { setBusy(false); }
  }

  if (!job) return <div className="ws-page pt-6">{error ? <><div className="pd-page-head"><div><h1>Record unavailable</h1></div></div><Link href="/dashboard/worker" className="pd-btn pd-btn-primary">Dashboard</Link></> : <div className="pd-quiet-empty">Loading…</div>}</div>;

  const me = user?.id;
  const app = (job.applications ?? []).find((a) => a.applicantUserId === me);
  const selected = job.selectedApplicant?.id === me || job.assignedWorker?.id === me;
  const asksArrival = job.urgency === "RAPID" || job.urgency === "URGENT";
  const reqs = job.workerPreferences?.requirements ?? [];
  const phone = !!job.contactPreferences?.sharePhone;
  const rate = job.budgetPerHour ? `$${Number(job.budgetPerHour)}/hour` : "To be agreed";
  const hours = job.totalHours ? `${Number(job.totalHours)} hours` : "—";
  const stageIdx = selected ? (job.workerConfirmedAt ? 4 : 3) : app ? 2 : 0;
  const offerLive = !job.respondBy || new Date(job.respondBy) > new Date();
  const supportStatus = !selected ? null : job.status === "IN_PROGRESS" ? "In progress" : ["COMPLETED", "CONFIRMED"].includes(job.status) ? "Completed" : job.status === "CANCELLED" ? "Cancelled" : job.workerConfirmedAt ? "Upcoming" : "Awaiting acceptance";
  const back = selected ? <Link href="/my-support" className="pd-btn">All support</Link> : app ? <Link href="/connections/my" className="pd-btn">All connections</Link> : <Link href="/jobs" className="pd-btn">← Back</Link>;

  return (
    <div className="ws-page pt-6">
      <WorkerAccessStrip />
      <div className="pd-page-head"><div><h1>{label(job.category)}</h1><p className="m-0 mt-2 text-sm text-[#69707e]">{selected ? when(job.scheduledStartAt) : `${job.suburb} · Posted by ${job.postedByRoleLabel ?? "a poster"}`}</p></div>{back}</div>
      {toast && <p className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{toast}</p>}
      {error && <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {!selected && (
        <div className="mb-5 flex flex-wrap gap-1.5">{["Review", "Connect", "Discuss", "Offer", "Accept"].map((s, i) => (
          <span key={s} className={`rounded-full border px-3 py-1 text-xs ${i === stageIdx ? "border-[#c91355] bg-[#fff0f5] font-semibold text-[#c91355]" : i < stageIdx ? "border-[#cfe9dc] bg-[#effaf4] text-[#1e7a4c]" : "border-[#e4e6ed] text-[#9095a0]"}`}>{s}</span>
        ))}</div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div>
          {selected ? (
            <>
              <Panel title="Agreed arrangement">
                <span className="pd-badge pd-badge-green">{supportStatus}</span>
                <div className="mt-2">
                  <KV k="Initiator" v={job.postedByRoleLabel ?? "Poster"} />
                  <KV k="Location" v={job.workerConfirmedAt ? `${job.addressLine ?? job.suburb}` : `${job.suburb} · Address withheld pending authorised sharing`} />
                  <KV k="Hours" v={hours} />
                  <KV k="Agreed rate" v={rate} />
                  <KV k="Travel" v="To be agreed; no unapproved extras" />
                  <KV k="Recurrence" v={job.isRecurring ? "Weekly recurring" : "One-time"} />
                  <KV k="Cancellation" v="As agreed between parties; no automatic fee assumed" />
                </div>
              </Panel>
              <Panel title="Essential instructions"><p className="pd-info-banner m-0">{job.description || "Instructions are shared for confirmed support."} Only necessary support information is shared.</p></Panel>
            </>
          ) : (
            <>
              <Panel title="Request details">
                <TierBadge urgency={job.urgency} />
                <div className="mt-2">
                  <KV k="Timing" v={`${when(job.scheduledStartAt)}${job.scheduledEndAt ? ` – ${new Date(job.scheduledEndAt).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" })}` : ""}`} />
                  <KV k="Duration" v={hours} />
                  <KV k="Arrangement" v={job.isRecurring ? "Recurring" : "One-time"} />
                  <KV k="Tasks" v={job.description || "—"} />
                  <KV k="Requirements" v={reqs.join("; ") || "—"} />
                  <KV k="Environment" v={job.locationNotes || job.riskSafetyNotes || "—"} />
                  <KV k="Location" v={`${job.suburb} · Exact address protected`} />
                  <KV k="Rate" v={`${rate} · Travel to be agreed`} />
                  <KV k="Contact" v={phone ? "Phone shared after consent and connection" : "In-app messages only"} />
                </div>
              </Panel>
              <Panel title="Privacy & control"><p className="pd-info-banner m-0">Participant identity, exact address and sensitive support information remain protected until appropriately authorised and needed. Only permitted profile and contact details are shared.</p></Panel>
            </>
          )}
        </div>

        <div>
          {selected ? (
            <>
              <Panel title="Your next action">
                {supportStatus === "Awaiting acceptance" ? (
                  <>
                    <p className="m-0 text-sm text-[#555a68]">Review the final terms before accepting. No action or payment is used.</p>
                    {job.respondBy && <p className="m-0 mt-1 text-sm text-[#555a68]">Respond by {when(job.respondBy)}</p>}
                    <div className="pd-buttons mt-3">
                      {offerLive ? <button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={() => run(() => api.patch(`/jobs/${id}/confirm-assignment`, {}), "Booking confirmed. Added to upcoming support.")}>Accept offer</button> : <span className="pd-badge pd-badge-urgent">Offer expired</span>}
                      <button type="button" className="pd-btn" onClick={() => { setF({ type: "TIME" }); setDialog("change"); }}>Request change</button>
                      <button type="button" className="pd-btn" style={{ color: "#da2950", borderColor: "#da2950" }} disabled={busy} onClick={() => run(() => api.patch(`/jobs/${id}/decline-assignment`, {}), "Offer declined.")}>Decline</button>
                    </div>
                  </>
                ) : supportStatus === "Upcoming" ? (
                  <div className="pd-buttons">
                    <button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={() => run(() => api.patch(`/jobs/${id}/start`, {}), "Checked in.")}>Check in</button>
                    <button type="button" className="pd-btn" onClick={() => { setF({ type: "TIME" }); setDialog("change"); }}>Request change</button>
                    <button type="button" className="pd-btn" style={{ color: "#da2950", borderColor: "#da2950" }} onClick={() => { setF({ type: "ILLNESS", replacement: "Yes" }); setDialog("cancel"); }}>Cancel support</button>
                  </div>
                ) : supportStatus === "In progress" ? (
                  <><p className="m-0 mb-3 text-sm text-[#555a68]">Checked in. Record completion when support finishes.</p><button type="button" className="pd-btn pd-btn-primary" onClick={() => { setF({ incident: "No" }); setDialog("complete"); }}>Check out / complete</button></>
                ) : supportStatus === "Completed" ? (
                  <><span className="pd-badge">Completed</span><p className="m-0 mt-2 text-sm">Completion recorded.</p><div className="pd-buttons mt-3"><Link href="/worker/support-history" className="pd-btn">Support record</Link><Link href="/worker/reviews" className="pd-btn">Leave feedback</Link></div></>
                ) : <p className="pd-info-banner m-0">This arrangement is cancelled or declined. Review messages for any agreed follow-up.</p>}
              </Panel>
              <Panel title="Stay connected">
                <div className="pd-buttons"><Link href={`/messages?job=${id}`} className="pd-btn pd-btn-primary">Message</Link><button type="button" className="pd-btn" onClick={() => setDialog("late")}>Running late / issue</button><Link href="/help-safety" className="pd-btn">Report concern</Link></div>
              </Panel>
            </>
          ) : app && !["WITHDRAWN"].includes(app.status) ? (
            <>
              <Panel title="Connection status">
                <span className="pd-badge pd-badge-green">{app.status === "DECLINED" || app.status === "REQUEST_FILLED" ? "Not proceeding" : "Connected"}</span>
                <p className="pd-info-banner mt-3">The initiator selects their preferred worker. You then review and accept the final arrangement. A connection is not a confirmed booking.</p>
                <div className="pd-buttons mt-3">
                  <Link href={`/messages?job=${id}`} className="pd-btn pd-btn-primary">Message</Link>
                  <button type="button" className="pd-btn" style={{ color: "#da2950", borderColor: "#da2950" }} onClick={() => setDialog("withdraw")}>Withdraw interest</button>
                </div>
              </Panel>
              <Panel title="Next steps">
                <div className="flex items-center justify-between gap-3"><div><strong className="text-sm">Waiting for the initiator</strong><p className="m-0 text-sm text-[#555a68]">Keep your availability current while the arrangement is discussed.</p></div>
                  <button type="button" className="pd-btn pd-btn-sm" onClick={() => { setF({ format: "PHONE", cost: "FREE", location: "To be agreed" }); setDialog("meet"); }}>Meet-and-greet</button></div>
              </Panel>
            </>
          ) : (
            <Panel title="Apply for this shift">
              {limitBlocked && <ShiftPassPrompt onPurchased={() => setLimitBlocked(false)} onDismiss={() => setLimitBlocked(false)} />}
              <label className="pd-checkline"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />I can meet the requirements and agree to share my permitted profile and contact details.</label>
              <details className="my-2 rounded-lg border border-[#e4e6ed] px-3 py-2"><summary className="cursor-pointer text-sm font-semibold">Add an optional note</summary>
                <label className="pd-form-field mt-2">Short message or question (optional)<textarea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></label></details>
              {asksArrival && <label className="pd-form-field">Earliest feasible arrival *<input type="datetime-local" value={arrival} onChange={(e) => setArrival(e.target.value)} /><small className="font-normal text-[#69707e]">Include preparation and travel time. The poster must agree to any later start.</small></label>}
              <p className="pd-info-banner">Your saved services, experience, document status, availability and rate are shared. No repeated application questionnaire.</p>
              <button type="button" className="pd-btn pd-btn-primary" disabled={busy || !consent || (asksArrival && !(arrival && new Date(arrival) > new Date()))}
                onClick={() => inviteId ? setDisclosure(true) : run(() => api.post(`/jobs/${id}/apply`, { availabilityType: "YES_EXACT", rateResponse: "ACCEPT", introduction: note.trim() || undefined,
                  applicationData: { connectAcknowledgement: true, ...(asksArrival ? { earliestArrivalAt: new Date(arrival).toISOString() } : {}) } }), "Connected. Awaiting initiator decision; support is not yet confirmed.")}>{inviteId ? "Accept invitation" : "Submit application"}</button>
              <p className="m-0 mt-2 text-xs text-[#69707e]">{inviteId ? "Invitation action rules are shown before confirmation." : basic ? "Included in Basic membership." : `Uses 1 introductory action on successful submission. ${allowance?.remaining ?? 0} remaining.`}</p>
            </Panel>
          )}
          {!selected && (
            <div className="pd-buttons mt-2">
              <button type="button" className="pd-btn" onClick={() => run(() => (job.saved ? api.delete(`/jobs/${id}/save`) : api.patch(`/jobs/${id}/save`, { saved: true })), "Saved requests updated. No action used.")}>{job.saved ? "Saved ✓" : "Save"}</button>
              <Link href="/help-safety" className="pd-btn">Report concern</Link>
            </div>
          )}
        </div>
      </div>

      {disclosure && inviteId && (
        <Dialog title="Invitation access disclosure" onClose={() => setDisclosure(false)}>
          <p className="m-0 mb-3 text-sm">Review your profile-sharing consent before accepting this invitation. No public Connect action is deducted.</p>
          <p className="pd-info-banner">Direct Connect is included in paid Provider plans. This connection does not confirm support.</p>
          <button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={() => { setDisclosure(false); void run(() => api.patch(`/job-invites/${inviteId}/respond`, { action: "ACCEPT", acknowledged: true }), "Connected. Awaiting initiator decision; support is not yet confirmed."); }}>Continue connection</button>
        </Dialog>
      )}
      {dialog === "withdraw" && (
        <Dialog title="Withdraw interest?" onClose={() => setDialog(null)}>
          <button type="button" className="pd-btn" style={{ color: "#da2950", borderColor: "#da2950" }} disabled={busy || !app} onClick={() => run(() => api.patch(`/jobs/${id}/applications/${app!.id}/withdraw`, {}), "Interest withdrawn.")}>Confirm withdrawal</button>
        </Dialog>
      )}
      {dialog === "late" && (
        <Dialog title="Update the poster" onClose={() => setDialog(null)}>
          <div className="pd-buttons"><Link href={`/messages?job=${id}`} className="pd-btn pd-btn-primary">Message poster</Link><Link href="/help-safety" className="pd-btn">Report safety concern</Link></div>
        </Dialog>
      )}
      {(dialog === "change" || dialog === "cancel") && (
        <Dialog title={dialog === "cancel" ? "Cancel support" : "Request a change"} sub="The original arrangement remains until a change is agreed." onClose={() => setDialog(null)}>
          <label className="pd-form-field">{dialog === "cancel" ? "Reason" : "Change type"}
            <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{(dialog === "cancel" ? CANCEL : CHANGE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label className="pd-form-field">{dialog === "cancel" ? "Optional message" : "Proposed details / explanation *"}<textarea rows={3} value={f.details ?? ""} onChange={(e) => setF({ ...f, details: e.target.value })} /></label>
          {dialog === "cancel" && <label className="pd-form-field">Notify suitable replacement workers?<select value={f.replacement} onChange={(e) => setF({ ...f, replacement: e.target.value })}><option>Yes</option><option>No</option></select></label>}
          <p className="pd-info-banner">{dialog === "cancel" ? "Review the agreed cancellation arrangement. No fee or replacement guarantee is assumed." : "Your proposal does not overwrite the accepted arrangement."}</p>
          <label className="pd-checkline"><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />{dialog === "cancel" ? "I understand this will cancel the selected support." : "I confirm these are proposed changes."}</label>
          <button type="button" className="pd-btn pd-btn-primary mt-2" disabled={busy || !ack || (dialog === "change" && !f.details?.trim())}
            onClick={() => dialog === "cancel"
              ? run(() => api.patch(`/jobs/${id}/cancel`, { reasonCategory: f.type, reason: f.details?.trim() || undefined, notifyReplacements: f.replacement === "Yes" }), "Support cancelled.")
              : run(() => api.post(`/jobs/${id}/change-request`, { changeType: f.type, reason: f.details?.trim().slice(0, 500), alternative: { details: f.details?.trim() } }), "Change request sent. Original arrangement retained.")}>
            {dialog === "cancel" ? "Confirm cancellation" : "Send change request"}</button>
        </Dialog>
      )}
      {dialog === "complete" && (
        <Dialog title="Mark support complete" sub="Record completion and a short factual handover." onClose={() => setDialog(null)}>
          <label className="pd-form-field">Relevant outcome or handover *<textarea rows={4} maxLength={1000} value={f.note ?? ""} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
          <label className="pd-form-field">Incident or safety concern?<select value={f.incident} onChange={(e) => setF({ ...f, incident: e.target.value })}><option>No</option><option>Yes</option></select></label>
          <p className="m-0 mb-3 text-xs text-[#69707e]">Keep sensitive incident details in the separate reporting pathway. This does not create an invoice or process a support payment.</p>
          <button type="button" className="pd-btn pd-btn-primary" disabled={busy || !f.note?.trim()} onClick={() => run(() => api.patch(`/jobs/${id}/complete`, { handover: f.note.trim(), incident: f.incident === "Yes" }), f.incident === "Yes" ? "Completion record saved. Please also report the incident in Help & Safety." : "Completion record saved.")}>Save completion record</button>
        </Dialog>
      )}
      {dialog === "meet" && (
        <Dialog title="Meet-and-greet" sub="Optional introduction; it does not confirm a booking." onClose={() => setDialog(null)}>
          <div className="grid gap-x-4 sm:grid-cols-2">
            <label className="pd-form-field">Format<select value={f.format} onChange={(e) => setF({ ...f, format: e.target.value })}><option value="PHONE">Phone</option><option value="VIDEO">Video</option><option value="IN_PERSON">In person</option></select></label>
            <label className="pd-form-field">Preferred time *<input type="datetime-local" value={f.time ?? ""} onChange={(e) => setF({ ...f, time: e.target.value })} /></label>
            <label className="pd-form-field">Alternative time (optional)<input type="datetime-local" value={f.alt ?? ""} onChange={(e) => setF({ ...f, alt: e.target.value })} /></label>
            <label className="pd-form-field">Cost<select value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value })}><option value="FREE">Free</option><option value="AGREED_RATE">Agreed rate</option><option value="DISCUSS">Discuss</option></select></label>
          </div>
          <label className="pd-form-field">Safe location / meeting details<input value={f.location ?? ""} onChange={(e) => setF({ ...f, location: e.target.value })} /></label>
          <button type="button" className="pd-btn pd-btn-primary" disabled={busy || !f.time}
            onClick={() => run(() => api.post(`/jobs/${id}/meet-and-greet`, { type: f.format, cost: f.cost, location: f.location || undefined, topics: ["SCHEDULE", "SUPPORT_NEEDS", "RATE", "COMPATIBILITY"],
              proposedTimes: [f.time, f.alt].filter(Boolean).map((t) => new Date(t!).toISOString()) }), "Meet-and-greet proposed.")}>Send proposal</button>
        </Dialog>
      )}
    </div>
  );
}
