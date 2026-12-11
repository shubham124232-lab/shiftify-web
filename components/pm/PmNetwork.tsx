"use client";

// Plan Manager demo "Professional Network": Find Providers & Workers, Saved Provider Network, Browse Requests (shared
// requests) and Saved Searches & Alerts. No paid ranking and no connection fee.
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { TierBadge } from "@/components/provider/timing";
import { JOB_CATEGORIES } from "@/lib/constants/categories";
import { TermHelp } from "@/components/shared/TermHelp";
import { Notice, PmModal } from "@/components/pm/pm-shared";
import { InvitePopup, ProfilePopup } from "@/components/pm/PmResponses";
import { BasicRequired } from "@/components/pm/PmCaseFlows";
import { inScope, usePmScope } from "@/components/pm/PmParticipantSwitcher";
import { ApproachPanel, fmtDate } from "@/components/pm/PmReferralBits";
import { WorkerChecksButton } from "@/components/shared/WorkerChecksButton";
import { ApiError } from "@/lib/api";

type Msg = { ok: boolean; text: string } | null;
const catLabel = (v: string) => JOB_CATEGORIES.find((c) => c.value === v)?.label ?? v.replace(/_/g, " ").toLowerCase();
const arr = (v: unknown) => (Array.isArray(v) ? (v as unknown[]).map(String) : []);
const money = (v: unknown) => (v == null || v === "" ? "Rate to be agreed" : `$${Number(v).toFixed(2)}/hour indicative`);

interface Pro {
  id: string; name: string; type: "Provider" | "Independent Support Worker"; suburb: string; intro: string; services: string[];
  languages: string; continuity?: string; intake?: string; rate: unknown; docs: string; registered: boolean; savedId?: string; tags: string[]; note: string; active: boolean;
  distanceKm?: number | null; centre?: { lat: number; lng: number } | null;
}
interface SearchHit {
  kind: "PROVIDER" | "SUPPORT_WORKER"; userId: string; user: { id: string; name: string }; suburb?: string | null; state?: string | null; listingHeadline?: string | null; bio?: string | null;
  hourlyRate?: unknown; servicesOffered?: unknown; businessName?: string | null; businessDescription?: string | null; ndisRegistered?: boolean; coreServices?: unknown; serviceAreas?: unknown; documentStatus?: string;
  distanceKm?: number | null; suburbCentre?: { lat: number; lng: number } | null;
  languages?: unknown; continuityModel?: string | null; intakeProcess?: string | null;
}
interface SavedRow {
  id: string; note: string | null; tags: string[]; networkActive?: boolean; listType: string;
  professional: { id: string; name: string; roles: { role: string }[];
    workerProfile?: { hourlyRate?: unknown; servicesOffered?: unknown; suburb?: string | null; languagesSpoken?: unknown } | null;
    providerProfile?: { coreServices?: unknown; businessName?: string | null } | null };
}

const fromHit = (h: SearchHit): Pro => h.kind === "PROVIDER"
  ? { id: h.userId, name: h.businessName || h.user.name, type: "Provider", suburb: arr(h.serviceAreas)[0] ?? "", intro: h.businessDescription ?? "", services: arr(h.coreServices),
      languages: arr(h.languages).join(", "), continuity: h.continuityModel ?? "", intake: h.intakeProcess ?? "", rate: null, docs: h.documentStatus === "COMPLETE" ? "Documents submitted" : "Documents incomplete", registered: !!h.ndisRegistered, tags: [], note: "", active: true }
  : { id: h.userId, name: h.user.name, type: "Independent Support Worker", suburb: [h.suburb, h.state].filter(Boolean).join(" "), intro: h.listingHeadline || h.bio || "", services: arr(h.servicesOffered),
      languages: arr(h.languages).join(", "), rate: h.hourlyRate, docs: h.documentStatus === "COMPLETE" ? "Documents submitted" : "Documents incomplete", registered: false, tags: [], note: "", active: true,
      distanceKm: h.distanceKm ?? null, centre: h.suburbCentre ?? null };
