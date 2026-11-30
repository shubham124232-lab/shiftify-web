"use client";

// Independent Support Worker dashboard (client demo, 5 Nov 2026): one slim access strip, the Available Now toggle
// (included in Basic), four linked counts, opportunities by timing, attention items and Refer & Earn.
// A Provider-managed Team Member keeps their own personal dashboard.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Mail, Link2, CalendarDays, MessageCircle, MapPin, Gift, FileWarning, Zap } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/lib/api";
import { getDashboard, type WorkerDashboard } from "@/lib/api/dashboard";
import { ManagedWorkerDashboard } from "@/components/dashboard/ManagedWorkerDashboard";
import { SetupBanner } from "@/components/dashboard/setup-banner";
import { OffersToAnswer } from "@/components/booking/OffersToAnswer";
import { TimingCards, TierBadge } from "@/components/provider/timing";
import { categoryLabel } from "@/components/dashboard/my-requests-card";
import { useWorkerAccess, WorkerAccessStrip } from "@/components/worker/WorkerAccess";

// Hidden 2026-11-30: document expiry notices are off (code kept).
const DOCUMENT_EXPIRY_NOTICES_ENABLED: boolean = false;

interface ExpiringDoc { id: string; docType: string; fileName: string; expiryDate: string | null }
function AvailableNowToggle({ state, onChange }: { state?: { isAvailableNow: boolean; availableNowUntil: string | null }; onChange: () => void }) {
  const { basic, loading } = useWorkerAccess();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const on = !!state?.isAvailableNow;
  async function turnOff() {
    setBusy(true); setErr(null);
    try { await api.patch("/users/me/profile/worker", { isAvailableNow: false }); onChange(); }
    catch (e) { setErr(e instanceof Error ? e.message : "Could not update Available Now"); }
    finally { setBusy(false); }
  }
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#e4e6ed] bg-white px-4 py-3">
      <Zap className={`h-5 w-5 ${on ? "text-[#008565]" : "text-[#69707e]"}`} strokeWidth={1.7} />
      <div className="min-w-0 flex-1">
        <strong className="block text-sm text-[#17181d]">Available Now {on ? "On" : "Off"}</strong>
        <span className="text-xs text-[#69707e]">
          {on ? (state?.availableNowUntil ? `Expires ${new Date(state.availableNowUntil).toLocaleString("en-AU", { weekday: "short", hour: "numeric", minute: "2-digit" })}` : "Expires automatically")
            : loading ? "…" : basic ? "Included in Basic. Turn it on when you can start immediately." : "Included in Basic. Choose Basic to turn it on."}
        </span>
        {err && <span className="block text-xs text-red-700">{err}</span>}
      </div>
      {on ? (
        <span className="pd-buttons"><Link href="/availability?tab=now" className="pd-btn pd-btn-sm">Edit</Link><button type="button" className="pd-btn pd-btn-sm" disabled={busy} onClick={turnOff}>{busy ? "…" : "Turn off"}</button></span>
      ) : basic ? <Link href="/availability?tab=now" className="pd-btn pd-btn-sm pd-btn-primary">Turn on</Link> : <Link href="/subscription" className="pd-btn pd-btn-sm">View Basic</Link>}
    </div>
  );
}

