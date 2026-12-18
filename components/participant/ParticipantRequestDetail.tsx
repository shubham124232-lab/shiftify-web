"use client";

// Participant demo request page. Left: Next action, Request details, Responses & connections, Completion report,
// Request messages, Approach a professional. Right: Activity timeline, Important distinctions, Changes & cancellation.
// Every action calls the existing request endpoints; nothing here confirms support on its own.
import { UnavailableBadge, type Unavailable } from "@/components/jobs/Unavailable";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { bookingStateLabel } from "@/lib/constants/job-status";
import { X } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { Portal } from "@/components/ui/portal";
import { TierBadge } from "@/components/provider/timing";
import { JOB_CATEGORIES } from "@/lib/constants/categories";
import { shiftText } from "@/lib/schedule";
import { undoable } from "@/lib/undoable";
import { HandoffActions } from "@/components/pm/HandoffActions";
import { RebookCandidates } from "@/components/jobs/RebookCandidates";
import { ApplicantDocuments, canOpenApplicantDocuments } from "@/components/jobs/ApplicantDocuments";
import { RaiseConcernDialog } from "@/components/jobs/RaiseConcernDialog";
import { CounterOfferControls } from "@/components/jobs/CounterOffer";
import { WhoResponded, type Responder } from "@/components/jobs/WhoResponded";
import { CancelChoices, otherResponders, runCancel, type CancelMode } from "@/components/jobs/CancelChoices";
import { OAHeader, OAChip, OAStatusChip, OAWhenWhere, OAInfo, optionAStage, placeLine } from "@/components/jobs/OptionAFrame";

interface Job {
  id: string; title: string; description: string | null; category: string; urgency: string; status: string; suburb: string; state: string; postcode?: string | null;
  scheduledStartAt: string; scheduledEndAt: string | null; addressLine?: string | null; riskSafetyNotes?: string | null;
  fundingType?: string | null; budgetPerHour?: number | string | null; workerConfirmedAt?: string | null; respondBy?: string | null;
  visibilityTarget?: string | null;
  selectedApplicant?: { id: string; name: string } | null; assignedWorker?: { id: string; name: string } | null; bookedWorkerName?: string | null;
  workerPreferences?: Record<string, unknown> | null; responsePreferences?: Record<string, unknown> | null;
  completionRecord?: Record<string, unknown> | null; forParticipant?: { name: string } | null; postedBy: { id: string; name: string };
  _count?: { applications: number };
}
interface Application {
  unavailable?: Unavailable;
  id: string; applicantUserId: string; status: string; applicantRole?: string; introduction?: string | null; proposedRate?: number | string | null;
  applicationData?: Record<string, unknown> | null;
  createdAt?: string; rate?: number | null;
  applicant: {
    id: string; name: string; avatarUrl?: string | null; providerProfile?: { businessName?: string | null } | null; documents?: unknown[];
    workerProfile?: { rating: number | null; totalReviews: number; hourlyRate: number | string | null; suburb: string | null; travelRadiusKm: number | null } | null;
    providerSummary?: { businessName: string | null; ndisRegistered: boolean; rating: number | null } | null;
  };
}
interface Message { id: string; senderId: string; senderName: string; body: string; createdAt: string }
interface ActivityEvent { type: string; at: string; name: string | null; category?: string | null }
interface Review { raterUserId: string }
interface Candidate { kind: "SUPPORT_WORKER" | "PROVIDER"; userId: string; user: { name: string }; businessName?: string | null }

