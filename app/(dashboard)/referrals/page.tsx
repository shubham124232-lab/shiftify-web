"use client";

// Plan Manager "Active Referrals" (client guide, 5 Nov 2026): search and status filters; Manage offers Edit,
// Pause/Resume, Duplicate, Invite professional and Close. Closing a referral never cancels existing service agreements.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, ClipboardList } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { TimingCards, TierBadge } from "@/components/provider/timing";
import { DISPLAY_CLS, Notice, PmModal, type PmReferral } from "@/components/pm/pm-shared";

interface RecordNote { id: string; text: string; at: string }
interface ReferralRecord { ownerTeamMemberId: string | null; followUpAt: string | null; notes: RecordNote[] }
interface TeamMember { id: string; name: string | null; email: string; status: string; assignedCaseIds: string[] }
const CLOSE_OUTCOMES: [string, string][] = [["CANCELLED", "Cancelled"], ["SERVICE_GAP", "Service gap"], ["CLOSED_EXTERNALLY", "Closed externally"]];
const toLocalInput = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");

const STATUSES = ["Live", "Proposed to participant", "Offer sent", "Connected", "Gap reopened", "Paused", "Draft", "Closed"];

export default function PmReferralsPage() {
  const router = useRouter();
  const [rows, setRows] = useState<PmReferral[] | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [tier, setTier] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmClose, setConfirmClose] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  // Plan Manager demo: private referral record (owner, follow-up, notes) and the Close referral dialog.
  const [recordParam, setRecordParam] = useState<string | null>(null);
  const [recordFor, setRecordFor] = useState<PmReferral | null>(null);
  const [record, setRecord] = useState<ReferralRecord | null>(null);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [recordForm, setRecordForm] = useState({ owner: "", followUp: "", note: "" });
  const [closeFor, setCloseFor] = useState<PmReferral | null>(null);
  const [closeForm, setCloseForm] = useState({ outcome: "CANCELLED", reason: "", confirmed: false });

  const load = () => api.get<{ referrals: PmReferral[] }>("/pm/workspace/referrals").then((r) => setRows(r.referrals ?? [])).catch((e) => { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load referrals" }); setRows([]); });
  useEffect(() => { void load(); }, []);
  useEffect(() => { api.get<{ members: TeamMember[] }>("/team-members").then((r) => setTeam(r.members ?? [])).catch(() => setTeam([])); }, []);
  // The Follow-up Calendar links here with ?record=<referral id>.
  useEffect(() => { setRecordParam(new URLSearchParams(window.location.search).get("record")); }, []);
  useEffect(() => {
    const r = recordParam ? rows?.find((x) => x.id === recordParam) : null;
    if (r) void openRecord(r);
  }, [recordParam, rows]); // eslint-disable-line react-hooks/exhaustive-deps

  async function openRecord(r: PmReferral) {
    setRecordFor(r); setRecord(null); setMsg(null);
    try {
      const res = await api.get<{ record: ReferralRecord }>(`/pm/referrals/${r.id}/record`);
      setRecord(res.record);
      setRecordForm({ owner: res.record.ownerTeamMemberId ?? "", followUp: toLocalInput(res.record.followUpAt), note: "" });
    } catch (e) { setRecordFor(null); setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not open the record" }); }
  }
  async function saveRecord() {
    if (!recordFor) return;
    setBusy("record"); setMsg(null);
    try {
      let res = await api.put<{ record: ReferralRecord }>(`/pm/referrals/${recordFor.id}/record`, {
        ownerTeamMemberId: recordForm.owner || null,
        followUpAt: recordForm.followUp ? new Date(recordForm.followUp).toISOString() : null,
      });
      if (recordForm.note.trim()) res = await api.post<{ record: ReferralRecord }>(`/pm/referrals/${recordFor.id}/record/notes`, { text: recordForm.note.trim() });
      setRecord(res.record); setRecordForm((f) => ({ ...f, note: "" }));
      setMsg({ ok: true, text: "Referral record saved." });
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not save the record" }); }
    finally { setBusy(null); }
  }
  async function closeReferral() {
    if (!closeFor) return;
    setBusy("close"); setMsg(null);
    try {
      await api.patch(`/pm/referrals/${closeFor.id}/close`, { outcome: closeForm.outcome, reason: closeForm.reason, confirmed: true });
      setCloseFor(null);
      setMsg({ ok: true, text: "Referral closed. Existing service agreements and support are not cancelled." });
      await load();
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not close the referral" }); }
    finally { setBusy(null); }
  }
  const assignable = (r: PmReferral) => team.filter((m) => m.status !== "DEACTIVATED" && m.assignedCaseIds.includes(r.forParticipantUserId));

  async function act(id: string, kind: "pause" | "resume" | "duplicate" | "cancel") {
    setBusy(`${kind}:${id}`); setMsg(null);
    try {
      if (kind === "duplicate") { const r = await api.post<{ job: { id: string } }>(`/jobs/${id}/duplicate`, {}); router.push(`/jobs/${r.job.id}`); return; }
      await api.patch(`/jobs/${id}/${kind}`, kind === "cancel" ? { reasonCategory: "OTHER", reason: "Referral closed by the Plan Manager" } : {});
      setMsg({ ok: true, text: { pause: "Referral paused. Existing responses stay available.", resume: "Referral resumed.", cancel: "Referral closed. Existing service agreements are not cancelled." }[kind] });
      setConfirmClose(null);
      await load();
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "That action failed" }); }
    finally { setBusy(null); }
  }

  const needle = q.trim().toLowerCase();
  const base = useMemo(() => (rows ?? []).filter((r) => (!status || r.display === status) && (!needle || r.title.toLowerCase().includes(needle) || (r.participantShort ?? "").toLowerCase().includes(needle) || r.suburb.toLowerCase().includes(needle))), [rows, status, needle]);
  const shown = base.filter((r) => !tier || r.urgency === tier);
  return (
    <>
      <PageHeader title="Active Referrals" description="Authorised open referrals and their provider options. Timing follows the start time, not any paid feature."
        actions={<Link href="/referrals/post" className="pd-btn pd-btn-primary"><Plus />Post Referral Request</Link>} />
      <div className="ws-page">
        <Notice msg={msg} />
        <TimingCards value={tier} onChange={setTier} count={(k) => base.filter((r) => !k || r.urgency === k).length} />
        <section className="pd-panel">
          <div className="pd-toolbar">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search referral, participant or suburb" aria-label="Search referrals" />
            <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status"><option value="">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
          </div>
          <div className="pd-panel-head"><h2>Referrals</h2></div>
          {rows === null ? <div className="pd-quiet-empty">Loading…</div> : shown.length === 0 ? (
            <div className="pd-empty"><ClipboardList /><h3>No referrals in this view</h3><p>Post a referral under current participant authority and an active Basic plan.</p></div>
          ) : (
            <div style={{ padding: "8px 0" }}>
              {shown.map((r) => (
                <article key={r.id} className="pd-request-row">
                  <div>
                    <div className="pd-row-title"><TierBadge urgency={r.urgency} /><strong>{r.title}</strong><span className={DISPLAY_CLS[r.display] ?? "pd-badge"}>{r.display}</span>{r.isRecurring && <span className="pd-badge">Recurring</span>}</div>
                    <div className="pd-row-meta">
                      {r.participantShort && <span>{r.participantShort}</span>}<span>{r.suburb}</span>
                      <span>{new Date(r.scheduledStartAt).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
                      <span>{r.responses} response{r.responses === 1 ? "" : "s"}{r.newResponses ? ` · ${r.newResponses} new` : ""}</span>
                    </div>
                  </div>
                  <div className="pd-row-end"><div className="pd-buttons">
                    <Link href={`/jobs/${r.id}`} className="pd-btn pd-btn-sm">Manage</Link>
                    {r.responses > 0 && <Link href={`/pm/responses?referral=${r.id}`} className="pd-btn pd-btn-sm">Responses</Link>}
                    {r.status === "OPEN" && (r.paused
                      ? <button type="button" className="pd-btn pd-btn-sm" disabled={busy !== null} onClick={() => act(r.id, "resume")}>Resume</button>
                      : <button type="button" className="pd-btn pd-btn-sm" disabled={busy !== null} onClick={() => act(r.id, "pause")}>Pause</button>)}
                    <button type="button" className="pd-btn pd-btn-sm" disabled={busy !== null} onClick={() => act(r.id, "duplicate")}>Duplicate</button>
                    {r.status !== "DRAFT" && <button type="button" className="pd-btn pd-btn-sm" onClick={() => openRecord(r)}>Record</button>}
                    {r.status === "OPEN" && <Link href={`/workers/available?forJobId=${r.id}`} className="pd-btn pd-btn-sm">Send direct offer</Link>}
                    {r.status === "OPEN" && <button type="button" className="pd-btn pd-btn-sm" onClick={() => { setCloseFor(r); setCloseForm({ outcome: "CANCELLED", reason: "", confirmed: false }); }}>Close referral</button>}
                    {r.status === "DRAFT" && (confirmClose === r.id
                      ? <><button type="button" className="pd-btn pd-btn-sm" style={{ color: "#da2950", borderColor: "#da2950" }} disabled={busy !== null} onClick={() => act(r.id, "cancel")}>Yes, close</button><button type="button" className="pd-btn pd-btn-sm" onClick={() => setConfirmClose(null)}>Keep</button></>
                      : <button type="button" className="pd-btn pd-btn-sm" onClick={() => setConfirmClose(r.id)}>Close</button>)}
                  </div></div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {recordFor && (
        <PmModal title="Referral record" subtitle={`${recordFor.title} · private to your organisation`} onClose={() => setRecordFor(null)}
          footer={<><button type="button" className="pd-btn" onClick={() => setRecordFor(null)}>Close</button><button type="button" className="pd-btn pd-btn-primary" disabled={!record || busy !== null} onClick={saveRecord}>{busy === "record" ? "Saving…" : "Save record"}</button></>}>
          {!record ? <p className="m-0 text-sm text-[#69707e]">Loading…</p> : (
            <>
              <div className="grid gap-x-4 sm:grid-cols-2">
                <label className="pd-form-field">Owner
                  <select value={recordForm.owner} onChange={(e) => setRecordForm({ ...recordForm, owner: e.target.value })}>
                    <option value="">You (account owner)</option>
                    {assignable(recordFor).map((m) => <option key={m.id} value={m.id}>{m.name || m.email}</option>)}
                  </select>
                  <small className="font-normal text-[#69707e]">Only team members assigned to this participant case are listed.</small>
                </label>
                <label className="pd-form-field">Next follow-up<input type="datetime-local" value={recordForm.followUp} onChange={(e) => setRecordForm({ ...recordForm, followUp: e.target.value })} /></label>
              </div>
              <p className="m-0 mb-2 text-sm font-semibold text-[#17181d]">Private notes</p>
              {record.notes.length === 0 ? <p className="m-0 mb-2 text-sm text-[#69707e]">No notes yet.</p> : (
                <ul className="m-0 mb-3 space-y-2 p-0">{record.notes.map((n) => (
                  <li key={n.id} className="list-none rounded-md border border-[#e4e6ed] px-3 py-2 text-sm"><span className="block text-xs text-[#69707e]">{new Date(n.at).toLocaleString("en-AU", { dateStyle: "medium", timeStyle: "short" })}</span>{n.text}</li>
                ))}</ul>
              )}
              <label className="pd-form-field">Add a note<textarea rows={3} value={recordForm.note} onChange={(e) => setRecordForm({ ...recordForm, note: e.target.value })} /></label>
            </>
          )}
        </PmModal>
      )}

      {closeFor && (
        <PmModal title="Close referral" subtitle={closeFor.title} onClose={() => setCloseFor(null)}
          footer={<><button type="button" className="pd-btn" onClick={() => setCloseFor(null)}>Keep open</button><button type="button" className="pd-btn pd-btn-primary" disabled={busy !== null || !closeForm.reason.trim() || !closeForm.confirmed} onClick={closeReferral}>{busy === "close" ? "Closing…" : "Close referral"}</button></>}>
          <label className="pd-form-field">Outcome
            <select value={closeForm.outcome} onChange={(e) => setCloseForm({ ...closeForm, outcome: e.target.value })}>{CLOSE_OUTCOMES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </label>
          <label className="pd-form-field">Private reason *<textarea rows={3} value={closeForm.reason} onChange={(e) => setCloseForm({ ...closeForm, reason: e.target.value })} /></label>
          <label className="pd-checkline"><input type="checkbox" checked={closeForm.confirmed} onChange={(e) => setCloseForm({ ...closeForm, confirmed: e.target.checked })} />
            I understand closing this referral doesn&apos;t cancel an agreement or existing support.</label>
        </PmModal>
      )}
    </>
  );
}
