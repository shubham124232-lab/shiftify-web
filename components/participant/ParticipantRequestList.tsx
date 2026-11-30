"use client";

// Participant workspace request list (client demo, 5 Nov 2026). The demo uses one list for My Requests, Connections,
// Upcoming Support and Support History — each screen only changes the heading and which stages it starts on.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MapPin, CalendarDays, Users, Plus } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { TimingCards, TierBadge, tierFor, laneSlug } from "@/components/provider/timing";
import { categoryLabel } from "@/components/dashboard/my-requests-card";

// 3-step booking flow statuses (client demos, 18 Nov 2026): posted → offer sent → accepted = confirmed.
export const PARTICIPANT_STAGES = [
  "Open", "Responses received", "Offer sent", "Confirmed", "In progress", "Completion reported", "Completed", "Cancelled",
] as const;

export interface ParticipantJob {
  id: string; title: string | null; category: string; urgency: string; suburb: string; state: string;
  scheduledStartAt: string; scheduledEndAt?: string | null; status: string; postedAt: string;
  _count?: { applications: number }; deliveredByName?: string | null; requestStage?: string | null;
  budgetPerHour?: number | string | null; isRecurring?: boolean;
}

export function stageOf(j: ParticipantJob): string {
  if (j.requestStage) return j.requestStage;
  return ({ DRAFT: "Draft", OPEN: (j._count?.applications ?? 0) > 0 ? "Responses received" : "Open", ASSIGNED: "Offer sent",
    IN_PROGRESS: "In progress", COMPLETED: "Completion reported", CONFIRMED: "Completed", CANCELLED: "Cancelled" } as Record<string, string>)[j.status] ?? "Open";
}

const STAGE_CLS: Record<string, string> = {
  "Responses received": "pd-badge pd-badge-urgent", "Completion reported": "pd-badge pd-badge-urgent", "Offer sent": "pd-badge pd-badge-urgent",
  Confirmed: "pd-badge pd-badge-green", "In progress": "pd-badge pd-badge-green", Completed: "pd-badge",
  Cancelled: "pd-badge", Open: "pd-badge pd-badge-routine",
};

const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" });
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" }).toLowerCase();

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

// "Book again" / "Repost" (client demos, 18 Nov 2026): copies a past request into a new draft with the same details.
function BookAgainButton({ jobId, label }: { jobId: string; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className="pd-btn pd-btn-md" disabled={busy} style={{ minHeight: 44 }}
      onClick={async () => {
        setBusy(true);
        try { const r = await api.post<{ job: { id: string } }>(`/jobs/${jobId}/duplicate`, {}); router.push(`/jobs/${r.job.id}`); }
        catch { setBusy(false); }
      }}>{busy ? "Copying…" : label}</button>
  );
}

export function ParticipantRequestRow({ job: j, cta = "View request" }: { job: ParticipantJob; cta?: string }) {
  const t = tierFor(j.urgency);
  const stage = stageOf(j);
  const apps = j._count?.applications ?? 0;
  return (
    <article className="pd-request-row" data-urgency={laneSlug(t.key)}>
      <div>
        <div className="pd-row-title">
          <TierBadge urgency={t.key} />
          <strong>{j.title || categoryLabel(j.category)}</strong>
          <span className={STAGE_CLS[stage] ?? "pd-badge"}>{stage}</span>
        </div>
        <div className="pd-row-meta">
          <span><MapPin />{j.suburb}</span>
          <span><CalendarDays />{fmtDay(j.scheduledStartAt)} · {fmtTime(j.scheduledStartAt)}{j.scheduledEndAt ? `–${fmtTime(j.scheduledEndAt)}` : ""}</span>
          {j.status === "OPEN" && <span><Users />{apps} response{apps === 1 ? "" : "s"}</span>}
          {j.deliveredByName && <span>With {j.deliveredByName}</span>}
        </div>
      </div>
      <div className="pd-row-end">
        <div className="pd-buttons">
          {["Completed", "Cancelled", "Completion reported"].includes(stage) && <BookAgainButton jobId={j.id} label={j.deliveredByName ? "Book again" : "Repost"} />}
          <Link href={`/jobs/${j.id}`} className="pd-btn pd-btn-md">{cta}</Link>
        </div>
      </div>
    </article>
  );
}

export function ParticipantRequestList({ title, description, stages, emptyTitle = "No requests in this view", emptyBody = "Try another status or create a support request.", showTiming = false }: {
  title: string; description: string;
  /** Stages this screen covers; the status filter offers only these (plus All). Omit for every stage. */
  stages?: readonly string[];
  emptyTitle?: string; emptyBody?: string; showTiming?: boolean;
}) {
  const { jobs, error } = useParticipantJobs();
  const [status, setStatus] = useState("");
  const [tier, setTier] = useState("");
  const allowed = stages ?? PARTICIPANT_STAGES;
  const base = useMemo(() => (jobs ?? []).filter((j) => j.status !== "DRAFT" && allowed.includes(stageOf(j))), [jobs, allowed]);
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
                {allowed.map((s) => <option key={s} value={s}>{s}</option>)}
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
