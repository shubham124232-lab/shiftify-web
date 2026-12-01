"use client";

// Support Coordinator "Calendar" — weekly view of confirmed support (Sydney time).

import { WORKER_EXTRAS } from "@/lib/feature-flags";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { PageHeader } from "@/components/dashboard/page-header";
import {
  WorkspacePage, Panel, OutlineButton, ErrorNote, BORDER, useCoordinatorParticipants, useParticipantScope, shortName,
} from "@/components/coordinator/workspace-ui";
import { shiftText } from "@/lib/schedule";

interface Job {
  id: string; title: string; scheduledStartAt: string; status: string;
  participantName?: string | null; deliveredByName?: string | null; forParticipantUserId?: string | null;
}

const CONFIRMED = ["ASSIGNED", "IN_PROGRESS", "COMPLETED", "CONFIRMED"];
const TZ = "Australia/Sydney";

function startOfWeek(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); // Monday
  return x;
}

const dayKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });

// Participant / independent Support Worker / Plan Manager weekly calendar (client demos): Monday–Sunday with
// Previous week · This week · Next week; event dates stay fixed when the displayed week changes.
const ROLE_CAL: Record<string, { title: string; description: string; empty: string; show: (j: Job & { ownApplicationStatus?: string | null; workerConfirmedAt?: string | null }) => boolean }> = {
  // Participant demo: confirmed and in-progress support only.
  PARTICIPANT: { title: "Calendar", description: "Your confirmed support for the week.", empty: "No support",
    show: (j) => (j.status === "ASSIGNED" && !!j.workerConfirmedAt) || j.status === "IN_PROGRESS" },
  SUPPORT_WORKER: { title: "Calendar", description: "Your confirmed and proposed support at a glance.", empty: "No scheduled support",
    // Selected for the arrangement (awaiting acceptance or accepted), or assigned directly without an application.
    show: (j) => j.ownApplicationStatus === "SELECTED" || (["ASSIGNED", "IN_PROGRESS", "COMPLETED", "CONFIRMED"].includes(j.status) && !j.ownApplicationStatus) },
  PLAN_MANAGER: { title: "Follow-up Calendar", description: "Referral start dates and follow-ups by week. This is not a worker roster.", empty: "No follow-ups",
    show: (j) => j.status !== "DRAFT" && j.status !== "CANCELLED" },
};

