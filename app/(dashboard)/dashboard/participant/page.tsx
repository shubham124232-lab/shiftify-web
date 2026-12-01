"use client";

// Participant dashboard (Participant demo): Needs your action and Upcoming support side by side, Your open requests
// with timing lanes, then Messages and Your support team, and the help line at the bottom.
import { useMemo, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { TimingCards } from "@/components/provider/timing";
import { useParticipantJobs, stageOf, ParticipantRequestRow } from "@/components/participant/ParticipantRequestList";
import { categoryLabel } from "@/components/dashboard/my-requests-card";

export default function ParticipantDashboard() {
  const { user } = useAuth();
  const { jobs, error } = useParticipantJobs();
  const [tier, setTier] = useState("");
  const all = jobs ?? [];
  const attention = useMemo(() => all.filter((j) => ["Responses received", "Completion reported"].includes(stageOf(j))), [all]);
  const upcoming = useMemo(() => all.filter((j) => ["Confirmed", "In progress"].includes(stageOf(j))).slice(0, 2), [all]);
  // Open requests whose start hasn't passed.
  const open = useMemo(() => all.filter((j) => ["Open", "Responses received"].includes(stageOf(j)) && new Date(j.scheduledStartAt) > new Date()), [all]);
  const shown = open.filter((j) => !tier || j.urgency === tier).slice(0, 4);
  if (!user) return null;

  return (
    <div className="ws-page pt-6 pd-dash">
      <p className="m-0 mb-3 text-xs text-[#9095a0]">Participant / My Dashboard</p>
      <div className="pd-page-head">
        <div><h1>Welcome, {user.name}</h1><p className="m-0 mt-2 text-sm text-[#69707e]">Manage your requests and upcoming support.</p></div>
        <Link href="/jobs/post" className="pd-btn pd-btn-primary"><Plus />Post support request</Link>
      </div>
      {error && <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Needs your action</h2></div>
          {jobs === null ? <div className="pd-quiet-empty">Loading…</div> : attention.length === 0 ? (
            <div className="pd-empty"><h3>Nothing to do right now</h3><p>When someone responds or a report is ready, you will see it here.</p></div>
          ) : (
            <ul className="m-0 list-none divide-y divide-[#eef0f4] p-0">{attention.map((j) => (
              <li key={j.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div><strong className="block text-sm text-[#17181d]">{stageOf(j) === "Responses received" ? "Review a response" : "Review a completion report"}</strong>
                  <span className="text-xs text-[#69707e]">{j.title || categoryLabel(j.category)} · {j.suburb}</span></div>
                <Link href={`/jobs/${j.id}`} className="pd-btn pd-btn-sm">Review</Link>
              </li>
            ))}</ul>
          )}
        </section>
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Upcoming support</h2><Link href="/calendar" className="text-sm font-semibold text-[#c91355]">View calendar</Link></div>
          {jobs === null ? <div className="pd-quiet-empty">Loading…</div> : upcoming.length === 0 ? (
            <div className="pd-empty"><h3>No upcoming support yet</h3><p>Your confirmed support will appear here.</p></div>
          ) : <div style={{ padding: "8px 0" }}>{upcoming.map((j) => <ParticipantRequestRow key={j.id} job={j} />)}</div>}
        </section>
      </div>

      <section className="pd-panel">
        <div className="pd-panel-head"><h2>Your open requests</h2><Link href="/jobs/my" className="text-sm font-semibold text-[#c91355]">View all requests</Link></div>
        <div className="p-5 pb-0">
          <p className="m-0 mb-3 text-sm text-[#69707e]">Choose a timing to see when your support is due to start.</p>
          <TimingCards value={tier} onChange={setTier} count={(k) => open.filter((j) => !k || j.urgency === k).length} />
        </div>
        {shown.length === 0 ? (
          <div className="pd-empty"><h3>No requests in this timing</h3><p>Your open requests will appear here.</p><Link href="/jobs/post" className="pd-btn pd-btn-sm pd-btn-primary">Post a support request</Link></div>
        ) : <div style={{ padding: "8px 0" }}>{shown.map((j) => <ParticipantRequestRow key={j.id} job={j} />)}</div>}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Messages</h2></div>
          <div className="p-5"><p className="m-0 mb-3 text-sm text-[#17181d]">Read conversations about your support requests.</p><Link href="/messages" className="pd-btn pd-btn-sm">View messages</Link></div>
        </section>
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Your support team</h2></div>
          <div className="p-5"><p className="m-0 mb-3 text-sm text-[#17181d]">See who helps you and review the access you have recorded.</p><Link href="/participant/support-team" className="pd-btn pd-btn-sm">View your team</Link></div>
        </section>
      </div>
      <p className="m-0 mt-2 text-sm text-[#69707e]">Need a hand? <Link href="/help-safety" className="font-semibold text-[#c91355]">Get help and support →</Link></p>
    </div>
  );
}
