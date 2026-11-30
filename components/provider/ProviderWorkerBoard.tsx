"use client";

import { useCallback, useEffect, useState } from "react";
import { Heart, RefreshCw, ShieldCheck, LayoutGrid } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { ModalShell } from "@/components/jobs/post/shared";
import { UpgradePrompt } from "@/components/dashboard/upgrade-prompt";
import { ProviderAreaTabs } from "@/components/provider/ProviderAreaTabs";
import { PROVIDER_TIERS } from "@/components/provider/timing";
import { StatusFilter, type ProviderStatusFilter } from "@/components/provider/StatusFilter";
import { SendInternalOfferFlow, ApproachWorker } from "@/components/provider/InternalOfferDialogs";
import { PROVIDER_EXTRAS } from "@/lib/feature-flags";
import { useRouter } from "next/navigation";

// Provider "Find External Workers" and "Saved Workers" (approved demo): worker cards, View profile popup, Save, and Direct Connect
// (choose an active shift, review the invitation, send it — included in paid Provider plans).
export type WorkerBoardMode = "find" | "saved";

interface WorkerCardData {
  userId: string; name: string; headline: string | null; suburb: string | null; state: string | null;
  rating: number; totalReviews: number; hourlyRate: number | null; experienceLevel: string | null;
  services: string[]; availableNow: boolean; shortNotice: boolean; sleepover: boolean; overnight: boolean;
  languages?: string[]; yearsBucket?: string | null; radiusKm?: number | null; credentialCurrent?: boolean;
}
interface Listing {
  userId: string; suburb: string | null; state: string | null; listingHeadline: string | null; rating: number; totalReviews: number;
  hourlyRate: number | null; experienceLevel: string | null; servicesOffered: string[] | null; isAvailableNow: boolean;
  emergencyAvailability: boolean; acceptsSleepoverShifts: boolean; acceptsActiveOvernightShifts: boolean;
  user: { id: string; name: string };
  languagesSpoken?: string[] | null; experienceYearsBucket?: string | null; travelRadiusKm?: number | null; credentialSummaryCurrent?: boolean;
}
interface SavedRow {
  id: string; professionalUserId: string; listType: string; forParticipantUserId: string | null;
  professional: { name: string; workerProfile: { rating: number; totalReviews: number; hourlyRate: number | null; servicesOffered: string[] | null; suburb: string | null; state: string | null; isAvailableNow?: boolean; languagesSpoken?: string[] | null; travelRadiusKm?: number | null } | null };
}
interface ConnectInvite { id: string; status: string; createdAt: string; invitedUser: { name: string }; job: { title: string } }
interface ShiftOpt { id: string; title: string; suburb: string; urgency: string; status: string; scheduledStartAt: string }

const PAGE_SIZE = 20;
const URGENCY_LABEL: Record<string, string> = Object.fromEntries(PROVIDER_TIERS.map((t) => [t.key, t.label]));
const ACRONYMS = new Set(["CPR", "NDIS", "SIL", "SDA"]);
const pretty = (v: string) => v.replace(/_/g, " ").toLowerCase().replace(/(^|\s)\S+/g, (w) => (ACRONYMS.has(w.trim().toUpperCase()) ? w.toUpperCase() : w.replace(/\S/, (c) => c.toUpperCase())));
const initials = (n: string) => n.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();