export default function WorkerDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<WorkerDashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [docs, setDocs] = useState<ExpiringDoc[]>([]);
  const [invites, setInvites] = useState<number | null>(null);
  const [connections, setConnections] = useState<number | null>(null);
  const [tier, setTier] = useState("");
  const [reload, setReload] = useState(0);
  const managed = user?.accountType === "MANAGED";

  useEffect(() => {
    if (managed) return;
    getDashboard().then((d) => setData(d as WorkerDashboard)).catch((e) => setError(e instanceof Error ? e.message : "Could not load your dashboard"));
  }, [managed, reload]);
  useEffect(() => {
    if (managed) return;
    if (DOCUMENT_EXPIRY_NOTICES_ENABLED) {
      api.get<{ documents: ExpiringDoc[] }>("/users/me/documents").then((r) => {
        const soon = Date.now() + 30 * 86400000;
        setDocs((r.documents ?? []).filter((d) => d.expiryDate && new Date(d.expiryDate).getTime() < soon));
      }).catch(() => {});
    }
    api.get<{ invites: { status: string }[] }>("/job-invites").then((r) => setInvites((r.invites ?? []).filter((i) => i.status === "PENDING").length)).catch(() => setInvites(0));
    api.get<{ jobs: { ownApplicationStatus?: string | null; status: string }[] }>("/jobs/my")
      .then((r) => setConnections((r.jobs ?? []).filter((j) => ["INTERESTED", "SHORTLISTED"].includes(j.ownApplicationStatus ?? "") && j.status === "OPEN").length))
      .catch(() => setConnections(0));
  }, [managed]);

  const matched = useMemo(() => data?.matchedJobs ?? [], [data]);
  const shown = matched.filter((j) => !tier || j.urgency === tier).slice(0, 5);
  if (!user) return null;
  if (managed) return <ManagedWorkerDashboard />;

  const counts = [
    { n: invites, label: "Invitations", icon: Mail, href: "/job-invites" },
    { n: connections, label: "Active connections", icon: Link2, href: "/connections/my" },
    { n: data?.stats?.upcomingShifts ?? null, label: "Upcoming support", icon: CalendarDays, href: "/my-support" },
    { n: data?.stats?.unreadMessages ?? data?.unreadMessages ?? null, label: "Unread messages", icon: MessageCircle, href: "/messages" },
  ];

  return (
    <div className="ws-page pt-6 pd-dash">
      <p className="m-0 mb-3 text-xs text-[#9095a0]">Independent Support Worker / My Dashboard</p>
      <div className="pd-page-head">
        <div><h1>My Dashboard</h1><p className="m-0 mt-2 text-sm text-[#69707e]">Independent Support Worker · Your availability, opportunities and agreed support.</p></div>
        <div className="min-w-[280px]"><AvailableNowToggle state={data?.availableNow} onChange={() => setReload((n) => n + 1)} /></div>
      </div>
      <SetupBanner />
      <OffersToAnswer />
      <WorkerAccessStrip />
      {error && <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {counts.map((c) => (
          <Link key={c.label} href={c.href} className="pd-stat">
            <div className="pd-stat-top"><span>{c.label}</span><c.icon /></div>
            <p className="pd-stat-num">{c.n ?? "–"}</p>
            <div className="pd-stat-foot"><small>Open list</small><span>↗</span></div>
          </Link>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Find your next shift</h2><Link href="/jobs" className="text-sm font-semibold text-[#c91355]">Browse all</Link></div>
          <div className="p-5 pb-0"><TimingCards value={tier} onChange={setTier} count={(k) => matched.filter((j) => !k || j.urgency === k).length} /></div>
          {data === null ? <div className="pd-quiet-empty">Loading…</div> : shown.length === 0 ? (
            <div className="pd-empty"><h3>No matching requests in this timing</h3><p>Browse all requests or set your area and services to see more matches.</p><Link href="/jobs" className="pd-btn pd-btn-primary">Browse requests</Link></div>
          ) : (
            <div style={{ padding: "8px 0" }}>
              {shown.map((j) => (
                <article key={j.id} className="pd-request-row">
                  <div><div className="pd-row-title"><TierBadge urgency={j.urgency} /><strong>{categoryLabel(j.category)}</strong></div>
                    <div className="pd-row-meta"><span><MapPin />{j.suburb}</span><span><CalendarDays />{new Date(j.scheduledStartAt).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span></div></div>
                  <div className="pd-row-end"><Link href={`/jobs/${j.id}`} className="pd-btn pd-btn-md">View</Link></div>
                </article>
              ))}
            </div>
          )}
        </section>

        <div>
          <section className="pd-panel pd-panel-pad">
            <MapPin className="h-5 w-5 text-[#c91355]" strokeWidth={1.7} />
            <h2 className="m-0 mt-2 text-base font-extrabold text-[#17181d]">Nearby shifts</h2>
            <p className="m-0 mt-1 text-sm text-[#69707e]">Suburb markers only — exact addresses stay protected. Distances are approximate.</p>
            <div className="pd-buttons mt-3"><Link href="/live-dashboard" className="pd-btn pd-btn-sm pd-btn-primary">Explore map</Link><Link href="/jobs/alerts" className="pd-btn pd-btn-sm">Set area and filters</Link></div>
          </section>
          <section className="pd-panel">
            <div className="pd-panel-head"><h2>Needs attention</h2></div>
            {docs.length === 0 ? <div className="pd-quiet-empty">Nothing needs attention right now.</div> : (
              <ul className="m-0 list-none divide-y divide-[#eef0f4] p-0">
                {docs.map((d) => (
                  <li key={d.id} className="flex items-center gap-3 px-5 py-3">
                    <FileWarning className="h-4 w-4 shrink-0 text-[#d77a10]" />
                    <span className="flex-1 text-sm text-[#17181d]">{d.docType.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase())} {d.expiryDate && new Date(d.expiryDate) < new Date() ? "has expired" : "expires soon"}</span>
                    <Link href="/documents" className="pd-btn pd-btn-sm">Update</Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="pd-panel pd-panel-pad">
            <Gift className="h-5 w-5 text-[#c91355]" strokeWidth={1.7} />
            <h2 className="m-0 mt-2 text-base font-extrabold text-[#17181d]">Refer &amp; Earn</h2>
            <p className="m-0 mt-1 text-sm text-[#69707e]">10 qualifying registrations unlock your next month of Basic free.</p>
            <Link href="/refer-and-earn" className="pd-btn pd-btn-sm mt-3">Open Refer &amp; Earn</Link>
          </section>
        </div>
      </div>
    </div>
  );
}
