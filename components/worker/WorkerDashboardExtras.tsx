"use client";

// Support Worker demo dashboard: the "Nearby shifts" map card and the closing referral strip.
// The map shows suburb centres only, never a support address or GPS location.
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { TierBadge } from "@/components/provider/timing";
import { categoryLabel } from "@/components/dashboard/my-requests-card";

interface NearbyJob { id: string; category: string; urgency: string; suburb: string; totalHours?: number | string | null; budgetPerHour?: number | string | null; suburbCentre?: { lat: number; lng: number } | null }

export function WorkerNearbyCard() {
  const [suburb, setSuburb] = useState("");
  const [job, setJob] = useState<NearbyJob | null | undefined>(undefined);

  useEffect(() => {
    api.get<{ user: { workerProfile?: { suburb?: string | null } | null } }>("/users/me")
      .then(({ user }) => user.workerProfile?.suburb ?? "")
      .catch(() => "")
      .then((s) => {
        setSuburb(s);
        const q = new URLSearchParams({ sortBy: "nearest", maxDistanceKm: "25", limit: "1", ...(s ? { originSuburb: s } : {}) });
        return api.get<{ jobs: NearbyJob[] }>(`/jobs?${q}`);
      })
      .then((r) => setJob(r.jobs?.[0] ?? null))
      .catch(() => setJob(null));
  }, []);

  const lat = job?.suburbCentre?.lat ?? -33.815;
  const lng = job?.suburbCentre?.lng ?? 151.001;

  return (
    <section className="pd-panel">
      <div className="pd-panel-head">
        <div><h2>Nearby shifts</h2><p className="m-0 mt-1 text-sm text-[#69707e]">Find opportunities around your preferred area.</p></div>
        <Link href="/worker/nearby" className="pd-btn pd-btn-sm pd-btn-primary">Explore map</Link>
      </div>
      <div className="grid gap-4 p-5 lg:grid-cols-2">
        <div>
          {job === undefined ? <div className="pd-quiet-empty">Loading…</div> : (
            <iframe title={`Nearby shifts around ${suburb || "your area"}`} className="h-[260px] w-full rounded-lg border border-[#e4e6ed]" loading="lazy" referrerPolicy="no-referrer"
              src={`https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.15}%2C${lat - 0.07}%2C${lng + 0.15}%2C${lat + 0.07}&layer=mapnik&marker=${lat}%2C${lng}`} />
          )}
          <small className="mt-1 block text-xs text-[#69707e]">Suburb locations only · Approximate distances</small>
        </div>
        <div>
          <span className="text-xs font-bold uppercase tracking-wide text-[#c91355]">{suburb || "Your area"} &amp; surrounds</span>
          <h3 className="m-0 mt-1 text-lg font-extrabold text-[#17181d]">Explore shifts near you</h3>
          <p className="m-0 mt-1 text-sm text-[#69707e]">Choose your suburb, distance, service and timing to find relevant requests.</p>
          <div className="mt-3 rounded-lg border border-[#e4e6ed] p-3">
            {!job ? <p className="m-0 text-sm text-[#69707e]">{job === undefined ? "Loading…" : "No nearby requests right now."}</p> : (
              <>
                <TierBadge urgency={job.urgency} />
                <strong className="mt-1 block text-sm text-[#17181d]">{categoryLabel(job.category)}</strong>
                <small className="block text-xs text-[#69707e]">{[job.suburb, job.budgetPerHour ? `$${Number(job.budgetPerHour)}/hour` : "Rate to be discussed", job.totalHours ? `${Number(job.totalHours)} hours` : ""].filter(Boolean).join(" · ")}</small>
                <Link href={`/jobs/${job.id}`} className="mt-2 inline-block text-sm font-semibold text-[#c91355]">Review request →</Link>
              </>
            )}
          </div>
          <div className="pd-buttons mt-3"><Link href="/worker/nearby" className="pd-btn pd-btn-sm">Set area &amp; filters</Link><Link href="/jobs/alerts" className="pd-btn pd-btn-sm">Saved searches</Link></div>
        </div>
      </div>
    </section>
  );
}

interface Referrals { eligible: boolean; target: number; qualified: number; progress?: number; rewardUnlocked: boolean }

export function WorkerReferralStrip() {
  const [data, setData] = useState<Referrals | null>(null);
  useEffect(() => { api.get<Referrals>("/refer-and-earn/me").then(setData).catch(() => setData(null)); }, []);
  if (!data) return null;
  const count = data.rewardUnlocked ? data.target : data.progress ?? Math.min(data.qualified, data.target);
  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e4e6ed] bg-white px-4 py-3 text-sm text-[#17181d]">
      <span>{data.eligible
        ? <><strong>{count} / {data.target} qualifying referrals</strong> · {data.rewardUnlocked ? "Next month of Basic free unlocked" : "Unlock your next month free"}</>
        : "Referral rewards are a subscriber benefit."}</span>
      <Link href="/refer-and-earn" className="pd-btn pd-btn-sm">Refer &amp; Earn</Link>
    </div>
  );
}
