"use client";

// Plan Manager "Follow-up Calendar" (Plan Manager demo): the follow-up dates set on referral records, by week.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { Notice } from "@/components/pm/pm-shared";
import { inScope, usePmScope } from "@/components/pm/PmParticipantSwitcher";

interface FollowUp { jobId: string; title: string; participantId: string | null; followUpAt: string }

const DAY = 86_400_000;
function mondayOf(d: Date) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }

export default function PmFollowUpsPage() {
  const [rows, setRows] = useState<FollowUp[] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [scope] = usePmScope();
  const [week, setWeek] = useState(() => mondayOf(new Date()));
  useEffect(() => {
    api.get<{ followUps: FollowUp[] }>("/pm/workspace/follow-ups").then((r) => setRows(r.followUps ?? [])).catch((e) => { setRows([]); setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load follow-ups" }); });
  }, []);

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => new Date(week.getTime() + i * DAY)), [week]);
  const on = (d: Date) => (rows ?? []).filter((r) => inScope(scope, r.participantId)).filter((r) => { const t = new Date(r.followUpAt); return t >= d && t.getTime() < d.getTime() + DAY; });
  const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-AU", o);

  return (
    <>
      <PageHeader title="Follow-up Calendar" description="Weekly administrative follow-ups, not a support-worker roster." />
      <div className="ws-page">
        <Notice msg={msg} />
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Weekly view</h2></div>
          <div className="px-5 pb-5">
            <div className="mb-5 flex flex-wrap items-center gap-2">
              <button type="button" className="pd-btn pd-btn-sm" aria-label="Previous week" onClick={() => setWeek(new Date(week.getTime() - 7 * DAY))}>←</button>
              <button type="button" className="pd-btn pd-btn-sm" onClick={() => setWeek(mondayOf(new Date()))}>Today</button>
              <span className="px-2 text-sm font-semibold text-[#17181d]">Week of {fmt(week, { day: "numeric", month: "short", year: "numeric" })}</span>
              <button type="button" className="pd-btn pd-btn-sm" aria-label="Next week" onClick={() => setWeek(new Date(week.getTime() + 7 * DAY))}>→</button>
            </div>
            {rows === null ? <div className="pd-quiet-empty">Loading…</div> : (
              <div className="overflow-x-auto">
                <div className="grid min-w-[840px] grid-cols-7 gap-2">{days.map((d) => {
                  const list = on(d);
                  return (
                    <section key={d.toISOString()} className="min-h-[160px] rounded-lg border border-[#e4e6ed] bg-[#fafbfc]">
                      <header className="flex items-baseline justify-between border-b border-[#e4e6ed] px-3 py-2"><span className="text-xs text-[#69707e]">{fmt(d, { weekday: "short" })}</span><strong className="text-base text-[#17181d]">{d.getDate()}</strong></header>
                      <div className="space-y-2 p-2">
                        {list.length === 0 ? <div className="text-xs text-[#9095a0]">No follow-up scheduled</div> : list.map((f) => (
                          <Link key={f.jobId} href={`/pm/referrals/${f.jobId}`} className="block rounded-md border-l-4 border-[#c91355] bg-white px-2 py-1.5 text-xs text-[#17181d] shadow-sm">
                            <strong className="block">{new Date(f.followUpAt).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" })}</strong>{f.title}
                          </Link>
                        ))}
                      </div>
                    </section>
                  );
                })}</div>
              </div>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
