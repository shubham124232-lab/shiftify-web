"use client";

// Support Coordinator request page, built to the Option A booking-flow PDF (pages 1, 2 and 4).
// Left: progress, who responded / offer sent / who's coming, support details, care notes, responses.
// Right: WHEN card, how booking works or time to accept, Manage actions. Each action calls an existing job endpoint.
import { UnavailableBadge, type Unavailable } from "@/components/jobs/Unavailable";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { Portal } from "@/components/ui/portal";
import { TierBadge } from "@/components/provider/timing";
import { JOB_CATEGORIES } from "@/lib/constants/categories";
import { shiftText } from "@/lib/schedule";
import { undoable } from "@/lib/undoable";
import { UndoBar } from "@/components/booking/UndoBar";
import { RespondBy } from "@/components/booking/RespondBy";
import { MakeOfferDialog, type OfferTermsValues } from "@/components/jobs/MakeOfferDialog";
import { CounterOfferControls, offerRateFor } from "@/components/jobs/CounterOffer";
import { CancelChoices, otherResponders, runCancel, type CancelMode } from "@/components/jobs/CancelChoices";
import { AddToCalendarButton } from "@/components/jobs/AddToCalendarButton";
import { EditDetailsCard } from "@/components/jobs/EditDetailsCard";
import { RaiseConcernDialog } from "@/components/jobs/RaiseConcernDialog";
import { RebookCandidates } from "@/components/jobs/RebookCandidates";

interface Job {
  id: string; title: string; description: string | null; category: string; urgency: string; status: string; suburb: string; state: string;
  postcode?: string | null; scheduledStartAt: string; scheduledEndAt: string | null; totalHours?: number | null;
  addressLine?: string | null; locationNotes?: string | null; riskSafetyNotes?: string | null;
  emergencyContactName?: string | null; emergencyContactPhone?: string | null; emergencyContactRelationship?: string | null;
  requestPurposeCategory?: string | null; timeFlexibility?: string | null;
  fundingType?: string | null; budgetPerHour?: number | string | null; workerConfirmedAt?: string | null; respondBy?: string | null;
  selectedApplicant?: { id: string; name: string } | null; bookedWorkerName?: string | null;
  workerPreferences?: Record<string, unknown> | null; postedBy: { id: string; name: string };
  forParticipant?: { name: string } | null; visibilityTarget?: string | null;
}
interface Application {
  id: string; applicantUserId: string; status: string; applicantRole?: string;
  unavailable?: Unavailable;
  proposedRate?: number | string | null; rate?: number | null; rating?: number | null; createdAt: string; note?: string | null;
  applicationData?: Record<string, unknown> | null;
  applicant: {
    id: string; name: string;
    workerProfile?: { rating: number | null; totalReviews: number; hourlyRate: number | string | null; suburb: string | null; state: string | null; travelRadiusKm: number | null } | null;
    providerSummary?: { businessName: string | null; ndisRegistered: boolean; rating: number | null; completedJobs: number } | null;
  };
}
type OfferTermsStored = { rate?: number | string | null; startAt?: string; endAt?: string };

