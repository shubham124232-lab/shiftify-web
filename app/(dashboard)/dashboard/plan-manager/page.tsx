"use client";

// Plan Manager demo "My Dashboard": slim Basic status strip, four linked counts, open referral needs by timing, then
// Needs your action, Active referrals, Recent responses | Find providers nearby (map), Upcoming follow-ups, Participant connections.
import { PmParticipantSwitcher, inScope, usePmScope } from "@/components/pm/PmParticipantSwitcher";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FolderOpen, ClipboardList, Inbox, ShieldCheck } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/lib/api";
import { SetupBanner } from "@/components/dashboard/setup-banner";
import { TimingCards, TierBadge } from "@/components/provider/timing";
import { DISPLAY_CLS, STAGE_LABEL, type PmCaseRow, type PmReferral, type PmResponse } from "@/components/pm/pm-shared";
import { AddParticipantFlow } from "@/components/pm/PmCaseFlows";
import { shiftText } from "@/lib/schedule";
import { CATEGORY_LABEL } from "@/components/pm/PmReferralBits";

export default function PlanManagerDashboard() {
  const { user } = useAuth();
  const [cases, setCases] = useState<PmCaseRow[] | null>(null);
  const [refs, setRefs] = useState<PmReferral[] | null>(null);
  const [resps, setResps] = useState<PmResponse[] | null>(null);
  const [sub, setSub] = useState<{ status?: string; plan?: { name?: string }; expiresAt?: string | null; cancelledAt?: string | null } | null | undefined>(undefined);
  const [tier, setTier] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [followUps, setFollowUps] = useState<{ jobId: string; title: string; participantId: string | null; followUpAt: string }[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadCases = () => api.get<{ cases: PmCaseRow[] }>("/pm/cases").then((r) => setCases(r.cases ?? [])).catch(() => setCases([]));
  useEffect(() => {
    const fail = (e: unknown) => setError(e instanceof Error ? e.message : "Some dashboard data could not load");
    void loadCases();
    api.get<{ referrals: PmReferral[] }>("/pm/workspace/referrals").then((r) => setRefs(r.referrals ?? [])).catch((e) => { fail(e); setRefs([]); });
    api.get<{ responses: PmResponse[] }>("/pm/workspace/responses").then((r) => setResps(r.responses ?? [])).catch(() => setResps([]));
    api.get<{ followUps: { jobId: string; title: string; participantId: string | null; followUpAt: string }[] }>("/pm/workspace/follow-ups").then((r) => setFollowUps(r.followUps ?? [])).catch(() => setFollowUps([]));
    api.get<{ subscription: typeof sub }>("/subscriptions/me").then((r) => setSub(r.subscription ?? null)).catch(() => setSub(null));
  }, []);

  const [scope] = usePmScope();
  const sCases = (cases ?? []).filter((c) => inScope(scope, c.participant.id));
  const sRefs = (refs ?? []).filter((r) => inScope(scope, r.forParticipantUserId));
  const sResps = (resps ?? []).filter((r) => inScope(scope, r.referral.forParticipantUserId));
  // A connected referral keeps an OPEN job row; the demo does not count it as open.
  const open = useMemo(() => sRefs.filter((r) => r.status === "OPEN" && r.display !== "Connected"), [refs, scope]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = open.filter((r) => !tier || r.urgency === tier).slice(0, 6);
  const activeCases = sCases.filter((c) => c.permissionStatus === "APPROVED" && !c.archived).length;
  // Demo "Participant connections": cases whose participant access is not approved yet.
  const pendingCases = sCases.filter((c) => c.permissionStatus !== "APPROVED" && !c.archived);
  const newList = sResps.filter((r) => r.status === "INTERESTED" && r.handoff.stage === "RESPONSE").sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const newResponses = newList.length;
  const upcoming = (followUps ?? []).filter((f) => inScope(scope, f.participantId)).filter((f) => new Date(f.followUpAt) >= new Date(Date.now() - 86_400_000));
  // Demo "Needs your action": service gaps, then connections not yet connected.
  const gaps = sRefs.filter((r) => r.display === "Service gap" || r.display === "Gap reopened");
  // Demo "Pending readiness": connections not yet connected, the same set the checklist page lists.
  const inProgress = sResps.filter((r) => r.handoff.stage !== "RESPONSE" && r.handoff.stage !== "CONNECTED" && r.handoff.stage !== "PROFESSIONAL_ACCEPTED");
  if (!user) return null;

  const active = sub?.status === "ACTIVE";
  const counts = [
    { n: cases === null ? null : activeCases, label: "Active cases", note: "Approved participant access", icon: FolderOpen, href: "/pm/cases" },
    { n: refs === null ? null : open.length, label: "Open referrals", note: "Provider options in progress", icon: ClipboardList, href: "/referrals" },
    { n: resps === null ? null : newResponses, label: "New responses", note: "Ready for review", icon: Inbox, href: "/pm/responses" },
    { n: resps === null ? null : inProgress.length, label: "Pending readiness", note: "Agreement and admin follow-up", icon: ShieldCheck, href: "/pm/checklist" },
  ];

  return (
    <div className="ws-page pt-6 pd-dash">
      <p className="m-0 mb-3 text-xs text-[#9095a0]">Plan Manager / My Dashboard</p>
      <div className="pd-page-head"><div><h1>My Dashboard</h1><p className="m-0 mt-2 text-sm text-[#69707e]">Support participant choice. Keep referrals and administrative follow-ups moving.</p></div><div className="flex items-start justify-end"><PmParticipantSwitcher /></div></div>
      <SetupBanner />
      {sub !== undefined && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e4e6ed] bg-white px-4 py-3 text-sm text-[#17181d]">
          <span>{active ? <><strong>Basic membership · Active</strong>{sub?.cancelledAt && sub.expiresAt ? <span className="text-[#69707e]"> · Renewal cancelled — access until {new Date(sub.expiresAt).toLocaleDateString("en-AU")}</span> : null}</>
            : <><strong>Basic membership · Inactive</strong><span className="text-[#69707e]"> · New sourcing, invitations and proposals need active Basic. Existing cases and records stay available.</span></>}</span>
          <Link href="/subscription" className="pd-btn pd-btn-sm">{active ? "Manage plan" : "Activate Basic"}</Link>
        </div>
      )}
      {error && <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {notice && <p className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {counts.map((c) => (
          <Link key={c.label} href={c.href} className="pd-stat">
            <div className="pd-stat-top"><span>{c.label}</span><c.icon /></div>
            <p className="pd-stat-num">{c.n ?? "–"}</p>
            <div className="pd-stat-foot"><small>{c.note}</small><span>↗</span></div>
          </Link>
        ))}
      </div>

      <section className="pd-panel">
        <div className="pd-panel-head"><h2>Open referral needs</h2><Link href="/referrals" className="text-sm font-semibold text-[#c91355]">View referrals</Link></div>
        <div className="p-5 pb-0"><TimingCards value={tier} onChange={setTier} count={(k) => open.filter((r) => !k || r.urgency === k).length} /></div>
        {refs === null ? <div className="pd-quiet-empty">Loading…</div> : shown.length === 0 ? (
          <div className="pd-empty"><h3>No open referrals in this timing</h3><p>Timing lanes show authorised open referrals, not worker assignments.</p></div>
        ) : (
          <div style={{ padding: "8px 0" }}>{shown.map((r: PmReferral) => (
                <article key={r.id} className="pd-request-row">
                  <div><div className="pd-row-title"><span className={DISPLAY_CLS[r.display] ?? "pd-badge"}>{r.display}</span><TierBadge urgency={r.urgency} />{r.isRecurring && <span className="pd-badge">Recurring</span>}</div>
                    <h3 className="m-0 mt-2 text-[15px] font-bold text-[#17181d]">{r.title}</h3>
                    <div className="pd-row-meta">{r.participantShort && <span>{r.participantShort}</span>}<span>{r.suburb}</span><span>{shiftText(r.scheduledStartAt, new Date(r.scheduledStartAt).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }))}</span></div>
                    <div className="pd-row-meta"><span>{r.responses} response{r.responses === 1 ? "" : "s"} · {CATEGORY_LABEL(r.category)}</span></div></div>
                  <div className="pd-row-end"><Link href={`/pm/referrals/${r.id}`} className="pd-btn pd-btn-sm">Manage</Link></div>
                </article>
              ))}</div>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div>
          <section className="pd-panel">
            <div className="pd-panel-head"><h2>Needs your action</h2><Link href="/pm/gaps" className="pd-btn pd-btn-sm">Service gaps</Link></div>
            {gaps.length + inProgress.length === 0 ? <div className="pd-quiet-empty">Your portfolio is up to date.</div> : (
              <div style={{ padding: "8px 0" }}>
                {gaps.map((r: PmReferral) => (
                <article key={r.id} className="pd-request-row">
                  <div><div className="pd-row-title"><span className={DISPLAY_CLS[r.display] ?? "pd-badge"}>{r.display}</span><TierBadge urgency={r.urgency} />{r.isRecurring && <span className="pd-badge">Recurring</span>}</div>
                    <h3 className="m-0 mt-2 text-[15px] font-bold text-[#17181d]">{r.title}</h3>
                    <div className="pd-row-meta">{r.participantShort && <span>{r.participantShort}</span>}<span>{r.suburb}</span><span>{shiftText(r.scheduledStartAt, new Date(r.scheduledStartAt).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }))}</span></div>
                    <div className="pd-row-meta"><span>{r.responses} response{r.responses === 1 ? "" : "s"} · {CATEGORY_LABEL(r.category)}</span></div></div>
                  <div className="pd-row-end"><Link href={`/pm/referrals/${r.id}`} className="pd-btn pd-btn-sm">Manage</Link></div>
                </article>
              ))}
                {inProgress.map((h) => (
                  <article key={h.id} className="pd-request-row">
                    <div><span className="pd-badge pd-badge-urgent">{STAGE_LABEL[h.handoff.stage] ?? h.handoff.stage}</span>
                      <h3 className="m-0 mt-2 text-[15px] font-bold text-[#17181d]">{h.professional.name}</h3>
                      <div className="pd-row-meta"><span>{h.referral.title}</span></div>
                      <div className="pd-row-meta"><span>Agreement: {h.handoff.readiness?.agreement || "Not requested"} · Billing route: {h.handoff.readiness?.billingRoute || "Not recorded"}</span></div></div>
                    <div className="pd-row-end"><Link href={`/pm/handoffs?app=${h.id}`} className="pd-btn pd-btn-sm">Open connection</Link></div>
                  </article>
                ))}
              </div>
            )}
          </section>
          <section className="pd-panel">
            <div className="pd-panel-head"><h2>Active referrals</h2><Link href="/referrals" className="pd-btn pd-btn-sm">View all</Link></div>
            {refs === null ? <div className="pd-quiet-empty">Loading…</div> : open.length === 0 ? <div className="pd-quiet-empty">Nothing to show yet.</div> : (
              <div style={{ padding: "8px 0" }}>{open.slice(0, 3).map((r: PmReferral) => (
                <article key={r.id} className="pd-request-row">
                  <div><div className="pd-row-title"><span className={DISPLAY_CLS[r.display] ?? "pd-badge"}>{r.display}</span><TierBadge urgency={r.urgency} />{r.isRecurring && <span className="pd-badge">Recurring</span>}</div>
                    <h3 className="m-0 mt-2 text-[15px] font-bold text-[#17181d]">{r.title}</h3>
                    <div className="pd-row-meta">{r.participantShort && <span>{r.participantShort}</span>}<span>{r.suburb}</span><span>{shiftText(r.scheduledStartAt, new Date(r.scheduledStartAt).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }))}</span></div>
                    <div className="pd-row-meta"><span>{r.responses} response{r.responses === 1 ? "" : "s"} · {CATEGORY_LABEL(r.category)}</span></div></div>
                  <div className="pd-row-end"><Link href={`/pm/referrals/${r.id}`} className="pd-btn pd-btn-sm">Manage</Link></div>
                </article>
              ))}</div>
            )}
          </section>
          <section className="pd-panel">
            <div className="pd-panel-head"><h2>Recent responses</h2><Link href="/pm/responses" className="pd-btn pd-btn-sm">Review responses</Link></div>
            {resps === null ? <div className="pd-quiet-empty">Loading…</div> : newList.length === 0 ? <div className="pd-quiet-empty">Nothing to show yet.</div> : (
              <ul className="m-0 list-none divide-y divide-[#eef0f4] p-0">{newList.slice(0, 2).map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div><strong className="block text-sm text-[#17181d]">{r.professional.name}</strong><span className="text-xs text-[#69707e]">{r.referral.title}{r.proposedRate ? ` · $${Number(r.proposedRate).toFixed(2)}/hr` : ""}</span></div>
                  <Link href={`/pm/responses?referral=${r.referral.id}`} className="pd-btn pd-btn-sm">Review</Link>
                </li>
              ))}</ul>
            )}
          </section>
        </div>

        <div>
          <section className="pd-panel">
            <div className="pd-panel-head"><h2>Find providers nearby</h2></div>
            <div className="px-5 pb-5">
              <div className="relative overflow-hidden rounded-lg border border-[#e4e6ed]">
                <iframe title="Public professional service area map" loading="lazy" referrerPolicy="no-referrer" className="block h-56 w-full border-0"
                  src="https://www.openstreetmap.org/export/embed.html?bbox=150.895%2C-33.885%2C151.115%2C-33.745&amp;layer=mapnik&amp;marker=-33.815%2C151.005" />
                <a href="https://www.openstreetmap.org/#map=12/-33.815/151.005" target="_blank" rel="noopener noreferrer" className="absolute right-2 top-2 rounded bg-white px-2 py-1 text-xs font-semibold text-[#c91355] shadow">Open map ↗</a>
              </div>
              <p className="m-0 mt-2 text-xs text-[#69707e]">Public suburb centre only. No participant locations or live professional tracking. The list remains available if the map cannot load.</p>
              <Link href="/workers/available" className="pd-btn pd-btn-sm mt-3">Browse local providers</Link>
            </div>
          </section>
          <section className="pd-panel">
            <div className="pd-panel-head"><h2>Upcoming follow-ups</h2><Link href="/pm/follow-ups" className="pd-btn pd-btn-sm">Calendar</Link></div>
            {followUps === null ? <div className="pd-quiet-empty">Loading…</div> : upcoming.length === 0 ? <div className="pd-quiet-empty">Schedule follow-ups from a connection record.</div> : (
              <ul className="m-0 list-none divide-y divide-[#eef0f4] p-0">{upcoming.slice(0, 4).map((f) => (
                <li key={f.jobId} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div><strong className="block text-sm text-[#17181d]">{f.title}</strong><span className="text-xs text-[#69707e]">{new Date(f.followUpAt).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" })}</span></div>
                  <Link href={`/pm/referrals/${f.jobId}`} className="pd-btn pd-btn-sm">Open</Link>
                </li>
              ))}</ul>
            )}
          </section>
          <section className="pd-panel">
            <div className="pd-panel-head"><h2>Participant connections</h2><button type="button" className="pd-btn pd-btn-sm" onClick={() => setAdding(true)}>Add participant</button></div>
            {pendingCases.length === 0 ? <div className="pd-quiet-empty">Connections are up to date.</div> : (
              <ul className="m-0 list-none divide-y divide-[#eef0f4] p-0">{pendingCases.slice(0, 5).map((c) => (
                <li key={c.connectionId} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div><strong className="block text-sm text-[#17181d]">{c.participant.name}</strong><span className="text-xs text-[#69707e]">{c.permissionStatus === "PENDING" ? "Pending" : c.permissionStatus === "REVOKED" ? "Revoked" : c.permissionStatus === "DECLINED" ? "Declined" : "Not requested"} permission request</span></div>
                  <Link href={`/pm/cases/${c.participant.id}`} className="pd-btn pd-btn-sm">View</Link>
                </li>
              ))}</ul>
            )}
          </section>
        </div>
      </div>
      {adding && <AddParticipantFlow onClose={() => setAdding(false)} onSaved={(text) => { setAdding(false); setNotice(text); void loadCases(); }} />}
    </div>
  );
}