const STAGES = ["Open", "Responses received", "Offer sent", "Worker offer sent", "Confirmed", "In progress", "Completion reported", "Completed", "Cancelled", "Expired"];
const STATUS_HELP: Record<string, string> = {
  Open: "Your request is published and awaiting suitable responses.",
  "Responses received": "Review the proposal and discuss the arrangement before selecting.",
  "Offer sent": "Your offer was sent to the Provider. They accept by choosing a worker they can roster.",
  "Worker offer sent": "Your offer was sent to the support worker. Their acceptance confirms the booking.",
  Confirmed: "The agreed support arrangement is confirmed and delivery details may be shared.",
  "In progress": "Support has started.",
  "Completion reported": "Review the worker’s completion note or raise an issue.",
  Completed: "Completion has been reviewed. The support record is retained.",
  Cancelled: "This arrangement was cancelled. Its history remains available.",
  Expired: "The offer window ended before it was accepted. Send a new offer or review other options.",
};
const ACTIVITY: Record<string, string> = {
  CREATED: "Request created", INVITED: "Invitation sent", RESPONSE_RECEIVED: "Response received", OFFER_SENT: "Offer sent",
  CONFIRMED: "Booking confirmed", STARTED: "Support started", COMPLETED: "Completion reported", COMPLETION_CONFIRMED: "Completion confirmed",
  CANCELLED: "Arrangement cancelled", CLOSED: "Request closed", CONCERN_RAISED: "Concern raised",
};
const CONCERN_CATEGORY: Record<string, string> = { WORKER: "Worker", TIMING: "Timing", SAFETY: "Safety", OTHER: "Other" };
const FUNDING: Record<string, string> = { SELF_MANAGED: "Self-managed", PLAN_MANAGED: "Plan-managed", NDIA_MANAGED: "NDIA-managed", PRIVATE: "Private", MIXED: "Mixed", DISCUSS: "Unknown" };
const money = (v: unknown) => (v == null || v === "" ? "—" : new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(Number(v)));
const date = (v?: string | null) => shiftText(v, (v ? new Date(v).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—"));
const str = (v: unknown) => (typeof v === "string" ? v : "");

// Normalise a response for the shared "Who responded" card.
const toResponder = (a: Application, selectedId: string | undefined): Responder => {
  const wp = a.applicant.workerProfile;
  const isProv = a.applicantRole === "PROVIDER";
  const rating = (a.applicant.providerSummary ? a.applicant.providerSummary.rating : wp?.rating) ?? null;
  const rate = a.proposedRate ?? a.rate ?? wp?.hourlyRate ?? null;
  const ratingText = rating ? `★ ${Number(rating).toFixed(1)}${wp ? ` (${wp.totalReviews} reviews)` : ""}` : "No reviews yet";
  const rateText = rate == null || rate === "" ? "Rate on intake" : `${money(rate)}/hr`;
  const coverage = wp?.suburb ? `Covers ${wp.suburb}${wp.travelRadiusKm ? ` (${wp.travelRadiusKm} km)` : ""}` : null;
  const ndis = a.applicant.providerSummary?.ndisRegistered ? "NDIS registered" : null;
  const picked = selectedId === a.applicantUserId;
  return {
    id: a.id, name: a.applicant.providerProfile?.businessName || a.applicant.name, avatarUrl: a.applicant.avatarUrl ?? null,
    isProvider: isProv, roleLabel: isProv ? "Provider" : "Support Worker", businessName: null, ndisLabel: ndis,
    meta: [ratingText, rateText, coverage, a.createdAt ? `Responded ${ago(a.createdAt)}` : null].filter(Boolean).join(" · "),
    rateNum: rate == null || rate === "" ? null : Number(rate), ratingNum: rating == null ? null : Number(rating),
    respondedAt: a.createdAt ?? "", unavailable: a.unavailable,
    statusLabel: picked ? (isProv ? "Selected Provider" : "Selected worker") : null,
    compare: { rate: rateText, rating: ratingText, coverage: coverage ?? ndis ?? "—", status: picked ? "Selected" : "Waiting" },
  };
};
const ago = (iso: string) => {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return `${Math.max(mins, 1)} min ago`;
  const hours = Math.round(mins / 60);
  return hours < 24 ? `${hours} h ago` : new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short" });
};

function stageFor(job: Job, apps: Application[]): string {
  const selected = apps.find((a) => a.applicantUserId === job.selectedApplicant?.id);
  switch (job.status) {
    case "OPEN": return apps.some((a) => !["WITHDRAWN", "DECLINED"].includes(a.status)) ? "Responses received" : "Open";
    case "OFFERED":
    case "ASSIGNED":
      if (job.workerConfirmedAt) return "Confirmed";
      if (job.respondBy && new Date(job.respondBy) <= new Date()) return "Expired";
      return selected?.applicantRole === "PROVIDER" ? "Offer sent" : "Worker offer sent";
    case "IN_PROGRESS": return "In progress";
    case "COMPLETED": return "Completion reported";
    case "CONFIRMED": return "Completed";
    case "CANCELLED": return "Cancelled";
    default: return "Open";
  }
}

function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return <section className="pd-panel"><div className="pd-panel-head"><h2>{title}</h2>{action}</div>{children}</section>;
}
function Row({ k, v }: { k: string; v: ReactNode }) {
  return <div className="flex gap-6 border-b border-[#eef0f4] py-2.5 text-sm last:border-0"><span className="w-44 shrink-0 text-[#69707e]">{k}</span><strong className="whitespace-pre-wrap font-semibold text-[#17181d]">{v}</strong></div>;
}
function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Portal>
      <div className="pd-modal-backdrop" onClick={onClose}>
        <div role="dialog" aria-modal="true" aria-label={title} className="pd-modal" onClick={(e) => e.stopPropagation()}>
          <div className="pd-modal-head"><div><h2>{title}</h2></div><button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button></div>
          <div className="pd-modal-body">{children}</div>
        </div>
      </div>
    </Portal>
  );
}

