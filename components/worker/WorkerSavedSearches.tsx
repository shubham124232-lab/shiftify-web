"use client";

// Support Worker demo "Saved searches & alerts": saved searches (Run search, Pause / Enable alerts, Remove), the
// "Save a search" popup, and Alert preferences.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { Portal } from "@/components/ui/portal";
import { JOB_CATEGORIES } from "@/lib/constants/categories";

interface Saved { id: string; label: string | null; isActive: boolean; filters: { suburb?: string; urgency?: string; category?: string; radiusKm?: number } }
type Alerts = Record<string, { on: boolean; frequency: string }>;
interface Prefs { emailEnabled: boolean; jobUpdates: boolean; connectionsAndInvites: boolean; providerPrefs?: ({ workerAlerts?: Alerts } & Record<string, unknown>) | null }

const TIMING: [string, string][] = [["", "All"], ["LAST_MINUTE", "Last Minute"], ["URGENT", "Urgent"], ["SHORT_NOTICE", "Short Notice"], ["ROUTINE", "Routine"]];
const ALERT_TIMING: [string, string, string[]][] = [
  ["ALL", "Last Minute, Urgent, Short Notice & Routine", ["LAST_MINUTE", "URGENT", "SHORT_NOTICE", "ROUTINE"]],
  ["FAST", "Last Minute & Urgent", ["LAST_MINUTE", "URGENT"]],
  ["ROUTINE", "Routine only", ["ROUTINE"]],
];
const lbl = (list: [string, string][], v?: string) => list.find(([k]) => k === (v ?? ""))?.[1] ?? "All";
const svc = (v?: string) => (v ? JOB_CATEGORIES.find((c) => c.value === v)?.label ?? v : "All services");

