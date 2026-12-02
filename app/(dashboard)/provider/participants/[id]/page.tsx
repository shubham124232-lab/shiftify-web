"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { ModalShell } from "@/components/jobs/post/shared";
import { CASE_STATUS_LABEL, type ParticipantCase } from "@/components/provider/participantCase";

interface LinkedShift { id: string; title: string; status: string; urgency: string; suburb: string; scheduledStartAt: string }
interface CaseDetail { case: ParticipantCase; shifts: LinkedShift[]; team: string[] }

const TABS = ["Overview", "Support & shifts", "Team", "Files & permissions"] as const;
type Action = "record" | "withdraw" | "archive";
// Popup wording follows the client demo; Record has no body text there.
const ACTION_COPY: Record<Action, { title: string; body: string | null; button: string }> = {
  record: { title: "Record authority", body: null, button: "Record authority" },
  withdraw: { title: "Withdraw authority", body: "This stops new linked staffing actions. Existing history is retained and active support must be reviewed separately.", button: "Withdraw authority" },
  archive: { title: "Archive case", body: "This stops new linked staffing actions. Existing history is retained and active support must be reviewed separately.", button: "Archive case" },
};
const AUTHORITY_LABEL: Record<ParticipantCase["status"], string> = { PENDING: "Pending", ACTIVE: "Active", WITHDRAWN: "Access withdrawn", ARCHIVED: "Archived" };

export default function ProviderParticipantCasePage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<CaseDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const [confirm, setConfirm] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.get<CaseDetail>(`/provider-cases/${id}`)
    .then((r) => { setData(r); setError(null); })
    .catch((e) => setError(e instanceof ApiError ? e.message : "Could not load this case")), [id]);
  useEffect(() => { void load(); }, [load]);

  async function run(action: Action) {
    setBusy(true); setError(null);
    try { setData(await api.patch<CaseDetail>(`/provider-cases/${id}/authority`, { action })); setConfirm(null); }
    catch (e) { setError(e instanceof ApiError ? e.message : "That action failed"); setConfirm(null); } finally { setBusy(false); }
  }

  const c = data?.case;
  const actions: Action[] = !c ? [] : c.status === "PENDING" ? ["record", "archive"] : c.status === "ACTIVE" ? ["withdraw", "archive"] : c.status === "WITHDRAWN" ? ["archive"] : [];
  const owner = c?.owner ?? "Not set";

  return (
    <div className="pd-workspace">
      <div className="pd-content">
        <div className="pd-breadcrumb">Provider / Participant case</div>
        <div className="pd-page-head">
          <div>
            <h1>{c ? c.name : "Participant case"}</h1>
            <p>{c ? `Participant case · ${c.branch ?? "No branch"}` : ""}</p>
          </div>
          <div className="pd-buttons">
            <Link href="/provider/participants" className="pd-btn">All participants</Link>
            {c?.canPost && <Link href={`/jobs/post?case=${c.id}`} className="pd-btn pd-btn-primary">Post a Shift</Link>}
          </div>
        </div>
        {error && <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
        {!data && !error && <div className="pd-quiet-empty">Loading…</div>}

        {c && data && (
          <>
            <div className="mb-5 flex flex-wrap gap-2" role="tablist">
              {TABS.map((t) => (
                <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`pd-btn pd-btn-sm ${tab === t ? "pd-btn-primary" : ""}`}>{t}</button>
              ))}
            </div>

            {tab === "Overview" && (
              <article className="pd-record-card">
                <div className="pd-card-header"><h2>Support overview</h2><span className={`pd-badge ${c.status === "ACTIVE" ? "pd-badge-green" : ""}`}>{AUTHORITY_LABEL[c.status]}</span></div>
                <p className="pd-card-body">
                  {c.service} · {c.suburb}<br />
                  Branch: {c.branch ?? "Not set"}<br />
                  Case owner: {owner}<br />
                  {c.canPost ? "Authority recorded for linked staffing." : "New linked staffing is blocked until current authority is recorded."}
                </p>
              </article>
            )}

            {tab === "Support & shifts" && (
              <>
                <h2 className="mb-3 text-base font-semibold text-slate-900">Linked shifts</h2>
                {data.shifts.length === 0 ? (
                  <div className="pd-empty"><h3>No linked shifts</h3><p>Shifts posted from this case will appear here.</p></div>
                ) : (
                  <div className="pd-grid2">
                    {data.shifts.map((s) => (
                      <article key={s.id} className="pd-record-card">
                        <div className="pd-card-header"><h2>{s.title}</h2><span className="pd-badge">{s.status}</span></div>
                        <p className="pd-card-body">{s.suburb}<br />{new Date(s.scheduledStartAt).toLocaleString("en-AU")}</p>
                        <div className="pd-buttons"><Link href={`/jobs/${s.id}`} className="pd-btn pd-btn-sm">Open shift</Link></div>
                      </article>
                    ))}
                  </div>
                )}
              </>
            )}

            {tab === "Team" && (
              <article className="pd-record-card">
                <div className="pd-card-header"><h2>Assigned team</h2></div>
                <p className="pd-card-body">
                  Case owner: {owner}<br />
                  {data.team.length === 0 ? "No workers assigned through a linked shift yet." : data.team.map((n) => <span key={n}>{n}<br /></span>)}
                </p>
              </article>
            )}

            {tab === "Files & permissions" && (
              <article className="pd-record-card">
                <div className="pd-card-header"><h2>Files & permissions</h2></div>
                <p className="pd-card-body">
                  Authority: {AUTHORITY_LABEL[c.status]}<br />
                  Case information stays private to the Provider workspace. Linked listings do not show the case name or reference.<br />
                  No participant files are stored here. Record decisions using fictional data only.
                </p>
                <div className="pd-buttons">
                  {actions.map((a) => <button key={a} type="button" className="pd-btn pd-btn-sm" onClick={() => setConfirm(a)}>{ACTION_COPY[a].button}</button>)}
                </div>
              </article>
            )}
          </>
        )}

        {confirm && (
          <ModalShell title={ACTION_COPY[confirm].title} onClose={() => setConfirm(null)}>
            {ACTION_COPY[confirm].body && <div className="px-6 py-5"><p className="m-0 text-sm text-slate-600">{ACTION_COPY[confirm].body}</p></div>}
            <div className="pd-modal-foot">
              <Button variant="outline" onClick={() => setConfirm(null)}>Back</Button>
              <Button disabled={busy} onClick={() => void run(confirm)}>{busy ? "Saving…" : ACTION_COPY[confirm].button}</Button>
            </div>
          </ModalShell>
        )}
      </div>
    </div>
  );
}
