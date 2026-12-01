"use client";

// Independent Support Worker dashboard (Support Worker demo): Available Now switch and Find shifts in the heading, the
// slim access strip, four tiles, Needs your action, Upcoming support, My Schedule, Find your next shift with timing
// lanes, Offers to answer, the nearby teaser and "Grow your opportunities". A Provider-managed Team Member keeps
// their own personal dashboard. Document expiry notices stay off (client decision, 30 Nov 2026).
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Mail, Link2, CalendarDays, MessageCircle } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/lib/api";
import { getDashboard, type WorkerDashboard } from "@/lib/api/dashboard";
import { ManagedWorkerDashboard } from "@/components/dashboard/ManagedWorkerDashboard";
import { OffersToAnswer } from "@/components/booking/OffersToAnswer";
import { TimingCards, TierBadge } from "@/components/provider/timing";
import { categoryLabel } from "@/components/dashboard/my-requests-card";
import { useWorkerAccess, WorkerAccessStrip } from "@/components/worker/WorkerAccess";
import { WorkerChecksBanner } from "@/components/checks/WorkerChecksScreens";

interface MyJob { id: string; title: string; category: string; urgency: string; suburb: string; scheduledStartAt: string; status: string; workerConfirmedAt?: string | null; ownApplicationStatus?: string | null; respondBy?: string | null }
interface Invite { id: string; status: string; job?: { id: string; title: string; category: string; urgency: string; suburb: string } | null }
interface Schedule { id: string; listingType: string; days?: string | null; timeBlock?: string | null; status: string }

const TYPE_LABEL: Record<string, string> = { SPECIFIC_DATE: "Specific date", WEEKLY: "Weekly recurring", FORTNIGHTLY: "Fortnightly", DATE_RANGE: "Date range", ONGOING: "Ongoing", WEEKEND: "Weekend", OVERNIGHT: "Overnight", TEMPORARY_COVER: "Temporary cover", BACKUP: "Backup" };
const when = (iso: string) => new Date(iso).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

function AvailableNowSwitch({ on, onChange }: { on: boolean; onChange: () => void }) {
  const { basic } = useWorkerAccess();
  const [busy, setBusy] = useState(false);
  async function toggle() {
    if (!on) { window.location.href = basic ? "/worker/available-now" : "/subscription"; return; }
    setBusy(true);
    try { await api.patch("/users/me/profile/worker", { isAvailableNow: false }); onChange(); } finally { setBusy(false); }
  }
  return (
    <span className="inline-flex items-center gap-2 rounded-lg border border-[#e4e6ed] bg-white px-3 py-1.5 text-sm">
      <span>Available Now <small className="text-[#69707e]">{on ? "On" : "Off"}</small></span>
      <button type="button" role="switch" aria-label="Available Now" aria-checked={on} disabled={busy} onClick={toggle}
        className={`relative h-5 w-9 rounded-full transition ${on ? "bg-[#008565]" : "bg-[#cfd3dc]"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${on ? "left-[18px]" : "left-0.5"}`} />
      </button>
    </span>
  );
}

