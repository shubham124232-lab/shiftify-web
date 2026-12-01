"use client";

// Plan Manager demo participant case. Not approved: "Participant permission" panel with Request permission review and the
// participant approval link. Approved: Overview · Referrals · Connections · Notes · Files · Permissions, with Post referral
// request, Update case and Archive case.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { TierBadge } from "@/components/provider/timing";
import { CASE_FILE_TYPES, CaseFields, Notice, PM_PERMISSIONS, PmModal, STAGE_LABEL, caseBody, caseFormError, emptyCaseForm,
  type CaseDetails, type CaseForm, type PmResponse } from "@/components/pm/pm-shared";
import { caseStatus } from "@/components/pm/PmCaseFlows";

interface CaseData {
  case: { id: string; preferredName: string | null; area: string | null; fundingRoute: string | null; authorisingRole: string | null; authorisingPerson: string | null;
    sourcingAuthority: boolean; requestedPermissions: string[]; approvedPermissions: string[]; permissionStatus: string; approvedAt: string | null; authorityReviewAt: string | null;
    notes: { id: string; text: string; at: string }[]; files: { id: string; name: string; type?: string; at: string }[]; archivedAt: string | null; details?: CaseDetails | null };
  participant: { id: string; name: string; suburb: string | null; managed?: boolean };
  referrals: { id: string; title: string; status: string; urgency: string; category: string; suburb: string; scheduledStartAt: string; visibilityTarget: string | null; _count: { applications: number } }[];
}

const TABS = ["Overview", "Referrals", "Connections", "Notes", "Files", "Permissions"] as const;
const fmt = (v: string | null | undefined) => (v ? new Date(v).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }) : "—");
const refStatus = (r: CaseData["referrals"][number]) =>
  r.status === "OPEN" ? (r.visibilityTarget?.startsWith("PAUSED:") ? "Paused" : "Live") : r.status === "DRAFT" ? "Draft" : r.status.charAt(0) + r.status.slice(1).toLowerCase();

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex justify-between gap-4 border-b border-[#eef0f4] py-3 text-sm last:border-0"><span className="text-[#69707e]">{label}</span><span className="text-right font-semibold text-[#17181d]">{children || "—"}</span></div>;
}
const InfoNote = ({ children }: { children: React.ReactNode }) => <p className="pd-info-banner my-3">{children}</p>;