function fromListing(w: Listing): WorkerCardData {
  return {
    userId: w.userId, name: w.user.name, headline: w.listingHeadline, suburb: w.suburb, state: w.state, rating: w.rating, totalReviews: w.totalReviews,
    hourlyRate: w.hourlyRate, experienceLevel: w.experienceLevel ? pretty(w.experienceLevel) : null, services: (w.servicesOffered ?? []).map(pretty), availableNow: w.isAvailableNow,
    shortNotice: w.emergencyAvailability, sleepover: w.acceptsSleepoverShifts, overnight: w.acceptsActiveOvernightShifts,
    languages: w.languagesSpoken ?? [], yearsBucket: w.experienceYearsBucket ?? null, radiusKm: w.travelRadiusKm ?? null, credentialCurrent: !!w.credentialSummaryCurrent,
  };
}
function fromSaved(s: SavedRow): WorkerCardData {
  const p = s.professional.workerProfile;
  return {
    userId: s.professionalUserId, name: s.professional.name, headline: null, suburb: p?.suburb ?? null, state: p?.state ?? null,
    rating: p?.rating ?? 0, totalReviews: p?.totalReviews ?? 0, hourlyRate: p?.hourlyRate ?? null, experienceLevel: null,
    services: (p?.servicesOffered ?? []).map(pretty), availableNow: !!p?.isAvailableNow, shortNotice: false, sleepover: false, overnight: false,
    languages: p?.languagesSpoken ?? [], radiusKm: p?.travelRadiusKm ?? null,
  };
}