const FUNDING: Record<string, string> = { SELF_MANAGED: "Self-managed NDIS · Worker sets rate", PLAN_MANAGED: "Plan-managed", NDIA_MANAGED: "NDIA-managed", PRIVATE: "Private", MIXED: "Mixed", DISCUSS: "To discuss" };
const INCIDENT_TYPES: [string, string][] = [
  ["SAFETY", "Safety"], ["NO_SHOW", "No-show"], ["MISCONDUCT", "Misconduct"], ["MISLEADING_REQUEST", "Misleading request"],
  ["HARASSMENT", "Harassment"], ["PRIVACY", "Privacy"], ["PAYMENT_DISPUTE", "Payment dispute"], ["INAPPROPRIATE_CONTENT", "Inappropriate content"], ["OTHER", "Other"],
];
const money = (v: unknown) => new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(Number(v));
const rateLabel = (v: unknown) => (v == null || v === "" ? "Rate on intake" : `${money(v)}/hr`);
const humanize = (v?: string | null) => (v ? v.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : "—");
const agoLabel = (iso: string) => {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return `${Math.max(mins, 1)} min ago`;
  const hours = Math.round(mins / 60);
  return hours < 24 ? `${hours} h ago` : new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short" });
};
const whenLabel = (job: Job) => {
  const start = new Date(job.scheduledStartAt);
  const end = job.scheduledEndAt ? new Date(job.scheduledEndAt) : null;
  const day = shiftText(job.scheduledStartAt, start.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" }));
  const time = (d: Date) => shiftText(job.scheduledStartAt, d.toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" }));
  const hours = end ? Math.round(((end.getTime() - start.getTime()) / 3600000) * 10) / 10 : null;
  return { day, range: end ? `${time(start)} – ${time(end)}` : time(start), hours };
};
// Rate the responder put forward: offer terms once offered, else their proposed rate, else their profile rate.
const rateOf = (a: Application): unknown => {
  const offer = (a.applicationData as { offerTerms?: OfferTermsStored } | null | undefined)?.offerTerms?.rate;
  return offer ?? a.rate ?? a.applicant.workerProfile?.hourlyRate ?? null;
};
const ratingLabel = (a: Application) => {
  const wp = a.applicant.workerProfile;
  const rating = a.applicant.providerSummary ? a.applicant.providerSummary.rating : wp?.rating ?? null;
  if (!rating) return "No reviews yet";
  const count = wp ? ` (${wp.totalReviews} reviews)` : "";
  return `★ ${Number(rating).toFixed(1)}${count}`;
};
const coverageOf = (a: Application) => {
  const wp = a.applicant.workerProfile;
  if (!wp?.suburb) return null;
  return `Covers ${wp.suburb}${wp.travelRadiusKm ? ` (${wp.travelRadiusKm} km)` : ""}`;
};
const isProvider = (a: Application) => a.applicantRole === "PROVIDER";
// Offer acceptance window by timing band (mirrors components/booking/offer-window.ts).
const OFFER_WINDOW_TEXT: Record<string, [string, string]> = {
  LAST_MINUTE: ["a Last Minute", "30 minutes"], URGENT: ["an Urgent", "2 hours"], SHORT_NOTICE: ["a Short Notice", "12 hours"], ROUTINE: ["a Routine", "24 hours"],
};
const roleLabel = (a: Application) => (isProvider(a) ? "Provider" : "Support Worker");
const ndisLabel = (a: Application) => (a.applicant.providerSummary?.ndisRegistered ? "NDIS registered" : null);

type Stage = "responses" | "offer" | "confirmed" | "other";
function stageFor(job: Job): Stage {
  if (job.workerConfirmedAt && (job.status === "ASSIGNED" || job.status === "CONFIRMED" || job.status === "IN_PROGRESS")) return "confirmed";
  if (job.status === "OFFERED") return "offer";
  if (job.status === "OPEN") return "responses";
  return "other";
}
const STEPS = ["Posted", "Responses", "Offer sent", "Accepted", "Shift day", "Completed"];

function Dialog({ title, onClose, wide = false, children }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
  // Escape closes any popup, as a modal should.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <Portal>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
        <div role="dialog" aria-modal="true" aria-label={title} className={`w-full ${wide ? "max-w-3xl" : "max-w-md"} rounded-2xl bg-white p-6 shadow-xl`} onClick={(e) => e.stopPropagation()}>
          <div className="mb-4 flex items-start justify-between gap-4"><h2 className="m-0 text-lg font-bold">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button></div>
          {children}
        </div>
      </div>
    </Portal>
  );
}

function Initials({ name, tone }: { name: string; tone: "dark" | "rose" | "light" }) {
  const letters = name.split(" ").map((p) => p[0] ?? "").join("").slice(0, 2).toUpperCase();
  const cls = tone === "rose" ? "bg-[#c91355] text-white" : tone === "dark" ? "bg-[#17181d] text-white" : "bg-[#f7dbe3] text-[#c91355]";
  return <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-base font-bold ${cls}`}>{letters}</span>;
}

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-[#e4e6ed] bg-white p-5 ${className}`}>{children}</section>;
}