const fromSaved = (s: SavedRow): Pro => {
  const provider = s.professional.roles.some((r) => r.role === "PROVIDER");
  return { id: s.professional.id, name: (provider && s.professional.providerProfile?.businessName) || s.professional.name, type: provider ? "Provider" : "Independent Support Worker",
    suburb: s.professional.workerProfile?.suburb ?? "", intro: "", services: arr(provider ? s.professional.providerProfile?.coreServices : s.professional.workerProfile?.servicesOffered),
    languages: arr(s.professional.workerProfile?.languagesSpoken).join(", "), rate: s.professional.workerProfile?.hourlyRate ?? null, docs: "", registered: false,
    savedId: s.id, tags: s.tags ?? [], note: s.note ?? "", active: s.networkActive !== false };
};

function SaveSearchPopup({ service, suburb, onClose, onSaved }: { service: string; suburb: string; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: "", service, suburb, alerts: true });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    if (!f.name.trim()) { setErr("Enter a search name."); return; }
    setBusy(true); setErr(null);
    try {
      const r = await api.post<{ savedSearch: { id: string } }>("/saved-searches", { label: f.name.trim(), filters: { ...(f.service !== "All" ? { category: f.service } : {}), ...(f.suburb !== "All" && f.suburb ? { suburb: f.suburb } : {}) } });
      if (!f.alerts) await api.patch(`/saved-searches/${r.savedSearch.id}`, { isActive: false });
      onSaved();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not save the search"); } finally { setBusy(false); }
  }
  return (
    <PmModal title="Save professional search" onClose={onClose} footer={<button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={save}>Save search</button>}>
      {err && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      <label className="pd-form-field">Search name *<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label className="pd-form-field">Service<select value={f.service} onChange={(e) => setF({ ...f, service: e.target.value })}><option value="All">All services</option>{JOB_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select><TermHelp text={JOB_CATEGORIES.map((c) => c.label).join(" ")} /></label>
      <label className="pd-form-field">Area<input value={f.suburb === "All" ? "" : f.suburb} placeholder="All areas" onChange={(e) => setF({ ...f, suburb: e.target.value || "All" })} /></label>
      <label className="pd-checkline"><input type="checkbox" checked={f.alerts} onChange={(e) => setF({ ...f, alerts: e.target.checked })} />Email and in-app matching alerts</label>
    </PmModal>
  );
}

export function PmFind({ network = false }: { network?: boolean }) {
  const [pros, setPros] = useState<Pro[] | null>(null);
  const [saved, setSaved] = useState<SavedRow[]>([]);
  const [q, setQ] = useState("");
  const [type, setType] = useState("All");
  const [service, setService] = useState("All");
  const [suburb, setSuburb] = useState("All");
  const [radius, setRadius] = useState("25");
  const [mapSuburb, setMapSuburb] = useState("");
  const [mapCentre, setMapCentre] = useState<{ lat: number; lng: number } | null>(null);
  // Distances are measured from the Plan Manager's service suburb (Organisation profile).
  const [origin, setOrigin] = useState<{ suburb: string; state: string; postcode: string } | null>(null);
  useEffect(() => {
    api.get<{ profile: { businessSuburb?: string | null; businessState?: string | null; businessPostcode?: string | null } | null }>("/users/me/profile/plan-manager")
      .then((r) => setOrigin({ suburb: r.profile?.businessSuburb ?? "", state: r.profile?.businessState ?? "", postcode: r.profile?.businessPostcode ?? "" }))
      .catch(() => setOrigin({ suburb: "", state: "", postcode: "" }));
  }, []);
  const [msg, setMsg] = useState<Msg>(null);
  const [dialog, setDialog] = useState<null | "search" | { profile: Pro } | { invite: Pro } | { notes: Pro }>(null);
  const [notes, setNotes] = useState({ tags: "", note: "", active: true });

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("service")) setService(p.get("service")!);
    if (p.get("suburb")) setSuburb(p.get("suburb")!);
  }, []);
  const loadSaved = useCallback(() => api.get<{ saved: SavedRow[] }>("/saved-professionals").then((r) => {
    const list = (r.saved ?? []).filter((s) => s.listType === "GENERAL" && s.professional.roles.some((x) => x.role === "PROVIDER" || x.role === "SUPPORT_WORKER"));
    setSaved(list); if (network) setPros(list.map(fromSaved));
  }).catch(() => { setSaved([]); if (network) setPros([]); }), [network]);
  useEffect(() => { void loadSaved(); }, [loadSaved]);
  useEffect(() => {
    if (network || !origin) return;
    const qs = new URLSearchParams({ searchType: type === "Provider" ? "PROVIDER" : type === "All" ? "BOTH" : "SUPPORT_WORKER", limit: "50" });
    if (service !== "All") qs.set("service", service);
    if (suburb !== "All") qs.set("suburb", suburb);
    if (origin.suburb || origin.postcode) {
      if (origin.suburb) qs.set("originSuburb", origin.suburb);
      if (origin.state) qs.set("originState", origin.state);
      if (origin.postcode) qs.set("originPostcode", origin.postcode);
      qs.set("radiusKm", radius);
    }
    setPros(null);
    api.get<{ items: SearchHit[] }>(`/professional-search?${qs}`).then((r) => setPros((r.items ?? []).map(fromHit)))
      .catch((e) => { setMsg({ ok: false, text: e instanceof Error ? e.message : "Search failed" }); setPros([]); });
  }, [network, type, service, suburb, radius, origin]);

  const savedIds = useMemo(() => new Map(saved.map((s) => [s.professional.id, s])), [saved]);
  const areas = useMemo(() => [...new Set((pros ?? []).map((p) => p.suburb).filter(Boolean))].sort(), [pros]);
  const needle = q.trim().toLowerCase();
  const shown = (pros ?? []).filter((p) => (type === "All" || p.type === type) && (service === "All" || !network || p.services.includes(service))
    && (suburb === "All" || !network || p.suburb.toLowerCase().includes(suburb.toLowerCase()))
    && (!needle || [p.name, p.intro, (savedIds.get(p.id)?.tags ?? []).join(" ")].join(" ").toLowerCase().includes(needle)));

  async function toggleSave(p: Pro) {
    try {
      if (savedIds.has(p.id)) await api.delete(`/saved-professionals/${p.id}`); else await api.post("/saved-professionals", { professionalUserId: p.id });
      setMsg({ ok: true, text: "Saved network updated." }); await loadSaved();
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not update the saved network" }); }
  }
  async function saveNotes(p: Pro) {
    const row = savedIds.get(p.id); if (!row) return;
    try {
      await api.patch(`/saved-professionals/${row.id}`, { tags: notes.tags.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 10), note: notes.note.trim() || null, networkActive: notes.active });
      setDialog(null); setMsg({ ok: true, text: "Network details saved." }); await loadSaved();
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not save" }); }
  }
  const lat = mapCentre?.lat ?? -33.815, lng = mapCentre?.lng ?? 151.005;
  return (
    <>
      <PageHeader title={network ? "Saved Provider Network" : "Find Providers & Workers"} description={network ? "Your internal network, tags and administrative notes." : "Explore suitable options without paid ranking or a connection fee."}
        actions={<button type="button" className="pd-btn" onClick={() => setDialog("search")}>Save search</button>} />
      <div className="ws-page">
        <Notice msg={msg} />
        <div className="pd-toolbar mb-4 flex-wrap">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or tags" aria-label="Search professionals" />
          <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Professional type">{["All", "Provider", "Independent Support Worker"].map((t) => <option key={t}>{t}</option>)}</select>
          <select value={service} onChange={(e) => setService(e.target.value)} aria-label="Service"><option value="All">All services</option>{JOB_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
          <select value={suburb} onChange={(e) => setSuburb(e.target.value)} aria-label="Area"><option value="All">All areas</option>{[...new Set([...areas, ...(suburb !== "All" ? [suburb] : [])])].map((a) => <option key={a}>{a}</option>)}</select>
          <select value={radius} onChange={(e) => setRadius(e.target.value)} aria-label={`Radius from ${origin?.suburb || "your service suburb"}`} title="Straight-line distance between suburb centres, measured from the service suburb in your Organisation profile">{[["5", "Within 5 km"], ["10", "Within 10 km"], ["25", "Within 25 km"], ["50", "Within 50 km"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </div>
        {!network && (
          <section className="pd-panel"><div className="pd-panel-head"><h2>Public service areas</h2></div>
            <div className="px-5 pb-5">
              <div className="relative overflow-hidden rounded-lg border border-[#e4e6ed]">
                <iframe title="Public professional service area map" loading="lazy" referrerPolicy="no-referrer" className="block h-64 w-full border-0"
                  src={`https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.11}%2C${lat - 0.07}%2C${lng + 0.11}%2C${lat + 0.07}&layer=mapnik&marker=${lat}%2C${lng}`} />
                <a href={mapSuburb ? `https://www.openstreetmap.org/search?query=${encodeURIComponent(`${mapSuburb} Australia`)}` : `https://www.openstreetmap.org/#map=12/${lat}/${lng}`} target="_blank" rel="noopener noreferrer" className="absolute right-2 top-2 rounded bg-white px-2 py-1 text-xs font-semibold text-[#c91355] shadow">Open map ↗</a>
              </div>
              <p className="m-0 mt-2 text-xs text-[#69707e]">{mapSuburb || "Selected area"} public suburb centre only. No participant locations or live professional tracking. The list remains available if the map cannot load.</p>
            </div>
          </section>
        )}
        {pros === null ? <div className="pd-quiet-empty">Loading…</div> : shown.length === 0 ? <section className="pd-panel"><div className="pd-quiet-empty">No matching professionals.</div></section> : (
          <div className="grid gap-4 lg:grid-cols-2">{shown.map((p) => {
            const s = savedIds.get(p.id);
            return (
              <article key={p.id} className="pd-panel pd-panel-pad m-0">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#eef2ff] font-bold text-[#3b4bc8]">{p.name.charAt(0).toUpperCase()}</span>
                  <div><h3 className="m-0 text-[15px] font-bold text-[#17181d]">{p.name}</h3><small className="text-[#69707e]">{[p.type, p.suburb].filter(Boolean).join(" · ")}</small></div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {p.docs && <span className={p.docs === "Documents submitted" ? "pd-badge pd-badge-green" : "pd-badge pd-badge-urgent"}>{p.docs}</span>}
                  {p.registered && <span className="pd-badge pd-badge-routine">Registered provider</span>}
                  {network && <span className="pd-badge pd-badge-rapid">{s?.networkActive === false ? "Network inactive" : "Saved network"}</span>}
                </div>
                {p.intro && <p className="m-0 mt-3 text-sm text-[#555a68]">{p.intro}</p>}
                <p className="m-0 mt-2 text-xs text-[#69707e]">{[p.languages, p.continuity, p.services.slice(0, 4).map(catLabel).join(", ")].filter(Boolean).join(" · ")}<br />{[p.intake, money(p.rate)].filter(Boolean).join(" · ")}{p.distanceKm != null ? <><br />{p.distanceKm} km from {origin?.suburb || "your"} suburb centre</> : null}</p>
                {network && <p className="m-0 mt-2 text-xs text-[#69707e]">Tags: {(s?.tags ?? []).join(", ") || "None"}<br />Private note: {s?.note || "None"}</p>}
                <div className="pd-buttons mt-4">
                  <button type="button" className="pd-btn pd-btn-sm" onClick={() => setDialog({ profile: p })}>Profile</button>
                  <button type="button" className="pd-btn pd-btn-sm" onClick={() => { setMapSuburb(p.suburb); setMapCentre(p.centre ?? null); if (network) window.location.href = `/workers/available`; else window.scrollTo({ top: 0, behavior: "smooth" }); }}>Show area</button>
                  <button type="button" className="pd-btn pd-btn-sm" onClick={() => toggleSave(p)}>{s ? "Saved ✓" : "Save"}</button>
                  {network && <button type="button" className="pd-btn pd-btn-sm" onClick={() => { setNotes({ tags: (s?.tags ?? []).join(", "), note: s?.note ?? "", active: s?.networkActive !== false }); setDialog({ notes: p }); }}>Edit network notes</button>}
                  <button type="button" className="pd-btn pd-btn-sm pd-btn-primary" onClick={() => setDialog({ invite: p })}>Invite to referral</button>
                </div>
                {p.type !== "Provider" && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <WorkerChecksButton name={p.name} documents={p.docs} />
                    <small className="text-[#69707e]">For referral information only</small>
                  </div>
                )}
              </article>
            );
          })}</div>
        )}
        {!network && <div className="mt-5"><ApproachPanel onDone={(text) => setMsg({ ok: true, text })} /></div>}
      </div>
      {dialog === "search" && <SaveSearchPopup service={service} suburb={suburb} onClose={() => setDialog(null)} onSaved={() => { window.location.href = "/jobs/alerts"; }} />}
      {dialog && typeof dialog === "object" && "profile" in dialog && <ProfilePopup userId={dialog.profile.id} onClose={() => setDialog(null)} onInvite={() => setDialog({ invite: dialog.profile })} />}
      {dialog && typeof dialog === "object" && "invite" in dialog && <InvitePopup professional={dialog.invite} onClose={() => setDialog(null)} onSent={(text) => { setDialog(null); setMsg({ ok: true, text }); }} />}
      {dialog && typeof dialog === "object" && "notes" in dialog && (
        <PmModal title="Private provider network notes" onClose={() => setDialog(null)} footer={<button type="button" className="pd-btn pd-btn-primary" onClick={() => saveNotes(dialog.notes)}>Save network details</button>}>
          <label className="pd-form-field">Tags<input value={notes.tags} placeholder="Comma separated" onChange={(e) => setNotes({ ...notes, tags: e.target.value })} /></label>
          <label className="pd-form-field">Internal administrative note<textarea rows={3} maxLength={300} value={notes.note} onChange={(e) => setNotes({ ...notes, note: e.target.value })} /></label>
          <label className="pd-checkline"><input type="checkbox" checked={notes.active} onChange={(e) => setNotes({ ...notes, active: e.target.checked })} />Active in preferred network</label>
        </PmModal>
      )}
    </>
  );
}

interface Shared { id: string; title: string; urgency: string; category: string; suburb: string; scheduledStartAt: string; description: string; fundingType: string | null; poster: string; participantId: string }
const HIDE_KEY = "pm-hidden-shared-requests";
const FUNDING: Record<string, string> = { PLAN_MANAGED: "Plan-managed", SELF_MANAGED: "Self-managed", NDIA_MANAGED: "NDIA-managed", PRIVATE: "Private" };

export function PmSharedRequests() {
  const [rows, setRows] = useState<Shared[] | null>(null);
  const [scope] = usePmScope();
  const [hidden, setHidden] = useState<string[]>([]);
  const [savedJobs, setSavedJobs] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [poster, setPoster] = useState("All");
  const [service, setService] = useState("All");
  const [timing, setTiming] = useState("All");
  const [msg, setMsg] = useState<Msg>(null);
  const [view, setView] = useState<Shared | null>(null);
  const [suggest, setSuggest] = useState<Shared | null>(null);
  const [network, setNetwork] = useState<SavedRow[]>([]);
  const [form, setForm] = useState({ professional: "", message: "This professional may be suitable. Please review their profile and confirm suitability directly." });
  const [basic, setBasic] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try { setHidden(JSON.parse(localStorage.getItem(HIDE_KEY) ?? "[]")); } catch { setHidden([]); }
    api.get<{ requests: Shared[] }>("/pm/workspace/shared-requests").then((r) => setRows(r.requests ?? [])).catch((e) => { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load shared requests" }); setRows([]); });
    api.get<{ saved: SavedRow[] }>("/saved-professionals").then((r) => setNetwork((r.saved ?? []).filter((s) => s.listType === "GENERAL"))).catch(() => setNetwork([]));
  }, []);
  const hide = (id: string) => { const next = [...hidden, id]; setHidden(next); localStorage.setItem(HIDE_KEY, JSON.stringify(next)); };
  async function toggleSave(r: Shared) {
    const on = savedJobs.includes(r.id);
    try { if (on) await api.delete(`/jobs/${r.id}/save`); else await api.patch(`/jobs/${r.id}/save`, {}); setSavedJobs(on ? savedJobs.filter((x) => x !== r.id) : [...savedJobs, r.id]); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not save" }); }
  }
  async function sendSuggestion() {
    if (!suggest || !form.professional) return;
    setBusy(true);
    try { await api.post(`/pm/workspace/shared-requests/${suggest.id}/suggest`, { professionalUserId: form.professional, message: form.message }); setSuggest(null); setMsg({ ok: true, text: "Professional suggestion sent to the request owner. No participant case was linked." }); }
    catch (e) {
      if (e instanceof ApiError && (e.code === "SUBSCRIPTION_REQUIRED" || e.code === "SUBSCRIPTION_LIMIT")) { setSuggest(null); setBasic(true); }
      else setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not send the suggestion" });
    } finally { setBusy(false); }
  }
  const TIMING: Record<string, string> = { "Last Minute": "SHORT_NOTICE", Urgent: "URGENT", "Short Notice": "SHORT_NOTICE", Routine: "ROUTINE" };
  const needle = q.trim().toLowerCase();
  const shown = (rows ?? []).filter((d) => inScope(scope, d.participantId) && !hidden.includes(d.id) && (poster === "All" || d.poster === poster) && (service === "All" || d.category === service)
    && (timing === "All" || d.urgency === TIMING[timing]) && (!needle || [d.title, d.suburb].join(" ").toLowerCase().includes(needle)));
  const openSuggest = (d: Shared) => { setView(null); setForm((f) => ({ ...f, professional: network[0]?.professional.id ?? "" })); setSuggest(d); };
  return (
    <>
      <PageHeader title="Browse Requests" description="Relevant requests shared through your approved participant and professional connections." />
      <div className="ws-page">
        <Notice msg={msg} />
        <p className="pd-info-banner mb-4">This is not an open participant database. Only shared summaries and activity permitted by the connection are shown.</p>
        <div className="pd-toolbar mb-4 flex-wrap">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title or suburb" aria-label="Search requests" />
          <select value={poster} onChange={(e) => setPoster(e.target.value)} aria-label="Posted by"><option value="All">All posters</option><option>Participant</option><option>Support Coordinator</option></select>
          <select value={service} onChange={(e) => setService(e.target.value)} aria-label="Service"><option value="All">All services</option>{JOB_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
          <select value={timing} onChange={(e) => setTiming(e.target.value)} aria-label="Timing category">{["All", "Last Minute", "Urgent", "Short Notice", "Routine"].map((t) => <option key={t}>{t}</option>)}</select>
        </div>
        <section className="pd-panel"><div className="pd-panel-head"><h2>Shared support demand</h2></div>
          {rows === null ? <div className="pd-quiet-empty">Loading…</div> : shown.length === 0 ? <div className="pd-quiet-empty">No relevant shared requests match your filters.</div> : (
            <div style={{ padding: "8px 0" }}>{shown.map((d) => (
              <article key={d.id} className="pd-request-row">
                <div>
                  <div className="pd-row-title"><TierBadge urgency={d.urgency} />{d.fundingType && <span className="pd-badge pd-badge-routine">{FUNDING[d.fundingType] ?? d.fundingType}</span>}</div>
                  <h3 className="m-0 mt-2 text-[15px] font-bold text-[#17181d]">{d.title}</h3>
                  <div className="pd-row-meta"><span>{d.poster} · {d.suburb} · {fmtDate(d.scheduledStartAt)}</span></div>
                  <p className="m-0 mt-1 line-clamp-2 text-sm text-[#555a68]">{d.description}</p>
                </div>
                <div className="pd-row-end"><div className="pd-buttons">
                  <button type="button" className="pd-btn pd-btn-sm" onClick={() => setView(d)}>View</button>
                  <button type="button" className="pd-btn pd-btn-sm" onClick={() => toggleSave(d)}>{savedJobs.includes(d.id) ? "Saved ✓" : "Save"}</button>
                  <button type="button" className="pd-btn pd-btn-sm pd-btn-primary" onClick={() => openSuggest(d)}>Suggest professional</button>
                  <button type="button" className="pd-btn pd-btn-sm" onClick={() => hide(d.id)}>Hide</button>
                </div></div>
              </article>
            ))}</div>
          )}
        </section>
      </div>
      {basic && <BasicRequired onClose={() => setBasic(false)} />}
      {view && (
        <PmModal title={view.title} onClose={() => setView(null)} footer={<button type="button" className="pd-btn pd-btn-primary" onClick={() => openSuggest(view)}>Suggest a professional</button>}>
          {[["Shared by", view.poster], ["Service", catLabel(view.category)], ["General area", view.suburb], ["Funding", view.fundingType ? FUNDING[view.fundingType] ?? view.fundingType : ""], ["Summary", view.description]].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 border-b border-[#eef0f4] py-2.5 text-sm"><span className="text-[#69707e]">{k}</span><span className="text-right font-semibold text-[#17181d]">{v || "—"}</span></div>
          ))}
          <p className="pd-info-banner my-3">Only a shared summary is visible. Access to an identifiable participant case still requires that participant’s authority.</p>
        </PmModal>
      )}
      {suggest && (
        <PmModal title="Suggest professional to request owner" onClose={() => setSuggest(null)} footer={<button type="button" className="pd-btn pd-btn-primary" disabled={busy || !form.professional || !form.message.trim()} onClick={sendSuggestion}>Send suggestion</button>}>
          <label className="pd-form-field">Professional option *<select value={form.professional} onChange={(e) => setForm({ ...form, professional: e.target.value })}><option value="">Choose professional</option>{network.map((s) => <option key={s.professional.id} value={s.professional.id}>{s.professional.name}</option>)}</select></label>
          <label className="pd-form-field">Message to request owner *<textarea rows={3} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></label>
          <p className="pd-info-banner my-3">This shares a professional profile suggestion with the poster. It does not link the request to a participant case, share private participant information, select a provider or confirm support.</p>
        </PmModal>
      )}
    </>
  );
}

interface SavedSearch { id: string; label: string | null; filters: { category?: string; suburb?: string }; isActive: boolean }
export function PmSavedSearches() {
  const [rows, setRows] = useState<SavedSearch[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const load = useCallback(() => api.get<{ savedSearches: SavedSearch[] }>("/saved-searches").then((r) => setRows(r.savedSearches ?? [])).catch((e) => { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load" }); setRows([]); }), []);
  useEffect(() => { void load(); }, [load]);
  const act = (fn: () => Promise<unknown>) => fn().then(load).catch((e) => setMsg({ ok: false, text: e instanceof Error ? e.message : "That didn't work" }));
  return (
    <>
      <PageHeader title="Saved Searches & Alerts" description="Reusable discovery filters, with email and in-app alerts." actions={<button type="button" className="pd-btn" onClick={() => setAdding(true)}>New saved search</button>} />
      <div className="ws-page">
        <Notice msg={msg} />
        <section className="pd-panel"><div className="pd-panel-head"><h2>Saved searches</h2></div>
          {rows === null ? <div className="pd-quiet-empty">Loading…</div> : rows.length === 0 ? <div className="pd-quiet-empty">Nothing to show yet.</div> : (
            <div className="px-6 pb-4">{rows.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eef0f4] py-3 last:border-0">
                <div><strong className="text-sm text-[#17181d]">{s.label || "Saved search"}</strong><p className="m-0 text-xs text-[#69707e]">{s.filters.suburb || "All areas"} · {s.filters.category ? catLabel(s.filters.category) : "All services"} · Alerts {s.isActive ? "on" : "off"}</p></div>
                <div className="pd-buttons">
                  <a className="pd-btn pd-btn-sm" href={`/workers/available?${new URLSearchParams({ ...(s.filters.category ? { service: s.filters.category } : {}), ...(s.filters.suburb ? { suburb: s.filters.suburb } : {}) })}`}>Run</a>
                  <button type="button" className="pd-btn pd-btn-sm" onClick={() => act(() => api.patch(`/saved-searches/${s.id}`, { isActive: !s.isActive }))}>{s.isActive ? "Alerts off" : "Alerts on"}</button>
                  <button type="button" className="pd-btn pd-btn-sm" style={{ color: "#da2950", borderColor: "#da2950" }} onClick={() => act(() => api.delete(`/saved-searches/${s.id}`))}>Delete</button>
                </div>
              </div>
            ))}</div>
          )}
        </section>
      </div>
      {adding && <SaveSearchPopup service="All" suburb="All" onClose={() => setAdding(false)} onSaved={() => { setAdding(false); void load(); }} />}
    </>
  );
}
