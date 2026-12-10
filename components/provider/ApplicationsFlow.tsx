"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Zap, Clock, CalendarDays, ShieldCheck, X, Check, LayoutGrid } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Portal } from "@/components/ui/portal";
import { JOB_CATEGORIES } from "@/lib/constants/categories";
import { CounterOfferControls } from "@/components/jobs/CounterOffer";
import { offerStageOf, type JobSummary, type StaffingSummary } from "@/lib/api/dashboard";
import { RespondBy } from "@/components/booking/RespondBy";
import { UndoBar } from "@/components/booking/UndoBar";
import { offerDeadline } from "@/components/booking/offer-window";
import { FeaturedShiftFlow } from "@/components/provider/PromotionFlows";
import { ProviderStaffingWizard } from "@/components/jobs/post/ProviderStaffingWizard";
import type { PostingTier } from "@/lib/types/posting";
import { PROVIDER_TIERS } from "@/components/provider/timing";
import { ApplicantDocuments } from "@/components/jobs/ApplicantDocuments";
import { PROVIDER_EXTRAS } from "@/lib/feature-flags";
import { shiftText } from "@/lib/schedule";

// Applicant as returned by GET /jobs/:id/applications (poster view).
interface Applicant {
  id: string; applicantUserId: string; status: string; createdAt: string; updatedAt?: string;
  applicationData?: Record<string, unknown> | null;
  proposedRate?: number | string | null; availabilityType?: string | null; note?: string | null;
  applicant: {
    id: string; name: string; phoneVerified?: boolean;
    documents?: { docType: string; expiryDate: string | null }[];
    workerProfile?: { hourlyRate: number | string | null; servicesOffered: string[] | null; experienceLevel: string | null; suburb?: string | null; state?: string | null; travelRadiusKm?: number | null } | null;
    providerProfile?: { businessName?: string | null; coreServices: string[] | null } | null;
  };
}

export type ApplicationsScreen = "manage" | "sent" | "replacement" | "applications" | "compare" | "offer" | "profile" | "team" | "teamIntro" | "offers" | "activity" | "direct" | "cancel" | "cancelled";

interface TeamMember { key: string; name: string; branch: string | null; status: string; skills?: string[] }

const MEMBER_STATUS: Record<string, string> = { AVAILABLE: "Available", ON_SHIFT: "On shift", INVITED: "Invited", NOT_SET: "Not set", VERIFIED: "Verified" };

const URGENCY: Record<string, { label: string; cls: string; icon: ReactNode }> = Object.fromEntries(
  PROVIDER_TIERS.map((t) => [t.key, { label: t.label, cls: `pd-badge ${t.badge}`, icon: <t.icon /> }]),
);
const STATUS_LABEL: Record<string, string> = { OPEN: "Live", CONFIRMED: "Confirmed", COMPLETED: "Completed", DRAFT: "Draft", CANCELLED: "Cancelled", EXPIRED: "Expired", PAUSED: "Paused" };