function WorkspaceCalendar({ role }: { role: string }) {
  const cfg = ROLE_CAL[role];
  const [jobs, setJobs] = useState<(Job & { ownApplicationStatus?: string | null; workerConfirmedAt?: string | null })[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  useEffect(() => {
    api.get<{ jobs: Job[] }>("/jobs/my").then((r) => setJobs(r.jobs ?? [])).catch((e) => setError(e.message));
  }, []);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => { const d = new Date(weekStart); d.setDate(d.getDate() + i); return d; }), [weekStart]);
  const byDay = useMemo(() => {
    const map = new Map<string, typeof jobs>();
    jobs.filter(cfg.show).sort((a, b) => a.scheduledStartAt.localeCompare(b.scheduledStartAt))
      .forEach((j) => { const k = dayKey(new Date(j.scheduledStartAt)); map.set(k, [...(map.get(k) ?? []), j]); });
    return map;
  }, [jobs, cfg]);
  const shift = (weeks: number) => setWeekStart((w) => { const d = new Date(w); d.setDate(d.getDate() + weeks * 7); return d; });
  const range = `${days[0].toLocaleDateString("en-AU", { day: "numeric", month: "short" })} – ${days[6].toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" })}`;
  return (
    <>
      <PageHeader title={cfg.title} description={cfg.description} />
      <div className="ws-page">
        {error && <ErrorNote>{error}</ErrorNote>}
        <section className="pd-panel">
          <div className="pd-panel-head">
            <h2>{range} · Weekly view</h2>
            <div className="pd-buttons">
              <button type="button" className="pd-btn pd-btn-sm" onClick={() => shift(-1)}>‹ Previous week</button>
              <button type="button" className="pd-btn pd-btn-sm" onClick={() => setWeekStart(startOfWeek(new Date()))}>This week</button>
              <button type="button" className="pd-btn pd-btn-sm" onClick={() => shift(1)}>Next week ›</button>
            </div>
          </div>
          <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7`}>
            {days.map((d) => {
              const k = dayKey(d);
              const items = byDay.get(k) ?? [];
              return (
                <div key={k} className={`min-h-[150px] border-b lg:border-b-0 lg:border-r last:border-r-0 ${BORDER} bg-white`}>
                  <div className="flex items-baseline justify-between bg-[#f5f6f9] px-3 py-3">
                    <span className="text-[13px] text-[#17181d]">{d.toLocaleDateString("en-AU", { weekday: "short" })}</span>
                    <span className="text-[13px] font-bold text-[#c91355]">{d.getDate()}</span>
                  </div>
                  <div className="space-y-2 p-3">
                    {!items.length ? <p className="text-[11px] text-[#a1a6b1]">{cfg.empty}</p> : items.map((j) => (
                      <Link key={j.id} href={`/jobs/${j.id}`} className="block rounded-md bg-[#fff0f5] p-2 hover:bg-[#ffe1ec]">
                        <span className="block text-[11px] font-bold text-[#c91355]">{shiftText(j.scheduledStartAt, new Date(j.scheduledStartAt).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit", timeZone: TZ }))}</span>
                        <span className="block text-[11px] text-[#c91355]">{j.title}</span>
                        {role === "SUPPORT_WORKER" && j.status === "ASSIGNED" && !j.workerConfirmedAt && <span className="block text-[10px] text-[#b96608]">Awaiting acceptance</span>}
                        {j.deliveredByName && role !== "SUPPORT_WORKER" && <span className="block text-[11px] text-[#c91355]">{j.deliveredByName}</span>}
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
        <p className="m-0 text-xs text-[#69707e]">Times are shown in Sydney time. Open an event to see the full record.</p>
        {/* Support Worker demo: "Support list" of upcoming support and offers awaiting acceptance under the week. */}
        {role === "SUPPORT_WORKER" && WORKER_EXTRAS.calendarSupportList && (
          <section className="pd-panel mt-5">
            <div className="pd-panel-head"><h2>Support list</h2></div>
            {(() => {
              const list = jobs.filter(cfg.show).filter((j) => new Date(j.scheduledStartAt) >= new Date(Date.now() - 86_400_000)).sort((a, b) => a.scheduledStartAt.localeCompare(b.scheduledStartAt));
              return list.length === 0 ? <div className="pd-quiet-empty">No upcoming support.</div> : (
                <div style={{ padding: "8px 0" }}>{list.map((j) => (
                  <article key={j.id} className="pd-request-row">
                    <div><strong className="text-[15px] text-[#17181d]">{j.title}</strong><p className="m-0 text-sm text-[#555a68]">{shiftText(j.scheduledStartAt, new Date(j.scheduledStartAt).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: TZ }))}</p></div>
                    <div className="pd-row-end"><div className="pd-buttons"><span className="pd-badge">{j.status === "ASSIGNED" && !j.workerConfirmedAt ? "Awaiting acceptance" : "Upcoming"}</span><Link href={`/jobs/${j.id}`} className="pd-btn pd-btn-sm">Open</Link></div></div>
                  </article>
                ))}</div>
              );
            })()}
          </section>
        )}
      </div>
    </>
  );
}

export default function CalendarPage() {
  const { activeRole } = useAuth();
  if (activeRole && ROLE_CAL[activeRole]) return <WorkspaceCalendar role={activeRole} />;
  return <CoordinatorCalendar />;
}

function CoordinatorCalendar() {
  const participants = useCoordinatorParticipants();
  const [participant, setParticipant] = useParticipantScope();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));

  useEffect(() => {
    api.get<{ jobs: Job[] }>("/jobs/my").then((r) => setJobs(r.jobs ?? [])).catch((e) => setError(e.message));
  }, []);

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    return d;
  }), [weekStart]);

  const byDay = useMemo(() => {
    const map = new Map<string, Job[]>();
    jobs
      .filter((j) => CONFIRMED.includes(j.status) && (participant === "ALL" || j.forParticipantUserId === participant))
      .sort((a, b) => new Date(a.scheduledStartAt).getTime() - new Date(b.scheduledStartAt).getTime())
      .forEach((j) => {
        const k = dayKey(new Date(j.scheduledStartAt));
        map.set(k, [...(map.get(k) ?? []), j]);
      });
    return map;
  }, [jobs, participant]);

  const shift = (weeks: number) => setWeekStart((w) => { const d = new Date(w); d.setDate(d.getDate() + weeks * 7); return d; });
  const range = `${days[0].toLocaleDateString("en-AU", { day: "numeric", month: "short" })} – ${days[6].toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" })}`;

  return (
    <WorkspacePage
      title="Calendar"
      description="Weekly view of confirmed support. Dates shown in Sydney time."
      participantView={{ value: participant, onChange: setParticipant, participants }}
    >
      {error && <ErrorNote>{error}</ErrorNote>}
      <Panel title="Weekly view">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <OutlineButton onClick={() => shift(-1)}>←</OutlineButton>
          <OutlineButton onClick={() => setWeekStart(startOfWeek(new Date()))}>Today</OutlineButton>
          <span className="px-2 text-[13px] text-[#17181d]">{range}</span>
          <OutlineButton onClick={() => shift(1)}>→</OutlineButton>
        </div>
        <div className={`grid grid-cols-1 overflow-hidden rounded-lg border sm:grid-cols-2 lg:grid-cols-7 ${BORDER}`}>
          {days.map((d) => {
            const k = dayKey(d);
            const items = byDay.get(k) ?? [];
            return (
              <div key={k} className={`min-h-[150px] border-b lg:border-b-0 lg:border-r last:border-r-0 ${BORDER} bg-white`}>
                <div className="flex items-baseline justify-between bg-[#f5f6f9] px-3 py-3">
                  <span className="text-[13px] text-[#17181d]">{d.toLocaleDateString("en-AU", { weekday: "short" })}</span>
                  <span className="text-[13px] font-bold text-[#c91355]">{d.getDate()}</span>
                </div>
                <div className="space-y-2 p-3">
                  {!items.length ? <p className="text-[11px] text-[#a1a6b1]">No confirmed support</p> : items.map((j) => (
                    <Link key={j.id} href={`/jobs/${j.id}`} className="block rounded-md bg-brand-50 p-2 hover:bg-brand-100">
                      <span className="block text-[11px] font-bold text-[#c91355]">
                        {shiftText(j.scheduledStartAt, new Date(j.scheduledStartAt).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit", timeZone: TZ }))}
                      </span>
                      <span className="block text-[11px] text-[#c91355]">{j.title}</span>
                      <span className="block text-[11px] text-[#c91355]">{[j.participantName && shortName(j.participantName), j.deliveredByName].filter(Boolean).join(" · ")}</span>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </Panel>
    </WorkspacePage>
  );
}
