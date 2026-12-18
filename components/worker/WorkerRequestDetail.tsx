"use client";

// Support Worker demo request page, in three states:
// 1. Before connecting: stage line, Request details, Privacy & control, "Apply for this shift" (consent, optional note,
//    earliest arrival for Last Minute and Urgent), Save, Report concern.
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
import { JOB_CATEGORIES } from "@/lib/constants/categories";
import { shiftText } from "@/lib/schedule";
import { CallPermissionDialog } from "@/components/shared/CallPermissionDialog";
import { undoable } from "@/lib/undoable";
import { timeLeftLabel } from "@/components/booking/offer-window";
import { HandoffActions } from "@/components/pm/HandoffActions";
import { CounterDeclinedChoice } from "@/components/jobs/CounterOffer";
import { OAHeader, OAChip, OAStatusChip, OAWhenWhere, OAInfo, optionAStage, placeLine, TIME_TO_ACCEPT } from "@/components/jobs/OptionAFrame";

interface App { id: string; applicantUserId: string; status: string; applicationData?: unknown; proposedRate?: number | string | null }
interface Job {
  id: string; title: string; description: string | null; category: string; urgency: string; status: string; suburb: string; state: string; postcode?: string | null;
  scheduledStartAt: string; scheduledEndAt: string | null; totalHours?: number | string | null; isRecurring?: boolean; budgetPerHour?: number | string | null;
  addressLine?: string | null; locationNotes?: string | null; riskSafetyNotes?: string | null; workerConfirmedAt?: string | null; startedAt?: string | null;
  selectedApplicant?: { id: string } | null; assignedWorker?: { id: string } | null; postedByRoleLabel?: string; respondBy?: string | null;
  postedBy?: { name: string } | null; fundingType?: string | null;
  workerPreferences?: { requirements?: string[] } | null; contactPreferences?: Record<string, unknown> | null; posterPhone?: string | null; applications?: App[]; saved?: boolean;
  completionRecord?: { attendance?: { by: string } } | null;
}