export function WorkerSavedSearches() {
  const router = useRouter();
  const [rows, setRows] = useState<Saved[] | null>(null);
  const [modal, setModal] = useState<null | { name: string; base: string; radius: string; timing: string; service: string; alerts: boolean }>(null);
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [a, setA] = useState({ matching: "On", timing: "ALL", delivery: "In-app", digest: "Daily", invitations: true });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => api.get<{ savedSearches: Saved[] }>("/saved-searches").then((r) => setRows(r.savedSearches ?? [])).catch(() => setRows([]));
  useEffect(() => {
    void load();
    api.get<{ preference: Prefs }>("/notifications/preferences").then((r) => {
      const p = r.preference; setPrefs(p);
      const wa = p.providerPrefs?.workerAlerts ?? {};
      const onTypes = ["LAST_MINUTE", "URGENT", "SHORT_NOTICE", "ROUTINE"].filter((t) => wa[t]?.on !== false);
      setA({ matching: p.jobUpdates ? "On" : "Off", timing: onTypes.length === 1 && onTypes[0] === "ROUTINE" ? "ROUTINE" : onTypes.length === 2 && !onTypes.includes("ROUTINE") ? "FAST" : "ALL",
        delivery: p.emailEnabled ? "In-app & email" : "In-app", digest: wa.ROUTINE?.on === false ? "Off" : wa.ROUTINE?.frequency === "WEEKLY" ? "Weekly" : "Daily", invitations: p.connectionsAndInvites });
    }).catch(() => setPrefs({ emailEnabled: false, jobUpdates: true, connectionsAndInvites: true }));
    const q = new URLSearchParams(window.location.search);
    if (q.get("new")) setModal({ name: "Work near me", base: q.get("base") ?? "", radius: q.get("radius") ?? "25", timing: q.get("timing") ?? "", service: q.get("service") ?? "", alerts: false });
  }, []);

  async function run(fn: () => Promise<unknown>, text: string) {
    setBusy(true); setMsg(null);
    try { await fn(); setMsg({ ok: true, text }); await load(); } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "That didn't work" }); }
    finally { setBusy(false); }
  }
  async function saveSearch() {
    if (!modal) return;
    await run(() => api.post("/saved-searches", { label: modal.name.trim() || "Saved search", filters: {
      ...(modal.base ? { suburb: modal.base } : {}), ...(modal.timing ? { urgency: modal.timing } : {}), ...(modal.service ? { category: modal.service } : {}), radiusKm: Number(modal.radius) } })
      .then((r) => (modal.alerts ? r : api.patch(`/saved-searches/${(r as { savedSearch: { id: string } }).savedSearch.id}`, { isActive: false }))), "Search saved. No action used.");
    setModal(null);
  }
  async function savePrefs(e: React.FormEvent) {
    e.preventDefault(); if (!prefs) return;
    const types = ALERT_TIMING.find(([k]) => k === a.timing)![2];
    const existing = prefs.providerPrefs ?? {};
    const workerAlerts: Alerts = { ...(existing.workerAlerts ?? {}) };
    for (const t of ["LAST_MINUTE", "URGENT", "SHORT_NOTICE"]) workerAlerts[t] = { on: types.includes(t), frequency: "INSTANT" };
    workerAlerts.ROUTINE = { on: types.includes("ROUTINE") && a.digest !== "Off", frequency: a.digest === "Weekly" ? "WEEKLY" : "DAILY" };
    workerAlerts.INVITATIONS = { on: a.invitations, frequency: "INSTANT" };
    await run(() => api.patch("/notifications/preferences", { jobUpdates: a.matching === "On", emailEnabled: a.delivery === "In-app & email", connectionsAndInvites: a.invitations, providerPrefs: { ...existing, workerAlerts } }), "Alert preferences saved.");
  }

  const sel = (v: string, on: (x: string) => void, label: string, opts: [string, string][]) => <label className="pd-form-field">{label}<select value={v} onChange={(e) => on(e.target.value)}>{opts.map(([k, l]) => <option key={l} value={k}>{l}</option>)}</select></label>;
  return (
    <>
      <PageHeader title="Saved searches & alerts" description="Keep relevant work within reach without repeating your search."
        actions={<button type="button" className="pd-btn pd-btn-primary" onClick={() => setModal({ name: "Work near me", base: "", radius: "25", timing: "", service: "", alerts: false })}>New saved search</button>} />
      <div className="ws-page">
        {msg && <p className={`mb-4 rounded-md border px-4 py-3 text-sm ${msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}>{msg.text}</p>}
        <section className="pd-panel"><div className="pd-panel-head"><h2>Your saved searches</h2></div>
          {rows === null ? <div className="pd-quiet-empty">Loading…</div> : rows.length === 0 ? <div className="p-5"><p className="pd-info-banner m-0">Save a nearby search or a filtered request list.</p></div> : (
            <div style={{ padding: "8px 0" }}>{rows.map((r) => (
              <article key={r.id} className="pd-request-row">
                <div><span className={`pd-badge ${r.isActive ? "pd-badge-green" : ""}`}>{r.isActive ? "Alerts on" : "Alerts paused"}</span>
                  <strong className="mt-1 block text-[15px] text-[#17181d]">{r.label ?? "Saved search"}</strong>
                  <p className="m-0 text-sm text-[#555a68]">{r.filters.suburb || "Any suburb"} · {r.filters.radiusKm ?? 25} km · {lbl(TIMING, r.filters.urgency)} · {svc(r.filters.category)}</p></div>
                <div className="pd-row-end"><div className="pd-buttons">
                  <button type="button" className="pd-btn pd-btn-sm pd-btn-primary" onClick={() => router.push(`/worker/nearby?${new URLSearchParams({ ...(r.filters.suburb ? { base: r.filters.suburb } : {}), radius: String(r.filters.radiusKm ?? 25), ...(r.filters.urgency ? { timing: r.filters.urgency } : {}), ...(r.filters.category ? { service: r.filters.category } : {}) })}`)}>Run search</button>
                  <button type="button" className="pd-btn pd-btn-sm" disabled={busy} onClick={() => run(() => api.patch(`/saved-searches/${r.id}`, { isActive: !r.isActive }), r.isActive ? "Alerts paused." : "Alerts enabled.")}>{r.isActive ? "Pause alerts" : "Enable alerts"}</button>
                  <button type="button" className="pd-btn pd-btn-sm" disabled={busy} onClick={() => run(() => api.delete(`/saved-searches/${r.id}`), "Search removed.")}>Remove</button>
                </div></div>
              </article>
            ))}</div>
          )}
        </section>
        <section className="pd-panel"><div className="pd-panel-head"><h2>Alert preferences</h2></div>
          {!prefs ? <div className="pd-quiet-empty">Loading…</div> : (
            <form className="p-6" onSubmit={savePrefs}>
              <div className="grid gap-x-4 sm:grid-cols-2">
                {sel(a.matching, (v) => setA({ ...a, matching: v }), "Request matching alerts", [["On", "On"], ["Off", "Off"]])}
                {sel(a.timing, (v) => setA({ ...a, timing: v }), "Request timing", ALERT_TIMING.map(([k, l]) => [k, l]))}
                {sel(a.delivery, (v) => setA({ ...a, delivery: v }), "Delivery preference", [["In-app", "In-app"], ["In-app & email", "In-app & email"]])}
                {sel(a.digest, (v) => setA({ ...a, digest: v }), "Routine digest", [["Daily", "Daily"], ["Weekly", "Weekly"], ["Off", "Off"]])}
              </div>
              <label className="pd-checkline"><input type="checkbox" checked={a.invitations} onChange={(e) => setA({ ...a, invitations: e.target.checked })} />Notify me about invitations and confirmation changes.</label>
              <button className="pd-btn pd-btn-primary mt-3" disabled={busy}>Save alert preferences</button>
              <p className="pd-info-banner mt-3">Relevant matching notifications are included in Basic. Availability does not buy ranking or guarantee work.</p>
            </form>
          )}
        </section>
      </div>
      {modal && (
        <Portal><div className="pd-modal-backdrop" onClick={() => setModal(null)}><div role="dialog" aria-modal="true" aria-label="Save a search" className="pd-modal" onClick={(e) => e.stopPropagation()}>
          <div className="pd-modal-head"><div><h2>Save a search</h2></div><button type="button" onClick={() => setModal(null)} aria-label="Close" className="rounded-md p-1 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button></div>
          <div className="pd-modal-body">
            <label className="pd-form-field">Search name *<input value={modal.name} onChange={(e) => setModal({ ...modal, name: e.target.value })} /></label>
            <div className="grid gap-x-4 sm:grid-cols-2">
              <label className="pd-form-field">Base suburb<input value={modal.base} onChange={(e) => setModal({ ...modal, base: e.target.value })} /></label>
              {sel(modal.radius, (v) => setModal({ ...modal, radius: v }), "Radius (km)", ["5", "10", "15", "25", "50"].map((r) => [r, r]))}
              {sel(modal.timing, (v) => setModal({ ...modal, timing: v }), "Timing", TIMING)}
              {sel(modal.service, (v) => setModal({ ...modal, service: v }), "Service", [["", "All services"], ...JOB_CATEGORIES.map((c) => [c.value, c.label] as [string, string])])}
            </div>
            <label className="pd-checkline"><input type="checkbox" checked={modal.alerts} onChange={(e) => setModal({ ...modal, alerts: e.target.checked })} />Enable matching alerts for this saved search.</label>
            <button type="button" className="pd-btn pd-btn-primary mt-2" disabled={busy || !modal.name.trim()} onClick={saveSearch}>Save search</button>
          </div>
        </div></div></Portal>
      )}
    </>
  );
}
