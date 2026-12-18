"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { MapPin, Zap, Clock, CalendarDays, Timer, ShieldCheck, RefreshCw, Check, LayoutGrid, List } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { ModalShell } from "@/components/jobs/post/shared";
import { JOB_CATEGORIES } from "@/lib/constants/categories";
import { requirementLabels } from "@/lib/constants/job-filters";
import { ProviderRespondModal, canRespondAgain } from "@/components/jobs/ProviderRespondModal";
import { NearbyRequestsDialog } from "@/components/provider/RequestDialogs";
import type { ProviderRequestRow } from "@/components/provider/RequestCard";
import { ProviderAreaTabs } from "@/components/provider/ProviderAreaTabs";
import { PROVIDER_TIERS, TimingCards } from "@/components/provider/timing";
import { StatusFilter, type ProviderStatusFilter } from "@/components/provider/StatusFilter";
import { shiftText } from "@/lib/schedule";
import { AU_STATES } from "@/lib/constants/states";

// Provider opportunity lists (Browse / Matched / Saved Requests). One card layout and one set of popups, three data sources.
export type BoardMode = "browse" | "matched" | "saved";

const ENDPOINT: Record<BoardMode, string> = { browse: "/provider-workspace/browse-requests", matched: "/provider-workspace/matched-requests", saved: "/provider-workspace/saved-requests" };
const EMPTY: Record<BoardMode, { title: string; body: string }> = {
  browse: { title: "No requests found", body: "Change your filters or check back when more Participants and Coordinators post." },
  matched: { title: "No matching requests right now", body: "New matches appear as Participants and Coordinators post. Matching uses your live service listings." },
  saved: { title: "No requests found", body: "Save opportunities or change your filters." },
};
const URGENCY: Record<string, { label: string; cls: string; icon: React.ReactNode }> = Object.fromEntries(
  PROVIDER_TIERS.map((t) => [t.key, { label: t.label, cls: `pd-badge ${t.badge}`, icon: <t.icon /> }]),
);
const FUNDING: Record<string, string> = { SELF_MANAGED: "Self-managed", PLAN_MANAGED: "Plan-managed", NDIA_MANAGED: "NDIA-managed", PRIVATE: "Private", MIXED: "Mixed", DISCUSS: "To discuss" };
const RESPONSE: Record<string, string> = { INTERESTED: "Responded", SHORTLISTED: "Shortlisted", SELECTED: "Accepted", DECLINED: "Unsuccessful", WITHDRAWN: "Withdrawn", REQUEST_FILLED: "Closed" };
const URGENCY_RANK = ["LAST_MINUTE", "URGENT", "SHORT_NOTICE", "ROUTINE"];
// Which requests each shared status filter covers. Statuses a request cannot have (Draft, Confirmed, Paused) match none.
function matchesStatus(r: ProviderRequestRow, s: ProviderStatusFilter) {
  const open = r.open !== false;
  if (!s) return true;
  if (s === "Live" || s === "Current" || s === "Available") return open;
  if (s === "New") return open && !r.responseStatus;
  if (s === "Pending") return r.responseStatus === "INTERESTED" || r.responseStatus === "SHORTLISTED";
  if (s === "Accepted") return r.responseStatus === "SELECTED";
  if (s === "Filled" || s === "Expired" || s === "Archived") return !open;
  return false;
}
const catLabel = (v: string) => JOB_CATEGORIES.find((c) => c.value === v)?.label ?? v;
const when = (iso: string | null | undefined) => shiftText(iso, iso ? new Date(iso).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—");

interface Detail {
  id: string; title: string; description: string | null; category: string; urgency: string; status: string;
  suburb: string; state: string; scheduledStartAt: string; scheduledEndAt: string | null;
  fundingType?: string | null; budgetPerHour?: number | string | null; postedByRoleLabel?: string;
  workerPreferences?: Record<string, unknown> | null;
}

// Hidden: the demo and the Final handoff show one search, one dropdown and Clear filters only. The extra filters stay in the code; set true to bring them back.
const SHOW_EXTRA_FILTERS = false;

export function OpportunityBoard({ mode, crumb, title, description, headerExtra }: { mode: BoardMode; crumb: string; title: string; description: string; headerExtra?: React.ReactNode }) {
  const params = useSearchParams();
  const [rows, setRows] = useState<ProviderRequestRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState(params.get("q") ?? "");
  const [poster, setPoster] = useState("");
  const [urgency, setUrgency] = useState(params.get("urgency") ?? "");
  const [service, setService] = useState("");
  const [status, setStatus] = useState<ProviderStatusFilter>("");
  // Provider doc P40: funding, region, one-off/recurring, date, duration and response-deadline filters, plus sorting.
  const [funding, setFunding] = useState("");
  const [region, setRegion] = useState("");
  const [schedule, setSchedule] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [duration, setDuration] = useState("");
  const [deadline, setDeadline] = useState("");
  const [sort, setSort] = useState("match");
  const [moreFilters, setMoreFilters] = useState(false);
  // List (rows) is the default; Grid (cards) is the alternative. Remembered on this device.
  const [view, setView] = useState<"list" | "grid">("list");
  useEffect(() => { try { if (localStorage.getItem("provider-board-view") === "grid") setView("grid"); } catch { /* storage unavailable */ } }, []);
  const pickView = (v: "list" | "grid") => { setView(v); try { localStorage.setItem("provider-board-view", v); } catch { /* storage unavailable */ } };
  // Hide / Not suitable is remembered on this device only (no server record yet).
  const [hidden, setHidden] = useState<string[]>([]);
  const [showHidden, setShowHidden] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [why, setWhy] = useState<ProviderRequestRow | null>(null);
  const router = useRouter();
  const [viewId, setViewId] = useState<string | null>(null);
  const [respondId, setRespondId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = () => api.get<{ requests: ProviderRequestRow[] }>(ENDPOINT[mode])
    .then((r) => setRows(r.requests ?? []))
    .catch((e) => { setError(e instanceof Error ? e.message : "Could not load requests"); setRows([]); });
  useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [mode]);
  useEffect(() => { try { setHidden(JSON.parse(localStorage.getItem("provider-hidden-requests") ?? "[]")); } catch { /* storage unavailable */ } }, []);
  const hide = (id: string, on: boolean) => setHidden((cur) => {
    const next = on ? Array.from(new Set([...cur, id])) : cur.filter((x) => x !== id);
    try { localStorage.setItem("provider-hidden-requests", JSON.stringify(next)); } catch { /* storage unavailable */ }
    return next;
  });

  const needle = q.trim().toLowerCase();
  const list = useMemo(() => (rows ?? [])
    .filter((r) => matchesStatus(r, status))
    .filter((r) => !poster || r.posterKind === poster)
    .filter((r) => !urgency || r.urgency === urgency)
    .filter((r) => !service || r.category === service)
    .filter((r) => !needle || `${r.title} ${r.suburb} ${r.categoryLabel}`.toLowerCase().includes(needle))
    .filter((r) => !funding || r.fundingType === funding)
    .filter((r) => !region || r.state === region)
    .filter((r) => !schedule || (schedule === "RECURRING") === !!r.isRecurring)
    .filter((r) => !fromDate || new Date(r.scheduledStartAt) >= new Date(fromDate))
    .filter((r) => !duration || (duration === "SHORT" ? (r.totalHours ?? 0) <= 2 : duration === "MEDIUM" ? (r.totalHours ?? 0) > 2 && (r.totalHours ?? 0) <= 6 : (r.totalHours ?? 0) > 6))
    .filter((r) => !deadline || (r.applicationDeadlineAt && new Date(r.applicationDeadlineAt).getTime() - Date.now() <= Number(deadline) * 86_400_000 && new Date(r.applicationDeadlineAt).getTime() > Date.now()))
    .filter((r) => showHidden || !hidden.includes(r.id))
    .sort((a, b) => sort === "newest" ? +new Date(b.createdAt ?? 0) - +new Date(a.createdAt ?? 0)
      : sort === "urgency" ? URGENCY_RANK.indexOf(a.urgency) - URGENCY_RANK.indexOf(b.urgency) : 0),
  [rows, status, poster, urgency, service, needle, funding, region, schedule, fromDate, duration, deadline, sort, hidden, showHidden]);
  const filtered = !!(q || status || poster || urgency || service || funding || region || schedule || fromDate || duration || deadline);
  const clear = () => { setQ(""); setStatus(""); setPoster(""); setUrgency(""); setService(""); setFunding(""); setRegion(""); setSchedule(""); setFromDate(""); setDuration(""); setDeadline(""); setSort("match"); };

  async function toggleSave(r: ProviderRequestRow) {
    setBusyId(r.id); setError(null);
    const wasSaved = mode === "saved" || r.saved !== false;
    try {
      if (wasSaved) await api.delete(`/jobs/${r.id}/save`); else await api.patch(`/jobs/${r.id}/save`, { saved: true });
      setRows((cur) => (cur ?? []).flatMap((x) => (x.id !== r.id ? [x] : mode === "saved" && wasSaved ? [] : [{ ...x, saved: !wasSaved }])));
    } catch (e) { setError(e instanceof Error ? e.message : "Could not update your saved requests"); }
    finally { setBusyId(null); }
  }

  const respondRow = rows?.find((r) => r.id === respondId) ?? null;
  const field = "h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900";

  return (
    <div className="pd-workspace">
      <div className="pd-content">
      <div className="pd-breadcrumb">{crumb}</div>
      <div className="pd-page-head">
        <ProviderAreaTabs />
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        <div className="pd-buttons">
          <button type="button" className="pd-btn" onClick={() => setMapOpen(true)}><MapPin />Map view</button>
          {headerExtra}
        </div>
      </div>
      <div className="mb-4">
        <TimingCards value={urgency} onChange={setUrgency} label="Opportunity timing"
          count={(k) => (rows ?? []).filter((r) => (showHidden || !hidden.includes(r.id)) && (!k || r.urgency === k)).length} />
      </div>
      <div className="pd-toolbar" style={SHOW_EXTRA_FILTERS && moreFilters ? { marginBottom: 12 } : undefined}>
        <input placeholder="Search service, suburb or request" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search requests" />
        <StatusFilter value={status} onChange={setStatus} />
        <button type="button" className="pd-btn" onClick={() => { clear(); }}><RefreshCw />Clear filters</button>
        <div className="pd-view-toggle" role="group" aria-label="Layout">
          <button type="button" className={view === "list" ? "on" : ""} aria-pressed={view === "list"} onClick={() => pickView("list")}><List />List</button>
          <button type="button" className={view === "grid" ? "on" : ""} aria-pressed={view === "grid"} onClick={() => pickView("grid")}><LayoutGrid />Grid</button>
        </div>
        {SHOW_EXTRA_FILTERS && <button type="button" onClick={() => setMoreFilters((v) => !v)} className="text-sm font-semibold text-slate-600 hover:text-slate-900">{moreFilters ? "Fewer filters" : "More filters"}</button>}
        {SHOW_EXTRA_FILTERS && moreFilters && <div className="flex w-full flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
          <select className={field} value={poster} onChange={(e) => setPoster(e.target.value)} aria-label="Posted by">
            <option value="">All posters</option><option value="Participant">Participant</option><option value="Support Coordinator">Support Coordinator</option>
        </select>
          <select className={field} value={service} onChange={(e) => setService(e.target.value)} aria-label="Service">
            <option value="">All services</option>
            {JOB_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
          <select className={field} value={funding} onChange={(e) => setFunding(e.target.value)} aria-label="Funding">
            <option value="">Any funding</option>{Object.entries(FUNDING).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select className={field} value={region} onChange={(e) => setRegion(e.target.value)} aria-label="Region">
            <option value="">All regions</option>{AU_STATES.map((st) => <option key={st} value={st}>{st}</option>)}
          </select>
          <select className={field} value={schedule} onChange={(e) => setSchedule(e.target.value)} aria-label="One-off or recurring">
            <option value="">One-off or recurring</option><option value="ONE_OFF">One-off</option><option value="RECURRING">Recurring</option>
          </select>
          <label className="flex items-center gap-2 text-sm text-slate-500">Starts from
            <input type="date" className={field} value={fromDate} onChange={(e) => setFromDate(e.target.value)} /></label>
          <select className={field} value={duration} onChange={(e) => setDuration(e.target.value)} aria-label="Duration">
            <option value="">Any duration</option><option value="SHORT">Up to 2 hours</option><option value="MEDIUM">2 to 6 hours</option><option value="LONG">Over 6 hours</option>
          </select>
          <select className={field} value={deadline} onChange={(e) => setDeadline(e.target.value)} aria-label="Response deadline">
            <option value="">Any response deadline</option><option value="1">Closes within 1 day</option><option value="3">Closes within 3 days</option><option value="7">Closes within 7 days</option>
          </select>
          <label className="ml-auto flex items-center gap-2 text-sm text-slate-500">Sort by
            <select className={field} value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
              <option value="match">Relevant match</option><option value="newest">Newest</option><option value="urgency">Urgency</option>
            </select></label>
        </div>}
      </div>

      <div className="pd-info-banner">
        <ShieldCheck width={18} height={18} className="shrink-0" />
        Participant identifiers, exact addresses and sensitive details are protected. Payment cannot unlock private information.
      </div>
      {mode !== "saved" && hidden.length > 0 && (
        <button type="button" onClick={() => setShowHidden((v) => !v)} className="pd-textbtn mb-4">
          {showHidden ? "Hide" : "Show"} {hidden.length} hidden request{hidden.length === 1 ? "" : "s"}
        </button>
      )}
      {notice && <p className="mb-6 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</p>}
      {error && <p className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}

      {rows === null ? (
        <div className="pd-quiet-empty">Loading…</div>
      ) : list.length === 0 ? (
        <section className="pd-panel">
          <div className="pd-empty">
            <LayoutGrid />
            <h3>{filtered ? "No requests found" : EMPTY[mode].title}</h3>
            <p>{filtered ? "Save opportunities or change your filters." : EMPTY[mode].body}</p>
            {mode === "matched" && !filtered && <Link href="/provider/services" className="pd-btn pd-btn-primary">Post your services</Link>}
          </div>
        </section>
      ) : (
        <div className={view === "grid" ? "pd-grid3" : "pd-record-list"}>
          {list.map((r) => {
            const u = URGENCY[r.urgency] ?? URGENCY.ROUTINE;
            const isOpen = r.open !== false;
            const saved = mode === "saved" || r.saved !== false;
            return (
              <article key={r.id} className={view === "grid" ? "pd-record-card" : "pd-record-card pd-record-row"} data-urgency={r.urgency.toLowerCase().replace(/_/g, "-")}>
                <div className="pd-record-main">
                <div className="pd-tags">
                  <span className={u.cls}>{u.icon}{u.label}</span>
                  <span className="pd-badge pd-badge-blue">{r.posterKind}</span>
                  {!isOpen && <span className="pd-badge">No longer open</span>}
                  {r.responseStatus && <span className="pd-badge pd-badge-green">{RESPONSE[r.responseStatus] ?? r.responseStatus}</span>}
                </div>
                <h3>{r.title}</h3>
                <div className="pd-row-meta">
                  <span><MapPin />{r.suburb}</span>
                  {r.fundingType ? <span>{FUNDING[r.fundingType] ?? r.fundingType}</span> : null}
                </div>
                <div className="pd-card-body">{when(r.scheduledStartAt)}{r.totalHours ? ` · ${r.totalHours} hours` : ""}</div>
                <div className="pd-small" style={{ color: "var(--pd-green)", display: "flex", gap: 6, alignItems: "flex-start" }}><Check width={18} height={18} className="shrink-0" />{r.reasons?.[0] ?? "Review service area, capacity and eligibility"}</div>
                </div>
                <div className="pd-buttons">
                  <button type="button" className="pd-btn pd-btn-sm" onClick={() => setWhy(r)}>Why this match</button>
                  <button type="button" className="pd-btn pd-btn-sm" onClick={() => router.push(`/jobs/${r.id}`)}>View request</button>
                  {mode === "saved" && <button type="button" className="pd-btn pd-btn-sm pd-btn-ghost" disabled={busyId === r.id} onClick={() => void toggleSave(r)}>{saved ? "Unsave" : "Save"}</button>}
                  {isOpen && (canRespondAgain(r.responseStatus) && r.viewerCapabilities?.includes("BR")) && <button type="button" className="pd-btn pd-btn-sm pd-btn-primary" onClick={() => setRespondId(r.id)}>Respond as Provider</button>}
                </div>
              </article>
            );
          })}
        </div>
      )}
      </div>

      {mapOpen && (
        <NearbyRequestsDialog
          mode="opportunity"
          requests={list.filter((r) => r.open !== false)}
          onClose={() => setMapOpen(false)}
          onOpen={(id) => { setMapOpen(false); router.push(`/jobs/${id}`); }}
          onRespond={(id) => { setMapOpen(false); setRespondId(id); }}
        />
      )}
      {why && <WhyThisMatch row={why} onClose={() => setWhy(null)} onRespond={() => { const id = why.id; setWhy(null); setRespondId(id); }} />}
      {viewId && (
        <OpportunityDetail
          id={viewId}
          row={rows?.find((r) => r.id === viewId) ?? null}
          reasons={rows?.find((r) => r.id === viewId)?.reasons ?? []}
          saved={mode === "saved" || rows?.find((r) => r.id === viewId)?.saved !== false}
          onToggleSave={() => { const r = rows?.find((x) => x.id === viewId); if (r) void toggleSave(r); }}
          onClose={() => setViewId(null)}
          onRespond={() => { const id = viewId; setViewId(null); setRespondId(id); }}
        />
      )}
      {respondRow && (
        <ProviderRespondModal
          job={{ id: respondRow.id, title: respondRow.title, suburb: respondRow.suburb, state: respondRow.state ?? "", scheduledStartAt: respondRow.scheduledStartAt }}
          onClose={() => setRespondId(null)}
          onSuccess={() => { setRespondId(null); setNotice("Provider response submitted. Your organisation proposal is tracked in My Responses."); void load(); }}
        />
      )}
    </div>
  );
}

function WhyThisMatch({ row, onClose, onRespond }: { row: ProviderRequestRow; onClose: () => void; onRespond: () => void }) {
  const reasons = row.reasons ?? [];
  return (
    <ModalShell title="Why this suggestion" onClose={onClose}>
      <div className="pd-modal-body">
        <div className="pd-detail-block" style={{ borderBottom: 0, paddingBottom: 0, marginBottom: 0 }}>
          <h3>{row.title}</h3>
          {reasons.length > 0 ? reasons.map((x) => <p key={x} className="mb-2">{x}</p>)
            : <p>None of your live service listings or areas match this request yet. Review service area, capacity and eligibility before responding.</p>}
        </div>
        <div className="pd-info-banner mt-4">Matching uses your recorded services, Branch areas, capacity and your enabled session feedback. This is not a probability of successful support. Verify requirements before responding.</div>
      </div>
      <div className="pd-modal-foot">
        <button type="button" className="pd-btn" onClick={onClose}>Close</button>
        {row.open !== false && (canRespondAgain(row.responseStatus) && row.viewerCapabilities?.includes("BR")) && <button type="button" className="pd-btn pd-btn-primary" onClick={onRespond}>Respond as Provider</button>}
      </div>
    </ModalShell>
  );
}

function OpportunityDetail({ id, row, reasons, saved, onToggleSave, onClose, onRespond }: {
  id: string; row: ProviderRequestRow | null; reasons: string[]; saved: boolean; onToggleSave: () => void; onClose: () => void; onRespond: () => void;
}) {
  const [job, setJob] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  useEffect(() => {
    api.get<{ job: Detail }>(`/jobs/${id}`).then((r) => setJob(r.job)).catch((e) => setError(e instanceof Error ? e.message : "Could not load request"));
  }, [id]);
  const skills = job ? requirementLabels(job.workerPreferences) : [];
  const u = job ? (URGENCY[job.urgency] ?? URGENCY.ROUTINE) : null;

  async function ask() {
    setBusy(true); setError(null);
    try { await api.post(`/jobs/${id}/messages`, { body: question.trim() }); setSent(true); setAsking(false); setQuestion(""); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not send your question"); }
    finally { setBusy(false); }
  }

  if (asking) {
    return (
      <ModalShell title="Ask a permitted clarification" onClose={onClose}>
        <div className="pd-modal-body">
          <p className="m-0 mb-3 text-base text-slate-500">{job?.title ? `${job.title} · ` : ""}Do not include private Participant identifiers. A question does not submit a Provider proposal.</p>
          <textarea value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={2000} />
          {error && <p className="m-0 mt-3 text-sm text-red-700">{error}</p>}
        </div>
        <div className="pd-modal-foot">
          <button type="button" className="pd-btn" onClick={() => setAsking(false)}>Back</button>
          <button type="button" className="pd-btn pd-btn-primary" disabled={busy || question.trim().length < 3} onClick={() => void ask()}>{busy ? "Sending…" : "Send question"}</button>
        </div>
      </ModalShell>
    );
  }

  return (
    <ModalShell title="Support opportunity" onClose={onClose}>
      <div className="pd-modal-body">
        {error && !job ? <p className="m-0 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : !job ? <div className="h-24 animate-pulse rounded-xl bg-slate-100" /> : (
          <>
            <div className="pd-tags">
              {u && <span className={u.cls}>{u.icon}{u.label}</span>}
              <span className="pd-badge pd-badge-blue">{job.postedByRoleLabel ?? row?.posterKind ?? "Poster"}</span>
              <span className="pd-badge">{job.status === "OPEN" ? "Open" : job.status}</span>
            </div>
            <h2 className="m-0 mt-3 text-xl font-semibold text-slate-900">{job.title}</h2>
            <div className="my-5 grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
              {([
                ["General location", `${job.suburb}${job.state ? `, ${job.state}` : ""}`],
                ["Funding", job.fundingType ? (FUNDING[job.fundingType] ?? job.fundingType) : "—"],
                ["Schedule", when(job.scheduledStartAt)],
                ["Indicative rate", job.budgetPerHour ? `$${Number(job.budgetPerHour).toFixed(2)} / hr` : "—"],
              ] as [string, string][]).map(([k, v]) => (
                <div key={k} className="flex flex-col gap-0.5"><span className="text-xs text-[#69707e]">{k}</span><strong className="text-sm font-semibold text-[#17181d]">{v}</strong></div>
              ))}
            </div>
            {skills.length > 0 && (
              <div className="pd-detail-block"><h3>Suitability and prerequisites</h3>
                <div className="pd-tags">{skills.map((k) => <span key={k} className="pd-badge">{k}</span>)}</div></div>
            )}
            {reasons.length > 0 && (
              <div className="pd-detail-block"><h3>Why this matches</h3>
                {reasons.map((x) => <p key={x} className="mb-1"><Check className="mr-1 inline h-4 w-4 text-[#c91355]" /> {x}</p>)}</div>
            )}
            <div className="pd-info-banner">The poster is represented by role only. Participant identity, exact location and protected notes are not public. Match suggestions are not a guarantee of suitability.</div>
            {sent && <p className="pd-notice m-0">Question sent. The reply appears in Messages.</p>}
          </>
        )}
      </div>
      <div className="pd-modal-foot">
        <button type="button" className="pd-btn" onClick={onToggleSave}>{saved ? "Unsave request" : "Save request"}</button>
        <div className="pd-buttons">
          <button type="button" className="pd-btn" onClick={() => { setSent(false); setAsking(true); }}>Ask a question</button>
          {row?.open !== false && ((canRespondAgain(row?.responseStatus) && !!row?.viewerCapabilities?.includes("BR")) && row?.viewerCapabilities?.includes("BR")) && <button type="button" className="pd-btn pd-btn-primary" onClick={onRespond}>Respond as Provider</button>}
        </div>
      </div>
    </ModalShell>
  );
}