const label = (c: string) => JOB_CATEGORIES.find((x) => x.value === c)?.label ?? c;
const when = (v?: string | null) => shiftText(v, (v ? new Date(v).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—"));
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

const MEET_DEFAULTS = { format: "PHONE", cost: "FREE", location: "To be agreed", topics: "Schedule, support needs, rate and compatibility" };

export function WorkerRequestDetail({ id }: { id: string }) {
  const { user } = useAuth();
  const { basic, allowance } = useWorkerAccess();
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<null | "withdraw" | "late" | "complete" | "meet" | "call" | "essential">(null);
  const [note, setNote] = useState("");
  const [arrival, setArrival] = useState("");
  const [limitBlocked, setLimitBlocked] = useState(false);
  const [f, setF] = useState<Record<string, string>>({});
  // "My Connections" opens this record as its connection page (?view=connection).
  const [connectionView, setConnectionView] = useState(false);
  // Opened from Invitations (?invite=<id>): the panel offers "Accept invitation" behind the access disclosure.
  const [inviteId, setInviteId] = useState<string | null>(null);
  const [disclosure, setDisclosure] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setInviteId(q.get("invite"));
    setConnectionView(q.get("view") === "connection");
    if (q.get("done") === "change") setToast("Change request sent. Original arrangement retained.");
    if (q.get("done") === "cancel") setToast("Support cancelled.");
    // Messages "Meet-and-greet" opens the proposal straight away.
    if (q.get("meet")) { setF(MEET_DEFAULTS); setDialog("meet"); }
  }, []);

  const load = useCallback(() => api.get<{ job: Job }>(`/jobs/${id}`).then((r) => setJob(r.job)).catch((e) => setError(e instanceof Error ? e.message : "Record unavailable")), [id]);
  useEffect(() => { void load(); }, [load]);

  async function run(fn: () => Promise<unknown>, done: string) {
    setBusy(true); setError(null);
    try { await fn(); setDialog(null); setF({}); setToast(done); await load(); }
    catch (e) { if (e instanceof ApiError && e.code === "SUBSCRIPTION_LIMIT") setLimitBlocked(true); else setError(e instanceof Error ? e.message : "That didn't work"); }
    finally { setBusy(false); }
  }

  // Worker demo connect(): a worker with no services listed is asked to finish essential details first (the request stays
  // selected). Invitations and public requests both pass this check; the server still enforces the rest.
  async function startApply() {
    try {
      const { user: u } = await api.get<{ user: { workerProfile?: { servicesOffered?: unknown } | null } }>("/users/me");
      const services = u.workerProfile?.servicesOffered;
      if (!Array.isArray(services) || services.length === 0) { setDialog("essential"); return; }
    } catch { /* the server still checks the profile on submit */ }
    if (inviteId) { setDisclosure(true); return; }
    void run(() => api.post(`/jobs/${id}/apply`, { availabilityType: "YES_EXACT", rateResponse: "ACCEPT", introduction: note.trim() || undefined,
      applicationData: { connectAcknowledgement: true, ...(asksArrival ? { earliestArrivalAt: new Date(arrival).toISOString() } : {}) } }), "Connected. Awaiting initiator decision; support is not yet confirmed.");
  }

  if (!job) return <div className="ws-page pt-6">{error ? <><div className="pd-page-head"><div><h1>Record unavailable</h1></div></div><Link href="/dashboard/worker" className="pd-btn pd-btn-primary">Dashboard</Link></> : <div className="pd-quiet-empty">Loading…</div>}</div>;

  const me = user?.id;
  const app = (job.applications ?? []).find((a) => a.applicantUserId === me);
  const selected = job.selectedApplicant?.id === me || job.assignedWorker?.id === me;
  const asksArrival = job.urgency === "LAST_MINUTE" || job.urgency === "URGENT";
  const reqs = job.workerPreferences?.requirements ?? [];
  const phone = !!job.contactPreferences?.sharePhone;
  // The offer's final terms (rate, hours) win over the posted ones, as accepting copies them to the booking.
  const offerTerms = (app?.applicationData as { offerTerms?: { rate: number | null; hours: number } } | null | undefined)?.offerTerms;
  const rateValue = offerTerms?.rate ?? job.budgetPerHour;
  const rate = rateValue ? `$${Number(rateValue)}/hour` : "To be agreed";
  const hoursValue = offerTerms?.hours ?? job.totalHours;
  const hours = hoursValue ? `${Number(hoursValue)} hours` : "—";
  const stageIdx = selected ? (job.workerConfirmedAt ? 4 : 3) : app ? 2 : 0;
  const attended = job.completionRecord?.attendance?.by === me;
  const offerLive = !job.respondBy || new Date(job.respondBy) > new Date();
  const supportStatus = !selected ? null : job.status === "IN_PROGRESS" ? "In progress" : ["COMPLETED", "CONFIRMED"].includes(job.status) ? "Completed" : job.status === "CANCELLED" ? "Cancelled" : job.workerConfirmedAt ? "Upcoming" : "Awaiting acceptance";
  const back = selected ? <Link href="/my-support" className="pd-btn">All support</Link> : app ? <Link href="/connections/my" className="pd-btn">All connections</Link> : <Link href="/jobs" className="pd-btn">← Back</Link>;

  // Offer screen (PDF page 3): offer card first, then Agreed arrangement and Essential instructions as before.
  const offerOpen = selected && supportStatus === "Awaiting acceptance";
  const poster = job.postedBy?.name ?? null;
  const posterFirst = poster ? poster.split(" ")[0] : "the poster";
  const minsLeft = job.respondBy ? Math.max(0, Math.round((new Date(job.respondBy).getTime() - Date.now()) / 60000)) : null;
  const endTime = job.scheduledEndAt ? shiftText(job.scheduledEndAt, new Date(job.scheduledEndAt).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" })) : null;
  const fundingText = job.fundingType === "SELF_MANAGED" ? "Self-managed NDIS · paid to you directly" : job.fundingType === "PLAN_MANAGED" ? "Plan-managed" : job.fundingType === "NDIA_MANAGED" ? "NDIA-managed" : "To discuss";
  const offerCard = (
    <section className="rounded-2xl border-2 border-[#c91355] bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="m-0 text-xs font-bold uppercase tracking-wider text-[#c91355]">You&apos;ve received an offer</p>
          <h2 className="m-0 mt-2 text-2xl font-extrabold text-[#17181d]">{label(job.category)}</h2>
          <p className="m-0 mt-1 text-sm text-[#69707e]">From {poster ?? job.postedByRoleLabel ?? "the poster"}{poster && job.postedByRoleLabel ? ` · ${job.postedByRoleLabel}` : ""}</p>
        </div>
        {job.respondBy && (
          <div className="rounded-xl bg-[#fbe6ee] px-4 py-3 text-right">
            <p className="m-0 text-xs uppercase tracking-wider text-[#69707e]">Respond by</p>
            <p className="m-0 text-2xl font-extrabold text-[#17181d]">{shiftText(job.respondBy, new Date(job.respondBy).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" }))}</p>
            {offerLive && minsLeft !== null && <p className="m-0 text-sm font-semibold text-[#c91355]">{timeLeftLabel(minsLeft)}</p>}
          </div>
        )}
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-[#f4f5f8] p-4">
          <p className="m-0 text-xs uppercase text-[#69707e]">When</p>
          <p className="m-0 mt-1 font-semibold">{when(job.scheduledStartAt)}{endTime ? ` – ${endTime}` : ""}</p>
          <p className="m-0 text-sm text-[#69707e]">{hours} · <TierBadge urgency={job.urgency} /></p>
        </div>
        <div className="rounded-xl bg-[#f4f5f8] p-4">
          <p className="m-0 text-xs uppercase text-[#69707e]">Where</p>
          <p className="m-0 mt-1 font-semibold">{placeLine(job)}</p>
          <p className="m-0 text-sm text-[#69707e]">Exact address after you accept</p>
        </div>
        <div className="rounded-xl bg-[#f4f5f8] p-4">
          <p className="m-0 text-xs uppercase text-[#69707e]">Tasks</p>
          <p className="m-0 mt-1 font-semibold">{reqs.length ? reqs.join(" · ") : job.description || "—"}</p>
        </div>
        <div className="rounded-xl bg-[#f4f5f8] p-4">
          <p className="m-0 text-xs uppercase text-[#69707e]">Rate &amp; funding</p>
          <p className="m-0 mt-1 font-semibold">{rate.replace("/hour", "/hr")} (your rate)</p>
          <p className="m-0 text-sm text-[#69707e]">{fundingText}</p>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-3">
        {offerLive ? (
          <button type="button" className="pd-btn pd-btn-primary min-w-[180px] flex-1" disabled={busy} onClick={() => run(() => undoable(() => api.patch(`/jobs/${id}/confirm-assignment`, {})), "Booking confirmed. Added to upcoming support.")}>Accept offer</button>
        ) : <span className="pd-badge pd-badge-urgent">Offer expired</span>}
        <button type="button" className="pd-btn" style={{ color: "#da2950", borderColor: "#da2950" }} disabled={busy} onClick={() => run(() => undoable(() => api.patch(`/jobs/${id}/decline-assignment`, {})), "Offer declined.")}>Decline</button>
        <Link href={`/my-support/${id}/change`} className="pd-btn">Request change</Link>
      </div>
      <p className="m-0 mt-3 text-sm text-[#555a68]">Accepting confirms the booking. You&apos;ll then see the address, the care and safety notes and the emergency contact.</p>
    </section>
  );
  const offerSide = (
    <>
      <Panel title="Questions first?"><p className="m-0 text-sm text-[#555a68]">Message {posterFirst} before the offer expires.</p><div className="pd-buttons mt-3"><Link href={`/messages?job=${id}`} className="pd-btn pd-btn-primary">Message {posterFirst}</Link></div></Panel>
    </>
  );
  const stayConnected = (
    <Panel title="Stay connected">
      <div className="pd-buttons"><Link href={`/messages?job=${id}`} className="pd-btn pd-btn-primary">Message</Link><button type="button" className="pd-btn" onClick={() => setDialog("late")}>Running late / issue</button><Link href="/help-safety" className="pd-btn">Report concern</Link></div>
    </Panel>
  );

  const connected = !!app && !["WITHDRAWN"].includes(app.status);
  const connectionPanels = connected && (
    <>
              <Panel title="Connection status">
                <span className="pd-badge pd-badge-green">{app.status === "DECLINED" || app.status === "REQUEST_FILLED" ? "Not proceeding" : "Connected"}</span>
                <p className="pd-info-banner mt-3">The initiator selects their preferred worker. You then review and accept the final arrangement. A connection is not a confirmed booking.</p>
                <div className="pd-buttons mt-3">
                  <Link href={`/messages?job=${id}`} className="pd-btn pd-btn-primary">Message</Link>
                  {job.posterPhone && <button type="button" className="pd-btn" onClick={() => setDialog("call")}>Call</button>}
                  {connectionView && <Link href={`/jobs/${id}`} onClick={() => setConnectionView(false)} className="pd-btn">Full request</Link>}
                  <button type="button" className="pd-btn" style={{ color: "#da2950", borderColor: "#da2950" }} onClick={() => setDialog("withdraw")}>Withdraw interest</button>
                </div>
              </Panel>
              <Panel title="Next steps">
                <div className="flex items-center justify-between gap-3"><div><strong className="text-sm">Waiting for the initiator</strong><p className="m-0 text-sm text-[#555a68]">Keep your availability current while the arrangement is discussed.</p></div>
                  <button type="button" className="pd-btn pd-btn-sm" onClick={() => { setF(MEET_DEFAULTS); setDialog("meet"); }}>Meet-and-greet</button></div>
              </Panel>
    </>
  );
  const showConnection = connectionView && connected && !selected;

  return (
    <div className="ws-page pt-6">
      <WorkerAccessStrip />
      <div className="mb-4 flex items-center justify-between gap-3">{back}</div>
      <div className="mb-5">
        <OAHeader
          chips={<><TierBadge urgency={job.urgency} /><OAChip>{label(job.category)}</OAChip></>}
          title={showConnection ? "Your connection" : label(job.category)}
          byline={`${placeLine(job)} · Posted by ${job.postedByRoleLabel ?? "a poster"}${poster ? ` (${poster})` : ""}`}
          status={<OAStatusChip tone={selected ? (job.workerConfirmedAt ? "green" : "rose") : app ? "amber" : "grey"}>{selected ? (supportStatus ?? "Offer") : app ? "Connected" : "Open"}</OAStatusChip>}
          stage={optionAStage(job, offerOpen)}
        />
      </div>
      {toast && <p className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{toast}</p>}
      {app && job.status === "OPEN" && <CounterDeclinedChoice jobId={id} app={app} postedRate={job.budgetPerHour} onDone={(m) => { setToast(m); void load(); }} />}
      {error && <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {/* A Plan Manager handoff waits for the professional's answer here; renders nothing otherwise. */}
      <div className="mb-5 empty:hidden"><HandoffActions jobId={id} onAnswered={() => void load()} /></div>
      {showConnection ? <div className="grid items-start gap-5 lg:grid-cols-2">{connectionPanels}</div> : (
      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div>
          {selected ? (
            <>
              {offerOpen && offerCard}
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
                  <KV k="Timing" v={shiftText(job.scheduledStartAt, `${when(job.scheduledStartAt)}${job.scheduledEndAt ? ` – ${shiftText(job.scheduledEndAt, new Date(job.scheduledEndAt).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" }))}` : ""}`)} />
                  <KV k="Duration" v={hours} />
                  <KV k="Arrangement" v={job.isRecurring ? "Recurring" : "One-time"} />
                  <KV k="Tasks" v={job.description || "—"} />
                  <KV k="Requirements" v={reqs.join("; ") || "—"} />
                  <KV k="Environment" v={job.locationNotes || job.riskSafetyNotes || "—"} />
                  <KV k="Location" v={`${placeLine(job)} · Exact address shared after booking`} />
                  <KV k="Funding" v={fundingText} />
                  <KV k="Rate" v={`${rate} · Travel to be agreed`} />
                  <KV k="Contact" v={phone ? "Phone shared after consent and connection" : "In-app messages only"} />
                </div>
              </Panel>
              <Panel title="Privacy & control"><p className="pd-info-banner m-0">Participant identity, exact address and sensitive support information remain protected until appropriately authorised and needed. Only permitted profile and contact details are shared.</p></Panel>
            </>
          )}
        </div>

        <div className="space-y-5">
          <OAWhenWhere job={job} where={job.workerConfirmedAt && job.addressLine ? job.addressLine : `${placeLine(job)} · Exact address shared after booking`} />
          {!selected && !connected && job.postedByRoleLabel === "Provider" && <OAInfo title="Time to accept">{TIME_TO_ACCEPT}</OAInfo>}
          {selected ? (offerOpen ? (<>{offerSide}{stayConnected}</>) : (
            <>
              <Panel title="Your next action">
                {supportStatus === "Upcoming" ? (
                  <div className="pd-buttons">
                    <button type="button" className="pd-btn pd-btn-primary" disabled={busy || attended} onClick={() => run(() => api.patch(`/jobs/${id}/attendance`, {}), "Attendance confirmed.")}>{attended ? "Attendance confirmed ✓" : "Confirm attendance"}</button>
                    <button type="button" className="pd-btn" disabled={busy} onClick={() => run(() => api.patch(`/jobs/${id}/start`, {}), "Checked in.")}>Check in</button>
                    <Link href={`/my-support/${id}/change`} className="pd-btn">Request change</Link>
                    <Link href={`/my-support/${id}/cancel`} className="pd-btn" style={{ color: "#da2950", borderColor: "#da2950" }}>Cancel support</Link>
                  </div>
                ) : supportStatus === "In progress" ? (
                  <><p className="m-0 mb-3 text-sm text-[#555a68]">Checked in. Record completion when support finishes.</p><button type="button" className="pd-btn pd-btn-primary" onClick={() => { setF({ incident: "No" }); setDialog("complete"); }}>Check out / complete</button></>
                ) : supportStatus === "Completed" ? (
                  <><span className="pd-badge">Completed</span><p className="m-0 mt-2 text-sm">Completion recorded.</p><div className="pd-buttons mt-3"><Link href="/worker/support-history" className="pd-btn">Support record</Link><Link href={`/worker/reviews/${id}`} className="pd-btn">Leave feedback</Link></div></>
                ) : <p className="pd-info-banner m-0">This arrangement is cancelled or declined. Review messages for any agreed follow-up.</p>}
              </Panel>
              {stayConnected}
            </>
          )) : connected ? (
            <>
              {connectionPanels}
            </>
          ) : (
            <Panel title="Apply for this shift">
              <details className="my-2 rounded-lg border border-[#e4e6ed] px-3 py-2"><summary className="cursor-pointer text-sm font-semibold">Add an optional note</summary>
                <label className="pd-form-field mt-2">Short message or question (optional)<textarea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></label></details>
              {asksArrival && <label className="pd-form-field">Earliest feasible arrival *<input type="datetime-local" value={arrival} onChange={(e) => setArrival(e.target.value)} /><small className="font-normal text-[#69707e]">Include preparation and travel time. The poster must agree to any later start.</small></label>}
              <p className="pd-info-banner">Your saved services, experience, document status, availability and rate are shared. No repeated application questionnaire.</p>
              <button type="button" className="pd-btn pd-btn-primary" disabled={busy || (asksArrival && !(arrival && new Date(arrival) > new Date()))}
                onClick={() => void startApply()}>{inviteId ? "Accept invitation" : "Submit application"}</button>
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
      )}

      {disclosure && inviteId && (
        <Dialog title="Invitation access disclosure" onClose={() => setDisclosure(false)}>
          <p className="m-0 mb-3 text-sm">Review your profile-sharing consent before accepting this invitation. No public Connect action is deducted.</p>
          <p className="pd-info-banner">Direct Connect is included in paid Provider plans. This connection does not confirm support.</p>
          <button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={() => { setDisclosure(false); void run(() => api.patch(`/job-invites/${inviteId}/respond`, { action: "ACCEPT", acknowledged: true }), "Connected. Awaiting initiator decision; support is not yet confirmed."); }}>Continue connection</button>
        </Dialog>
      )}
      {limitBlocked && (
        <Dialog title="Your introductory actions are used" onClose={() => setLimitBlocked(false)}>
          <p className="m-0 mb-3 text-sm">Choose access for this next public Connect action. Browsing and existing work remain available.</p>
          <div className="pd-buttons"><Link href="/subscription" className="pd-btn pd-btn-primary">Basic $49.99/month</Link><Link href="/subscription?pass=1" className="pd-btn">Shift Pass $9.99</Link></div>
        </Dialog>
      )}
      {dialog === "essential" && (
        <Dialog title="Complete essential details first" onClose={() => setDialog(null)}>
          <p className="m-0 mb-3 text-sm">Add your services and relevant evidence before sharing your profile. Your selected request is preserved.</p>
          <Link href="/profile" className="pd-btn pd-btn-primary">Complete profile</Link>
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
      {dialog === "call" && job.posterPhone && <CallPermissionDialog phone={job.posterPhone} onClose={() => setDialog(null)} />}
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
          <label className="pd-form-field">Topics / questions<textarea rows={3} maxLength={500} value={f.topics ?? ""} onChange={(e) => setF({ ...f, topics: e.target.value })} /></label>
          <button type="button" className="pd-btn pd-btn-primary" disabled={busy || !f.time}
            onClick={() => run(() => api.post(`/jobs/${id}/meet-and-greet`, { type: f.format, cost: f.cost, location: f.location || undefined, topicsNote: f.topics?.trim() || undefined,
              proposedTimes: [f.time, f.alt].filter(Boolean).map((t) => new Date(t!).toISOString()) }), "Meet-and-greet proposed.")}>Send proposal</button>
        </Dialog>
      )}
    </div>
  );
}
