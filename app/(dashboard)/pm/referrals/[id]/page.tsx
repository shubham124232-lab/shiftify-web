"use client";

// Plan Manager demo referral page: status and timing badges; Overview · Responses · Invitations · Notes · Activity.
// Overview buttons: Edit, Pause/Resume, Invite professional, Repost referral, Reassign owner, Record external connection,
// Close referral. Closing or recording an outcome never cancels a service agreement or existing support.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { TierBadge } from "@/components/provider/timing";
import { Notice, PmModal, type PmReferral, type PmResponse } from "@/components/pm/pm-shared";
import { CATEGORY_LABEL, demoStatus, fmtDate, statusCls } from "@/components/pm/PmReferralBits";
import { InvitePopup, ResponseCards } from "@/components/pm/PmResponses";
import { isScheduleTbc, shiftText } from "@/lib/schedule";

interface Job {
  id: string; title: string; status: string; urgency: string; category: string; description: string; suburb: string; postcode?: string | null;
  scheduledStartAt: string; scheduledEndAt?: string | null; isRecurring: boolean; recurrencePattern?: { days?: string[]; endDate?: string | null } | null;
  selectedTasks?: string[] | null; workerPreferences?: Record<string, unknown> | null; internalNote?: string | null; forParticipantUserId: string;
  forParticipant?: { id: string; name: string } | null;
}
interface Invite { id: string; status: string; message?: string | null; createdAt: string; invitedUser: { id: string; name: string } }
interface Member { id: string; name: string | null; email: string; status: string; assignedCaseIds: string[] }
interface Record_ { ownerTeamMemberId: string | null; followUpAt: string | null; notes: { id: string; text: string; at: string }[] }
interface Saved { professional: { id: string; name: string; roles: { role: string }[]; workerProfile?: { suburb?: string | null } | null } }
type Dialog = null | "reassign" | "external" | "close" | "choose" | { invite: { id: string; name: string } } | { view: Invite };

const TABS = ["Overview", "Responses", "Invitations", "Notes", "Activity"] as const;
const EVENT: Record<string, string> = {
  CREATED: "Referral created", INVITED: "Invitation sent", RESPONSE_RECEIVED: "Response received", OFFER_SENT: "Offer sent", CONFIRMED: "Confirmed",
  STARTED: "Started", COMPLETED: "Completed", COMPLETION_CONFIRMED: "Completion confirmed", CANCELLED: "Closed", CLOSED: "Closed",
};
/** "Invoice route: …" style lines the referral wizard keeps in the private administrative note. */
const noteLine = (note: string | null | undefined, key: string) => (note ?? "").split("\n").find((l) => l.startsWith(`${key}: `))?.slice(key.length + 2) ?? "";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex justify-between gap-4 border-b border-[#eef0f4] py-3 text-sm last:border-0"><span className="shrink-0 text-[#69707e]">{label}</span><span className="whitespace-pre-wrap text-right font-semibold text-[#17181d]">{children || "—"}</span></div>;
}
const InfoNote = ({ children }: { children: React.ReactNode }) => <p className="pd-info-banner my-3">{children}</p>;