export function ParticipantRequestDetail({ id }: { id: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const [job, setJob] = useState<Job | null>(null);
  const [apps, setApps] = useState<Application[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [reviewed, setReviewed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<null | "question" | "cancel" | "feedback" | "direct">(null);
  const [note, setNote] = useState("");
  const [cancelMode, setCancelMode] = useState<CancelMode>("CANCEL");
  const [rating, setRating] = useState("5");
  const [draftMessage, setDraftMessage] = useState("");
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [target, setTarget] = useState("");
  const [approved, setApproved] = useState(false);
  const [showConcern, setShowConcern] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api.get<{ job: Job }>(`/jobs/${id}`);
      if (r.job.status === "DRAFT") { router.replace(`/jobs/post?draft=${id}`); return; }
      setJob(r.job);
      const [a, m, act, rv] = await Promise.all([
        api.get<{ applications: Application[] }>(`/jobs/${id}/applications`).catch(() => ({ applications: [] })),
        api.get<{ messages: Message[] }>(`/jobs/${id}/messages`).catch(() => ({ messages: [] })),
        api.get<{ activity: ActivityEvent[] }>(`/jobs/${id}/activity`).catch(() => ({ activity: [] })),
        api.get<{ reviews: Review[] }>(`/jobs/${id}/reviews`).catch(() => ({ reviews: [] })),
      ]);
      setApps(a.applications ?? []); setMessages(m.messages ?? []); setEvents(act.activity ?? []);
      setReviewed((rv.reviews ?? []).some((x) => x.raterUserId === user?.id));
    } catch (e) { setError(e instanceof Error ? e.message : "Request unavailable"); }
  }, [id, router, user?.id]);
  useEffect(() => { void load(); }, [load]);

  async function run(fn: () => Promise<unknown>, done: string) {
    setBusy(true); setError(null);
    try { await fn(); setDialog(null); setNote(""); setToast(done); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "That didn't work"); }
    finally { setBusy(false); }
  }

  function openDirect() {
    if (!job) return;
    setDialog("direct"); setApproved(false); setTarget(""); setCandidates(null);
    const q = new URLSearchParams({ searchType: "BOTH", service: job.category, limit: "50" });
    api.get<{ items: Candidate[] }>(`/professional-search?${q}`).then((r) => { const items = r.items ?? []; setCandidates(items); if (items[0]) setTarget(items[0].userId); }).catch(() => setCandidates([]));
  }

  if (error && !job) return (
    <div className="ws-page pt-6"><div className="pd-page-head"><div><h1>Request unavailable</h1><p className="m-0 mt-2 text-sm text-[#69707e]">Return to your request list.</p></div></div><Link href="/jobs/my" className="pd-btn">My Requests</Link></div>
  );
  if (!job) return <div className="ws-page pt-6"><div className="pd-quiet-empty">Loading…</div></div>;

  const stage = stageFor(job, apps);
  const paused = job.status === "OPEN" && !!job.visibilityTarget?.startsWith("PAUSED:");
  const live = apps.filter((a) => !["WITHDRAWN"].includes(a.status));
  const req = Array.isArray(job.workerPreferences?.requirements) ? (job.workerPreferences!.requirements as string[]) : [];
  // The record can hold an attendance note before any completion report exists.
  const completion = job.completionRecord?.submittedAt ? job.completionRecord : null;
  const completionNote = str(completion?.handover) || str(completion?.outcome) || str(completion?.notes) || str(completion?.activities);
  const service = JOB_CATEGORIES.find((c) => c.value === job.category)?.label ?? job.category;
  // Mirrors the server rule: a confirmed booking with a Provider can carry a concern.
  const canRaiseConcern = job.status === "ASSIGNED" && !!job.workerConfirmedAt
    && apps.some((a) => a.applicantUserId === job.selectedApplicant?.id && a.applicantRole === "PROVIDER");

  const next: ReactNode = (() => {
    switch (stage) {
      case "Open": return <><h3 className="m-0 text-base font-bold">Waiting for responses</h3><p className="m-0 mt-1 text-sm text-[#555a68]">Your support request is live.</p></>;
      case "Responses received": return <><h3 className="m-0 text-base font-bold">Review the Provider response below</h3><p className="m-0 mt-1 text-sm text-[#555a68]">You can message the Provider or agree and select their proposal. Selection does not yet confirm a worker.</p></>;
      case "Offer sent": return <><p className="m-0 text-sm">Waiting for the Provider to accept and choose the worker who will attend.</p>{job.respondBy && <p className="m-0 mt-1 text-sm text-[#555a68]">Respond by {date(job.respondBy)}</p>}</>;
      case "Worker offer sent": return <><p className="m-0 text-sm">Waiting for the support worker to respond.</p>{job.respondBy && <p className="m-0 mt-1 text-sm text-[#555a68]">Respond by {date(job.respondBy)}</p>}</>;
      case "Completion reported": return <><h3 className="m-0 text-base font-bold">Review completion</h3><p className="m-0 mt-1 text-sm text-[#555a68]">Confirm the report or record an issue.</p>
        <div className="pd-buttons mt-3"><button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={() => run(() => api.patch(`/jobs/${id}/confirm`, {}), "Completion reviewed. Support record retained.")}>Confirm completion</button>
          <button type="button" className="pd-btn" onClick={() => { setNote(""); setDialog("question"); }}>Raise an issue</button></div></>;
      case "Completed": return <><h3 className="m-0 text-base font-bold">Support completed</h3><p className="m-0 mt-1 text-sm text-[#555a68]">Your arrangement and activity history remain available.</p>
        <div className="mt-3">{reviewed ? <span className="pd-badge pd-badge-green">Private feedback saved</span> : <button type="button" className="pd-btn" onClick={() => { setNote(""); setRating("5"); setDialog("feedback"); }}>Leave private feedback</button>}</div></>;
      default: return <p className="m-0 text-sm">{STATUS_HELP[stage]}</p>;
    }
  })();

  return (
    <div className="ws-page pt-6">
      <div className="mb-4 flex items-center justify-between gap-3"><p className="m-0 text-xs text-[#9095a0]">Participant / Request detail</p><Link href="/jobs/my" className="pd-btn">Back to requests</Link></div>
      <div className="mb-5">
        <OAHeader
          chips={<><TierBadge urgency={job.urgency} /><OAChip>{service}</OAChip>{paused && <OAChip tone="amber">Paused · not taking new responses</OAChip>}</>}
          title={job.title}
          byline={`${job.id.slice(0, 8).toUpperCase()} · ${placeLine(job)}`}
          status={<OAStatusChip tone={stage === "Completed" || stage === "Confirmed" ? "green" : ["Offer sent", "Worker offer sent"].includes(stage) ? "rose" : ["Cancelled", "Expired"].includes(stage) ? "grey" : "amber"}>{stage === "Confirmed" ? bookingStateLabel({ status: job.status, workerConfirmedAt: job.workerConfirmedAt, assignedWorkerName: job.bookedWorkerName ?? null }) : stage === "Responses received" ? `${live.length} ${live.length === 1 ? "response" : "responses"} · choose who to accept` : stage}</OAStatusChip>}
          stage={optionAStage(job, ["Offer sent", "Worker offer sent"].includes(stage))}
          responses={live.length}
        />
        <p className="m-0 mt-3 text-sm text-[#555a68]">{STATUS_HELP[stage] ?? "Review the current arrangement."}</p>
      </div>
      {toast && <p className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{toast}</p>}
      {error && <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {/* A Plan Manager proposal waits for the participant here; renders nothing otherwise. */}
      <div className="mb-5 empty:hidden"><HandoffActions jobId={id} onAnswered={() => void load()} /></div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div>
          <Panel title="Next action"><div className="p-5">{next}</div></Panel>
          {job.status === "CANCELLED" && <div className="mt-5"><RebookCandidates jobId={id} onBooked={() => void load()} /></div>}
          {live.length > 0 && (
            <WhoResponded
              id="responses"
              items={live.map((a) => toResponder(a, job.selectedApplicant?.id))}
              subtitle={stage === "Responses received" ? "Check each profile, then accept one. The booking is confirmed straight away." : "Responses and connections for this request."}
              footer={stage === "Responses received" ? "Accepting a response books them at once. You have 15 seconds to undo. The others stay here until then." : undefined}
              renderBody={(r) => {
                const a = live.find((x) => x.id === r.id)!;
                return (
                  <div className="mt-2 space-y-2">
                    <CounterOfferControls jobId={id} app={a} postedRate={job.budgetPerHour} jobOpen={job.status === "OPEN"} onDone={(m) => { setToast(m); void load(); }} />
                    {canOpenApplicantDocuments(a.status) && <ApplicantDocuments jobId={id} applicationId={a.id} count={a.applicant.documents?.length} />}
                  </div>
                );
              }}
              renderActions={(r, i) => {
                const a = live.find((x) => x.id === r.id)!;
                return (
                  <>
                    {stage === "Responses received" && (
                      <button type="button" disabled={busy || !!a.unavailable}
                        onClick={() => run(() => undoable(() => api.patch(`/jobs/${id}/applications/${a.id}/select`, {})), `Booked with ${a.applicant.name}.`)}
                        className={`rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50 ${i === 0 ? "bg-[#c91355] text-white" : "border border-[#c91355] text-[#c91355]"}`}>Accept</button>
                    )}
                    <Link href={`/profile/${a.applicantUserId}`} className="rounded-lg border border-[#d8dce6] px-4 py-2 text-sm">View profile</Link>
                  </>
                );
              }}
            />
          )}

          <Panel title="Request details"><div className="px-5 py-2">
            <Row k="Person" v={str(job.responsePreferences?.whoNeedsSupport) || job.forParticipant?.name || job.postedBy.name} />
            <Row k="Service" v={service} />
            <Row k="Preferred start" v={date(job.scheduledStartAt)} />
            <Row k="Latest acceptable arrival" v={str(job.responsePreferences?.latestAcceptableArrivalAt) ? date(str(job.responsePreferences?.latestAcceptableArrivalAt)) : "Exact start required"} />
            <Row k="Finish" v={date(job.scheduledEndAt)} />
            <Row k="Tasks" v={job.description || "—"} />
            <Row k="Essential requirements" v={req.join(", ") || "Review task suitability"} />
            <Row k="Safety summary" v={job.riskSafetyNotes || "No additional safety information recorded"} />
            <Row k="Location" v={job.addressLine ? `${job.addressLine} · ${placeLine(job)}` : placeLine(job)} />
            <Row k="Funding" v={FUNDING[job.fundingType ?? ""] ?? "—"} />
            <Row k="Proposed rate" v={job.budgetPerHour ? `${money(job.budgetPerHour)}/hr` : "—"} />
          </div></Panel>

          {completion && (
            <Panel title="Completion report"><div className="p-5">
              <p className="m-0 text-sm text-[#17181d]">{completionNote || "Completion reported."}</p>
              <p className="m-0 mt-1 text-xs text-[#69707e]">Reported {date(str(completion.submittedAt))}</p>
            </div></Panel>
          )}

          {live.length > 0 && (
            <Panel title="Request messages">
              <div className="max-h-[360px] space-y-2 overflow-y-auto p-5">
                {messages.length === 0 ? <p className="m-0 text-sm text-[#69707e]">No messages yet. This conversation stays linked to the request.</p> : messages.map((m) => (
                  <div key={m.id} className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${m.senderId === user?.id ? "ml-auto bg-[#fff0f5]" : "bg-[#f5f6f9]"}`}>
                    {m.body}<small className="mt-1 block text-[11px] text-[#69707e]">{m.senderId === user?.id ? "You" : m.senderName} ·{date(m.createdAt)}</small>
                  </div>
                ))}
              </div>
              <form className="flex gap-2 border-t border-[#eef0f4] p-4" onSubmit={(e) => {
                e.preventDefault(); const body = draftMessage.trim(); if (!body) return;
                void run(async () => { await api.post(`/jobs/${id}/messages`, { body }); setDraftMessage(""); }, "Message sent.");
              }}>
                <input className="h-10 flex-1 rounded-lg border border-[#e4e6ed] px-3 text-sm" aria-label="Request message" placeholder="Write a message about this request" required maxLength={1200} value={draftMessage} onChange={(e) => setDraftMessage(e.target.value)} />
                <button className="pd-btn pd-btn-primary" disabled={busy}>Send</button>
              </form>
            </Panel>
          )}

          {["Open", "Responses received"].includes(stage) && (
            <Panel title="Approach a professional"><div className="p-5"><button type="button" className="pd-btn pd-btn-primary" onClick={openDirect}>Send direct offer</button></div></Panel>
          )}
        </div>

        <div className="space-y-5">
          <OAWhenWhere job={job} where={job.addressLine ? `${job.addressLine} · ${placeLine(job)}` : placeLine(job)} />
          {!job.workerConfirmedAt && !["Cancelled", "Expired", "Completed", "Offer sent", "Worker offer sent"].includes(stage) && (
            <OAInfo title="How booking works">Choose who to accept. The booking is confirmed straight away and the exact address and contact details are shared.</OAInfo>
          )}
          <Panel title="Activity timeline">
            <div className="space-y-3 p-5">{[...events].reverse().map((e, i) => (
              <div key={i} className="border-l-2 border-[#f3c1d3] pl-3 text-sm text-[#17181d]">{ACTIVITY[e.type] ?? e.type}{e.type === "CONCERN_RAISED" ? (e.category ? ` · ${CONCERN_CATEGORY[e.category] ?? e.category}` : "") : e.name ? ` · ${e.name}` : ""}<small className="block text-xs text-[#69707e]">{date(e.at)}</small></div>
            ))}{events.length === 0 && <p className="m-0 text-sm text-[#69707e]">No activity yet.</p>}</div>
          </Panel>
          <Panel title="Important distinctions"><div className="space-y-2 p-5 text-sm text-[#555a68]">
            <p className="m-0"><strong className="text-[#17181d]">Connected:</strong> you can discuss the request.</p>
            <p className="m-0"><strong className="text-[#17181d]">Selected:</strong> the Provider proposal is preferred.</p>
            <p className="m-0"><strong className="text-[#17181d]">Confirmed:</strong> required agreement, checks and either employee rostering authority or the independent worker’s acceptance are recorded.</p>
            <p className="m-0"><strong className="text-[#17181d]">Completed:</strong> delivery was reported and reviewed.</p>
          </div></Panel>
          {!["Completed", "Cancelled"].includes(stage) && (
            <Panel title="Changes & cancellation"><div className="p-5">
              <p className="m-0 mb-3 text-sm text-[#555a68]">Do not silently change an agreed worker or schedule. Discuss a change, or cancel with a recorded reason.</p>
              {job.status === "OPEN" && (paused
                ? <button type="button" className="pd-btn pd-btn-sm mr-2" disabled={busy} onClick={() => run(() => api.patch(`/jobs/${id}/resume`, {}), "Request resumed. New responses are open again.")}>Resume new responses</button>
                : <button type="button" className="pd-btn pd-btn-sm mr-2" disabled={busy} onClick={() => run(() => api.patch(`/jobs/${id}/pause`, {}), "New responses paused. Current responses stay.")}>Pause new responses</button>)}
              <button type="button" className="pd-btn pd-btn-sm" style={{ color: "#da2950", borderColor: "#da2950" }} onClick={() => { setNote(""); setCancelMode(["OFFERED", "ASSIGNED"].includes(job.status) ? "OTHER" : "REPOST"); setDialog("cancel"); }}>Cancel arrangement</button>
              {canRaiseConcern && <button type="button" className="pd-btn pd-btn-sm ml-2" onClick={() => setShowConcern(true)}>Raise a concern</button>}
            </div></Panel>
          )}
        </div>
      </div>

      {dialog === "question" && (
        <Dialog title="Question the completion report" onClose={() => setDialog(null)}>
          <label className="pd-form-field">What needs review? *<textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <button type="button" className="pd-btn pd-btn-primary" disabled={busy || !note.trim()} onClick={() => run(() => api.patch(`/jobs/${id}/question-completion`, { note: note.trim() }), "Issue recorded. Completion remains awaiting review.")}>Save issue</button>
          <button type="button" className="pd-btn ml-2" onClick={() => setDialog(null)}>Close</button>
        </Dialog>
      )}
      {dialog === "cancel" && (
        <Dialog title="Cancel this arrangement" onClose={() => setDialog(null)}>
          <p className="m-0 text-sm text-[#555a68]">Choose what happens next.</p>
          <CancelChoices mode={cancelMode} onChange={setCancelMode} canChooseOther={["OFFERED", "ASSIGNED"].includes(job.status)} others={otherResponders(apps, job.selectedApplicant?.id)} />
          <label className="pd-form-field mt-3">Cancellation reason *<textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <button type="button" className="pd-btn pd-btn-primary" disabled={busy || !note.trim()} onClick={() => run(async () => {
            const draftId = await runCancel(cancelMode, id, note);
            if (draftId) router.push(`/jobs/post?draft=${draftId}`);
          }, cancelMode === "OTHER" ? "Booking cancelled. The request is open again: choose someone from the responses." : cancelMode === "REPOST" ? "Arrangement cancelled. Opening the copy to review and post." : "Arrangement cancelled. Its history remains available.")}>
            {cancelMode === "OTHER" ? "Cancel and reopen" : cancelMode === "REPOST" ? "Cancel and repost" : "Save cancellation"}</button>
          <button type="button" className="pd-btn ml-2" onClick={() => setDialog(null)}>Close</button>
        </Dialog>
      )}
      {showConcern && (
        <RaiseConcernDialog jobId={id} onClose={() => setShowConcern(false)} onRaised={() => { setToast("Concern sent to the Provider."); void load(); }} />
      )}
      {dialog === "feedback" && (
        <Dialog title="Private feedback" onClose={() => setDialog(null)}>
          <label className="pd-form-field">Rating<select value={rating} onChange={(e) => setRating(e.target.value)}>{["5", "4", "3", "2", "1"].map((r) => <option key={r}>{r}</option>)}</select></label>
          <label className="pd-form-field">Optional private feedback<textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <p className="pd-info-banner">Stored privately. Nothing is automatically published.</p>
          <button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={() => run(() => api.post(`/jobs/${id}/reviews`, { rating: Number(rating), privateConcern: note.trim() || undefined }), "Private feedback saved.")}>Save feedback</button>
          <button type="button" className="pd-btn ml-2" onClick={() => setDialog(null)}>Close</button>
        </Dialog>
      )}
      {dialog === "direct" && (
        <Dialog title="Send direct offer" onClose={() => setDialog(null)}>
          <label className="pd-form-field">Professional
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              {(candidates === null || candidates.length === 0) && <option value="">{candidates === null ? "Loading…" : "No suitable professionals found"}</option>}
              {(candidates ?? []).map((c) => <option key={c.userId} value={c.userId}>{(c.kind === "PROVIDER" ? c.businessName || c.user.name : c.user.name)} · {c.kind === "PROVIDER" ? "Provider" : "Support Worker"}</option>)}
            </select>
          </label>
          <label className="pd-checkline"><input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} />I have reviewed suitability, agreed terms and necessary safety information and want to send this offer.</label>
          <button type="button" className="pd-btn pd-btn-primary" disabled={busy || !target || !approved} onClick={() => run(() => undoable(() => api.post(`/jobs/${id}/direct-offer`, { userId: target })), "Direct offer sent.")}>Send direct offer</button>
        </Dialog>
      )}
    </div>
  );
}