export function CoordinatorRequestDetail({ id }: { id: string }) {
  const router = useRouter();
  const [job, setJob] = useState<Job | null>(null);
  const [apps, setApps] = useState<Application[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [offerFor, setOfferFor] = useState<Application | null>(null);
  const [offerUndo, setOfferUndo] = useState(false);
  const [sort, setSort] = useState<"best" | "rate" | "rating">("best");
  const [dialog, setDialog] = useState<null | "cancel" | "close" | "incident" | "compare" | "block" | "concern">(null);
  const [profileFor, setProfileFor] = useState<Application | null>(null);
  const [blockChoice, setBlockChoice] = useState<"messages" | "profile" | "report">("messages");
  const [reportText, setReportText] = useState("");
  const [note, setNote] = useState("");
  const [cancelMode, setCancelMode] = useState<CancelMode>("CANCEL");
  const [incidentType, setIncidentType] = useState("SAFETY");
  // One conversation per responder (D-c style pair), opened from the "Message" buttons.
  const [msgFor, setMsgFor] = useState<Application | null>(null);
  const [thread, setThread] = useState<{ id: string; senderId: string; senderName: string; body: string; createdAt: string }[]>([]);
  const [msgDraft, setMsgDraft] = useState("");
  const loadThread = (a: Application) =>
    api.get<{ messages: typeof thread }>(`/jobs/${id}/messages?with=${a.applicantUserId}`).then((r) => setThread(r.messages ?? [])).catch(() => setThread([]));
  const openMessage = (a: Application) => { setMsgFor(a); setMsgDraft(""); setThread([]); void loadThread(a); };

  const load = useCallback(async () => {
    try {
      const r = await api.get<{ job: Job }>(`/jobs/${id}`);
      if (r.job.status === "DRAFT") { router.replace(`/jobs/post?draft=${id}`); return; }
      setJob(r.job);
      // One retry: the first responses call can fail while the session token is refreshing. A failure is shown, never an empty list.
      const fetchApps = () => api.get<{ applications: Application[] }>(`/jobs/${id}/applications`);
      const a = await fetchApps().catch(() => new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)).then(() => fetchApps()).catch(() => null));
      if (a === null) setError("Responses could not be loaded. Refresh the page to try again.");
      else { setApps(a.applications ?? []); }
    } catch (e) { setError(e instanceof Error ? e.message : "Request unavailable"); }
  }, [id, router]);
  useEffect(() => { void load(); }, [load]);

  async function run(fn: () => Promise<unknown>, done: string) {
    setBusy(true); setError(null);
    try { await fn(); setDialog(null); setNote(""); setToast(done); await load(); }
    catch (e) { setError(e instanceof ApiError || e instanceof Error ? e.message : "That didn't work"); }
    finally { setBusy(false); }
  }

  if (error && !job) return (
    <div className="p-6"><h1 className="text-xl font-bold">Request unavailable</h1><p className="text-sm text-slate-500">{error}</p><Link href="/jobs/my" className="text-sm text-[#c91355]">Back to requests</Link></div>
  );
  if (!job) return <div className="p-6 text-sm text-slate-500">Loading…</div>;

  const stage = stageFor(job);
  const live = apps.filter((a) => !["WITHDRAWN", "DECLINED"].includes(a.status));
  const offered = apps.find((a) => a.applicantUserId === job.selectedApplicant?.id && a.status === "SELECTED") ?? apps.find((a) => a.status === "SELECTED");
  const others = live.filter((a) => a.id !== offered?.id);
  const confirmedApp = apps.find((a) => a.applicantUserId === job.selectedApplicant?.id);
  // Confirmed view lists every response, the booked one first.
  const confirmedList = [...apps].sort((x, y) => (x.id === confirmedApp?.id ? -1 : y.id === confirmedApp?.id ? 1 : 0));
  const when = whenLabel(job);
  const category = JOB_CATEGORIES.find((c) => c.value === job.category)?.label ?? job.category;
  const tasks = Array.isArray(job.workerPreferences?.requirements) ? (job.workerPreferences!.requirements as string[]) : [];
  const stageIdx = stage === "responses" ? 1 : stage === "offer" ? 2 : stage === "confirmed" ? 4 : 1;

  const sorted = [...live].sort((x, y) => {
    if (!x.unavailable !== !y.unavailable) return x.unavailable ? 1 : -1; // booked applicants go last
    if (sort === "rate") return Number(rateOf(x) ?? Infinity) - Number(rateOf(y) ?? Infinity);
    if (sort === "rating") return Number(x.applicant.workerProfile?.rating ?? x.applicant.providerSummary?.rating ?? 0) > Number(y.applicant.workerProfile?.rating ?? y.applicant.providerSummary?.rating ?? 0) ? -1 : 1;
    return 0;
  });

  // Share of the respond-by window still left, for the offer countdown bar.
  const offerSentAt = (offered?.applicationData as { offerSentAt?: string } | null | undefined)?.offerSentAt;
  const remainingPct = offerSentAt && job.respondBy
    ? Math.max(0, Math.min(100, ((new Date(job.respondBy).getTime() - Date.now()) / (new Date(job.respondBy).getTime() - new Date(offerSentAt).getTime())) * 100))
    : 0;

  const statusChip = stage === "confirmed"
    ? <span className="rounded-full bg-[#e3f5f0] px-4 py-2 text-sm font-semibold text-[#17805f]">● Confirmed</span>
    : stage === "offer"
      ? <span className="rounded-full bg-[#fbe6ee] px-4 py-2 text-sm font-semibold text-[#c91355]">● Offer sent · waiting to accept</span>
      : <span className="rounded-full bg-[#fff3e0] px-4 py-2 text-sm font-semibold text-[#b45309]">● {live.length} responses · choose who to offer</span>;


  return (
    <div className="mx-auto max-w-[1200px] space-y-5 p-6">
      <Link href="/jobs/my" className="text-sm text-[#c91355]">← Requests &amp; Responses</Link>
      {toast && <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{toast}</p>}
      {error && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {job.status === "CANCELLED" && <RebookCandidates jobId={job.id} onBooked={() => { setToast("Booked with the applicant you chose."); void load(); }} />}
      {offerUndo && (
        <UndoBar
          message={offered?.applicantRole === "PROVIDER" ? `Booked with ${offered.applicant.name}.` : `Offer sent to ${offered?.applicant.name ?? "the worker"}.`}
          endpoint={`/jobs/${job.id}/undo-offer`}
          onDone={() => setOfferUndo(false)}
          onUndone={() => { setOfferUndo(false); setToast("Offer withdrawn."); void load(); }}
        />
      )}

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="mb-3 flex flex-wrap gap-2"><TierBadge urgency={job.urgency} />{job.status === "OPEN" && job.visibilityTarget?.startsWith("PAUSED:") && <span className="rounded-full bg-[#fff4e0] px-3 py-1 text-xs font-semibold text-[#8a5a00]">Paused · not taking new responses</span>}<span className="rounded-full bg-[#e7ebf7] px-3 py-1 text-xs font-semibold text-[#3d4f8a]">{category}</span></div>
            <h1 className="m-0 text-3xl font-extrabold text-[#17181d]">{job.title}</h1>
            <p className="m-0 mt-2 text-sm text-slate-500">Posted by <strong className="text-[#17181d]">{job.postedBy.name}</strong> · {when.day}, {when.range} · {job.suburb}</p>
          </div>
          {statusChip}
        </div>
        <ol className="mt-6 grid grid-cols-3 gap-3 text-sm sm:grid-cols-6">
          {STEPS.map((s, i) => (
            <li key={s} className={`border-t-4 pt-2 ${i < stageIdx ? "border-[#17805f] text-[#17805f]" : i === stageIdx ? "border-[#c91355] font-semibold text-[#c91355]" : "border-[#e4e6ed] text-slate-400"}`}>
              {i < stageIdx ? "✓ " : ""}{s === "Responses" ? `Responses (${live.length})` : s}
            </li>
          ))}
        </ol>
      </Card>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          {stage === "responses" && (
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="m-0 text-xl font-bold">Who responded <span className="text-slate-400">({live.length})</span></h2>
                  <p className="m-0 mt-1 text-sm text-slate-500">Check each profile, then make an offer. Accepting the offer confirms the booking.</p>
                </div>
                {live.length >= 2 && <button type="button" onClick={() => setDialog("compare")} className="rounded-lg border border-[#d8dce6] px-4 py-2 text-sm">Compare</button>}
              </div>
              <label className="mt-4 flex items-center gap-2 text-sm">Sort by
                <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="rounded-lg border border-[#d8dce6] px-3 py-2">
                  <option value="best">Best match</option><option value="rate">Lowest rate</option><option value="rating">Highest rating</option>
                </select>
              </label>
              <ul className="mt-4 space-y-3 p-0">
                {sorted.map((a, i) => (
                  <li key={a.id} className={`flex flex-wrap items-center gap-4 rounded-xl border p-4 ${i === 0 ? "border-2 border-[#c91355]" : "border-[#e4e6ed]"} ${a.unavailable ? "bg-slate-50 opacity-60" : ""}`}>
                    <Initials name={a.applicant.name} tone={i === 0 ? "rose" : isProvider(a) ? "dark" : "light"} />
                    <div className="min-w-0 flex-1 basis-48">
                      <div className="flex flex-wrap items-center gap-2"><strong className="text-base">{a.applicant.name}</strong><UnavailableBadge reason={a.unavailable} />
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{roleLabel(a)}</span>
                        {ndisLabel(a) && <span className="rounded-full bg-[#e3f5f0] px-2 py-0.5 text-xs font-semibold text-[#17805f]">{ndisLabel(a)}</span>}
                        {i === 0 && !a.unavailable && <span className="rounded-full bg-[#fbe6ee] px-2 py-0.5 text-xs font-semibold text-[#c91355]">Best match</span>}
                      </div>
                      {isProvider(a) && a.applicant.providerSummary?.businessName && <p className="m-0 mt-1 text-sm text-slate-500">{a.applicant.providerSummary.businessName}</p>}
                      <p className="m-0 mt-1 text-sm text-slate-500">{[ratingLabel(a), rateLabel(rateOf(a)), coverageOf(a), `Responded ${agoLabel(a.createdAt)}`].filter(Boolean).join(" · ")}</p>
                      <CounterOfferControls jobId={id} app={a} postedRate={job.budgetPerHour} jobOpen={job.status === "OPEN"} onDone={(m) => { setToast(m); void load(); }} />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={busy || !!a.unavailable} onClick={() => setOfferFor(a)} className={`rounded-lg px-4 py-2 text-sm font-semibold ${i === 0 ? "bg-[#c91355] text-white" : "border border-[#c91355] text-[#c91355]"}`}>Make offer</button>
                      {/* Approved PDF: worker cards offer Message, Provider cards View profile. */}
                      {isProvider(a)
                        ? <button type="button" onClick={() => setProfileFor(a)} className="rounded-lg border border-[#d8dce6] px-4 py-2 text-sm">View profile</button>
                        : <>
                            <Link href={`/profile/${a.applicantUserId}`} className="rounded-lg border border-[#d8dce6] px-4 py-2 text-sm">View profile</Link>
                            <button type="button" data-messaging-ui onClick={() => openMessage(a)} className="rounded-lg border border-[#d8dce6] px-4 py-2 text-sm">Message</button>
                          </>}
                    </div>
                  </li>
                ))}
              </ul>
              {live.length === 0 && <p className="mt-4 text-sm text-slate-500">No responses yet.</p>}
              <p className="m-0 mt-4 rounded-lg bg-[#f4f5f8] p-3 text-sm text-slate-600">One offer at a time. For {OFFER_WINDOW_TEXT[job.urgency]?.[0] ?? "this"} request they have <strong>{OFFER_WINDOW_TEXT[job.urgency]?.[1] ?? "until the offer deadline"}</strong> to accept. If they decline or time runs out, the others are still here to offer next.</p>
            </Card>
          )}

          {stage === "offer" && offered && (
            <Card className="border-2 border-[#c91355]">
              <p className="m-0 text-xs font-bold uppercase tracking-wider text-[#c91355]">Offer sent</p>
              <div className="mt-3 flex flex-wrap items-center gap-4">
                <Initials name={offered.applicant.name} tone="rose" />
                <div className="min-w-[160px] flex-1"><strong className="text-lg">{offered.applicant.name}</strong>
                  <p className="m-0 text-sm text-slate-500">{[ratingLabel(offered), rateLabel(rateOf(offered)), coverageOf(offered)].filter(Boolean).join(" · ")}</p></div>
                <div className="shrink-0 text-right"><p className="m-0 text-xs uppercase text-slate-500">Respond by</p>
                  <RespondBy deadline={job.respondBy} className="text-2xl font-extrabold" /></div>
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-[#f7dbe3]"><div className="h-2 rounded-full bg-[#c91355]" style={{ width: `${remainingPct}%` }} /></div>
              <p className="m-0 mt-4 text-sm text-slate-600">When {offered.applicant.name.split(" ")[0]} accepts, the booking is confirmed straight away and they get the address and care notes.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" data-messaging-ui onClick={() => openMessage(offered)} className="rounded-lg bg-[#c91355] px-4 py-2 text-sm font-semibold text-white">Message {offered.applicant.name.split(" ")[0]}</button>
                <button type="button" disabled={busy} onClick={() => run(() => api.patch(`/jobs/${id}/withdraw-offer`, {}), "Offer withdrawn.")} className="rounded-lg border border-[#d8dce6] px-4 py-2 text-sm">Withdraw offer</button>
              </div>
            </Card>
          )}

          {stage === "offer" && others.length > 0 && (
            <Card>
              <h2 className="m-0 text-xl font-bold">Other responses <span className="text-slate-400">({others.length})</span></h2>
              <p className="m-0 mt-1 text-sm text-slate-500">Kept as backup. You can offer to one of them if the first worker declines or time runs out.</p>
              <ul className="mt-4 space-y-2 p-0">
                {others.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#e4e6ed] p-3">
                    <div><strong>{a.applicant.name}</strong> <span className="text-sm text-slate-500">· {roleLabel(a)}</span>
                      <p className="m-0 mt-1 text-sm text-slate-500">{[ratingLabel(a), ndisLabel(a), rateLabel(rateOf(a))].filter(Boolean).join(" · ")}</p></div>
                    <span className="shrink-0 text-sm text-slate-500">Waiting</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {stage === "confirmed" && confirmedApp && (
            <Card>
              <h2 className="m-0 text-sm font-bold uppercase tracking-wider text-slate-500">Who&apos;s coming</h2>
              <div className="mt-3 flex flex-wrap items-center gap-4">
                <Initials name={confirmedApp.applicant.name} tone="rose" />
                <div className="min-w-[160px] flex-1"><strong className="text-lg">{confirmedApp.applicant.name}</strong>
                  <p className="m-0 text-sm text-slate-500">{[ratingLabel(confirmedApp), rateLabel(rateOf(confirmedApp)), coverageOf(confirmedApp)].filter(Boolean).join(" · ")}</p></div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" data-messaging-ui onClick={() => openMessage(confirmedApp)} className="rounded-lg bg-[#c91355] px-4 py-2 text-sm font-semibold text-white">Message</button>
                  <button type="button" onClick={() => setProfileFor(confirmedApp)} className="rounded-lg border border-[#d8dce6] px-4 py-2 text-sm">View profile</button>
                </div>
              </div>
            </Card>
          )}

          <Card>
            <p className="m-0 text-xs font-bold uppercase tracking-wider text-slate-500">Support details</p>
            <div className="mt-3 rounded-xl bg-[#f4f5f8] p-4">
              <p className="m-0 text-xs uppercase text-slate-500">Tasks</p>
              <p className="m-0 mt-1 font-semibold">{tasks.length ? tasks.join(" · ") : category}</p>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
              <div><p className="m-0 text-xs uppercase text-slate-500">Reason</p><p className="m-0 mt-1">{humanize(job.requestPurposeCategory)}</p></div>
              <div><p className="m-0 text-xs uppercase text-slate-500">Time flexibility</p><p className="m-0 mt-1">{humanize(job.timeFlexibility)}</p></div>
              <div><p className="m-0 text-xs uppercase text-slate-500">Where</p><p className="m-0 mt-1">{job.suburb}, {job.state}</p></div>
              <div><p className="m-0 text-xs uppercase text-slate-500">Funding &amp; rate</p><p className="m-0 mt-1">{FUNDING[job.fundingType ?? ""] ?? "To discuss"}</p></div>
            </div>
          </Card>

          {stage === "confirmed" && (
            <section className="rounded-2xl border border-[#f5c2d1] bg-[#fff5f7] p-5">
              <div className="flex items-start justify-between"><h2 className="m-0 text-lg font-bold">Care &amp; safety notes</h2>
                <span className="text-xs font-semibold text-[#c91355]">Private · confirmed parties only</span></div>
              <p className="m-0 mt-1 text-sm text-slate-600">Read these before the shift starts.</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-white p-4">
                  <p className="m-0 text-xs uppercase text-slate-500">Risk &amp; safety</p>
                  <p className="m-0 mt-1 whitespace-pre-wrap text-sm">{job.riskSafetyNotes || "No care or safety notes added."}</p>
                </div>
                <div className="rounded-xl bg-white p-4">
                  <p className="m-0 text-xs uppercase text-slate-500">Emergency contact</p>
                  {job.emergencyContactName ? (<>
                    <p className="m-0 mt-1 text-sm">{job.emergencyContactName}{job.emergencyContactRelationship ? ` (${job.emergencyContactRelationship})` : ""}</p>
                    {job.emergencyContactPhone && <p className="m-0 mt-1 text-lg font-bold text-[#c91355]">{job.emergencyContactPhone}</p>}
                  </>) : <p className="m-0 mt-1 text-sm">Not added.</p>}
                </div>
              </div>
            </section>
          )}

          {stage === "confirmed" && (
            <Card>
              <div className="flex items-center justify-between gap-3">
                <h2 className="m-0 text-xl font-bold">Responses <span className="text-slate-400">({confirmedList.length})</span></h2>
                {confirmedList.length >= 2 && <button type="button" onClick={() => setDialog("compare")} className="rounded-lg border border-[#d8dce6] px-4 py-2 text-sm">Compare</button>}
              </div>
              <ul className="mt-4 space-y-2 p-0">
                {confirmedList.map((a) => {
                  const booked = a.id === confirmedApp?.id;
                  return (
                    <li key={a.id} className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${booked ? "border-[#9fd9c6] bg-[#f3fbf8]" : "border-[#e4e6ed]"}`}>
                      <div><strong>{a.applicant.name}</strong> <span className="text-sm text-slate-500">· {roleLabel(a)}</span>
                        <p className="m-0 mt-1 text-sm text-slate-500">{[ratingLabel(a), rateLabel(rateOf(a))].filter(Boolean).join(" · ")}</p></div>
                      {booked
                        ? <span className="shrink-0 rounded-full bg-[#17805f] px-3 py-1 text-xs font-semibold text-white">Confirmed</span>
                        : <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-500">Request filled</span>}
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </div>

        <div className="space-y-5">
          <section className="rounded-2xl bg-[#17181d] p-5 text-white">
            <p className="m-0 text-xs uppercase tracking-wider text-slate-300">When</p>
            <p className="m-0 mt-1 text-3xl font-extrabold">{when.day}</p>
            <p className="m-0 mt-1 text-base">{when.range}{when.hours != null ? ` · ${when.hours} hours` : ""}</p>
            <p className="m-0 mt-4 text-xs uppercase tracking-wider text-slate-300">Where</p>
            <p className="m-0 mt-1 text-sm">{stage === "confirmed"
              ? (job.addressLine || job.locationNotes || "Private address / meeting instructions")
              : `${job.suburb}, ${job.state} · Exact address shared after booking`}</p>
            {stage === "confirmed" && (
              <div className="mt-4 rounded-xl bg-white p-1"><AddToCalendarButton id={job.id} title={job.title} start={job.scheduledStartAt} end={job.scheduledEndAt} suburb={job.suburb} /></div>
            )}
          </section>

          {stage === "offer" && (
            <Card><h2 className="m-0 text-base font-bold">Time to accept</h2>
              <p className="m-0 mt-2 text-sm text-slate-600">Last Minute 30 min · Urgent 2 h · Short Notice 12 h · Routine 24 h. Never later than the shift start.</p></Card>
          )}
          {stage === "responses" && (
            <Card><h2 className="m-0 text-base font-bold">How booking works</h2>
              <ol className="m-0 mt-3 space-y-2 pl-5 text-sm"><li>Request posted</li><li><strong>You make an offer</strong></li><li>They accept, and the booking is confirmed</li></ol></Card>
          )}
          {stage === "confirmed" && (
            <Card><p className="m-0 text-3xl font-extrabold text-[#c91355]">0%</p><p className="m-0 mt-1 font-semibold">Shiftify commission</p>
              <p className="m-0 mt-1 text-sm text-slate-600">Payment is arranged directly between you and the worker at the agreed rate. Invoices here are a shared record only.</p></Card>
          )}

          <Card>
            <h2 className="m-0 text-base font-bold">Manage</h2>
            <div className="mt-3 space-y-2">
              <EditDetailsCard job={{ ...job, totalHours: job.totalHours ?? null }} onSaved={() => void load()} buttonLabel="Edit request" compact />
              {stage === "responses" && (job.visibilityTarget?.startsWith("PAUSED:")
                ? <button type="button" disabled={busy} onClick={() => run(() => api.patch(`/jobs/${id}/resume`, {}), "Request resumed. New responses are open again.")} className="w-full rounded-lg border border-[#d8dce6] px-4 py-2 text-left text-sm">Resume new responses</button>
                : <button type="button" disabled={busy} onClick={() => run(() => api.patch(`/jobs/${id}/pause`, {}), "New responses paused. Current responses stay.")} className="w-full rounded-lg border border-[#d8dce6] px-4 py-2 text-left text-sm">Pause new responses</button>
              )}
              {stage === "confirmed" && (<>
                <button type="button" onClick={() => setDialog("close")} className="w-full rounded-lg border border-[#d8dce6] px-4 py-2 text-left text-sm">Save outcome &amp; close connection</button>
                <button type="button" onClick={() => { setBlockChoice("messages"); setReportText(""); setDialog("block"); }} className="w-full rounded-lg border border-[#d8dce6] px-4 py-2 text-left text-sm">Block or limit contact</button>
                <button type="button" onClick={() => setDialog("incident")} className="w-full rounded-lg border border-[#d8dce6] px-4 py-2 text-left text-sm">Flag an incident</button>
                {/* Server rule: concerns apply to a confirmed booking with a Provider, before support starts. */}
                {job.status === "ASSIGNED" && confirmedApp && isProvider(confirmedApp) && (
                  <button type="button" onClick={() => setDialog("concern")} className="w-full rounded-lg border border-[#d8dce6] px-4 py-2 text-left text-sm">Raise a concern</button>
                )}
              </>)}
              <button type="button" onClick={() => { setNote(""); setCancelMode(["OFFERED", "ASSIGNED"].includes(job.status) ? "OTHER" : "REPOST"); setDialog("cancel"); }} className="w-full rounded-lg bg-[#fbe6ee] px-4 py-2 text-sm font-semibold text-[#b91c1c]">Cancel request</button>
            </div>
          </Card>
        </div>
      </div>

      {offerFor && (
        <MakeOfferDialog
          applicantName={offerFor.applicant.name}
          postedStart={job.scheduledStartAt}
          postedEnd={job.scheduledEndAt ?? job.scheduledStartAt}
          postedRate={job.budgetPerHour ?? null}
          proposedStartAt={(offerFor.applicationData as { proposedStartAt?: string } | null | undefined)?.proposedStartAt ?? null}
          proposedEndAt={(offerFor.applicationData as { proposedEndAt?: string } | null | undefined)?.proposedEndAt ?? null}
          proposedRate={offerRateFor(offerFor)}
          busy={busy}
          onClose={() => setOfferFor(null)}
          onConfirm={(terms: OfferTermsValues) => {
            const target = offerFor;
            setOfferFor(null);
            void undoable(() => api.patch(`/jobs/${id}/applications/${target.id}/select`, terms))
              .then(() => { setOfferUndo(true); return load(); })
              .catch((e: unknown) => setError(e instanceof Error ? e.message : "That didn't work"));
          }}
        />
      )}

      {profileFor && (
        <Dialog title={profileFor.applicant.name} onClose={() => setProfileFor(null)}>
          <dl className="m-0 space-y-2 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-slate-500">Role</dt><dd className="m-0 font-semibold">{roleLabel(profileFor)}</dd></div>
            {profileFor.applicant.providerSummary?.businessName && <div className="flex justify-between gap-4"><dt className="text-slate-500">Business</dt><dd className="m-0 font-semibold">{profileFor.applicant.providerSummary.businessName}</dd></div>}
            {ndisLabel(profileFor) && <div className="flex justify-between gap-4"><dt className="text-slate-500">NDIS</dt><dd className="m-0 font-semibold">{ndisLabel(profileFor)}</dd></div>}
            <div className="flex justify-between gap-4"><dt className="text-slate-500">Rating</dt><dd className="m-0 font-semibold">{ratingLabel(profileFor)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-slate-500">Rate</dt><dd className="m-0 font-semibold">{rateLabel(rateOf(profileFor))}</dd></div>
            {coverageOf(profileFor) && <div className="flex justify-between gap-4"><dt className="text-slate-500">Coverage</dt><dd className="m-0 font-semibold">{coverageOf(profileFor)}</dd></div>}
            <div className="flex justify-between gap-4"><dt className="text-slate-500">Responded</dt><dd className="m-0 font-semibold">{agoLabel(profileFor.createdAt)}</dd></div>
            {profileFor.note && <div className="gap-4 pt-1"><dt className="text-slate-500">Their note</dt><dd className="m-0 mt-1">{profileFor.note}</dd></div>}
          </dl>
          <div className="mt-5 flex justify-end">
            <Link href={`/profile/${profileFor.applicant.id}`} className="rounded-lg border border-[#d8dce6] px-4 py-2 text-sm">Open full profile</Link>
          </div>
        </Dialog>
      )}
      {dialog === "block" && confirmedApp && (
        <Dialog title="Block or limit contact" onClose={() => setDialog(null)}>
          <div className="space-y-3 text-sm">
            {([
              ["messages", "Block messages", "They can no longer message you. They can still see your profile."],
              ["profile", "Hide profile from this user", "Your profile is hidden from them. Existing messages stay."],
              ["report", "Report and block", "Blocks messages and hides your profile, and flags the concern to Shiftify."],
            ] as const).map(([v, l, help]) => (
              <label key={v} className="flex cursor-pointer gap-3 rounded-xl border border-[#e4e6ed] p-3">
                <input type="radio" name="block-choice" className="mt-1" checked={blockChoice === v} onChange={() => setBlockChoice(v)} />
                <span><span className="block font-semibold">{l}</span><span className="block text-slate-500">{help}</span></span>
              </label>
            ))}
          </div>
          {blockChoice === "report" && (
            <textarea value={reportText} onChange={(e) => setReportText(e.target.value)} rows={3} className="mt-3 w-full rounded-lg border border-[#d8dce6] p-3 text-sm" placeholder="What is the concern? (optional)" />
          )}
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={() => setDialog(null)} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>
            <button type="button" disabled={busy} onClick={() => run(() => api.post(`/users/blocks`, { blockedUserId: confirmedApp.applicant.id, blockMessages: blockChoice !== "profile", hideProfile: blockChoice !== "messages", reportReason: blockChoice === "report" ? (reportText.trim() || "Reported from a support request") : undefined }), "Contact limited.")} className="rounded-lg bg-[#c91355] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Confirm</button>
          </div>
        </Dialog>
      )}
      {dialog === "compare" && (
        <Dialog title="Compare responses" wide onClose={() => setDialog(null)}>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead><tr className="border-b border-[#e4e6ed] text-xs uppercase text-slate-500">
                <th className="py-2 pr-3">Name</th><th className="py-2 pr-3">Role</th><th className="py-2 pr-3">Rate</th><th className="py-2 pr-3">Rating</th><th className="py-2 pr-3">Coverage</th><th className="py-2 pr-3">Status</th>
              </tr></thead>
              <tbody>
                {(stage === "confirmed" ? confirmedList : live).map((a) => (
                  <tr key={a.id} className="border-b border-[#f0f1f5] align-top">
                    <td className="py-2 pr-3 font-semibold">{a.applicant.name}</td>
                    <td className="py-2 pr-3">{roleLabel(a)}</td>
                    <td className="py-2 pr-3">{rateLabel(rateOf(a))}</td>
                    <td className="py-2 pr-3">{ratingLabel(a)}</td>
                    <td className="py-2 pr-3">{coverageOf(a) ?? ndisLabel(a) ?? "—"}</td>
                    <td className="py-2 pr-3">{a.id === confirmedApp?.id ? "Confirmed" : stage === "confirmed" ? "Request filled" : a.status === "SELECTED" ? "Offer sent" : "Waiting"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Dialog>
      )}
      {msgFor && (
        <Dialog title={`Message ${msgFor.applicant.name}`} onClose={() => setMsgFor(null)}>
          <div className="max-h-[300px] space-y-2 overflow-y-auto">
            {thread.length === 0 ? <p className="m-0 text-sm text-slate-500">No messages yet. This conversation stays linked to the request.</p> : thread.map((m) => {
              const theirs = m.senderId === msgFor.applicantUserId;
              return (
                <div key={m.id} className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${theirs ? "bg-[#f5f6f9]" : "ml-auto bg-[#fff0f5]"}`}>
                  {m.body}<small className="mt-1 block text-[11px] text-slate-500">{theirs ? m.senderName : "You"} · {new Date(m.createdAt).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</small>
                </div>
              );
            })}
          </div>
          <form className="mt-4 flex gap-2" onSubmit={(e) => {
            e.preventDefault(); const body = msgDraft.trim(); const a = msgFor; if (!body) return;
            void run(async () => { await api.post(`/jobs/${id}/messages`, { body, counterpartUserId: a.applicantUserId }); setMsgDraft(""); await loadThread(a); }, "Message sent.");
          }}>
            <input aria-label="Message" required maxLength={1200} value={msgDraft} onChange={(e) => setMsgDraft(e.target.value)} placeholder="Write a message" className="h-10 flex-1 rounded-lg border border-[#d8dce6] px-3 text-sm" />
            <button disabled={busy} className="rounded-lg bg-[#c91355] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Send</button>
          </form>
        </Dialog>
      )}
      {dialog === "concern" && (
        <RaiseConcernDialog jobId={id} onClose={() => setDialog(null)}
          onRaised={() => { setToast("Concern sent to the Provider."); void load(); }}
          onFlagIncident={() => { setNote(""); setIncidentType("SAFETY"); setDialog("incident"); }} />
      )}
      {dialog === "incident" && (
        <Dialog title="Flag an incident" onClose={() => setDialog(null)}>
          <p className="m-0 mb-3 text-sm text-slate-500">Describe what happened. Only the parties on this request can see it.</p>
          <label className="block text-sm">Type
            <select value={incidentType} onChange={(e) => setIncidentType(e.target.value)} className="mt-1 w-full rounded-lg border border-[#d8dce6] px-3 py-2">
              {INCIDENT_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} className="mt-3 w-full rounded-lg border border-[#d8dce6] p-3 text-sm" placeholder="What happened?" />
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={() => setDialog(null)} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>
            <button type="button" disabled={busy} onClick={() => run(() => api.post(`/jobs/${id}/incidents`, { category: incidentType, description: note.trim() || undefined }), "Incident flagged.")} className="rounded-lg bg-[#c91355] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Flag incident</button>
          </div>
        </Dialog>
      )}
      {dialog === "cancel" && (
        <Dialog title="Cancel this request?" onClose={() => setDialog(null)}>
          <p className="m-0 text-sm text-slate-600">Choose what happens next.</p>
          <CancelChoices mode={cancelMode} onChange={setCancelMode} canChooseOther={["OFFERED", "ASSIGNED"].includes(job.status)} others={otherResponders(apps, job.selectedApplicant?.id)} />
          <label className="mt-3 block text-sm text-slate-600">Reason (optional)
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-[#d8dce6] p-3 text-sm" /></label>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={() => setDialog(null)} className="rounded-lg border px-4 py-2 text-sm">Keep request</button>
            <button type="button" disabled={busy} onClick={() => run(async () => {
              const draftId = await runCancel(cancelMode, id, note);
              if (draftId) router.push(`/jobs/post?draft=${draftId}`);
            }, cancelMode === "OTHER" ? "Booking cancelled. The request is open again: choose someone from the responses." : cancelMode === "REPOST" ? "Request cancelled. Opening the copy to review and post." : "Request cancelled.")} className="rounded-lg bg-[#b91c1c] px-4 py-2 text-sm font-semibold text-white">{cancelMode === "OTHER" ? "Cancel and reopen" : cancelMode === "REPOST" ? "Cancel and repost" : "Cancel request"}</button>
          </div>
        </Dialog>
      )}
      {dialog === "close" && (
        <Dialog title="Close this connection?" onClose={() => setDialog(null)}>
          <p className="m-0 text-sm text-slate-600">This saves the outcome and closes the connection. The support record is kept.</p>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={() => setDialog(null)} className="rounded-lg border px-4 py-2 text-sm">Not yet</button>
            <button type="button" disabled={busy} onClick={() => run(() => api.patch(`/jobs/${id}/close-connection`, {}), "Connection closed.")} className="rounded-lg bg-[#c91355] px-4 py-2 text-sm font-semibold text-white">Close connection</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
