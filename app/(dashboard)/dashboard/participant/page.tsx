"use client";

// Participant dashboard (client demo, 5 Nov 2026): three starting actions, what needs attention, upcoming support,
// open requests by timing, messages and the support team.
import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, Plus, ClipboardList, MessageCircle, Users, CalendarDays, Bell } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { SetupBanner } from "@/components/dashboard/setup-banner";
import { TimingCards } from "@/components/provider/timing";
import { useParticipantJobs, stageOf, ParticipantRequestRow } from "@/components/participant/ParticipantRequestList";
import { categoryLabel } from "@/components/dashboard/my-requests-card";

export default function ParticipantDashboard() {
  const { user } = useAuth();
  const { jobs, error } = useParticipantJobs();
  const [tier, setTier] = useState("");
  const all = jobs ?? [];
  const attention = useMemo(() => all.filter((j) => ["Responses received", "Completion reported"].includes(stageOf(j))), [all]);
  const upcoming = useMemo(() => all.filter((j) => ["Confirmed", "In progress"].includes(stageOf(j)))
    .sort((a, b) => a.scheduledStartAt.localeCompare(b.scheduledStartAt)).slice(0, 4), [all]);
  const open = useMemo(() => all.filter((j) => j.status === "OPEN"), [all]);
  const openShown = open.filter((j) => !tier || j.urgency === tier).slice(0, 5);
  const drafts = all.filter((j) => j.status === "DRAFT").length;
  if (!user) return null;
  const first = (user.name || "there").split(" ")[0];

  return (
    <div className="ws-page pt-6 pd-dash">
      <p className="m-0 mb-3 text-xs text-[#9095a0]">Participant / My Dashboard</p>
      <div className="pd-page-head">
        <div><h1>Welcome, {first}</h1><p className="m-0 mt-2 text-sm text-[#69707e]">Manage your requests and upcoming support.</p></div>
      </div>
      <SetupBanner />
      {error && <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <div className="mb-3 grid gap-4 md:grid-cols-3">
        {[
          { icon: Search, title: "Find support", body: "Everyday support, home and living, and more", cta: "Start exploring", href: "/participant/find-support" },
          { icon: Plus, title: "Post a support request", body: "Tell us what support you need", cta: "Start a request", href: "/jobs/post" },
          { icon: ClipboardList, title: "See my requests", body: "Check progress and responses", cta: "View requests", href: "/jobs/my" },
        ].map((c) => (
          <Link key={c.title} href={c.href} className="pd-stat group">
            <c.icon className="h-6 w-6 rounded-lg bg-[#fff0f5] p-1 text-[#c91355]" strokeWidth={1.7} />
            <strong className="mt-3 block text-base text-[#17181d]">{c.title}</strong>
            <span className="block text-sm text-[#69707e]">{c.body}</span>
            <span className="mt-3 block text-sm font-semibold text-[#c91355]">{c.cta} →</span>
          </Link>
        ))}
      </div>
      <p className="m-0 mb-6 text-sm text-[#69707e]">Finding support and posting requests are free for participants.{drafts > 0 && <> You have <Link href="/participant/drafts" className="font-semibold text-[#c91355]">{drafts} saved draft{drafts === 1 ? "" : "s"}</Link>.</>}</p>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div>
          <section className="pd-panel">
            <div className="pd-panel-head"><h2>Needs your attention</h2></div>
            {jobs === null ? <div className="pd-quiet-empty">Loading…</div> : attention.length === 0 ? (
              <div className="pd-empty"><Bell /><h3>Nothing to do right now</h3><p>When someone responds or a report is ready, you will see it here.</p></div>
            ) : (
              <div style={{ padding: "8px 0" }}>{attention.map((j) => <ParticipantRequestRow key={j.id} job={j} cta={stageOf(j) === "Completion reported" ? "Review report" : "Review responses"} />)}</div>
            )}
          </section>

          <section className="pd-panel">
            <div className="pd-panel-head"><h2>Your open requests</h2><Link href="/jobs/my" className="text-sm font-semibold text-[#c91355]">View all requests</Link></div>
            <div className="p-5 pb-0"><p className="m-0 mb-3 text-sm text-[#69707e]">Choose a timing to see when your support is due to start.</p>
              <TimingCards value={tier} onChange={setTier} count={(k) => open.filter((j) => !k || j.urgency === k).length} /></div>
            {openShown.length === 0 ? (
              <div className="pd-empty"><h3>No requests in this timing</h3><p>Your open requests will appear here.</p><Link href="/jobs/post" className="pd-btn pd-btn-primary">Post a support request</Link></div>
            ) : <div style={{ padding: "8px 0" }}>{openShown.map((j) => <ParticipantRequestRow key={j.id} job={j} />)}</div>}
          </section>
        </div>

        <div>
          <section className="pd-panel">
            <div className="pd-panel-head"><h2>Upcoming support</h2><Link href="/calendar" className="text-sm font-semibold text-[#c91355]">View calendar</Link></div>
            {upcoming.length === 0 ? (
              <div className="pd-empty"><CalendarDays /><h3>No upcoming support yet</h3><p>Your confirmed support will appear here.</p></div>
            ) : (
              <ul className="m-0 list-none divide-y divide-[#eef0f4] p-0">
                {upcoming.map((j) => (
                  <li key={j.id} className="px-5 py-3">
                    <Link href={`/jobs/${j.id}`} className="block">
                      <strong className="block text-sm text-[#17181d]">{j.title || categoryLabel(j.category)}</strong>
                      <span className="text-xs text-[#69707e]">{new Date(j.scheduledStartAt).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}{j.deliveredByName ? ` · ${j.deliveredByName}` : ""}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="pd-panel pd-panel-pad">
            <MessageCircle className="h-5 w-5 text-[#c91355]" strokeWidth={1.7} />
            <h2 className="m-0 mt-2 text-base font-extrabold text-[#17181d]">Messages</h2>
            <p className="m-0 mt-1 text-sm text-[#69707e]">Read conversations about your support requests.</p>
            <Link href="/messages" className="pd-btn pd-btn-sm mt-3">View messages</Link>
          </section>
          <section className="pd-panel pd-panel-pad">
            <Users className="h-5 w-5 text-[#c91355]" strokeWidth={1.7} />
            <h2 className="m-0 mt-2 text-base font-extrabold text-[#17181d]">Your support team</h2>
            <p className="m-0 mt-1 text-sm text-[#69707e]">See who helps you and review the access you have recorded.</p>
            <Link href="/participant/support-team" className="pd-btn pd-btn-sm mt-3">My support team</Link>
          </section>
          <p className="m-0 text-xs text-[#69707e]">Shiftify is not an emergency service. If someone is in immediate danger, call 000.</p>
        </div>
      </div>
    </div>
  );
}