export default function PmCasePage() {
  const { participantId } = useParams<{ participantId: string }>();
  const [data, setData] = useState<CaseData | null>(null);
  const [handoffs, setHandoffs] = useState<PmResponse[]>([]);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [fileType, setFileType] = useState(CASE_FILE_TYPES[0]);
  const [dialog, setDialog] = useState<null | "edit" | "archive" | "review" | { file: CaseData["case"]["files"][number] }>(null);
  const [form, setForm] = useState<CaseForm>(emptyCaseForm());
  const [formErr, setFormErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await api.get<CaseData>(`/pm/cases/${participantId}`);
      setData(d);
      if (d.case.permissionStatus === "APPROVED") {
        const h = await api.get<{ handoffs: PmResponse[] }>("/pm/workspace/handoffs");
        setHandoffs((h.handoffs ?? []).filter((x) => x.referral.forParticipantUserId === participantId));
      }
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load this case" }); }
  }, [participantId]);
  useEffect(() => { void load(); }, [load]);

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true); setMsg(null);
    try { await fn(); setDialog(null); setMsg({ ok: true, text: ok }); await load(); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "That didn't work" }); setDialog(null); }
    finally { setBusy(false); }
  }

  if (!data) return (<><PageHeader title="Participant case" description="Loading…" /><div className="ws-page"><Notice msg={msg} /></div></>);
  const c = data.case;
  const d = c.details ?? {};
  const mode = data.participant.managed ? "managed" : "existing";
  const approved = c.permissionStatus === "APPROVED";
  const can = (k: string) => approved && c.approvedPermissions.includes(k);
  const approvalLink = typeof window === "undefined" ? "/participant/support-team" : `${window.location.origin}/participant/support-team`;
  const copyLink = () => { void navigator.clipboard?.writeText(approvalLink); setMsg({ ok: true, text: "Participant approval link copied." }); };
  // Request every permission again; Post sourcing requests needs the sourcing authority recorded with it.
  const requestReview = () => run(() => api.put(`/pm/cases/${participantId}`, {
    preferredName: c.preferredName ?? undefined, area: c.area ?? undefined, fundingRoute: c.fundingRoute ?? undefined, authorisingRole: c.authorisingRole ?? undefined,
    authorisingPerson: c.authorisingPerson ?? undefined, sourcingAuthority: true, permissions: PM_PERMISSIONS.map((p) => p.key),
  }), "Permission review requested. Existing access is unchanged until the participant responds.");

  function openEdit() {
    setFormErr(null);
    setForm({ ...emptyCaseForm(), name: c.preferredName ?? data!.participant.name, contact: d.contactEmail ?? "", suburb: c.area ?? "", postcode: d.postcode ?? "",
      age: d.ageGroup || "Adult", funding: c.fundingRoute || "Plan-managed", authority: c.authorisingRole || "Participant", authoriser: c.authorisingPerson ?? "",
      coordinator: d.coordinatorName ?? "", coordinatorEmail: d.coordinatorEmail ?? "", billingContact: d.billingContact ?? "", needs: d.serviceNeeds ?? "",
      preferences: d.preferences ?? "", supportSummary: d.supportSummary ?? "", permissions: c.requestedPermissions, authorityConfirmed: true, consent: true });
    setDialog("edit");
  }
  function saveEdit() {
    const problem = caseFormError(form, mode, true);
    if (problem) { setFormErr(problem); return; }
    void run(() => api.put(`/pm/cases/${participantId}`, caseBody(form, mode)), "Case saved. Any new permission goes back to the participant for approval.");
  }

  const st = caseStatus({ permissionStatus: c.permissionStatus, archived: !!c.archivedAt, managed: data.participant.managed });
  const reviewDialog = dialog === "review" && (
    <PmModal title="Request participant permission review" onClose={() => setDialog(null)}
      footer={<><button type="button" className="pd-btn" onClick={copyLink}>Copy approval link</button><button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={requestReview}>Send request</button></>}>
      <InfoNote>Only the participant or verified authorised representative can approve the requested permissions. Existing access is unchanged until they respond.</InfoNote>
    </PmModal>
  );

  if (!approved) return (
    <>
      <PageHeader title={data.participant.name} description={data.participant.suburb ?? ""} actions={<Link href="/pm/cases" className="pd-btn">All cases</Link>} />
      <div className="ws-page">
        <Notice msg={msg} />
        <section className="pd-panel"><div className="pd-panel-head"><h2>Participant permission</h2></div>
          <div className="px-6 pb-6">
            <Row label="Status"><span className={st.cls}>{st.label}</span></Row>
            <InfoNote>Private case details and sourcing are unavailable until current participant authority is approved.</InfoNote>
            <div className="pd-buttons">
              <button type="button" className="pd-btn" onClick={() => setDialog("review")}>Request permission review</button>
              <button type="button" className="pd-btn" onClick={copyLink}>Copy participant approval link</button>
            </div>
          </div>
        </section>
      </div>
      {reviewDialog}
    </>
  );

  return (
    <>
      <PageHeader title={data.participant.name} description="Participant funding-linked case" actions={<Link href="/pm/cases" className="pd-btn">All cases</Link>} />
      <div className="ws-page">
        <Notice msg={msg} />
        <nav className="pd-area-tabs mb-5" aria-label="Case sections">
          {TABS.map((t) => <button key={t} type="button" className={tab === t ? "active" : ""} onClick={() => setTab(t)} style={{ padding: "9px 12px", borderRadius: 6, fontSize: 12, background: tab === t ? "#fff" : "transparent", color: tab === t ? "#c91355" : "#626977", fontWeight: tab === t ? 700 : 400 }}>{t}</button>)}
        </nav>

        {tab === "Overview" && (
          <section className="pd-panel"><div className="pd-panel-head"><h2>Approved case overview</h2></div>
            <div className="px-6 pb-6">
              <Row label="Participant">{c.preferredName || data.participant.name}</Row>
              <Row label="Funding route">{c.fundingRoute}</Row>
              <Row label="Authority">{[c.authorisingRole || "Participant", c.authorisingPerson || data.participant.name].join(" · ")}</Row>
              <Row label="Authority review">{fmt(c.authorityReviewAt)}</Row>
              <Row label="Support need summary">{d.serviceNeeds}</Row>
              <Row label="Participant preferences">{d.preferences}</Row>
              <Row label="Support information source">{d.supportSummary}</Row>
              <Row label="Coordinator contact">{[d.coordinatorName, d.coordinatorEmail].filter(Boolean).join(" · ")}</Row>
              <Row label="Private billing contact">{d.billingContact}</Row>
              <InfoNote>A plan-management relationship does not itself authorise support assessment or provider selection. Sourcing and information-sharing permissions are recorded separately.</InfoNote>
              <div className="pd-buttons">
                {can("SOURCE") && !c.archivedAt && <Link href={`/referrals/post?participant=${data.participant.id}`} className="pd-btn pd-btn-primary">Post referral request</Link>}
                <button type="button" className="pd-btn" onClick={openEdit}>Update case</button>
                {c.archivedAt
                  ? <button type="button" className="pd-btn" disabled={busy} onClick={() => run(() => api.patch(`/pm/cases/${participantId}/archive`, { archived: false }), "Case restored.")}>Restore case</button>
                  : can("RECORD_OUTCOMES") && <button type="button" className="pd-btn" style={{ color: "#da2950", borderColor: "#da2950" }} onClick={() => setDialog("archive")}>Archive case</button>}
              </div>
            </div>
          </section>
        )}

        {tab === "Referrals" && (
          <section className="pd-panel"><div className="pd-panel-head"><h2>Case-linked referrals</h2></div>
            {data.referrals.length === 0 ? <div className="pd-quiet-empty">Nothing to show yet.</div> : (
              <div style={{ padding: "8px 0" }}>{data.referrals.map((r) => (
                <article key={r.id} className="pd-request-row">
                  <div>
                    <div className="pd-row-title"><span className="pd-badge">{refStatus(r)}</span><TierBadge urgency={r.urgency} /></div>
                    <h3 className="m-0 mt-2 text-[15px] font-bold text-[#17181d]">{r.title}</h3>
                    <div className="pd-row-meta"><span>{c.preferredName || data.participant.name} · {r.suburb} · {fmt(r.scheduledStartAt)}</span></div>
                    <div className="pd-row-meta"><span>{r._count.applications} response{r._count.applications === 1 ? "" : "s"} · {r.category}</span></div>
                  </div>
                  <div className="pd-row-end"><Link href={r.status === "DRAFT" ? `/referrals/post?edit=${r.id}` : `/pm/referrals/${r.id}`} className={`pd-btn pd-btn-sm${r.status === "DRAFT" ? " pd-btn-primary" : ""}`}>{r.status === "DRAFT" ? "Continue draft" : "Manage"}</Link></div>
                </article>
              ))}</div>
            )}
          </section>
        )}

        {tab === "Connections" && (
          <section className="pd-panel"><div className="pd-panel-head"><h2>Provider connections</h2></div>
            {handoffs.length === 0 ? <div className="pd-quiet-empty">Nothing to show yet.</div> : (
              <div style={{ padding: "8px 0" }}>{handoffs.map((h) => {
                const stage = STAGE_LABEL[h.handoff.stage] ?? h.handoff.stage;
                return (
                  <article key={h.id} className="pd-request-row">
                    <div>
                      <span className={stage === "Connected" ? "pd-badge pd-badge-green" : "pd-badge pd-badge-urgent"}>{stage}</span>
                      <h3 className="m-0 mt-2 text-[15px] font-bold text-[#17181d]">{h.professional.name}</h3>
                      <div className="pd-row-meta"><span>{c.preferredName || data.participant.name} · {h.referral.title}</span></div>
                      <div className="pd-row-meta"><span>Agreement: {h.handoff.readiness?.agreement || "Not requested"} · Billing route: {h.handoff.readiness?.billingRoute || "Not recorded"}</span></div>
                    </div>
                    <div className="pd-row-end"><Link href={`/pm/handoffs?app=${h.id}`} className="pd-btn pd-btn-sm">Open connection</Link></div>
                  </article>
                );
              })}</div>
            )}
          </section>
        )}

        {tab === "Notes" && (
          <section className="pd-panel"><div className="pd-panel-head"><h2>Private case notes</h2></div>
            <div className="px-6 pb-6">
              {[...c.notes].reverse().map((n) => <div key={n.id} className="border-b border-[#eef0f4] py-3 text-sm"><p className="m-0 text-[#17181d]">{n.text}</p><small className="text-[#69707e]">Plan Manager · {fmt(n.at)}</small></div>)}
              <label className="pd-form-field mt-4">New private note *<textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></label>
              <button type="button" className="pd-btn pd-btn-primary" disabled={busy || !note.trim()} onClick={() => run(async () => { await api.post(`/pm/cases/${participantId}/notes`, { text: note }); setNote(""); }, "Note saved.")}>Save private note</button>
            </div>
          </section>
        )}

        {tab === "Files" && (
          <section className="pd-panel"><div className="pd-panel-head"><h2>Case documents and records</h2></div>
            <div className="px-6 pb-6">
              {c.files.map((f) => (
                <div key={f.id} className="flex items-center justify-between gap-3 border-b border-[#eef0f4] py-3">
                  <div><strong className="text-sm text-[#17181d]">{f.name}</strong><p className="m-0 text-xs text-[#69707e]">{f.type ?? "Other"} · {fmt(f.at)}</p></div>
                  <button type="button" className="pd-btn pd-btn-sm" onClick={() => setDialog({ file: f })}>View record</button>
                </div>
              ))}
              <label className="pd-form-field mt-4">Choose file *<input key={fileKey} type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                <small className="font-normal text-[#69707e]">Only the file name is recorded until secure document storage is connected.</small></label>
              <label className="pd-form-field">Record type<select value={fileType} onChange={(e) => setFileType(e.target.value)}>{CASE_FILE_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
              <button type="button" className="pd-btn pd-btn-primary" disabled={busy || !file} onClick={() => run(async () => { await api.post(`/pm/cases/${participantId}/files`, { name: file!.name, type: fileType }); setFile(null); setFileKey((k) => k + 1); }, "File record added.")}>Add file record</button>
            </div>
          </section>
        )}

        {tab === "Permissions" && (
          <section className="pd-panel"><div className="pd-panel-head"><h2>Approved permissions</h2></div>
            <div className="px-6 pb-6">
              {PM_PERMISSIONS.map((p) => <Row key={p.key} label={p.label}><span className={can(p.key) ? "pd-badge pd-badge-green" : "pd-badge pd-badge-urgent"}>{can(p.key) ? "Approved" : "Not approved"}</span></Row>)}
              <InfoNote>Only the participant or verified authorised representative approves access. Staff can request changes but cannot grant their own authority.</InfoNote>
              <button type="button" className="pd-btn" onClick={() => setDialog("review")}>Request permission review</button>
            </div>
          </section>
        )}
      </div>

      {reviewDialog}
      {dialog === "archive" && (
        <PmModal title="Archive participant case" onClose={() => setDialog(null)}
          footer={<button type="button" className="pd-btn" style={{ color: "#da2950", borderColor: "#da2950" }} disabled={busy} onClick={() => run(() => api.patch(`/pm/cases/${participantId}/archive`, { archived: true }), "Case archived.")}>Archive case</button>}>
          <p className="m-0 text-sm text-[#555a68]">This removes active sourcing access. History remains retained, subject to permissions and retention rules.</p>
        </PmModal>
      )}
      {dialog === "edit" && (
        <PmModal wide title="Update participant case" onClose={() => setDialog(null)}
          footer={<button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={saveEdit}>{busy ? "Saving…" : "Save case"}</button>}>
          {formErr && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formErr}</p>}
          <CaseFields form={form} set={setForm} mode={mode} />
        </PmModal>
      )}
      {dialog && typeof dialog === "object" && (
        <PmModal title="Private case file record" onClose={() => setDialog(null)} footer={null}>
          <Row label="File">{dialog.file.name}</Row>
          <Row label="Category">{dialog.file.type ?? "Other"}</Row>
          <InfoNote>Filename metadata only. No agreement is signed or legally validated by adding a record.</InfoNote>
        </PmModal>
      )}
    </>
  );
}