export default function WorkerDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<WorkerDashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [invites, setInvites] = useState<Invite[] | null>(null);
  const [jobs, setJobs] = useState<MyJob[] | null>(null);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [tier, setTier] = useState("");
  const [reload, setReload] = useState(0);
  const managed = user?.accountType === "MANAGED";

  useEffect(() => {
    if (managed) return;
    getDashboard().then((d) => setData(d as WorkerDashboard)).catch((e) => setError(e instanceof Error ? e.message : "Could not load your dashboard"));
  }, [managed, reload]);
  useEffect(() => {
    if (managed) return;
    api.get<{ invites: Invite[] }>("/job-invites").then((r) => setInvites((r.invites ?? []).filter((i) => i.status === "PENDING"))).catch(() => setInvites([]));
    api.get<{ jobs: MyJob[] }>("/jobs/my").then((r) => setJobs(r.jobs ?? [])).catch(() => setJobs([]));
    api.get<{ listings: Schedule[] }>("/availability-listings/mine").then((r) => setSchedules((r.listings ?? []).filter((l) => l.status === "ACTIVE"))).catch(() => {});
  }, [managed]);

  const matched = useMemo(() => data?.matchedJobs ?? [], [data]);
  const lane = matched.filter((j) => !tier || j.urgency === tier).slice(0, 3);
  const offers = (jobs ?? []).filter((j) => j.status === "ASSIGNED" && !j.workerConfirmedAt && j.ownApplicationStatus === "SELECTED");
  const upcoming = (jobs ?? []).filter((j) => (j.status === "ASSIGNED" && !!j.workerConfirmedAt) || j.status === "IN_PROGRESS").slice(0, 2);
  const connections = (jobs ?? []).filter((j) => ["INTERESTED", "SHORTLISTED"].includes(j.ownApplicationStatus ?? "") && j.status === "OPEN").length;
  if (!user) return null;
  if (managed) return <ManagedWorkerDashboard />;

  const counts = [
    { n: invites?.length ?? null, label: "Invitations", icon: Mail, href: "/job-invites" },
    { n: jobs ? connections : null, label: "Active connections", icon: Link2, href: "/connections/my" },
    { n: jobs ? upcoming.length : null, label: "Upcoming support", icon: CalendarDays, href: "/my-support" },
    { n: data?.stats?.unreadMessages ?? data?.unreadMessages ?? null, label: "Unread messages", icon: MessageCircle, href: "/messages" },
  ];
  const rowCls = "flex items-center justify-between gap-3 px-5 py-3";

  return (
    <div className="ws-page pt-6 pd-dash">
      <p className="m-0 mb-3 text-xs text-[#9095a0]">Independent Support Worker / My Dashboard</p>
      <div className="pd-page-head">
        <div><h1>My Dashboard</h1><p className="m-0 mt-2 text-sm text-[#69707e]">Independent Support Worker · Your availability, opportunities and agreed support.</p></div>
        <div className="pd-buttons"><AvailableNowSwitch on={!!data?.availableNow?.isAvailableNow} onChange={() => setReload((n) => n + 1)} /><Link href="/jobs" className="pd-btn pd-btn-primary">Find shifts</Link></div>
      </div>
      <WorkerChecksBanner />
      <WorkerAccessStrip />
      {error && <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {counts.map((c) => (
          <Link key={c.label} href={c.href} className="pd-stat">
            <div className="pd-stat-top"><span>{c.label}</span><c.icon /></div>
            <p className="pd-stat-num">{c.n ?? "–"}</p>
            <div className="pd-stat-foot"><small>{c.label}</small><span>↗</span></div>
          </Link>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Needs your action</h2></div>
          {jobs === null || invites === null ? <div className="pd-quiet-empty">Loading…</div> : offers.length + invites.length === 0 ? (
            <div className="pd-quiet-empty">Nothing needs your action right now.</div>
          ) : (
            <ul className="m-0 list-none divide-y divide-[#eef0f4] p-0">
              {offers.map((j) => {
                const live = !j.respondBy || new Date(j.respondBy) > new Date();
                return (
                  <li key={j.id} className={rowCls}>
                    <div><span className="pd-badge pd-badge-urgent">Action needed</span><strong className="mt-1 block text-sm text-[#17181d]">{live ? "Offer ready to review" : "Offer expired"}</strong>
                      <span className="text-xs text-[#69707e]">{categoryLabel(j.category)}{j.respondBy ? ` · Respond by ${when(j.respondBy)}` : ""}</span></div>
                    <Link href={`/jobs/${j.id}`} className="pd-btn pd-btn-sm pd-btn-primary">Review offer</Link>
                  </li>
                );
              })}
              {invites.map((i) => (
                <li key={i.id} className={rowCls}>
                  <div>{i.job && <TierBadge urgency={i.job.urgency} />}<strong className="mt-1 block text-sm text-[#17181d]">{i.job?.title ?? "Invitation"}</strong>
                    <span className="text-xs text-[#69707e]">Review the timing and respond.</span></div>
                  <Link href="/job-invites" className="pd-btn pd-btn-sm">Review</Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <div>
          <section className="pd-panel">
            <div className="pd-panel-head"><h2>Upcoming support</h2><Link href="/calendar" className="text-sm font-semibold text-[#c91355]">Calendar</Link></div>
            {upcoming.length === 0 ? <div className="pd-quiet-empty">Confirmed support will appear here after you accept an arrangement.</div> : (
              <ul className="m-0 list-none divide-y divide-[#eef0f4] p-0">{upcoming.map((j) => (
                <li key={j.id} className={rowCls}>
                  <div><span className="pd-badge pd-badge-green">{j.status === "IN_PROGRESS" ? "In progress" : "Upcoming"}</span><strong className="mt-1 block text-sm text-[#17181d]">{categoryLabel(j.category)}</strong><span className="text-xs text-[#69707e]">{when(j.scheduledStartAt)} · {j.suburb}</span></div>
                  <Link href={`/jobs/${j.id}`} className="pd-btn pd-btn-sm">Open</Link>
                </li>
              ))}</ul>
            )}
          </section>
          <section className="pd-panel">
            <div className="pd-panel-head"><h2>My Schedule</h2><Link href="/worker/schedule" className="text-sm font-semibold text-[#c91355]">Update</Link></div>
            {schedules.length === 0 ? <div className="pd-quiet-empty">No availability published yet.</div> : (
              <details className="px-5 py-3"><summary className="cursor-pointer text-sm font-semibold text-[#17181d]">{schedules.length} active schedule{schedules.length === 1 ? "" : "s"}</summary>
                <ul className="m-0 mt-2 list-none divide-y divide-[#eef0f4] p-0">{schedules.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-2 text-sm"><span><strong>{TYPE_LABEL[s.listingType] ?? s.listingType}</strong><span className="block text-xs text-[#69707e]">{[s.days, s.timeBlock].filter(Boolean).join(" · ")}</span></span><Link href="/worker/schedule" className="pd-btn pd-btn-sm">Manage</Link></li>
                ))}</ul>
              </details>
            )}
          </section>
        </div>
      </div>

      <section className="pd-panel">
        <div className="pd-panel-head"><h2>Find your next shift</h2><Link href="/jobs" className="text-sm font-semibold text-[#c91355]">Browse all</Link></div>
        <div className="p-5 pb-0"><TimingCards value={tier} onChange={setTier} count={(k) => matched.filter((j) => !k || j.urgency === k).length} /></div>
        {data === null ? <div className="pd-quiet-empty">Loading…</div> : lane.length === 0 ? <div className="pd-quiet-empty">No matching shifts in this timing category.</div> : (
          <ul className="m-0 list-none divide-y divide-[#eef0f4] p-0">{lane.map((j) => (
            <li key={j.id} className={rowCls}>
              <div><TierBadge urgency={j.urgency} /><strong className="mt-1 block text-sm text-[#17181d]">{categoryLabel(j.category)}</strong><span className="text-xs text-[#69707e]">{j.suburb} · {when(j.scheduledStartAt)}</span></div>
              <Link href={`/jobs/${j.id}`} className="pd-btn pd-btn-sm">View</Link>
            </li>
          ))}</ul>
        )}
      </section>

      <OffersToAnswer />

      <section className="pd-panel pd-panel-pad">
        <span className="text-xs font-bold uppercase tracking-wide text-[#c91355]">Opportunities near you</span>
        <h2 className="m-0 mt-1 text-lg font-extrabold text-[#17181d]">See where your next shift could be.</h2>
        <p className="m-0 mt-1 text-sm text-[#69707e]">Explore request timing, posted rates and distance from your chosen suburb.</p>
        <div className="pd-buttons mt-3"><Link href="/worker/nearby" className="pd-btn pd-btn-primary">Explore nearby shifts</Link><Link href="/jobs/alerts" className="pd-btn">Saved searches &amp; alerts</Link></div>
      </section>

      <details className="pd-panel pd-panel-pad">
        <summary className="cursor-pointer text-sm font-semibold text-[#17181d]">Grow your opportunities · Profile visibility, saved searches &amp; membership</summary>
        <div className="pd-buttons mt-4"><Link href="/worker/profile-preview" className="pd-btn">Profile visibility</Link><Link href="/jobs/alerts" className="pd-btn">Saved searches &amp; alerts</Link><Link href="/subscription" className="pd-btn">Compare membership</Link></div>
        <p className="m-0 mt-3 text-sm text-[#69707e]">Keep your profile and availability current so eligible users can find and invite you. Basic provides unlimited eligible Connect actions; My Schedule and Available Now are included in Basic.</p>
      </details>
    </div>
  );
}
