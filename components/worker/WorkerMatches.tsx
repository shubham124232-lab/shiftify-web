"use client";

// Support Worker demo "My Matches": access strip, List / Map view and Save this search, timing lanes, Best matches
// and Saved chips, a "Suburb or service" search with service and sort, and request cards with Profile match details,
// View details, Save and Hide.
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { TimingCards, TierBadge } from "@/components/provider/timing";
import { WorkerAccessStrip } from "@/components/worker/WorkerAccess";
import { JOB_CATEGORIES } from "@/lib/constants/categories";
import { shiftText } from "@/lib/schedule";

interface Job {
  id: string; category: string; urgency: string; suburb: string; scheduledStartAt: string; scheduledEndAt?: string | null;
  estimatedHours?: number | string | null; isRecurring?: boolean; postedByRoleLabel?: string; budgetPerHour?: number | string | null;
  workerPreferences?: { requirements?: string[] } | null; matchSummary?: { met: string[]; missing: string[] }; saved?: boolean;
}
const label = (c: string) => JOB_CATEGORIES.find((x) => x.value === c)?.label ?? c;
const when = (j: Job) => shiftText(j.scheduledStartAt, new Date(j.scheduledStartAt).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }));

export function WorkerMatches() {
  const [tier, setTier] = useState("");
  const [chip, setChip] = useState<"Best matches" | "Saved">("Best matches");
  const [search, setSearch] = useState("");
  const [service, setService] = useState("");
  const [sort, setSort] = useState("Soonest");
  const [applied, setApplied] = useState({ search: "", service: "", sort: "Soonest" });
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [hidden, setHidden] = useState<string[]>([]);
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    setJobs(null);
    const q = new URLSearchParams({ limit: "50", sortBy: applied.sort === "Highest rate" ? "rate" : "startDate",
      ...(applied.search ? { search: applied.search } : {}), ...(applied.service ? { category: applied.service } : {}), ...(chip === "Saved" ? { savedOnly: "true" } : {}) });
    api.get<{ jobs: Job[] }>(`/jobs?${q}`).then((r) => { setJobs(r.jobs ?? []); setSaved(Object.fromEntries((r.jobs ?? []).map((j) => [j.id, !!j.saved]))); }).catch(() => setJobs([]));
  }, [applied, chip]);

  async function toggleSave(id: string) {
    const next = !saved[id];
    try {
      if (next) await api.patch(`/jobs/${id}/save`, { saved: true }); else await api.delete(`/jobs/${id}/save`);
      setSaved((s) => ({ ...s, [id]: next })); setMsg("Saved requests updated. No action used.");
    } catch (e) { setMsg(e instanceof Error ? e.message : "Could not update"); }
  }
  async function hide(id: string) {
    try { await api.patch(`/jobs/${id}/save`, { hidden: true }); setHidden((h) => [...h, id]); } catch { /* keep visible */ }
  }

  const visible = (jobs ?? []).filter((j) => !hidden.includes(j.id));
  const shown = visible.filter((j) => !tier || j.urgency === tier);
  return (
    <>
      <PageHeader title="My Matches" description="Find support work · Browse, review and Connect as an Independent Support Worker." actions={<Link href="/dashboard/worker" className="pd-btn">My Dashboard</Link>} />
      <div className="ws-page">
        <WorkerAccessStrip />
        <div className="pd-buttons mb-4"><Link href="/jobs" className="pd-btn pd-btn-sm pd-btn-primary">List view</Link><Link href="/worker/nearby" className="pd-btn pd-btn-sm">Map view</Link><Link href="/jobs/alerts?new=1" className="pd-btn pd-btn-sm">Save this search</Link></div>
        <TimingCards value={tier} onChange={setTier} count={(k) => visible.filter((j) => !k || j.urgency === k).length} />
        <div className="my-3 flex flex-wrap gap-2">{(["Best matches", "Saved"] as const).map((c) => (
          <button key={c} type="button" onClick={() => setChip(c)} className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold ${chip === c ? "border-[#c91355] bg-[#fff0f5] text-[#c91355]" : "border-[#e4e6ed] bg-white text-[#555a68]"}`}>{c}</button>
        ))}</div>
        <form className="pd-panel pd-panel-pad flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setApplied({ search, service, sort }); }}>
          <input className="h-10 min-w-[200px] flex-1 rounded-lg border border-[#e4e6ed] px-3 text-sm" placeholder="Suburb or service" aria-label="Search suburb or service" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className="h-10 max-w-full rounded-lg border border-[#e4e6ed] px-3 text-sm" aria-label="Filter service" value={service} onChange={(e) => setService(e.target.value)}><option value="">All services</option>{JOB_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
          <select className="h-10 rounded-lg border border-[#e4e6ed] px-3 text-sm" aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}>{["Soonest", "Highest rate"].map((s) => <option key={s}>{s}</option>)}</select>
          <div className="pd-buttons"><button className="pd-btn pd-btn-primary">Apply filters</button><button type="button" className="pd-btn" onClick={() => { setSearch(""); setService(""); setSort("Soonest"); setTier(""); setChip("Best matches"); setApplied({ search: "", service: "", sort: "Soonest" }); }}>Clear</button></div>
        </form>
        {msg && <p className="mb-3 text-sm text-emerald-700">{msg}</p>}
        {jobs === null ? <div className="pd-quiet-empty">Loading…</div> : shown.length === 0 ? (
          <section className="pd-panel"><div className="pd-panel-head"><h2>No requests in this view</h2></div><div className="p-5 text-sm text-[#69707e]">Try another timing category or clear your filters.</div></section>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{shown.map((j) => {
            const reqs = j.workerPreferences?.requirements ?? [];
            const met = j.matchSummary?.met ?? [];
            return (
              <article key={j.id} className="rounded-xl border border-[#e4e6ed] bg-white p-4">
                <TierBadge urgency={j.urgency} />
                <h2 className="m-0 mt-2 text-base font-semibold text-[#17181d]">{label(j.category)}</h2>
                <p className="m-0 text-sm text-[#555a68]">{j.suburb} · {when(j)}</p>
                <p className="m-0 text-sm text-[#555a68]">{j.estimatedHours ? `${Number(j.estimatedHours)} hours · ` : ""}{j.isRecurring ? "Recurring" : "One-time"}{j.postedByRoleLabel ? ` · ${j.postedByRoleLabel}` : ""}</p>
                <p className="m-0 mt-2 text-lg font-semibold text-[#17181d]">{j.budgetPerHour ? `$${Number(j.budgetPerHour)}` : "Rate to discuss"}{j.budgetPerHour && <small className="text-xs font-normal text-[#69707e]"> / hour · posted rate</small>}</p>
                {reqs.length > 0 && <p className="m-0 mt-1 text-sm text-[#555a68]">{reqs.join("; ")}</p>}
                <details className="mt-2"><summary className="cursor-pointer text-xs text-[#69707e]">Profile match details</summary>
                  <p className="m-0 mt-1 text-xs text-[#555a68]">{met.length ? `Matches: ${met.join(", ")}.` : "Service not yet listed in your profile."} Essential checks and current evidence must still be reviewed.</p></details>
                <div className="pd-buttons mt-3">
                  <Link href={`/jobs/${j.id}`} className="pd-btn pd-btn-sm pd-btn-primary">View details</Link>
                  <button type="button" className="pd-btn pd-btn-sm" onClick={() => toggleSave(j.id)}>{saved[j.id] ? "Saved ✓" : "Save"}</button>
                  <button type="button" className="pd-btn pd-btn-sm" onClick={() => hide(j.id)}>Hide</button>
                </div>
              </article>
            );
          })}</div>
        )}
      </div>
    </>
  );
}
