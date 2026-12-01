"use client";

// Plan Manager "Follow-up Calendar" (Plan Manager demo): the follow-up dates set on referral records, by week.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { Notice } from "@/components/pm/pm-shared";

interface FollowUp { jobId: string; title: string; followUpAt: string }

const DAY = 86_400_000;
function mondayOf(d: Date) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }

export default function PmFollowUpsPage() {
  const [rows, setRows] = useState<FollowUp[] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [week, setWeek] = useState(() => mondayOf(new Date()));
  useEffect(() => {
    api.get<{ followUps: FollowUp[] }>("/pm/workspace/follow-ups").then((r) => setRows(r.followUps ?? [])).catch((e) => { setRows([]); setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load follow-ups" }); });
  }, []);

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => new Date(week.getTime() + i * DAY)), [week]);
  const on = (d: Date) => (rows ?? []).filter((r) => { const t = new Date(r.followUpAt); return t >= d && t.getTime() < d.getTime() + DAY; });
  const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-AU", o);

  return (
    <>
      <PageHeader title="Follow-up Calendar" description="Follow-up dates you set on referrals and connections." />
      <div className="ws-page">
        <Notice msg={msg} />
        <section className="pd-panel">
          <div className="pd-panel-head">
            <h2>Week of {fmt(week, { day: "numeric", month: "long", year: "numeric" })}</h2>
            <div className="pd-buttons">
              <button type="button" className="pd-btn pd-btn-sm" onClick={() => setWeek(new Date(week.getTime() - 7 * DAY))}>Previous</button>
              <button type="button" className="pd-btn pd-btn-sm" onClick={() => setWeek(mondayOf(new Date()))}>This week</button>
              <button type="button" className="pd-btn pd-btn-sm" onClick={() => setWeek(new Date(week.getTime() + 7 * DAY))}>Next</button>
            </div>
          </div>
          {rows === null ? <div className="pd-quiet-empty">Loading…</div> : (
            <div style={{ padding: "8px 0" }}>{days.map((d) => {
              const list = on(d);
              return (
                <article key={d.toISOString()} className="pd-request-row">
                  <div><div className="pd-row-title"><strong>{fmt(d, { weekday: "long", day: "numeric", month: "short" })}</strong></div>
                    <div className="pd-row-meta">{list.length === 0 ? <span>No follow-ups</span> : list.map((f) => (
                      <Link key={f.jobId} href={`/referrals?record=${f.jobId}`}>{f.title} · {new Date(f.followUpAt).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" })}</Link>
                    ))}</div></div>
                </article>
              );
            })}</div>
          )}
          {rows?.length === 0 && <div className="pd-empty"><CalendarDays /><h3>No follow-up dates yet</h3><p>Set a follow-up date from a referral&apos;s record.</p></div>}
        </section>
      </div>
    </>
  );
}