export function ProviderWorkerBoard({ mode }: { mode: WorkerBoardMode }) {
  const [workers, setWorkers] = useState<WorkerCardData[] | null>(null);
  const [saved, setSaved] = useState<Map<string, SavedRow>>(new Map());
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [applied, setApplied] = useState("");
  const [status, setStatus] = useState<ProviderStatusFilter>("");
  const availableNow = status === "Available";
  const [approaching, setApproaching] = useState(false);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [upgrade, setUpgrade] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [profile, setProfile] = useState<WorkerCardData | null>(null);
  const [connect, setConnect] = useState<WorkerCardData | null>(null);
  const [offerTo, setOfferTo] = useState<WorkerCardData | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [invites, setInvites] = useState<ConnectInvite[] | null>(null);
  const loadInvites = useCallback(() => {
    if (mode !== "find") return;
    api.get<{ directConnect?: ConnectInvite[] }>("/provider-workspace/promotions").then((r) => setInvites(r.directConnect ?? [])).catch(() => setInvites([]));
  }, [mode]);
  useEffect(() => { loadInvites(); }, [loadInvites]);

  useEffect(() => { const t = setTimeout(() => { setApplied(q.trim()); setPage(1); }, 350); return () => clearTimeout(t); }, [q]);

  const loadSaved = useCallback(() => api.get<{ saved: SavedRow[] }>("/saved-professionals")
    .then((r) => setSaved(new Map((r.saved ?? []).filter((s) => s.listType === "GENERAL" || mode === "saved").map((s) => [s.professionalUserId, s]))))
    .catch(() => undefined), [mode]);
  useEffect(() => { void loadSaved(); }, [loadSaved]);

  useEffect(() => {
    if (mode === "saved") return;
    setWorkers(null); setUpgrade(null);
    const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
    if (applied) params.set("suburb", applied);
    if (availableNow) params.set("availableNow", "true");
    api.get<{ items: Listing[]; total: number }>(`/workers/available?${params}`)
      .then((r) => { setWorkers((r.items ?? []).map(fromListing)); setTotal(r.total ?? 0); })
      .catch((e) => {
        if (e instanceof ApiError && (e.code === "SUBSCRIPTION_LIMIT" || e.code === "SUBSCRIPTION_REQUIRED")) setUpgrade(e.message);
        else setError(e instanceof Error ? e.message : "Could not load workers");
        setWorkers([]);
      });
  }, [mode, page, applied, availableNow]);

  const savedCards = mode === "saved" ? [...saved.values()].map(fromSaved) : null;
  const needle = applied.toLowerCase();
  const source = mode === "saved"
    ? (savedCards ?? []).filter((w) => (!needle || `${w.name} ${w.suburb ?? ""} ${w.services.join(" ")}`.toLowerCase().includes(needle)) && (!availableNow || w.availableNow))
    : workers;
  // Workers only carry the Current (checks) and Available states, so the other demo statuses match none.
  const list = source === null ? null : status === "" || status === "Available" ? source : status === "Current" ? source.filter((w) => w.credentialCurrent) : [];

  async function toggleSave(w: WorkerCardData) {
    setBusyId(w.userId); setError(null);
    try {
      const row = saved.get(w.userId);
      if (row) {
        const qs = new URLSearchParams({ listType: row.listType });
        if (row.forParticipantUserId) qs.set("forParticipantUserId", row.forParticipantUserId);
        await api.delete(`/saved-professionals/${w.userId}?${qs}`);
      } else {
        await api.post("/saved-professionals", { professionalUserId: w.userId });
      }
      await loadSaved();
      setNotice(row ? "Removed from your saved workers." : "Saved to your workspace.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not update saved workers"); }
    finally { setBusyId(null); }
  }

  return (
    <div className="pd-workspace">
      <div className="pd-content">
      <div className="pd-breadcrumb">{mode === "find" ? "Provider / External" : "Provider / Saved workers"}</div>
      <div className="pd-page-head">
        <ProviderAreaTabs />
        <div>
          <h1>{mode === "find" ? "Find External Workers" : "Saved Workers"}</h1>
          <p>Discover eligible external workers. Direct Connect is included in paid Provider subscriptions.</p>
        </div>
        <div className="pd-buttons" />
      </div>
      <div className="pd-toolbar">
        <input placeholder="Search people, skills or language" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search workers" />
        <StatusFilter value={status} onChange={(v) => { setStatus(v); setPage(1); }} />
        <button type="button" className="pd-btn" onClick={() => { setQ(""); setApplied(""); setStatus(""); setPage(1); }}><RefreshCw />Clear filters</button>
      </div>
      {upgrade && <UpgradePrompt message={upgrade} />}
      {notice && <p className="mb-6 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</p>}
      {error && <p className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}

      {list === null ? (
        <div className="pd-quiet-empty">Loading…</div>
      ) : list.length === 0 ? (
        <section className="pd-panel">
          <div className="pd-empty">
            <LayoutGrid />
            <h3>No workers found</h3>
            <p>{mode === "saved" ? "Adjust your filters or save a worker from Find External Workers." : "Adjust your filters or check back later."}</p>
          </div>
        </section>
      ) : (
        <div className="pd-grid3">
          {list.map((w) => (
            <article key={w.userId} className="pd-record-card">
              <div className="pd-card-header">
                <span className="pd-avatar pd-avatar-lg">{initials(w.name)}</span>
                <div>
                  <h3>{w.name}</h3>
                  <span className="pd-small pd-muted">{w.yearsBucket ? `${w.yearsBucket} years experience` : (w.experienceLevel ?? "Support worker")}</span>
                </div>
              </div>
              {(w.availableNow || w.credentialCurrent) && (
                <div className="pd-tags">
                  {w.availableNow && <span className="pd-badge pd-badge-green">Available Now</span>}
                  {w.credentialCurrent && <span className="pd-badge pd-badge-blue">Checks current</span>}
                </div>
              )}
              {w.services.length > 0 && (
                <div className="pd-tags">
                  {w.services.slice(0, 5).map((sv) => <span key={sv} className="pd-badge">{sv}</span>)}
                </div>
              )}
              <div className="pd-card-body">
                {w.languages?.length ? <>{w.languages.join(", ")}<br /></> : null}
                {[w.suburb ? `${w.suburb}${w.state ? `, ${w.state}` : ""}` : null, w.hourlyRate != null ? `$${Number(w.hourlyRate).toFixed(2)}/hr` : null].filter(Boolean).join(" · ")}
              </div>
              <div className="pd-buttons">
                <button type="button" className="pd-btn pd-btn-sm" onClick={() => setProfile(w)}>View profile</button>
                <button type="button" className="pd-btn pd-btn-sm" disabled={busyId === w.userId} onClick={() => void toggleSave(w)}><Heart />{saved.has(w.userId) ? "Saved" : "Save"}</button>
                {PROVIDER_EXTRAS.externalDirectOffer && <button type="button" className="pd-btn pd-btn-sm" onClick={() => setOfferTo(w)}>Send direct offer</button>}
                <button type="button" className="pd-btn pd-btn-sm pd-btn-primary" onClick={() => setConnect(w)}>Direct Connect</button>
              </div>
            </article>
          ))}
        </div>
      )}
      {mode === "find" && invites && (
        <section className="pd-panel">
          <div className="pd-panel-head">
            <h2>Direct Connect invitations</h2>
            {invites.length > 0 && <span className="pd-small pd-muted">{invites.length} sent · {invites.filter((i) => i.status === "ACCEPTED").length} accepted</span>}
          </div>
          {invites.length === 0 ? (
            <div className="pd-empty">
              <LayoutGrid />
              <h3>No invitations yet</h3>
              <p>Choose an eligible worker and an active request to send an invitation.</p>
            </div>
          ) : (
            <div>
              {invites.map((i) => (
                <div key={i.id} className="pd-task-row">
                  <div><strong>{i.invitedUser.name}</strong><p>{i.job.title}</p></div>
                  <span className="pd-small pd-muted">{new Date(i.createdAt).toLocaleDateString("en-AU", { day: "numeric", month: "short" })} · {i.status === "ACCEPTED" ? "Accepted" : i.status === "DECLINED" ? "Declined" : i.status === "PENDING" ? "Sent" : pretty(i.status)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
      {mode === "find" && <ApproachWorker onSend={() => setApproaching(true)} />}
      {mode === "find" && total > PAGE_SIZE && (
        <div className="pd-buttons" style={{ justifyContent: "center" }}>
          <button type="button" className="pd-btn pd-btn-ghost" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
          <span className="pd-small pd-muted">Page {page} of {Math.ceil(total / PAGE_SIZE)}</span>
          <button type="button" className="pd-btn pd-btn-ghost" disabled={page >= Math.ceil(total / PAGE_SIZE)} onClick={() => setPage((p) => p + 1)}>Next</button>
        </div>
      )}
      </div>

      {profile && (
        <ModalShell title="Worker profile" onClose={() => setProfile(null)}>
          <div className="pd-modal-body space-y-4">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-sm font-bold text-brand-700">{initials(profile.name)}</span>
              <div>
                <p className="m-0 text-xl font-bold text-slate-900">{profile.name}</p>
                <p className="m-0 text-sm text-slate-500">External worker{profile.experienceLevel ? ` · ${profile.experienceLevel}` : ""}</p>
                <div className="pd-tags mt-2">
                  {profile.availableNow && <span className="pd-badge pd-badge-green">Available Now</span>}
                  {profile.credentialCurrent && <span className="pd-badge pd-badge-blue">Credential summary current</span>}
                </div>
              </div>
            </div>
            {profile.services.length > 0 && (
              <section><h3 className="m-0 text-base font-extrabold text-slate-900">Capabilities</h3>
                <div className="pd-tags mt-2">{profile.services.map((s) => <span key={s} className="pd-badge">{s}</span>)}</div></section>
            )}
            {!!profile.languages?.length && (
              <section><h3 className="m-0 text-base font-extrabold text-slate-900">Languages</h3>
                <p className="m-0 mt-1 text-sm text-slate-700">{profile.languages.join(", ")}</p></section>
            )}
            <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-slate-100 pt-4 text-sm">
              <div><dt className="text-xs text-slate-500">Area</dt><dd className="m-0 text-base font-semibold text-slate-900">{profile.suburb ?? "—"}</dd></div>
              <div><dt className="text-xs text-slate-500">Relationship</dt><dd className="m-0 text-base font-semibold text-slate-900">Independent worker</dd></div>
            </dl>
            <div className="pd-info-banner" style={{ marginTop: 20 }}>
              <ShieldCheck />
              <span>Only authorised credential summaries are visible. Raw personal evidence and private contact information follow consent and access rules.</span>
            </div>
          </div>
          <div className="pd-modal-foot">
            <Button variant="outline" onClick={() => setProfile(null)}>Close</Button>
            <div className="flex gap-2">
              <Button variant="outline" disabled={busyId === profile.userId} onClick={() => void toggleSave(profile)}>{saved.has(profile.userId) ? "Unsave" : "Save worker"}</Button>
              <Button onClick={() => { const w = profile; setProfile(null); setConnect(w); }}>Direct Connect</Button>
            </div>
          </div>
        </ModalShell>
      )}
      {approaching && <SendInternalOfferFlow direct onClose={() => setApproaching(false)} onSent={() => router.push("/provider/offers-assignments")} />}
      {connect && <DirectConnectFlow worker={connect} onClose={() => setConnect(null)} onSent={(msg) => { setConnect(null); setNotice(msg); loadInvites(); }} />}
      {offerTo && <DirectConnectFlow mode="offer" worker={offerTo} onClose={() => setOfferTo(null)} onSent={(msg) => { setOfferTo(null); setNotice(msg); }} />}
    </div>
  );
}

// Provider feature guide (5 Nov 2026): Direct Connect starts only from an active external staffing request and is included in
// every paid Provider plan — no connection fee, checkout or action deduction. Free/PAYG Providers must subscribe first.
// mode "offer" (client guides, 18 Nov 2026): Send direct offer to a suitable non-applicant. Uses the same paid external
// approach access; if the worker accepts before the deadline, the booking is confirmed straight away.
function DirectConnectFlow({ worker, onClose, onSent, mode = "connect" }: { worker: WorkerCardData; onClose: () => void; onSent: (msg: string) => void; mode?: "connect" | "offer" }) {
  const [shifts, setShifts] = useState<ShiftOpt[] | null>(null);
  const [shift, setShift] = useState<ShiftOpt | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Direct Connect needs a paid Provider plan; without one the flow points to Billing instead of sending.
  const [access, setAccess] = useState<boolean | null>(null);
  const included = access === true;
  const router = useRouter();

  useEffect(() => {
    // Only the Provider's own posted shifts — /jobs/my also returns requests it responded to (those carry ownApplicationStatus).
    api.get<{ jobs: (ShiftOpt & { ownApplicationStatus?: string | null })[] }>("/jobs/my").then((r) => setShifts((r.jobs ?? []).filter((j) => !j.ownApplicationStatus && j.status === "OPEN" && new Date(j.scheduledStartAt) > new Date()).sort((a, b) => +new Date(a.scheduledStartAt) - +new Date(b.scheduledStartAt))))
      .catch(() => setShifts([]));
    api.get<{ capacity: unknown | null }>("/provider-org/capacity").then((c) => setAccess(!!c.capacity)).catch(() => setAccess(false));
  }, []);

  async function send() {
    if (!shift) return;
    setBusy(true); setError(null);
    try {
      if (mode === "offer") {
        await api.post(`/jobs/${shift.id}/direct-offer`, { userId: worker.userId });
        onSent(`Direct offer sent to ${worker.name} for ${shift.title}. If they accept before the deadline, the booking is confirmed.`);
      } else {
        await api.post(`/job-invites/${shift.id}`, { invitedUserId: worker.userId });
        onSent(`Direct Connect invitation sent to ${worker.name} for ${shift.title}.`);
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Could not send the invitation"); }
    finally { setBusy(false); }
  }

  if (mode === "connect" && access === false) {
    return (
      <ModalShell title="Direct Connect is included in subscriptions" onClose={onClose}>
        <div className="pd-modal-body">
          <p className="m-0 mb-3 text-sm text-slate-600">Choose a paid Provider subscription to invite eligible external workers to an active staffing request. There is no separate connection fee.</p>
          <p className="pd-muted m-0 text-sm">Free and Shift Pass access still lets you publish eligible requests and receive applications. Existing connections and confirmed work remain accessible.</p>
        </div>
        <div className="pd-modal-foot">
          <button type="button" className="pd-btn" onClick={onClose}>Close</button>
          <button type="button" className="pd-btn pd-btn-primary" onClick={() => router.push("/subscription")}>View subscriptions</button>
        </div>
      </ModalShell>
    );
  }

  if (!shift) {
    return (
      <ModalShell title="Choose an active shift" onClose={onClose}>
        <div className="pd-modal-body">
          <p className="pd-muted m-0 mb-4 text-sm">{mode === "offer" ? "Choose the active external shift to offer to this worker." : "Direct Connect must be linked to a valid active external shift."}</p>
          {shifts === null ? <div className="pd-quiet-empty">Loading…</div> : shifts.length === 0 ? (
            <p className="pd-notice m-0">You have no active external staffing requests. Post a shift first, then invite a worker to it.</p>
          ) : (
            <div className="space-y-3">
              {shifts.map((j) => (
                <div key={j.id} className="pd-task-row" style={{ border: "1px solid var(--pd-line)", borderRadius: 10, padding: "12px 16px" }}>
                  <div><strong>{j.title}</strong><p>{j.suburb} · {URGENCY_LABEL[j.urgency] ?? j.urgency}</p></div>
                  <button type="button" className="pd-btn pd-btn-primary pd-btn-sm" onClick={() => setShift(j)}>Select</button>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="pd-modal-foot"><button type="button" className="pd-btn" onClick={onClose}>Close</button></div>
      </ModalShell>
    );
  }

  return (
    mode === "offer" ? (
    <ModalShell title="Review direct offer" subtitle={`${worker.name} · ${shift.title}`} onClose={onClose}>
      <div className="pd-modal-body">
        <p className="m-0 mb-3 text-lg font-bold">{included ? "Included in your paid external approach access" : "Direct offers need a paid Provider plan"}</p>
        <p className="pd-muted m-0 mb-3 text-sm">The worker receives an offer for this shift with a respond-by deadline. If they accept in time, the booking is confirmed straight away — there&apos;s no second confirmation. Credentials and overlapping work are checked when they accept.</p>
        <p className="pd-muted m-0 mb-3 text-sm">Accepting an unsolicited offer costs the worker nothing and uses no free action. You can undo the offer for 10 seconds after sending.</p>
        {!included && <p className="pd-notice m-0">Direct offers to workers who haven&apos;t applied use the external approach access in paid Provider plans. <a href="/subscription" className="font-semibold underline">View plans</a></p>}
        {error && <p className="m-0 mt-3 text-sm text-red-700">{error}</p>}
      </div>
      <div className="pd-modal-foot">
        <button type="button" className="pd-btn" onClick={() => setShift(null)}>Back</button>
        <button type="button" className="pd-btn pd-btn-primary" disabled={!included || busy} onClick={() => void send()}>{busy ? "Sending…" : "Send direct offer"}</button>
      </div>
    </ModalShell>
    ) : (
    <ModalShell title="Review Direct Connect invitation" subtitle={`${worker.name} · ${shift.title}`} onClose={onClose}>
      <div className="pd-modal-body">
        <p className="m-0 mb-3 text-lg font-bold">Included in your Provider subscription</p>
        <p className="pd-muted m-0 mb-3 text-sm">Invite this worker to discuss your active staffing request. The worker decides whether to accept and share permitted contact details.</p>
        <p className="pd-muted m-0 mb-3 text-sm">There is no connection fee, checkout or action deduction. An accepted connection opens a private conversation; a separate offer and confirmation still follow. A connection does not confirm a shift or guarantee work.</p>
        {error && <p className="m-0 mt-3 text-sm text-red-700">{error}</p>}
      </div>
      <div className="pd-modal-foot">
        <button type="button" className="pd-btn" onClick={() => setShift(null)}>Back</button>
        <button type="button" className="pd-btn pd-btn-primary" disabled={!included || busy} onClick={() => void send()}>{busy ? "Sending…" : "Send invitation"}</button>
      </div>
    </ModalShell>
    )
  );
}
