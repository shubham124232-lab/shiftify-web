"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SendInternalOfferFlow, ApproachWorker } from "@/components/provider/InternalOfferDialogs";
import { DashboardFilterBanner, useDashboardFilter } from "@/components/provider/DashboardFilterBanner";
import { MapPin, Users, Plus, Send, CalendarDays, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import { ApplicationsFlow } from "@/components/provider/ApplicationsFlow";
import { RequestDetailDialog, NearbyRequestsDialog } from "@/components/provider/RequestDialogs";
import { PostShiftDialog } from "@/components/provider/DashboardDialogs";
import type { JobSummary, StaffingSummary, StaffingDisplayStatus } from "@/lib/api/dashboard";
import { cn } from "@/lib/utils";
import { ProviderAreaTabs } from "@/components/provider/ProviderAreaTabs";
import { TimingCards, TierBadge, tierFor, laneSlug } from "@/components/provider/timing";
import { shiftText } from "@/lib/schedule";

export interface StaffingRow extends JobSummary {
  scheduledEndAt?: string | null;
  budgetPerHour?: number | string | null;
  _count?: { applications: number };
}


// Demo status list. The backend derives `staffing.displayStatus` (paused, internal-only, expired, confirmed only once
// every slot is confirmed); the fallback covers rows without it.
export function displayStatusOf(j: { status: string; scheduledStartAt: string; staffing?: StaffingSummary | null }): StaffingDisplayStatus {
  if (j.staffing?.displayStatus) return j.staffing.displayStatus;
  if (j.status === "DRAFT") return "Draft";
  if (j.status === "CANCELLED") return "Cancelled";
  if (["COMPLETED", "CONFIRMED"].includes(j.status)) return "Filled";
  if (j.status === "IN_PROGRESS") return "Confirmed";
  return new Date(j.scheduledStartAt).getTime() <= Date.now() ? "Expired" : "Live";
}
const STATUS_OPTIONS: { value: string; label: string; match: (s: StaffingDisplayStatus) => boolean }[] = [
  { value: "",          label: "All",       match: () => true },
  { value: "LIVE",      label: "Live",      match: (s) => s === "Live" || s === "Internal" },
  { value: "DRAFT",     label: "Draft",     match: (s) => s === "Draft" },
  { value: "CONFIRMED", label: "Confirmed", match: (s) => s === "Confirmed" },
  { value: "PAUSED",    label: "Paused",    match: (s) => s === "Paused" },
  { value: "FILLED",    label: "Filled",    match: (s) => s === "Filled" },
  { value: "CANCELLED", label: "Cancelled", match: (s) => s === "Cancelled" },
  { value: "EXPIRED",   label: "Expired",   match: (s) => s === "Expired" },
];

const fmtDay = (iso: string) => shiftText(iso, new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short" }));
const fmtTime = (iso: string) => shiftText(iso, new Date(iso).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" }).toLowerCase());

// Provider "Staffing requests" (approved demo): every request the Provider posted, with timing tabs, search and a status filter.
export function ProviderStaffingRequests() {
  // "open" | "applications" — set by the dashboard number tiles.
  const [dashFilter, clearDashFilter] = useDashboardFilter();
  const [jobs, setJobs] = useState<StaffingRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tier, setTier] = useState<string>("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [review, setReview] = useState<StaffingRow | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [posting, setPosting] = useState(false);
  const [offering, setOffering] = useState(false);
  const router = useRouter();

  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    api.get<{ jobs: StaffingRow[] }>("/jobs/my")
      .then((r) => setJobs(r.jobs ?? []))
      .catch((e) => { setError(e instanceof Error ? e.message : "Could not load staffing requests"); setJobs([]); });
  }, [reloadKey]);
  const refresh = () => setReloadKey((n) => n + 1);

  const base = useMemo(() => {
    // Staffing requests are the organisation's own posts; /jobs/my also returns requests it applied to.
    const all = (jobs ?? []).filter((j) => (j.viewerRelation ?? "POSTER") === "POSTER");
    if (dashFilter === "open") return all.filter((j) => j.status === "OPEN");
    if (dashFilter === "applications") return all.filter((j) => j.status === "OPEN" && (j._count?.applications ?? 0) > 0);
    return all;
  }, [jobs, dashFilter]);

  const count = (key: string) => base.filter((j) => !key || j.urgency === key).length;
  const matchStatus = STATUS_OPTIONS.find((o) => o.value === status) ?? STATUS_OPTIONS[0];
  const needle = q.trim().toLowerCase();
  const rows = base
    .filter((j) => !tier || j.urgency === tier)
    .filter((j) => matchStatus.match(displayStatusOf(j)))
    .filter((j) => !needle || `${j.title} ${j.suburb} ${j.category}`.toLowerCase().includes(needle));

  const bannerText = dashFilter === "open" ? "open internal and external staffing requests"
    : dashFilter === "applications" ? "open requests with applications" : null;

  return (
    <div className="pd-workspace">
      <div className="pd-content">
      <div className="pd-breadcrumb">Provider / Staffing</div>

      {bannerText && <DashboardFilterBanner text={bannerText} onClear={clearDashFilter} />}

      <div className="pd-page-head">
        <ProviderAreaTabs />
        <div>
          <h1>Staffing requests</h1>
          <p>Manage internal cover and external applications in one place.</p>
        </div>
        <div className="pd-buttons">
          <Link href="/provider/shift-blast" className="pd-btn"><Send />Shift Blast — SMS</Link>
          <button type="button" className="pd-btn" onClick={() => setMapOpen(true)}><MapPin />Map view</button>
          <button type="button" className="pd-btn pd-btn-primary" onClick={() => setPosting(true)}><Plus />Post a Shift</button>
        </div>
      </div>

      <section className="pd-panel">
        <div className="pd-panel-head"><h2>Your staffing requests</h2></div>

        <TimingCards value={tier} onChange={setTier} count={count} label="Staffing request timing" />

        <div className="pd-toolbar" style={{ border: 0, borderRadius: 0, marginBottom: 0 }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, suburb or service…" aria-label="Search staffing" />
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Request status">
            {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>

        {jobs === null ? (
          <div className="pd-quiet-empty">Loading…</div>
        ) : error ? (
          <p className="pd-quiet-empty m-0 text-red-600">{error}</p>
        ) : rows.length === 0 ? (
          <div className="pd-empty">
            <CalendarDays />
            <h3>No matching requests</h3>
            <p>Try different filters or create a staffing request.</p>
          </div>
        ) : rows.map((j) => (
          <StaffingRequestRow key={j.id} job={j} onView={() => setDetail(j.id)} onManage={() => setReview(j)} />
        ))}
        <div style={{ height: 8 }} />
        <p className="pd-privacy m-0"><ShieldCheck />Applications and confirmations remain accessible after a plan or introductory allowance ends.</p>
      </section>

      <ApproachWorker onSend={() => setOffering(true)} />

      {offering && <SendInternalOfferFlow direct onClose={() => setOffering(false)} onSent={() => router.push("/provider/offers-assignments")} />}
      {review && <ApplicationsFlow job={review} start="manage" onClose={() => { setReview(null); refresh(); }} onViewDetails={() => { const id = review.id; setReview(null); setDetail(id); }} />}
      {detail && <RequestDetailDialog jobId={detail} own onClose={() => { setDetail(null); refresh(); }} />}
      {posting && <PostShiftDialog onClose={() => { setPosting(false); api.get<{ jobs: StaffingRow[] }>("/jobs/my").then((r) => setJobs(r.jobs ?? [])).catch(() => undefined); }} />}
      {mapOpen && <NearbyRequestsDialog requests={rows} onClose={() => setMapOpen(false)} onOpen={(id) => { setMapOpen(false); setDetail(id); }} />}
      </div>
    </div>
  );
}

// One staffing request row (timing bar, badge, place, time, applications, rate) — shared with the dashboard board.
export function StaffingRequestRow({ job: j, onManage }: { job: StaffingRow; onView?: () => void; onManage: () => void }) {
  const t = tierFor(j.urgency);
  const ds = displayStatusOf(j);
  const apps = j._count?.applications ?? 0;
  const slots = j.staffing;
  const rate = j.budgetPerHour != null && j.budgetPerHour !== "" ? Number(j.budgetPerHour) : null;
  return (
    <article className="pd-request-row" data-urgency={laneSlug(t.key)}>
      <div>
        <div className="pd-row-title">
          <TierBadge urgency={t.key} />
          <strong>{j.title}</strong>
          {ds !== "Live" && <span className={`pd-badge${ds === "Confirmed" ? " pd-badge-green" : ""}`}>{ds}</span>}
        </div>
        <div className="pd-row-meta">
          <span><MapPin />{j.suburb}</span>
          <span><CalendarDays />{shiftText(j.scheduledStartAt, `${fmtDay(j.scheduledStartAt)} · ${fmtTime(j.scheduledStartAt)}${j.scheduledEndAt ? `–${fmtTime(j.scheduledEndAt)}` : ""}`)}</span>
          <span><Users />{apps} application{apps === 1 ? "" : "s"}</span>
          {slots && slots.workersRequired > 1 && <span>{slots.filled}/{slots.workersRequired} filled</span>}
          {slots && slots.offersAccepted > 0 && <span className="font-semibold text-[#c91355]">{slots.offersAccepted} to confirm</span>}
        </div>
      </div>
      <div className="pd-row-end">
        {rate !== null && <strong>${rate.toFixed(2)}/hr</strong>}
        <div className="pd-buttons">
          {/* Provider demo: one "Manage shift" button; the manage dialog links to the full details. */}
          <button type="button" className="pd-btn pd-btn-md pd-btn-primary" onClick={onManage}>Manage shift</button>
        </div>
      </div>
    </article>
  );
}
