"use client";

// Plan Manager dashboard (client guide, 5 Nov 2026): slim Basic status strip, four linked counts, open referral needs
// by timing, needs-attention items, a public service-area map link and pending participant connections.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FolderOpen, ClipboardList, Inbox, ShieldCheck, MapPin } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/lib/api";
import { SetupBanner } from "@/components/dashboard/setup-banner";
import { TimingCards, TierBadge } from "@/components/provider/timing";
import { DISPLAY_CLS, STAGE_LABEL, type PmCaseRow, type PmReferral, type PmResponse } from "@/components/pm/pm-shared";

export default function PlanManagerDashboard() {
  const { user } = useAuth();
  const [cases, setCases] = useState<PmCaseRow[] | null>(null);
  const [refs, setRefs] = useState<PmReferral[] | null>(null);
  const [resps, setResps] = useState<PmResponse[] | null>(null);
  const [sub, setSub] = useState<{ status?: string; plan?: { name?: string }; expiresAt?: string | null; cancelledAt?: string | null } | null | undefined>(undefined);
  const [tier, setTier] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [followUps, setFollowUps] = useState<{ jobId: string; title: string; followUpAt: string }[] | null>(null);

  useEffect(() => {
    const fail = (e: unknown) => setError(e instanceof Error ? e.message : "Some dashboard data could not load");
    api.get<{ cases: PmCaseRow[] }>("/pm/cases").then((r) => setCases(r.cases ?? [])).catch((e) => { fail(e); setCases([]); });
    api.get<{ referrals: PmReferral[] }>("/pm/workspace/referrals").then((r) => setRefs(r.referrals ?? [])).catch((e) => { fail(e); setRefs([]); });
    api.get<{ responses: PmResponse[] }>("/pm/workspace/responses").then((r) => setResps(r.responses ?? [])).catch(() => setResps([]));
    api.get<{ followUps: { jobId: string; title: string; followUpAt: string }[] }>("/pm/workspace/follow-ups").then((r) => setFollowUps(r.followUps ?? [])).catch(() => setFollowUps([]));
    api.get<{ subscription: typeof sub }>("/subscriptions/me").then((r) => setSub(r.subscription ?? null)).catch(() => setSub(null));
  }, []);

  const open = useMemo(() => (refs ?? []).filter((r) => r.status === "OPEN"), [refs]);
  const shown = open.filter((r) => !tier || r.urgency === tier).slice(0, 6);
  const activeCases = (cases ?? []).filter((c) => c.permissionStatus === "APPROVED" && !c.archived).length;
  const pendingCases = (cases ?? []).filter((c) => c.permissionStatus === "PENDING" || c.connectionStatus === "PENDING");
  const newResponses = (resps ?? []).filter((r) => r.status === "INTERESTED" && r.handoff.stage === "RESPONSE").length;
  // Connected referrals with post-connection checklist items still open (they never block the connection).
  const readiness = (resps ?? []).filter((r) => r.handoff.stage === "CONNECTED" && r.missing.length > 0);
  const attention = [
    ...readiness.map((r) => ({ key: r.id, text: `${STAGE_LABEL[r.handoff.stage]} — ${r.professional.name}`, sub: r.referral.title, href: `/pm/handoffs?app=${r.id}` })),
    ...(refs ?? []).filter((r) => r.display === "Service gap").map((r) => ({ key: r.id, text: "Service gap", sub: r.title, href: "/pm/gaps" })),
  ].slice(0, 6);
  if (!user) return null;

  const active = sub?.status === "ACTIVE";
  const counts = [
    { n: cases === null ? null : activeCases, label: "Active cases", note: "Approved participant access", icon: FolderOpen, href: "/pm/cases" },
    { n: refs === null ? null : open.length, label: "Open referrals", note: "Provider options in progress", icon: ClipboardList, href: "/referrals" },
    { n: resps === null ? null : newResponses, label: "New responses", note: "Ready for review", icon: Inbox, href: "/pm/responses" },
    { n: resps === null ? null : readiness.length, label: "Pending readiness", note: "Post-connection checklist", icon: ShieldCheck, href: "/pm/handoffs" },
  ];

  return (
    <div className="ws-page pt-6 pd-dash">
      <p className="m-0 mb-3 text-xs text-[#9095a0]">Plan Manager / My Dashboard</p>
      <div className="pd-page-head"><div><h1>My Dashboard</h1><p className="m-0 mt-2 text-sm text-[#69707e]">Support participant choice. Keep referrals and administrative follow-ups moving.</p></div></div>
      <SetupBanner />
      {sub !== undefined && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e4e6ed] bg-white px-4 py-3 text-sm text-[#17181d]">
          <span>{active ? <><strong>Basic membership · Active</strong>{sub?.cancelledAt && sub.expiresAt ? <span className="text-[#69707e]"> · Renewal cancelled — access until {new Date(sub.expiresAt).toLocaleDateString("en-AU")}</span> : null}</>
            : <><strong>Basic membership · Inactive</strong><span className="text-[#69707e]"> · New sourcing, invitations and proposals need active Basic. Existing cases and records stay available.</span></>}</span>
          <Link href="/subscription" className="pd-btn pd-btn-sm">{active ? "Manage plan" : "Activate Basic"}</Link>
        </div>
      )}
      {error && <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {counts.map((c) => (
          <Link key={c.label} href={c.href} className="pd-stat">
            <div className="pd-stat-top"><span>{c.label}</span><c.icon /></div>
            <p className="pd-stat-num">{c.n ?? "–"}</p>
            <div className="pd-stat-foot"><small>{c.note}</small><span>↗</span></div>
          </Link>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Open referral needs</h2><Link href="/referrals" className="text-sm font-semibold text-[#c91355]">View referrals</Link></div>
          <div className="p-5 pb-0"><TimingCards value={tier} onChange={setTier} count={(k) => open.filter((r) => !k || r.urgency === k).length} /></div>
          {refs === null ? <div className="pd-quiet-empty">Loading…</div> : shown.length === 0 ? (
            <div className="pd-empty"><h3>No open referrals in this timing</h3><p>Timing lanes show authorised open referrals, not worker assignments.</p><Link href="/referrals/post" className="pd-btn pd-btn-primary">Post Referral Request</Link></div>
          ) : (
            <div style={{ padding: "8px 0" }}>{shown.map((r) => (
              <article key={r.id} className="pd-request-row">
                <div><div className="pd-row-title"><span className={DISPLAY_CLS[r.display] ?? "pd-badge"}>{r.display}</span><TierBadge urgency={r.urgency} />{r.isRecurring && <span className="pd-badge">Recurring</span>}<strong>{r.title}</strong></div>
                  <div className="pd-row-meta">{r.participantShort && <span>{r.participantShort}</span>}<span>{r.suburb}</span><span>{new Date(r.scheduledStartAt).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span><span>{r.responses} response{r.responses === 1 ? "" : "s"}</span></div></div>
                <div className="pd-row-end"><Link href={`/jobs/${r.id}`} className="pd-btn pd-btn-md">Manage</Link></div>
              </article>
            ))}</div>
          )}
        </section>

        <div>
          <section className="pd-panel">
            <div className="pd-panel-head"><h2>Needs attention</h2></div>
            {attention.length === 0 ? <div className="pd-quiet-empty">Nothing needs attention right now.</div> : (
              <ul className="m-0 list-none divide-y divide-[#eef0f4] p-0">{attention.map((a) => (
                <li key={a.key + a.text} className="px-5 py-3"><Link href={a.href} className="block"><strong className="block text-sm text-[#17181d]">{a.text}</strong><span className="text-xs text-[#69707e]">{a.sub}</span></Link></li>
              ))}</ul>
            )}
          </section>
          <section className="pd-panel">
            <div className="pd-panel-head"><h2>Recent responses</h2><Link href="/pm/responses" className="text-sm font-semibold text-[#c91355]">Responses</Link></div>
            {resps === null ? <div className="pd-quiet-empty">Loading…</div> : resps.length === 0 ? <div className="pd-quiet-empty">No responses yet.</div> : (
              <ul className="m-0 list-none divide-y divide-[#eef0f4] p-0">{[...resps].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 2).map((r) => (
                <li key={r.id} className="px-5 py-3"><Link href={`/pm/responses?referral=${r.referral.id}`} className="block"><strong className="block text-sm text-[#17181d]">{r.professional.name}</strong><span className="text-xs text-[#69707e]">{r.referral.title}</span></Link></li>
              ))}</ul>
            )}
          </section>
          <section className="pd-panel">
            <div className="pd-panel-head"><h2>Upcoming follow-ups</h2><Link href="/pm/follow-ups" className="text-sm font-semibold text-[#c91355]">Calendar</Link></div>
            {followUps === null ? <div className="pd-quiet-empty">Loading…</div> : followUps.filter((f) => new Date(f.followUpAt) >= new Date(Date.now() - 86_400_000)).length === 0 ? <div className="pd-quiet-empty">No follow-ups scheduled.</div> : (
              <ul className="m-0 list-none divide-y divide-[#eef0f4] p-0">{followUps.filter((f) => new Date(f.followUpAt) >= new Date(Date.now() - 86_400_000)).slice(0, 4).map((f) => (
                <li key={f.jobId} className="px-5 py-3"><Link href={`/referrals?record=${f.jobId}`} className="block"><strong className="block text-sm text-[#17181d]">{f.title}</strong><span className="text-xs text-[#69707e]">{new Date(f.followUpAt).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span></Link></li>
              ))}</ul>
            )}
          </section>
          <section className="pd-panel">
            <div className="pd-panel-head"><h2>Pending participant connections</h2><Link href="/pm/cases" className="text-sm font-semibold text-[#c91355]">Cases</Link></div>
            {pendingCases.length === 0 ? <div className="pd-quiet-empty">No pending connections.</div> : (
              <ul className="m-0 list-none divide-y divide-[#eef0f4] p-0">{pendingCases.slice(0, 5).map((c) => (
                <li key={c.connectionId} className="flex items-center justify-between px-5 py-3 text-sm"><span className="text-[#17181d]">{c.participant.name}{c.participant.suburb ? ` · ${c.participant.suburb}` : ""}</span><span className="pd-badge pd-badge-urgent">Pending</span></li>
              ))}</ul>
            )}
          </section>
          <section className="pd-panel pd-panel-pad">
            <MapPin className="h-5 w-5 text-[#c91355]" strokeWidth={1.7} />
            <h2 className="m-0 mt-2 text-base font-extrabold text-[#17181d]">Service area</h2>
            <p className="m-0 mt-1 text-sm text-[#69707e]">Public suburb markers only. Centres and distances are illustrative.</p>
            <div className="pd-buttons mt-3"><Link href="/live-dashboard" className="pd-btn pd-btn-sm">Live Shiftboard</Link><Link href="/workers/available" className="pd-btn pd-btn-sm">Find providers</Link></div>
          </section>
        </div>
      </div>
    </div>
  );
}