export default function PmReferralPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [job, setJob] = useState<Job | null>(null);
  const [summary, setSummary] = useState<PmReferral | null>(null);
  const [responses, setResponses] = useState<PmResponse[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [activity, setActivity] = useState<{ type: string; at: string; name: string | null }[]>([]);
  const [record, setRecord] = useState<Record_ | null>(null);
  const [team, setTeam] = useState<Member[]>([]);
  const [network, setNetwork] = useState<Saved[]>([]);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [owner, setOwner] = useState("");
  const [external, setExternal] = useState({ professional: "", note: "", consent: false });
  const [close, setClose] = useState({ outcome: "CANCELLED", reason: "", confirmed: false });
  const [note, setNote] = useState("");
  const [formErr, setFormErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [j, refs, resp] = await Promise.all([
        api.get<{ job: Job }>(`/jobs/${id}`),
        api.get<{ referrals: PmReferral[] }>("/pm/workspace/referrals"),
        api.get<{ responses: PmResponse[] }>("/pm/workspace/responses"),
      ]);
      setJob(j.job);
      setSummary((refs.referrals ?? []).find((r) => r.id === id) ?? null);
      setResponses((resp.responses ?? []).filter((r) => r.referral.id === id && r.status !== "WITHDRAWN"));
      api.get<{ invites: Invite[] }>(`/job-invites/${id}`).then((r) => setInvites(r.invites ?? [])).catch(() => setInvites([]));
      api.get<{ activity: { type: string; at: string; name: string | null }[] }>(`/jobs/${id}/activity`).then((r) => setActivity(r.activity ?? [])).catch(() => setActivity([]));
      api.get<{ record: Record_ }>(`/pm/referrals/${id}/record`).then((r) => setRecord(r.record)).catch(() => setRecord(null));
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load this referral" }); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    api.get<{ members: Member[] }>("/team-members").then((r) => setTeam(r.members ?? [])).catch(() => setTeam([]));
    api.get<{ saved: Saved[] }>("/saved-professionals").then((r) => setNetwork((r.saved ?? []).filter((s) => s.professional.roles.some((x) => x.role === "PROVIDER" || x.role === "SUPPORT_WORKER")))).catch(() => setNetwork([]));
  }, []);

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true); setMsg(null);
    try { await fn(); setDialog(null); setMsg({ ok: true, text: ok }); await load(); }
    catch (e) { setFormErr(null); setDialog(null); setMsg({ ok: false, text: e instanceof Error ? e.message : "That didn't work" }); }
    finally { setBusy(false); }
  }

  if (!job) return (<><PageHeader title="Referral" description="Loading…" /><div className="ws-page"><Notice msg={msg} /></div></>);
  const status = summary ? demoStatus(summary) : job.status === "DRAFT" ? "Draft" : "Live";
  const editable = ["Draft", "Live", "Service gap", "Paused"].includes(status);
  const prefs = job.workerPreferences ?? {};
  const participantName = job.forParticipant?.name ?? summary?.participantShort ?? "Participant";
  const ownerName = (() => { const m = team.find((t) => t.id === record?.ownerTeamMemberId); return m ? (m.name || m.email) : "You (account owner)"; })();
  const assignable = team.filter((m) => m.status === "ACTIVE" && m.assignedCaseIds.includes(job.forParticipantUserId));
  const openDialog = (d: Dialog) => { setFormErr(null); setDialog(d); };

  return (
    <>
      <PageHeader title={job.title} description={`${participantName} · ${job.suburb}`} actions={<Link href="/referrals" className="pd-btn">All referrals</Link>} />
      <div className="ws-page">
        <Notice msg={msg} />
        <div className="mb-4 flex flex-wrap gap-2"><span className={statusCls(status)}>{status}</span>{isScheduleTbc(job.scheduledStartAt) ? <span className="pd-badge">Discovery</span> : <TierBadge urgency={job.urgency} />}</div>
        <nav className="pd-area-tabs mb-5" aria-label="Referral sections">
          {TABS.map((t) => <button key={t} type="button" className={tab === t ? "active" : ""} onClick={() => setTab(t)} style={{ padding: "9px 12px", borderRadius: 6, fontSize: 12, background: tab === t ? "#fff" : "transparent", color: tab === t ? "#c91355" : "#626977", fontWeight: tab === t ? 700 : 400 }}>{t}</button>)}
        </nav>

        {tab === "Overview" && (
          <section className="pd-panel"><div className="pd-panel-head"><h2>Referral details</h2></div>
            <div className="px-6 pb-6">
              <Row label="Participant"><Link href={`/pm/cases/${job.forParticipantUserId}`} className="text-[#c91355]">{participantName}</Link></Row>
              <Row label="Purpose">{String(prefs.supportType ?? "")}</Row>
              <Row label="Support need">{[String(prefs.service ?? CATEGORY_LABEL(job.category)), (job.selectedTasks ?? []).join(", ")].filter(Boolean).join(" · ")}</Row>
              <Row label="Description">{job.description.split("\n\nCapability summary:")[0]}</Row>
              <Row label="Timing">{shiftText(job.scheduledStartAt, `${fmtDate(job.scheduledStartAt)}${job.scheduledEndAt ? ` — ${fmtDate(job.scheduledEndAt)}` : ""}`)}</Row>
              <Row label="Recurrence">{job.isRecurring ? String(prefs.repeat ?? `Weekly · ${(job.recurrencePattern?.days ?? []).join(", ")}`) : "One-time"}</Row>
              <Row label="General location">{[job.suburb, job.postcode].filter(Boolean).join(" ")}</Row>
              <Row label="Professional requirements">{[String(prefs.seeking ?? ""), Array.isArray(prefs.capabilities) ? (prefs.capabilities as string[]).join(", ") : ""].filter(Boolean).join(" · ")}</Row>
              <Row label="Public capability summary">{job.description.split("\n\nCapability summary: ")[1] ?? ""}</Row>
              <Row label="Agreement">{noteLine(job.internalNote, "Service agreement")}</Row>
              <Row label="Billing route">{noteLine(job.internalNote, "Invoice route")}</Row>
              <Row label="Private administrative note">{noteLine(job.internalNote, "Private administrative note")}</Row>
              <Row label="Case owner">{ownerName}</Row>
              <div className="pd-buttons mt-5">
                {editable && <>
                  <Link href={`/referrals/post?edit=${job.id}`} className="pd-btn">{job.status === "DRAFT" ? "Continue draft" : "Edit"}</Link>
                  {job.status === "OPEN" && <button type="button" className="pd-btn" disabled={busy} onClick={() => run(() => api.patch(`/jobs/${job.id}/${summary?.paused ? "resume" : "pause"}`, {}), summary?.paused ? "Referral resumed." : "Referral paused. Existing responses stay available.")}>{summary?.paused ? "Resume" : "Pause"}</button>}
                  <button type="button" className="pd-btn" onClick={() => openDialog("choose")}>Invite professional</button>
                </>}
                <button type="button" className="pd-btn" disabled={busy} onClick={async () => { setBusy(true); try { const r = await api.post<{ job: { id: string } }>(`/jobs/${job.id}/duplicate`, {}); router.push(`/pm/referrals/${r.job.id}`); } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not repost" }); setBusy(false); } }}>Repost referral</button>
                <button type="button" className="pd-btn" onClick={() => { setOwner(record?.ownerTeamMemberId ?? ""); openDialog("reassign"); }}>Reassign owner</button>
                {job.status === "OPEN" && <button type="button" className="pd-btn" onClick={() => { setExternal({ professional: "", note: "", consent: false }); openDialog("external"); }}>Record external connection</button>}
                {job.status === "OPEN" && status !== "Connected" && <button type="button" className="pd-btn" style={{ color: "#da2950", borderColor: "#da2950" }} onClick={() => { setClose({ outcome: "CANCELLED", reason: "", confirmed: false }); openDialog("close"); }}>Close referral</button>}
              </div>
            </div>
          </section>
        )}

        {tab === "Responses" && (
          <section className="pd-panel"><div className="pd-panel-head"><h2>Provider responses</h2></div>
            <div className="px-6 pb-6"><ResponseCards rows={responses} participantName={() => participantName} reload={load} onMsg={setMsg} /></div>
          </section>
        )}

        {tab === "Invitations" && (
          <section className="pd-panel"><div className="pd-panel-head"><h2>Private invitations</h2>{job.status === "OPEN" && <button type="button" className="pd-btn pd-btn-sm" onClick={() => openDialog("choose")}>Invite professional</button>}</div>
            {invites.length === 0 ? <div className="pd-quiet-empty">Nothing to show yet.</div> : (
              <div className="px-6 pb-4">{invites.map((i) => (
                <div key={i.id} className="flex items-center justify-between gap-3 border-b border-[#eef0f4] py-3 last:border-0">
                  <div><strong className="text-sm text-[#17181d]">{i.invitedUser.name}</strong><p className="m-0 mt-1 text-xs text-[#69707e]"><span className="pd-badge">{i.status.charAt(0) + i.status.slice(1).toLowerCase()}</span> · {fmtDate(i.createdAt)}</p></div>
                  <button type="button" className="pd-btn pd-btn-sm" onClick={() => openDialog({ view: i })}>View invitation</button>
                </div>
              ))}</div>
            )}
          </section>
        )}

        {tab === "Notes" && (
          <section className="pd-panel"><div className="pd-panel-head"><h2>Private referral notes</h2></div>
            <div className="px-6 pb-6">
              {(record?.notes ?? []).map((n) => <div key={n.id} className="border-b border-[#eef0f4] py-3 text-sm"><p className="m-0 text-[#17181d]">{n.text}</p><small className="text-[#69707e]">{fmtDate(n.at)}</small></div>)}
              <label className="pd-form-field mt-4">Private note<textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></label>
              <button type="button" className="pd-btn pd-btn-primary" disabled={busy || !note.trim()} onClick={() => run(async () => { await api.post(`/pm/referrals/${id}/record/notes`, { text: note.trim() }); setNote(""); }, "Note saved.")}>Save private note</button>
            </div>
          </section>
        )}

        {tab === "Activity" && (
          <section className="pd-panel"><div className="pd-panel-head"><h2>Referral activity</h2></div>
            <div className="px-6 pb-6 text-sm text-[#17181d]">
              {activity.length === 0 ? <p className="m-0 text-[#69707e]">Nothing to show yet.</p> : activity.map((a, i) => <p key={i} className="m-0 py-1">• {EVENT[a.type] ?? a.type}{a.name ? ` — ${a.name}` : ""} · {fmtDate(a.at)}</p>)}
            </div>
          </section>
        )}
      </div>

      {dialog === "reassign" && (
        <PmModal title="Reassign referral owner" onClose={() => setDialog(null)}
          footer={<button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={() => run(() => api.put(`/pm/referrals/${id}/record`, { ownerTeamMemberId: owner || null }), "Owner saved.")}>Save owner</button>}>
          <label className="pd-form-field">Assigned staff member *
            <select value={owner} onChange={(e) => setOwner(e.target.value)}>
              <option value="">You (account owner)</option>{assignable.map((m) => <option key={m.id} value={m.id}>{m.name || m.email}</option>)}
            </select></label>
        </PmModal>
      )}
      {dialog === "external" && (
        <PmModal title="Record an external provider connection" onClose={() => setDialog(null)}
          footer={<button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={() => {
            if (!external.professional.trim() || !external.note.trim()) { setFormErr("Enter the professional name and a private outcome note."); return; }
            if (!external.consent) { setFormErr("Record participant choice and professional acceptance before closing the gap."); return; }
            void run(() => api.patch(`/pm/referrals/${id}/close`, { outcome: "CLOSED_EXTERNALLY", reason: `External connection: ${external.professional.trim()}. ${external.note.trim()}`.slice(0, 1000), confirmed: true }), "External provider connection recorded.");
          }}>Record external outcome</button>}>
          {formErr && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formErr}</p>}
          <label className="pd-form-field">Professional name *<input value={external.professional} onChange={(e) => setExternal({ ...external, professional: e.target.value })} /></label>
          <label className="pd-form-field">Private outcome note *<textarea rows={3} value={external.note} onChange={(e) => setExternal({ ...external, note: e.target.value })} /></label>
          <label className="pd-checkline"><input type="checkbox" checked={external.consent} onChange={(e) => setExternal({ ...external, consent: e.target.checked })} />The participant / authorised representative selected this option and the professional has accepted the introduction.</label>
        </PmModal>
      )}
      {dialog === "close" && (
        <PmModal title="Close referral" onClose={() => setDialog(null)}
          footer={<button type="button" className="pd-btn" style={{ color: "#da2950", borderColor: "#da2950" }} disabled={busy} onClick={() => {
            if (!close.reason.trim()) { setFormErr("Add a private reason."); return; }
            if (!close.confirmed) { setFormErr("Confirm the effect of closing the referral."); return; }
            void run(() => api.patch(`/pm/referrals/${id}/close`, { outcome: close.outcome, reason: close.reason.trim(), confirmed: true }), "Outcome recorded. Existing service agreements and support are not cancelled.");
          }}>Record outcome</button>}>
          {formErr && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formErr}</p>}
          <label className="pd-form-field">Outcome<select value={close.outcome} onChange={(e) => setClose({ ...close, outcome: e.target.value })}>{[["CANCELLED", "Cancelled"], ["SERVICE_GAP", "Service gap"], ["CLOSED_EXTERNALLY", "Closed externally"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label className="pd-form-field">Private reason *<textarea rows={3} value={close.reason} onChange={(e) => setClose({ ...close, reason: e.target.value })} /></label>
          <label className="pd-checkline"><input type="checkbox" checked={close.confirmed} onChange={(e) => setClose({ ...close, confirmed: e.target.checked })} />I understand that closing a referral does not cancel a service agreement or existing support arrangement.</label>
        </PmModal>
      )}
      {dialog === "choose" && (
        <PmModal title="Choose professional" onClose={() => setDialog(null)} footer={null}>
          {network.length === 0 ? <p className="m-0 text-sm text-[#69707e]">Save professionals to your network from Find Professionals first.</p> : network.map((s) => (
            <div key={s.professional.id} className="flex items-center justify-between gap-3 border-b border-[#eef0f4] py-3 last:border-0">
              <div><strong className="text-sm text-[#17181d]">{s.professional.name}</strong><p className="m-0 text-xs text-[#69707e]">{s.professional.roles.some((r) => r.role === "PROVIDER") ? "Provider" : "Independent Support Worker"}{s.professional.workerProfile?.suburb ? ` · ${s.professional.workerProfile.suburb}` : ""}</p></div>
              <button type="button" className="pd-btn pd-btn-sm" onClick={() => setDialog({ invite: { id: s.professional.id, name: s.professional.name } })}>Choose</button>
            </div>
          ))}
        </PmModal>
      )}
      {dialog && typeof dialog === "object" && "invite" in dialog && (
        <InvitePopup professional={dialog.invite} referralId={id} onClose={() => setDialog(null)} onSent={(text) => { setDialog(null); setMsg({ ok: true, text }); void load(); }} />
      )}
      {dialog && typeof dialog === "object" && "view" in dialog && (
        <PmModal title="Professional invitation" onClose={() => setDialog(null)}
          footer={<button type="button" className="pd-btn" onClick={() => { void navigator.clipboard?.writeText(`${window.location.origin}/job-invites`); setMsg({ ok: true, text: "Recipient link copied." }); }}>Copy recipient link</button>}>
          <Row label="Professional">{dialog.view.invitedUser.name}</Row>
          <Row label="Status"><span className="pd-badge">{dialog.view.status.charAt(0) + dialog.view.status.slice(1).toLowerCase()}</span></Row>
          <Row label="Invitation">{dialog.view.message ?? ""}</Row>
        </PmModal>
      )}
    </>
  );
}
