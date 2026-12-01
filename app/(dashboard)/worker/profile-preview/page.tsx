"use client";

// Support Worker demo "Public profile preview": what eligible viewers see, with Publish profile, Edit and Pause visibility.
import { selectMarketplaceMissing, useAuthStore } from "@/lib/store/auth.store";
import { WorkerChecksButton } from "@/components/shared/WorkerChecksButton";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { JOB_CATEGORIES } from "@/lib/constants/categories";

interface Profile {
  bio?: string | null; suburb?: string | null; travelRadiusKm?: number | null; servicesOffered?: string[] | null; hourlyRate?: number | string | null;
  rateDisplayMode?: string | null; visibleTo?: string | null; isPubliclyListed?: boolean | null;
}
const VISIBLE: Record<string, string> = { ALL: "All eligible users", PARTICIPANTS: "Participants", COORDINATORS: "Support Coordinators", PROVIDERS: "Providers", PAUSED: "Paused" };

export default function WorkerProfilePreviewPage() {
  const [name, setName] = useState("");
  const [p, setP] = useState<Profile | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => api.get<{ user: { name: string; workerProfile?: Profile | null } }>("/users/me").then(({ user }) => { setName(user.name); setP(user.workerProfile ?? {}); }).catch(() => setP({}));
  useEffect(() => { void load(); }, []);
  // The marketplace list names each required document still to upload. It is only complete once basic setup is.
  const missing = useAuthStore(selectMarketplaceMissing);
  const docs = missing.some((m) => m.includes("Documents page")) ? "Documents incomplete" : missing.some((m) => m.includes("Basic worker setup")) ? "Finish your profile setup" : "Required documents submitted";

  async function update(body: Record<string, unknown>, done: string) {
    setBusy(true); setMsg(null);
    try { await api.patch("/users/me/profile/worker", body); setMsg(done); await load(); }
    catch (e) { setMsg(e instanceof Error ? e.message : "Could not update"); }
    finally { setBusy(false); }
  }

  const initials = name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const rateHidden = p?.rateDisplayMode === "HIDDEN" || !p?.hourlyRate;
  return (
    <>
      <PageHeader title="Public profile preview" description="Only your chosen information appears to eligible viewers." />
      <div className="ws-page">
        {msg && <p className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{msg}</p>}
        {p && (
          <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-[#e4e6ed] bg-white px-4 py-3 text-sm">
            <strong>{name}</strong><span className={`pd-badge ${docs === "Required documents submitted" ? "pd-badge-green" : "pd-badge-urgent"}`}>{docs}</span>
            <small className="flex-1 text-[#69707e]">Shiftify does not verify documents.</small>
            <WorkerChecksButton name={name} documents={docs} label="View worker checks" />
          </div>
        )}
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Worker profile</h2></div>
          {!p ? <div className="pd-quiet-empty">Loading…</div> : (
            <div className="p-6">
              <div className="flex items-center gap-4">
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#fff0f5] text-xl font-bold text-[#c91355]">{initials}</span>
                <div><h2 className="m-0 text-lg font-extrabold text-[#17181d]">{name}</h2><p className="m-0 text-sm text-[#69707e]">{p.suburb ?? "Suburb not set"}{p.travelRadiusKm ? ` · ${p.travelRadiusKm} km` : ""}</p></div>
              </div>
              {p.bio && <p className="m-0 mt-4 text-sm text-[#17181d]">{p.bio}</p>}
              <div className="mt-3 flex flex-wrap gap-1.5">{(p.servicesOffered ?? []).map((s) => <span key={s} className="pd-badge">{JOB_CATEGORIES.find((c) => c.value === s)?.label ?? s}</span>)}</div>
              <p className="m-0 mt-3 text-sm text-[#555a68]">{rateHidden ? "Rate hidden" : `Preferred rate: $${Number(p.hourlyRate)}/hour`} · Visibility: {p.isPubliclyListed === false ? "Not published" : VISIBLE[p.visibleTo ?? "ALL"] ?? "All eligible users"}</p>
              <p className="pd-info-banner mt-3">Private contact details and exact location are not displayed publicly. Document status is not an assurance of independent verification.</p>
              <div className="pd-buttons mt-4">
                <button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={() => update({ isPubliclyListed: true, ...(p.visibleTo === "PAUSED" ? { visibleTo: "ALL" } : {}) }, "Profile published.")}>Publish profile</button>
                <Link href="/profile" className="pd-btn">Edit</Link>
                <button type="button" className="pd-btn" disabled={busy} onClick={() => update({ visibleTo: "PAUSED" }, "Profile visibility paused.")}>Pause visibility</button>
              </div>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