const categoryLabel = (v: string) => JOB_CATEGORIES.find((c) => c.value === v)?.label ?? v;
const initials = (n: string) => n.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?";
const money = (v: number | string | null | undefined) => (v === null || v === undefined || v === "" || isNaN(Number(v))) ? null : `$${Number(v).toFixed(2)}`;
const fmtDate = (iso: string) => shiftText(iso, new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short" }));
const fmtTime = (d: Date) => d.toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" }).toLowerCase();

// Server-computed capabilities for the acting Provider on this request (display only; the API re-checks).
function can(job: { viewerCapabilities?: string[] } | null | undefined, cap: string): boolean {
  return !!job?.viewerCapabilities?.includes(cap);
}

function rateOf(a: Applicant) { return money(a.proposedRate) ?? money(a.applicant.workerProfile?.hourlyRate); }
function servicesOf(a: Applicant): string[] { return a.applicant.workerProfile?.servicesOffered ?? a.applicant.providerProfile?.coreServices ?? []; }
function documentsOf(a: Applicant): string {
  const n = a.applicant.documents?.length ?? 0;
  return n === 0 ? "Not provided" : `${n} submitted`;
}

const pill = "rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600";

function Modal({ title, subtitle, onClose, footer, children, wide }: { title: string; subtitle?: string; onClose: () => void; footer: ReactNode; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <Portal>
    <div className="pd-modal-backdrop" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className={cn("pd-modal", wide && "pd-modal-wide")} onClick={(e) => e.stopPropagation()}>
        <div className="pd-modal-head">
          <div>
            <h2>{title}</h2>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X className="h-5 w-5" /></button>
        </div>
        <div className="pd-modal-body">{children}</div>
        <div className="pd-modal-foot">{footer}</div>
      </div>
    </div>
    </Portal>
  );
}

function Avatar({ name, large }: { name: string; large?: boolean }) {
  return <span className={`flex ${large ? "h-14 w-14 text-base" : "h-11 w-11 text-sm"} shrink-0 items-center justify-center rounded-full bg-brand-50 font-bold text-brand-600`}>{initials(name)}</span>;
}

// Provider dashboard: Worker applications → Compare / Profile / Review offer, plus Manage staffing request.
export function ApplicationsFlow({ job, start = "applications", onClose, onViewDetails }: { job: JobSummary; start?: ApplicationsScreen; onClose: () => void; onViewDetails?: () => void }) {
  const router = useRouter();
  const [screen, setScreen] = useState<ApplicationsScreen>(start);
  const [featuring, setFeaturing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [apps, setApps] = useState<Applicant[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [active, setActive] = useState<Applicant | null>(null);
  const [consent, setConsent] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [undoApp, setUndoApp] = useState<string | null>(null);
  const [tab, setTab] = useState("Overview");
  const [team, setTeam] = useState<TeamMember[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const [staffing, setStaffing] = useState<StaffingSummary | null>(job.staffing ?? null);
  // Server-side list controls: role, availability, sort and page (API: role, availability, sort, page, pageSize).
  const [listQuery, setListQuery] = useState({ role: "", availability: "", sort: "best", page: 1 });
  const [pageInfo, setPageInfo] = useState({ total: 0, pageSize: 20 });
  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ sort: listQuery.sort, page: String(listQuery.page), pageSize: String(pageInfo.pageSize) });
      if (listQuery.role) qs.set("role", listQuery.role);
      if (listQuery.availability) qs.set("availability", listQuery.availability);
      const [r, j] = await Promise.all([
        api.get<{ applications: Applicant[]; total?: number; pageSize?: number }>(`/jobs/${job.id}/applications?${qs.toString()}`),
        api.get<{ job: { staffing?: StaffingSummary | null } }>(`/jobs/${job.id}`).catch(() => null),
      ]);
      setApps(r.applications ?? []);
      setPageInfo({ total: r.total ?? 0, pageSize: r.pageSize ?? pageInfo.pageSize });
      if (j?.job?.staffing) setStaffing(j.job.staffing);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load applications"); setApps([]); }
  }, [job.id, listQuery, pageInfo.pageSize]);
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (screen !== "team" || team !== null) return;
    api.get<{ members: TeamMember[] }>("/provider-workspace/team-availability")
      .then((r) => setTeam(r.members ?? []))
      .catch((e) => { setError(e instanceof Error ? e.message : "Could not load your team"); setTeam([]); });
  }, [screen, team]);

  async function askAvailability(keys: string[]) {
    if (keys.length === 0) return;
    setBusy("ask"); setError(null);
    try {
      await api.post("/provider-workspace/team-availability/requests", { jobId: job.id, memberKeys: keys });
      setPicked(new Set());
      setScreen("sent");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not send the request"); }
    finally { setBusy(null); }
  }

  const live = (apps ?? []).filter((a) => !["DECLINED", "WITHDRAWN"].includes(a.status));
  const start0 = new Date(job.scheduledStartAt);
  const end0 = job.totalHours ? new Date(start0.getTime() + job.totalHours * 3600000) : null;
  const u = URGENCY[job.urgency] ?? URGENCY.ROUTINE;

  async function act(appId: string, action: "shortlist" | "decline" | "select") {
    setBusy(`${action}:${appId}`); setError(null);
    try {
      await api.patch(`/jobs/${job.id}/applications/${appId}/${action}`, {});
      await load();
      if (action === "select") { setNotice("Offer sent. When the worker accepts before the deadline, the booking is confirmed automatically."); setUndoApp(appId); setScreen("applications"); setConsent(false); }
    } catch (e) { setError(e instanceof Error ? e.message : "That action failed"); }
    finally { setBusy(null); }
  }

  async function jobAction(kind: "duplicate" | "pause" | "resume" | "cancel" | "publish-external") {
    setBusy(kind); setError(null);
    try {
      if (kind === "duplicate") {
        const r = await api.post<{ job: { id: string } }>(`/jobs/${job.id}/duplicate`, {});
        router.push(`/jobs/${r.job.id}`); return;
      }
      await api.patch(`/jobs/${job.id}/${kind}`, {});
      if (kind === "cancel") { setScreen("cancelled"); await load(); return; }
      setNotice({
        pause: "Applications paused. Resume them at any time.",
        resume: "Applications resumed.",
        "publish-external": "Request published externally. One new external publication used your applicable entitlement.",
      }[kind]);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "That action failed"); }
    finally { setBusy(null); }
  }

  // Legacy only: offers accepted before the 3-step flow still need finalising. New acceptances confirm automatically.
  async function confirmOffer(a: Applicant) {
    setBusy(`confirm:${a.id}`); setError(null);
    try {
      const r = await api.patch<{ filled: number; required: number; complete: boolean }>(`/jobs/${job.id}/applications/${a.id}/confirm`, {});
      setNotice(r.complete ? `${a.applicant.name} confirmed. Every slot on this request is now filled.` : `${a.applicant.name} confirmed. ${r.filled} of ${r.required} slots filled.`);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not confirm the assignment"); }
    finally { setBusy(null); }
  }

  async function saveWorker(a: Applicant) {
    setBusy("save"); setError(null);
    try { await api.post("/saved-professionals", { professionalUserId: a.applicant.id }); setNotice(`${a.applicant.name} saved to Saved Workers.`); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not save worker"); }
    finally { setBusy(null); }
  }

  const Err = error ? <p className="m-0 mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null;
  const Ok = undoApp ? (
    <div className="mb-3"><UndoBar message="Offer sent." endpoint={`/jobs/${job.id}/undo-offer`} body={{ appId: undoApp }}
      onDone={() => setUndoApp(null)} onUndone={() => { setUndoApp(null); setNotice("Offer withdrawn."); void load(); }} /></div>
  ) : notice ? <p className="m-0 mb-3 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p> : null;
  const openOffer = (a: Applicant) => { setActive(a); setConsent(false); setError(null); setNotice(null); setScreen("offer"); };

  // ── Manage staffing request ───────────────────────────────────────────────
  if (editing) {
    return <ProviderStaffingWizard tier={job.urgency as PostingTier} editJobId={job.id} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); setNotice("Request updated."); }} />;
  }
  if (screen === "manage") {
    const tabs = ["Overview", `Applications (${live.length})`, "Internal team", "Offers & confirmed", "Messages", "Activity"];
    return (<>
      {featuring && <FeaturedShiftFlow initialId={job.id}
        shifts={[{ id: job.id, title: job.title, urgency: job.urgency, suburb: job.suburb, scheduledStartAt: job.scheduledStartAt, featuredUntil: (job as { featuredUntil?: string | null }).featuredUntil ?? null }]}
        onClose={() => setFeaturing(false)} onDone={(m) => { setFeaturing(false); setNotice(m); }} />}
      <Modal title="Manage staffing request" onClose={onClose}
        footer={<>
          <Button variant="outline" onClick={onClose}>Close</Button>
          <div className="flex gap-2">
            {onViewDetails ? <Button variant="outline" onClick={onViewDetails}>View full details</Button> : <Link href={`/jobs/${job.id}`}><Button variant="outline">View full details</Button></Link>}
            <Button onClick={() => { setNotice(null); setScreen("applications"); }}>Review applications</Button>
          </div>
        </>}>
        {Err}{Ok}
        <div className="flex flex-wrap gap-2">
          <span className={u.cls}>{u.icon}{u.label}</span>
          <span className={pill}>{STATUS_LABEL[job.status] ?? job.status}</span>
        </div>
        <h3 className="m-0 mt-3 text-xl font-semibold text-slate-900">{job.title}</h3>
        <p className="m-0 mt-2 text-base text-slate-500">{job.suburb} · {fmtDate(job.scheduledStartAt)} · {fmtTime(start0)} · {staffing ? `${staffing.filled}/${staffing.workersRequired}` : `${["CONFIRMED", "ASSIGNED", "IN_PROGRESS"].includes(job.status) ? 1 : 0}/1`} slots filled{staffing?.displayStatus && staffing.displayStatus !== "Live" ? ` · ${staffing.displayStatus}` : ""}</p>

        <div className="mt-4 flex gap-6 overflow-x-auto border-b border-slate-200">
          {tabs.map((t) => {
            const key = t.startsWith("Applications") ? "Applications" : t;
            const go = () => {
              setNotice(null); setError(null);
              if (key === "Overview") setTab("Overview");
              else if (key === "Applications") setScreen("applications");
              else if (key === "Internal team") setScreen("teamIntro");
              else if (key === "Offers & confirmed") setScreen("offers");
              else if (key === "Messages") { onClose(); router.push(`/messages?job=${job.id}`); }
              else if (key === "Activity") setScreen("activity");
            };
            return <button key={t} type="button" data-messaging-ui={key === "Messages" ? "" : undefined} onClick={go} className={`-mb-px whitespace-nowrap border-b-2 py-3 text-sm ${tab === key ? "border-[#c91355] font-bold text-[#c91355]" : "border-transparent font-normal text-slate-500 hover:text-slate-800"}`}>{t}</button>;
          })}
        </div>

        {tab === "Overview" ? (
          <div className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl bg-slate-50 p-4">
                <p className="m-0 text-base font-semibold text-slate-900">Core matching</p>
                <p className="m-0 mt-1 text-sm text-slate-900">Eligible worker suggestions and ordinary notifications are included. Review all required checks before confirmation.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => setScreen("team")}>Check internal availability</Button>
                  <Link href="/workers/available"><Button variant="outline" size="sm">Find external workers</Button></Link>
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <p className="m-0 text-base font-semibold text-slate-900">Optional promotion</p>
                <p className="m-0 mt-1 text-sm text-slate-900">Featured Shift is available for Short Notice and Routine only. Shift Blast adds optional SMS reach. Direct Connect is included in paid plans.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {["LAST_MINUTE", "ROUTINE"].includes(job.urgency) && (
                    <Button variant="outline" size="sm" onClick={() => { if (job.status !== "OPEN") { setError("Feature a valid live external request."); return; } setError(null); setFeaturing(true); }}>Feature this Shift</Button>
                  )}
                  <Link href="/provider/shift-blast"><Button variant="outline" size="sm">Shift Blast — SMS</Button></Link>
                  <Button variant="outline" size="sm" onClick={() => { if (job.status !== "OPEN") { setError("Direct Connect needs a live external shift and an eligible external worker."); return; } setError(null); setScreen("direct"); }}>Direct Connect</Button>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {can(job, "RM") ? <Button variant="outline" size="sm" onClick={() => setEditing(true)}>Edit</Button> : null}
              {can(job, "RM") ? <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => jobAction("duplicate")}>{busy === "duplicate" ? "Creating…" : "Duplicate as new"}</Button> : null}
              {can(job, "RM") && PROVIDER_EXTRAS.replacementAndPublishExternally && staffing?.internalOnly && !staffing.paused && (
                <Button size="sm" disabled={busy !== null} onClick={() => jobAction("publish-external")}>{busy === "publish-external" ? "Publishing…" : "Publish externally"}</Button>
              )}
              {!can(job, "RM") ? null : staffing?.paused ? (
                <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => jobAction("resume")}>{busy === "resume" ? "Resuming…" : "Resume applications"}</Button>
              ) : (
                <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => { if (job.status !== "OPEN") { setError("Only unfilled live applications can be paused."); return; } void jobAction("pause"); }}>Pause applications</Button>
              )}
              <Button variant="outline" size="sm" className="border-red-200 bg-red-50 text-[#c92243] hover:bg-red-100" onClick={() => { setError(null); setNotice(null); setScreen("cancel"); }}>Cancel request</Button>
              {can(job, "RM") && PROVIDER_EXTRAS.replacementAndPublishExternally && (
                <Button variant="outline" size="sm" onClick={() => { setError(null); setScreen("replacement"); }}>Replacement workflow</Button>
              )}
            </div>
          </div>
        ) : tab === "Applications" ? (
          <div className="mt-5 text-sm text-slate-600">
            <p className="m-0">{live.length === 0 ? "No applications yet." : `${live.length} application${live.length === 1 ? "" : "s"} to review.`}</p>
            <Button className="mt-3" size="sm" onClick={() => setScreen("applications")}>Review applications</Button>
          </div>
        ) : null}
      </Modal>
    </>);
  }

  // ── Cancel request ────────────────────────────────────────────────────────
  if (screen === "cancel") {
    return (
      <Modal title="Cancel request" onClose={() => setScreen("manage")}
        footer={<>
          <Button variant="outline" onClick={() => setScreen("manage")}>Back</Button>
          <Button variant="danger" disabled={busy !== null} onClick={() => jobAction("cancel")}>{busy === "cancel" ? "Cancelling…" : "Cancel request"}</Button>
        </>}>
        {Err}
        <p className="m-0 text-sm text-slate-600">Record cancellation. Confirmed history and safety records remain accessible.</p>
      </Modal>
    );
  }
  if (screen === "cancelled") {
    return (
      <Modal title="Request cancelled" onClose={onClose} footer={<Button onClick={onClose}>Done</Button>}>
        <div className="flex flex-col items-center py-6 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"><Check className="h-7 w-7" /></span>
          <p className="m-0 mt-4 text-xl font-semibold text-slate-900">Request cancelled</p>
          <p className="m-0 mt-2 text-base text-slate-500">Affected offers are closed; history is retained.</p>
        </div>
      </Modal>
    );
  }

  // ── Replacement workflow ──────────────────────────────────────────────────
  if (screen === "replacement") {
    return (
      <Modal title="Replacement workflow" onClose={onClose}
        footer={<>
          <Button variant="outline" onClick={() => setScreen("team")}>Check internal backups</Button>
          <Button disabled={busy !== null} onClick={() => jobAction("duplicate")}>{busy === "duplicate" ? "Creating…" : "Draft a new replacement"}</Button>
        </>}>
        {Err}
        <p className="m-0 text-base font-semibold text-slate-900">{job.title}</p>
      </Modal>
    );
  }

  // ── Availability request sent ─────────────────────────────────────────────
  if (screen === "sent") {
    return (
      <Modal title="Availability request sent" onClose={onClose}
        footer={<>
          <Button variant="outline" onClick={onClose}>Done</Button>
          <Button onClick={() => { onClose(); router.push("/provider/worker-portal"); }}>Open worker portal</Button>
        </>}>
        <div className="flex flex-col items-center py-6 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"><Check className="h-7 w-7" /></span>
          <p className="m-0 mt-4 text-xl font-semibold text-slate-900">Availability request sent</p>
          <p className="m-0 mt-2 text-base text-slate-500">No Provider action was consumed. Preview the worker response in their personal portal.</p>
        </div>
      </Modal>
    );
  }

  // ── Internal availability (the tab's first step; the demo asks before listing the team) ──
  if (screen === "teamIntro") {
    return (
      <Modal title="Internal availability" onClose={onClose}
        footer={<>
          <Button variant="outline" onClick={() => setScreen("manage")}>Back</Button>
          <Button onClick={() => setScreen("team")}>Request availability</Button>
        </>}>
        <p className="m-0 text-base font-semibold text-slate-900">{job.title}</p>
        <div className="mt-4 rounded-xl border border-slate-200 p-6 text-center">
          <p className="m-0 text-base font-semibold text-slate-900">No internal availability check</p>
          <p className="m-0 mt-1 text-sm text-slate-500">Check eligible team members for this request.</p>
        </div>
      </Modal>
    );
  }

  // ── Select internal team ──────────────────────────────────────────────────
  if (screen === "team") {
    return (
      <Modal title="Select internal team" onClose={onClose}
        footer={<>
          <Button variant="outline" onClick={() => setScreen("manage")}>Back to request</Button>
          <Button disabled={busy !== null || !team || team.length === 0} onClick={() => askAvailability((team ?? []).filter((m) => m.status !== "INVITED").map((m) => m.key))}>Ask all eligible internal workers</Button>
        </>}>
        {Err}{Ok}
        <p className="m-0 text-base font-semibold text-slate-900">{job.title}</p>
        <p className="m-0 mt-1 text-sm text-slate-500">Availability responses do not confirm an assignment.</p>
        <div className="mt-4 space-y-3">
          {team === null ? <div className="h-20 animate-pulse rounded-xl bg-slate-100" /> : team.length === 0 ? (
            <div className="rounded-xl border border-slate-200 p-6 text-center">
              <p className="m-0 text-base font-semibold text-slate-900">No internal availability check</p>
              <p className="m-0 mt-1 text-sm text-slate-500">Add internal Team Members, then check who is available for this request.</p>
              <Link href="/provider/workforce"><Button className="mt-3" size="sm">Add internal team member</Button></Link>
            </div>
          ) : team.map((m) => (
            <div key={m.key} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3">
              <div className="min-w-0">
                <p className="m-0 text-base font-semibold text-slate-900">{m.name}</p>
                <p className="m-0 text-sm text-slate-500">{[(m.skills ?? []).join(", "), m.status === "INVITED" ? "Verification pending" : "Current"].filter(Boolean).join(" · ")}</p>
              </div>
              <Button size="sm" disabled={busy !== null || m.status === "INVITED"} onClick={() => askAvailability([m.key])}>Ask availability</Button>
            </div>
          ))}
        </div>
      </Modal>
    );
  }

  // ── Offers and confirmed workers ──────────────────────────────────────────
  if (screen === "offers") {
    // 3-step flow (18 Nov 2026): offers sent and confirmed bookings. A worker's acceptance confirms the booking.
    const offered = (apps ?? []).filter((a) => a.status === "SELECTED");
    const stageLabel = { PENDING: "Offer sent", ACCEPTED: "Accepted · finalise (earlier flow)", CONFIRMED: "Confirmed" } as const;
    const stageCls = { PENDING: "bg-amber-50 text-amber-700", ACCEPTED: "bg-brand-50 text-[#c91355]", CONFIRMED: "bg-emerald-50 text-emerald-700" } as const;
    const order = { ACCEPTED: 0, PENDING: 1, CONFIRMED: 2 } as const;
    const sorted = [...offered].sort((x, y) => order[offerStageOf(x) ?? "PENDING"] - order[offerStageOf(y) ?? "PENDING"]);
    return (
      <Modal title="Offers and confirmed workers" onClose={onClose} footer={<Button variant="outline" onClick={() => setScreen("manage")}>Back</Button>}>
        {Err}{Ok}
        <p className="m-0 text-base font-semibold text-slate-900">{job.title}</p>
        {staffing && offered.length > 0 && <p className="m-0 mt-1 text-sm text-slate-500">{staffing.filled} of {staffing.workersRequired} slot{staffing.workersRequired === 1 ? "" : "s"} filled. A valid worker acceptance confirms the booking — credentials and overlapping work are checked when they accept.</p>}
        {offered.length === 0 ? (
          <div className="mt-4 rounded-xl border border-slate-200 p-6 text-center">
            <p className="m-0 text-base font-semibold text-slate-900">No offers</p>
            <p className="m-0 mt-1 text-sm text-slate-500">Review applications or your internal team to send an offer.</p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {sorted.map((a) => {
              const st = offerStageOf(a) ?? "PENDING";
              return (
                <div key={a.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-4">
                  <Avatar name={a.applicant.name} />
                  <div className="min-w-0 flex-1"><p className="m-0 text-base font-semibold text-slate-900">{a.applicant.name} <Link href={`/profile/${a.applicant.id}`} className="ml-1 text-sm font-semibold text-[#c91355] hover:underline">View profile</Link></p><p className="m-0 text-sm text-slate-500">{rateOf(a) ? `${rateOf(a)} / hr` : "Rate to be agreed"} · Documents: {documentsOf(a)}</p>
                    <CounterOfferControls jobId={job.id} app={a} jobOpen={job.status === "OPEN"} onDone={(m) => { setNotice(m); void load(); }} /></div>
                  <span className={`rounded-md px-2.5 py-1 text-xs font-semibold ${stageCls[st]}`}>{stageLabel[st]}</span>
                  {st === "PENDING" && typeof (a.applicationData as Record<string, unknown> | null)?.offerSentAt === "string" && (
                    <RespondBy deadline={offerDeadline((a.applicationData as Record<string, string>).offerSentAt, job.scheduledStartAt)} />
                  )}
                  {st === "ACCEPTED" && (
                    <Button size="sm" disabled={busy !== null} onClick={() => confirmOffer(a)}>{busy === `confirm:${a.id}` ? "Finalising…" : "Finalise booking"}</Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Modal>
    );
  }

  // ── Request activity ──────────────────────────────────────────────────────
  if (screen === "activity") {
    const ts = (v: unknown) => (typeof v === "string" || v instanceof Date ? new Date(v as string) : null);
    const events: { id: string; at: Date; text: string }[] = [];
    for (const a of apps ?? []) {
      const d = a.applicationData ?? {};
      events.push({ id: `${a.id}:applied`, at: new Date(a.createdAt), text: `${a.applicant.name} applied` });
      const sent = ts(d.offerSentAt), accepted = ts(d.offerAcceptedAt), confirmedAt = ts(d.offerConfirmedAt);
      if (sent) events.push({ id: `${a.id}:sent`, at: sent, text: `Offer sent to ${a.applicant.name}` });
      if (accepted) events.push({ id: `${a.id}:accepted`, at: accepted, text: `${a.applicant.name} accepted the offer` });
      if (confirmedAt) events.push({ id: `${a.id}:confirmed`, at: confirmedAt, text: `${a.applicant.name} confirmed for this request` });
      if (a.updatedAt && ["SHORTLISTED", "DECLINED", "WITHDRAWN", "REQUEST_FILLED"].includes(a.status)) {
        const verb = { SHORTLISTED: "shortlisted", DECLINED: "declined", WITHDRAWN: "withdrew their application", REQUEST_FILLED: "notified that the request was filled" }[a.status];
        events.push({ id: `${a.id}:${a.status}`, at: new Date(a.updatedAt), text: `${a.applicant.name} ${verb}` });
      }
    }
    events.push({ id: "posted", at: new Date(job.postedAt), text: "Request created" });
    events.sort((x, y) => y.at.getTime() - x.at.getTime());
    return (
      <Modal title="Request activity" onClose={onClose} footer={<Button variant="outline" onClick={() => setScreen("manage")}>Back</Button>}>
        <p className="m-0 text-base font-semibold text-slate-900">{job.title}</p>
        <ul className="m-0 mt-4 list-none divide-y divide-slate-100 p-0">
          {events.map((e) => (
            <li key={e.id} className="py-3"><p className="m-0 text-sm text-slate-800">{e.text}</p><p className="m-0 mt-0.5 text-xs text-slate-400">{e.at.toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</p></li>
          ))}
        </ul>
      </Modal>
    );
  }

  // ── Direct Connect: pick an applicant to invite ───────────────────────────
  if (screen === "direct") {
    return (
      <Modal title="Select external worker" onClose={onClose} footer={<Button variant="outline" onClick={() => setScreen("manage")}>Back to request</Button>}>
        <p className="m-0 text-base font-semibold text-slate-900">{job.title}</p>
        <p className="m-0 mt-1 text-sm text-slate-500">Direct Connect is included in paid Provider plans — no connection fee. A connection is followed by a separate offer and confirmation.</p>
        <div className="mt-4 rounded-xl border border-slate-200 p-5 text-center">
          <p className="m-0 text-sm text-slate-600">Find an eligible external worker, then invite them with Direct Connect.</p>
          <Link href="/workers/available"><Button className="mt-3" size="sm">Find external workers</Button></Link>
        </div>
      </Modal>
    );
  }

  // ── Worker profile ────────────────────────────────────────────────────────
  if (screen === "profile" && active) {
    const w = active.applicant.workerProfile;
    return (
      <Modal title="Worker profile" subtitle={`Application · ${active.id.slice(0, 8)}`} onClose={() => setScreen("applications")}
        footer={<>
          <Button variant="outline" onClick={() => setScreen("applications")}>Close</Button>
          <div className="flex gap-2">
            <Button variant="outline" disabled={busy !== null} onClick={() => saveWorker(active)}>Save worker</Button>
            <Link href="/workers/available"><Button>Direct Connect</Button></Link>
          </div>
        </>}>
        {Err}{Ok}
        <div className="flex items-center gap-4">
          <Avatar name={active.applicant.name} large />
          <div>
            <p className="m-0 text-xl font-semibold text-slate-900">{active.applicant.name}</p>
            <p className="m-0 mt-1 text-sm text-slate-500">{active.applicant.providerProfile ? "Provider" : "External worker"}{w?.experienceLevel ? ` · ${w.experienceLevel.toLowerCase()} experience` : ""}</p>
            <div className="mt-2 flex gap-2">
              {active.availabilityType ? <span className="rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">Available</span> : null}
              <span className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">Documents: {documentsOf(active).toLowerCase()}</span>
            </div>
          </div>
        </div>
        <p className="m-0 mt-6 text-base font-semibold text-slate-900">Capabilities</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {servicesOf(active).length ? servicesOf(active).map((s) => <span key={s} className={pill}>{s.replace(/_/g, " ")}</span>) : <span className="text-sm text-slate-500">Not provided</span>}
        </div>
        <dl className="m-0 mt-5 grid grid-cols-2 gap-x-8 gap-y-4 border-t border-slate-100 pt-5 text-sm">
          <div><dt className="text-xs text-slate-500">Area</dt><dd className="m-0 mt-1 font-semibold text-slate-900">{w?.suburb ? `${w.suburb}${w.state ? `, ${w.state}` : ""}` : "Not provided"}</dd></div>
          <div><dt className="text-xs text-slate-500">Travel radius</dt><dd className="m-0 mt-1 font-semibold text-slate-900">{w?.travelRadiusKm ? `${w.travelRadiusKm} km` : "Not provided"}</dd></div>
          <div><dt className="text-xs text-slate-500">Rate</dt><dd className="m-0 mt-1 font-semibold text-slate-900">{rateOf(active) ? `${rateOf(active)} / hr` : "Not provided"}</dd></div>
          <div><dt className="text-xs text-slate-500">Relationship</dt><dd className="m-0 mt-1 font-semibold text-slate-900">{active.applicant.providerProfile ? "Provider" : "Independent worker"}</dd></div>
        </dl>
        <p className="pd-info-banner" style={{ marginTop: 20 }}>
          <ShieldCheck />
          Shiftify does not verify documents. Open them and check them yourself. Private contact information follows consent and access rules.
        </p>
        <ApplicantDocuments jobId={job.id} applicationId={active.id} count={active.applicant.documents?.length ?? 0} />
      </Modal>
    );
  }

  // ── Review shift offer ────────────────────────────────────────────────────
  if (screen === "offer" && active) {
    const rate = rateOf(active);
    return (
      <Modal title="Review shift offer" onClose={() => setScreen("applications")}
        footer={<>
          <Button variant="outline" onClick={() => setScreen("applications")}>Back</Button>
          <Button disabled={!consent || busy !== null} onClick={() => act(active.id, "select")}>{busy?.startsWith("select") ? "Sending…" : "Send offer"}</Button>
        </>}>
        {Err}
        <div className="flex items-center gap-4">
          <Avatar name={active.applicant.name} />
          <div>
            <p className="m-0 text-xl font-semibold text-slate-900">{active.applicant.name}</p>
            <p className="m-0 mt-1 text-sm text-slate-500">{active.applicant.providerProfile ? "Provider" : "External worker"} · {job.title}</p>
          </div>
        </div>
        <dl className="m-0 mt-5 divide-y divide-slate-100 text-sm">
          <div className="flex justify-between gap-4 py-3"><dt className="text-slate-500">Schedule</dt><dd className="m-0 text-right font-semibold text-slate-900">{fmtDate(job.scheduledStartAt)} · {fmtTime(start0)}{end0 ? `–${fmtTime(end0)}` : ""}</dd></div>
          <div className="flex justify-between gap-4 py-3"><dt className="text-slate-500">Offered rate</dt><dd className="m-0 text-right font-semibold text-slate-900">{rate ? `${rate} / hr` : "To be agreed"}</dd></div>
          <div className="flex justify-between gap-4 py-3"><dt className="text-slate-500">Support requirements</dt><dd className="m-0 text-right text-slate-900">{categoryLabel(job.category)}</dd></div>
        </dl>
        <p className="m-0 mt-3 text-sm text-slate-500">Essential care instructions are released to the confirmed worker.</p>
        <ApplicantDocuments jobId={job.id} applicationId={active.id} count={active.applicant.documents?.length ?? 0} />
        <label className="mt-3 flex cursor-pointer items-start gap-3 text-sm text-slate-700">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-4 w-4" />
          I have reviewed credentials, suitability, shift terms and the permitted safety information. Worker acceptance is required before final confirmation.
        </label>
      </Modal>
    );
  }

  // ── Compare applicants ────────────────────────────────────────────────────
  if (screen === "compare") {
    return (
      <Modal title="Compare applicants" wide onClose={() => setScreen("applications")}
        footer={<Button variant="outline" onClick={() => setScreen("applications")}>Back to applications</Button>}>
        {Err}
        <p className="m-0 mb-4 text-base font-semibold text-slate-900">{job.title}</p>
        {live.length === 0 ? <p className="text-sm text-slate-500">No applicants to compare.</p> : (
          <div className="grid gap-4 sm:grid-cols-2">
            {live.slice(0, 4).map((a) => (
              <div key={a.id} className="rounded-2xl border border-slate-200 p-5">
                <p className="m-0 text-base font-semibold text-slate-900">{a.applicant.name}</p>
                {/* Provider demo: each requirement shows Matched or Missing, plus the applicant's earliest arrival. */}
                <dl className="m-0 mt-3 divide-y divide-slate-100 text-sm">
                  {([
                    [categoryLabel(job.category), servicesOf(a).includes(job.category)],
                    ["Documents submitted", (a.applicant.documents?.length ?? 0) > 0],
                    ["Availability confirmed", !!a.availabilityType],
                    ["Rate provided", !!rateOf(a)],
                  ] as [string, boolean][]).map(([k, ok]) => (
                    <div key={k} className="grid grid-cols-2 gap-3 py-2.5"><dt className="text-slate-500">{k}</dt>
                      <dd className={cn("m-0 font-semibold", ok ? "text-emerald-700" : "text-red-600")}>{ok ? "Matched" : "Missing"}</dd></div>
                  ))}
                  <div className="grid grid-cols-2 gap-3 py-2.5"><dt className="text-slate-500">Earliest arrival</dt>
                    <dd className="m-0 font-semibold text-slate-900">{typeof a.applicationData?.earliestArrivalAt === "string" ? new Date(a.applicationData.earliestArrivalAt).toLocaleString("en-AU", { dateStyle: "medium", timeStyle: "short" }) : "Not provided"}</dd></div>
                  <div className="grid grid-cols-2 gap-3 py-2.5"><dt className="text-slate-500">Rate</dt><dd className="m-0 font-semibold text-slate-900">{rateOf(a) ?? "Not provided"}</dd></div>
                </dl>
                <Button size="sm" className="mt-3" onClick={() => openOffer(a)}>Send offer</Button>
              </div>
            ))}
          </div>
        )}
      </Modal>
    );
  }

  // ── Worker applications (default) ─────────────────────────────────────────
  return (
    <Modal title="Worker applications" onClose={onClose}
      footer={<>
        <Button variant="outline" onClick={() => { setNotice(null); setError(null); setScreen("manage"); }}>Back to request</Button>
        <Button variant="outline" disabled={live.length < 2} onClick={() => setScreen("compare")}>Compare applicants</Button>
      </>}>
      {Err}{Ok}
      <p className="m-0 text-base font-semibold text-slate-900">{job.title}</p>
      <div className="pd-info-banner" style={{ marginTop: 12 }}>An application expresses interest. Review credentials, agree terms and record acceptance before confirming.</div>
      <div className="mt-4 flex flex-wrap items-end gap-3 text-sm">
        <label className="flex flex-col gap-1 text-slate-600">Role
          <select className="rounded-md border border-slate-200 px-2 py-1.5" value={listQuery.role} onChange={(e) => setListQuery((q) => ({ ...q, role: e.target.value, page: 1 }))}>
            <option value="">All</option><option value="SUPPORT_WORKER">Workers</option><option value="PROVIDER">Providers</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-slate-600">Availability
          <select className="rounded-md border border-slate-200 px-2 py-1.5" value={listQuery.availability} onChange={(e) => setListQuery((q) => ({ ...q, availability: e.target.value, page: 1 }))}>
            <option value="">Any</option><option value="FULL">Full shift</option><option value="PARTIAL">Part of shift</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-slate-600">Sort
          <select className="rounded-md border border-slate-200 px-2 py-1.5" value={listQuery.sort} onChange={(e) => setListQuery((q) => ({ ...q, sort: e.target.value, page: 1 }))}>
            <option value="best">Best match</option><option value="rating">Rating</option><option value="rate">Lowest rate</option><option value="newest">Newest</option>
          </select>
        </label>
        <div className="ml-auto flex items-center gap-2 text-slate-600">
          <Button variant="outline" size="sm" disabled={listQuery.page <= 1} onClick={() => setListQuery((q) => ({ ...q, page: q.page - 1 }))}>Previous</Button>
          <span>Page {listQuery.page} of {Math.max(1, Math.ceil(pageInfo.total / pageInfo.pageSize))}</span>
          <Button variant="outline" size="sm" disabled={listQuery.page * pageInfo.pageSize >= pageInfo.total} onClick={() => setListQuery((q) => ({ ...q, page: q.page + 1 }))}>Next</Button>
        </div>
      </div>
      <div className="mt-4 space-y-4">
        {apps === null ? <div className="h-24 animate-pulse rounded-2xl bg-slate-100" /> : live.length === 0 ? (
          <div className="flex flex-col items-center py-10 text-center">
            <LayoutGrid className="h-9 w-9 text-slate-300" />
            <p className="m-0 mt-3 text-base font-semibold text-slate-900">No external applications yet</p>
            <p className="m-0 mt-1 max-w-md text-base text-slate-500">Check internal availability, invite an eligible worker or leave ordinary matching active.</p>
            <Button className="mt-4" onClick={() => setScreen("team")}>Check internal team</Button>
          </div>
        ) : live.map((a) => {
          const w = a.applicant.workerProfile;
          const shortlisted = a.status === "SHORTLISTED";
          const sel = a.status === "SELECTED";
          return (
            <div key={a.id} className="rounded-2xl border border-slate-200 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Avatar name={a.applicant.name} />
                  <div>
                    <p className="m-0 text-base font-semibold text-slate-900">{a.applicant.name}</p>
                    <p className="m-0 mt-0.5 text-sm text-slate-500">{[rateOf(a) ? `${rateOf(a)} / hr` : null, w?.experienceLevel ? w.experienceLevel.toLowerCase() : null, w?.suburb].filter(Boolean).join(" · ") || "Details not provided"}</p>
                  </div>
                </div>
                {shortlisted ? <span className="rounded-md bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">Shortlisted</span> : null}
                {sel ? (() => { const st = offerStageOf(a); return <button type="button" onClick={() => setScreen("offers")} className={`rounded-md px-2.5 py-1 text-xs font-semibold ${st === "CONFIRMED" ? "bg-emerald-50 text-emerald-700" : st === "ACCEPTED" ? "bg-brand-50 text-[#c91355]" : "bg-amber-50 text-amber-700"}`}>{st === "CONFIRMED" ? "Confirmed" : st === "ACCEPTED" ? "Accepted · finalise" : "Offer sent"}</button>; })() : null}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">{servicesOf(a).slice(0, 4).map((s) => <span key={s} className={pill}>{s.replace(/_/g, " ")}</span>)}</div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => { setActive(a); setNotice(null); setError(null); setScreen("profile"); }}>Profile</Button>
                {can(job, "AS") ? <Button variant="outline" size="sm" disabled={busy !== null || shortlisted || sel} onClick={() => act(a.id, "shortlist")}>{busy === `shortlist:${a.id}` ? "Saving…" : "Shortlist"}</Button> : null}
                <Link href="/messages"><Button variant="outline" size="sm">Message</Button></Link>
                {can(job, "OF") ? <Button size="sm" disabled={busy !== null || sel} onClick={() => openOffer(a)}>Send offer</Button> : null}
                {can(job, "AJ") ? <Button variant="outline" size="sm" disabled={busy !== null || sel} onClick={() => act(a.id, "decline")}>Decline</Button> : null}
              </div>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
