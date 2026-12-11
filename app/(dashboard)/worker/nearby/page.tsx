"use client";

// Support Worker demo "Nearby shifts": filters (Search from suburb, Radius, Timing, Service), a public suburb map and
// requests nearest first. Suburb centres only — never a support address or GPS location.
import { TermHelp } from "@/components/shared/TermHelp";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { TierBadge } from "@/components/provider/timing";
import { WorkerAccessStrip } from "@/components/worker/WorkerAccess";
import { JOB_CATEGORIES } from "@/lib/constants/categories";
import { shiftText } from "@/lib/schedule";

interface Job { id: string; title: string; category: string; urgency: string; suburb: string; scheduledStartAt: string; totalHours?: number | string | null; budgetPerHour?: number | string | null; distanceKm?: number; suburbCentre?: { lat: number; lng: number } | null }
const TIMINGS: [string, string][] = [["All", ""], ["Last Minute", "LAST_MINUTE"], ["Urgent", "URGENT"], ["Short Notice", "SHORT_NOTICE"], ["Routine", "ROUTINE"]];

export default function WorkerNearbyPage() {
  const [base, setBase] = useState("");
  const [radius, setRadius] = useState("25");
  const [timing, setTiming] = useState("");
  const [service, setService] = useState("");
  const [applied, setApplied] = useState({ base: "", radius: "25", timing: "", service: "" });
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [saved, setSaved] = useState<string[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const fromUrl = { base: q.get("base") ?? "", radius: q.get("radius") ?? "25", timing: q.get("timing") ?? "", service: q.get("service") ?? "" };
    if (q.has("radius")) { setBase(fromUrl.base); setRadius(fromUrl.radius); setTiming(fromUrl.timing); setService(fromUrl.service); setApplied(fromUrl); return; }
    api.get<{ user: { workerProfile?: { suburb?: string | null } | null } }>("/users/me").then(({ user }) => {
      const s = user.workerProfile?.suburb ?? "";
      setBase(s); setApplied((a) => ({ ...a, base: s }));
    }).catch(() => {});
  }, []);
  useEffect(() => {
    setJobs(null);
    const q = new URLSearchParams({ sortBy: "nearest", maxDistanceKm: applied.radius, limit: "30",
      ...(applied.base ? { originSuburb: applied.base } : {}), ...(applied.timing ? { urgency: applied.timing } : {}), ...(applied.service ? { category: applied.service } : {}) });
    api.get<{ jobs: Job[] }>(`/jobs?${q}`).then((r) => { setJobs(r.jobs ?? []); setSelected(r.jobs?.[0]?.id ?? null); }).catch(() => setJobs([]));
  }, [applied]);

  async function save(id: string) {
    try { await api.patch(`/jobs/${id}/save`, { saved: true }); setSaved((x) => [...x, id]); setMsg("Saved requests updated. No action used."); }
    catch (e) { setMsg(e instanceof Error ? e.message : "Could not save"); }
  }

  const pick = jobs?.find((j) => j.id === selected) ?? null;
  const lat = pick?.suburbCentre?.lat ?? jobs?.find((j) => j.suburbCentre)?.suburbCentre?.lat ?? -33.815;
  const lng = pick?.suburbCentre?.lng ?? jobs?.find((j) => j.suburbCentre)?.suburbCentre?.lng ?? 151.001;
  const bbox = `${lng - 0.15},${lat - 0.07},${lng + 0.15},${lat + 0.07}`;
  const services = JOB_CATEGORIES;

  return (
    <>
      <PageHeader title="Nearby shifts" description="Public suburb locations only. Browse by distance, timing and service." actions={<Link href="/jobs" className="pd-btn">List view</Link>} />
      <div className="ws-page">
        <WorkerAccessStrip />
        <form className="pd-panel pd-panel-pad grid gap-x-4 sm:grid-cols-5" onSubmit={(e) => { e.preventDefault(); setApplied({ base, radius, timing, service }); }}>
          <label className="pd-form-field">Search from suburb<input value={base} onChange={(e) => setBase(e.target.value)} /></label>
          <label className="pd-form-field">Radius<select value={radius} onChange={(e) => setRadius(e.target.value)}>{["5", "10", "15", "25", "50"].map((r) => <option key={r} value={r}>{r} km</option>)}</select></label>
          <label className="pd-form-field">Timing<select value={timing} onChange={(e) => setTiming(e.target.value)}>{TIMINGS.map(([l, v]) => <option key={l} value={v}>{l}</option>)}</select></label>
          <label className="pd-form-field">Service<select value={service} onChange={(e) => setService(e.target.value)}><option value="">All services</option>{services.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select><TermHelp text={`Service ${services.map((c) => c.label).join(" ")}`} /></label>
          <div className="pd-buttons self-end pb-4"><button className="pd-btn pd-btn-primary">Update map</button><Link href={`/jobs/alerts?${new URLSearchParams({ new: "1", base, radius, timing, service })}`} className="pd-btn">Save search</Link></div>
        </form>
        {msg && <p className="mb-3 text-sm text-emerald-700">{msg}</p>}
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="pd-panel">
            <div className="pd-panel-head"><h2>{pick?.suburb ?? (applied.base || "Your area")}</h2><span className="pd-badge">{jobs?.length ?? 0} requests</span></div>
            <iframe title="OpenStreetMap public suburb map" className="h-[360px] w-full border-0" loading="lazy" referrerPolicy="no-referrer"
              src={`https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat}%2C${lng}`} />
            <div className="p-4 text-sm text-[#555a68]">
              <p className="m-0">Selected marker: {pick ? `${JOB_CATEGORIES.find((c) => c.value === pick.category)?.label ?? pick.category} · ${pick.suburb}` : applied.base}. Marker uses the suburb centre, not a support address.</p>
              <a href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=13/${lat}/${lng}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#c91355]">Open map ↗</a>
              <p className="m-0 mt-2 text-xs text-[#69707e]">Distances are straight-line estimates between suburb centres, not travel times.</p>
            </div>
          </section>
          <section className="pd-panel">
            <div className="pd-panel-head"><h2>Nearby requests</h2><span className="text-xs text-[#69707e]">Nearest first</span></div>
            {jobs === null ? <div className="pd-quiet-empty">Loading…</div> : jobs.length === 0 ? <div className="pd-quiet-empty">No requests in this search. Increase the radius or change your filters.</div> : (
              <div>{jobs.map((j) => (
                <article key={j.id} className={`border-b border-[#eef0f4] p-4 last:border-0 ${j.id === selected ? "bg-[#fff8fb]" : ""}`}>
                  <div className="flex items-center justify-between"><TierBadge urgency={j.urgency} /><span className="text-xs text-[#69707e]">{j.distanceKm != null ? `${j.distanceKm} km approx.` : ""}</span></div>
                  <h3 className="m-0 mt-1 text-[15px] font-bold text-[#17181d]">{JOB_CATEGORIES.find((c) => c.value === j.category)?.label ?? j.category}</h3>
                  <p className="m-0 text-sm text-[#555a68]">{j.suburb} · {shiftText(j.scheduledStartAt, new Date(j.scheduledStartAt).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }))}</p>
                  <strong className="text-sm">{j.budgetPerHour ? `$${Number(j.budgetPerHour)}/hour` : "Rate to be discussed"}{j.totalHours ? ` · ${Number(j.totalHours)} hours` : ""}</strong>
                  <div className="pd-buttons mt-2">
                    <button type="button" className="pd-btn pd-btn-sm" onClick={() => setSelected(j.id)}>Show on map</button>
                    <Link href={`/jobs/${j.id}`} className="pd-btn pd-btn-sm pd-btn-primary">Review &amp; Connect</Link>
                    <button type="button" className="pd-btn pd-btn-sm" onClick={() => save(j.id)}>{saved.includes(j.id) ? "Saved ✓" : "Save"}</button>
                  </div>
                </article>
              ))}</div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
