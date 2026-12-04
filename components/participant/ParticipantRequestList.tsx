"use client";

// Participant workspace request list (client demo, 5 Nov 2026). The demo uses one list for My Requests, Connections,
// Upcoming Support and Support History — each screen only changes the heading and which stages it starts on.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { MapPin, Users, Plus } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { TimingCards, TierBadge, tierFor, laneSlug } from "@/components/provider/timing";
import { categoryLabel } from "@/components/dashboard/my-requests-card";
import { shiftText } from "@/lib/schedule";

// 3-step booking flow statuses (client demos, 18 Nov 2026): posted → offer sent → accepted = confirmed.
// Participant demo status list (18 Nov 2026).
export const PARTICIPANT_STAGES = [
  "Open", "Responses received", "Offer sent", "Worker offer sent", "Confirmed", "In progress", "Completion reported", "Completed", "Cancelled", "Expired",
] as const;

export interface ParticipantJob {
  id: string; title: string | null; category: string; urgency: string; suburb: string; state: string;
  scheduledStartAt: string; scheduledEndAt?: string | null; status: string; postedAt: string;
  _count?: { applications: number }; deliveredByName?: string | null; requestStage?: string | null;
  budgetPerHour?: number | string | null; isRecurring?: boolean;
}

export function stageOf(j: ParticipantJob): string {
  // An offer nobody accepted before the start has expired (same rule as the request page).
  if (["OFFERED", "ASSIGNED"].includes(j.status) && ["Offer sent", "Worker offer sent"].includes(j.requestStage ?? "") && new Date(j.scheduledStartAt) <= new Date()) return "Expired";
  if (j.requestStage) return j.requestStage;
  return ({ DRAFT: "Draft", OPEN: (j._count?.applications ?? 0) > 0 ? "Responses received" : "Open", OFFERED: "Offer sent", ASSIGNED: "Confirmed",
    IN_PROGRESS: "In progress", COMPLETED: "Completion reported", CONFIRMED: "Completed", CANCELLED: "Cancelled" } as Record<string, string>)[j.status] ?? "Open";
}

const STAGE_CLS: Record<string, string> = {
  "Responses received": "pd-badge pd-badge-urgent", "Completion reported": "pd-badge pd-badge-urgent", "Offer sent": "pd-badge pd-badge-urgent",
  Confirmed: "pd-badge pd-badge-green", "In progress": "pd-badge pd-badge-green", Completed: "pd-badge",
  Cancelled: "pd-badge", Open: "pd-badge pd-badge-routine",
};

const fmtDay = (iso: string) => shiftText(iso, new Date(iso).toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" }));
const fmtTime = (iso: string) => shiftText(iso, new Date(iso).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" }).toLowerCase());

export function useParticipantJobs() {
  const [jobs, setJobs] = useState<ParticipantJob[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.get<{ jobs: ParticipantJob[] }>("/jobs/my")
      .then((r) => setJobs(r.jobs ?? []))
      .catch((e) => { setError(e instanceof Error ? e.message : "Could not load your requests"); setJobs([]); });
  }, []);
  return { jobs, error };
}

const money = (v: number | string | null | undefined) => (v == null || v === "" ? null : new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(Number(v)));
const fmtWhen = (iso: string) => shiftText(iso, new Date(iso).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }));

export function ParticipantRequestRow({ job: j, cta = "View request" }: { job: ParticipantJob; cta?: string }) {
  const t = tierFor(j.urgency);
  const stage = stageOf(j);
  const apps = j._count?.applications ?? 0;
  const rate = money(j.budgetPerHour);
  return (
    <article className="pd-request-row" data-urgency={laneSlug(t.key)}>
      <div>
        <div className="pd-row-title">
          <TierBadge urgency={t.key} />
          <span className={STAGE_CLS[stage] ?? "pd-badge"}>{stage}</span>
        </div>
        <strong className="block text-[15px] text-[#17181d]">{j.title || categoryLabel(j.category)}</strong>
        <div className="pd-row-meta">
          <span><MapPin />{j.suburb} · {fmtWhen(j.scheduledStartAt)}{rate ? ` · ${rate}/hr` : ""}</span>
        </div>
        <div className="pd-row-meta">
          <span><Users />{apps} response{apps === 1 ? "" : "s"}{j.deliveredByName ? ` · ${j.deliveredByName}` : ""}</span>
        </div>
      </div>
      <div className="pd-row-end">
        <div className="pd-buttons">
          <Link href={`/jobs/${j.id}`} className="pd-btn pd-btn-sm pd-btn-primary">{cta}</Link>
          {["Completed", "Cancelled"].includes(stage) && <Link href={`/jobs/post?repost=${j.id}`} className="pd-btn pd-btn-sm">Book again / Repost</Link>}
        </div>
      </div>
    </article>
  );
}

export function ParticipantRequestList({ title, description = "Track the current stage of each support arrangement.", stages, withResponses = false, emptyTitle = "No requests in this view", emptyBody = "Try another status or create a support request.", showTiming = false }: {
  title: string; description?: string;
  /** Stages this screen covers. Omit for every stage. The status filter always lists every stage, as in the demo. */
  stages?: readonly string[];
  /** Participant demo "Connections" and "Messages": only requests that have at least one response. */
  withResponses?: boolean;
  emptyTitle?: string; emptyBody?: string; showTiming?: boolean;
}) {
  const { jobs, error } = useParticipantJobs();
  const [status, setStatus] = useState("");
  const [tier, setTier] = useState("");
  const allowed = stages ?? PARTICIPANT_STAGES;
  const base = useMemo(() => (jobs ?? []).filter((j) => j.status !== "DRAFT" && allowed.includes(stageOf(j)) && (!withResponses || (j._count?.applications ?? 0) > 0)), [jobs, allowed, withResponses]);
  const rows = base.filter((j) => (!status || stageOf(j) === status) && (!tier || j.urgency === tier));
  return (
    <>
      <PageHeader title={title} description={description}
        actions={<Link href="/jobs/post" className="pd-btn pd-btn-primary"><Plus />Post request</Link>} />
      <div className="ws-page">
        {error && <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        {showTiming && <TimingCards value={tier} onChange={setTier} count={(k) => base.filter((j) => !k || j.urgency === k).length} />}
        <section className="pd-panel">
          <div className="pd-toolbar">
            <label className="flex items-center gap-2 text-sm font-semibold text-[#17181d]">Status
              <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
                <option value="">All</option>
                {PARTICIPANT_STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
          </div>
          <div className="pd-panel-head"><h2>Requests</h2></div>
          {jobs === null ? <div className="pd-quiet-empty">Loading…</div> : rows.length === 0 ? (
            <div className="pd-empty"><h3>{emptyTitle}</h3><p>{emptyBody}</p></div>
          ) : (
            <div style={{ padding: "8px 0" }}>{rows.map((j) => <ParticipantRequestRow key={j.id} job={j} />)}</div>
          )}
        </section>
      </div>
    </>
  );
}
