"use client";

// Plan Manager case (client guide, 5 Nov 2026): Overview · Referrals · Connections · Private notes · File records · Permissions.
// Private tabs open only once the participant approves access.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { TierBadge } from "@/components/provider/timing";
import { CASE_FILE_TYPES, CaseFields, Notice, PERMISSION_STATUS, STAGE_LABEL, permLabel, type CaseDetails, type CaseForm, type PmResponse } from "@/components/pm/pm-shared";

interface CaseData {
  case: { id: string; preferredName: string | null; area: string | null; fundingRoute: string | null; authorisingRole: string | null; authorisingPerson: string | null;
    sourcingAuthority: boolean; requestedPermissions: string[]; approvedPermissions: string[]; permissionStatus: string; approvedAt: string | null;
    notes: { id: string; text: string; at: string }[]; files: { id: string; name: string; type?: string; at: string }[]; archivedAt: string | null; details?: CaseDetails | null };
  participant: { id: string; name: string; suburb: string | null };
  referrals: { id: string; title: string; status: string; urgency: string; scheduledStartAt: string; visibilityTarget: string | null; _count: { applications: number } }[];
}

const TABS = ["Overview", "Referrals", "Connections", "Notes", "Files", "Permissions"] as const;

export default function PmCasePage() {
  const { participantId } = useParams<{ participantId: string }>();
  const [data, setData] = useState<CaseData | null>(null);
  const [handoffs, setHandoffs] = useState<PmResponse[]>([]);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [note, setNote] = useState("");
  const [file, setFile] = useState("");
  const [fileType, setFileType] = useState(CASE_FILE_TYPES[0]);
  const [form, setForm] = useState<CaseForm | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await api.get<CaseData>(`/pm/cases/${participantId}`);
      setData(d);
      setForm({ preferredName: d.case.preferredName ?? "", area: d.case.area ?? "", fundingRoute: d.case.fundingRoute ?? "Plan-managed", authorisingRole: d.case.authorisingRole ?? "Participant",
        authorisingPerson: d.case.authorisingPerson ?? "", sourcingAuthority: d.case.sourcingAuthority, permissions: d.case.requestedPermissions, details: d.case.details ?? {} });
      if (d.case.permissionStatus === "APPROVED") {
        const h = await api.get<{ handoffs: PmResponse[] }>("/pm/workspace/handoffs");
        setHandoffs((h.handoffs ?? []).filter((x) => x.referral.forParticipantUserId === participantId));
      }
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load this case" }); }
  }, [participantId]);
  useEffect(() => { void load(); }, [load]);

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true); setMsg(null);
    try { await fn(); setMsg({ ok: true, text: ok }); await load(); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "That didn't work" }); }
    finally { setBusy(false); }
  }

  if (!data) return (<><PageHeader title="Participant case" description="Loading…" /><div className="ws-page"><Notice msg={msg} /></div></>);
  const c = data.case;
  const approved = c.permissionStatus === "APPROVED";
  const st = PERMISSION_STATUS[c.permissionStatus] ?? PERMISSION_STATUS.PENDING;
  const locked = <div className="pd-empty"><h3>Waiting for participant approval</h3><p>Pending authority doesn&apos;t unlock private information or sourcing. The participant or a verified representative approves the permissions you asked for.</p></div>;

  return (
    <>
      <PageHeader title={data.participant.name} description={`${data.participant.suburb ?? "Area not recorded"} · Participant case`}
        actions={<>
          <span className={st.cls}>{st.label}</span>
          {approved && c.approvedPermissions.includes("SOURCE") && <Link href={`/referrals/post?participant=${data.participant.id}`} className="pd-btn pd-btn-primary">Source providers</Link>}
          <button type="button" className="pd-btn" disabled={busy} onClick={() => run(() => api.patch(`/pm/cases/${participantId}/archive`, { archived: !c.archivedAt }), c.archivedAt ? "Case restored." : "Case archived.")}>{c.archivedAt ? "Restore case" : "Archive case"}</button>
        </>} />
      <div className="ws-page">
        <Notice msg={msg} />
        <nav className="pd-area-tabs mb-5" aria-label="Case sections">
          {TABS.map((t) => <button key={t} type="button" className={tab === t ? "active" : ""} onClick={() => setTab(t)} style={{ padding: "9px 12px", borderRadius: 6, fontSize: 12, background: tab === t ? "#fff" : "transparent", color: tab === t ? "#c91355" : "#626977", fontWeight: tab === t ? 700 : 400 }}>{t}</button>)}
        </nav>

        {tab === "Overview" && (
          <section className="pd-panel pd-panel-pad">
            <dl className="m-0 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
              {[["Preferred name", approved ? c.preferredName : "Hidden until approved"], ["Suburb", c.area], ["Postcode", c.details?.postcode], ["Age group", c.details?.ageGroup],
                ["Funding route", approved ? c.fundingRoute : "Hidden until approved"], ["Authority provided by", c.authorisingRole], ["Authorising person", c.authorisingPerson || "The participant"],
                ["Coordinator / support contact", [c.details?.coordinatorName, c.details?.coordinatorEmail].filter(Boolean).join(" · ")], ["Private billing contact", c.details?.billingContact],
                ["Service sourcing needs", c.details?.serviceNeeds], ["Participant preferences", c.details?.preferences], ["Approved support summary", c.details?.supportSummary],
                ["Sourcing authority", c.sourcingAuthority ? "Explicitly recorded" : "Not recorded"], ["Approved", c.approvedAt ? new Date(c.approvedAt).toLocaleDateString("en-AU") : "—"],
                ["Open referrals", String(data.referrals.filter((r) => r.status === "OPEN").length)]].map(([k, v]) => (
                <div key={k}><dt className="text-xs text-[#69707e]">{k}</dt><dd className="m-0 font-semibold text-[#17181d]">{v || "—"}</dd></div>
              ))}
            </dl>
            {approved && <button type="button" className="pd-btn mt-5" onClick={() => setTab("Permissions")}>Update case</button>}
            <p className="m-0 mt-5 text-xs text-[#69707e]">Plan Managers relay participant or coordinator-approved information and don&apos;t create clinical assessments.</p>
          </section>
        )}

        {tab === "Referrals" && (approved ? (
          <section className="pd-panel">
            <div className="pd-panel-head"><h2>Referrals</h2></div>
            {data.referrals.length === 0 ? <div className="pd-quiet-empty">No referrals for this participant yet.</div> : (
              <div style={{ padding: "8px 0" }}>{data.referrals.map((r) => (
                <article key={r.id} className="pd-request-row">
                  <div><div className="pd-row-title"><TierBadge urgency={r.urgency} /><strong>{r.title}</strong><span className="pd-badge">{r.status === "OPEN" ? (r.visibilityTarget?.startsWith("PAUSED:") ? "Paused" : "Live") : r.status.toLowerCase()}</span></div>
                    <div className="pd-row-meta"><span>{new Date(r.scheduledStartAt).toLocaleDateString("en-AU", { day: "numeric", month: "short" })}</span><span>{r._count.applications} response{r._count.applications === 1 ? "" : "s"}</span></div></div>
                  <div className="pd-row-end"><Link href={`/jobs/${r.id}`} className="pd-btn pd-btn-md">Manage</Link></div>
                </article>
              ))}</div>
            )}
          </section>
        ) : locked)}

        {tab === "Connections" && (approved ? (
          <section className="pd-panel">
            <div className="pd-panel-head"><h2>Connections and handoffs</h2><Link href="/pm/handoffs" className="text-sm font-semibold text-[#c91355]">Open Connections</Link></div>
            {handoffs.length === 0 ? <div className="pd-quiet-empty">No handoffs in progress for this participant.</div> : (
              <div style={{ padding: "8px 0" }}>{handoffs.map((h) => (
                <article key={h.id} className="pd-request-row">
                  <div><div className="pd-row-title"><strong>{h.professional.name}</strong><span className="pd-badge">{STAGE_LABEL[h.handoff.stage] ?? h.handoff.stage}</span></div>
                    <div className="pd-row-meta"><span>{h.referral.title}</span></div></div>
                  <div className="pd-row-end"><Link href={`/pm/handoffs?app=${h.id}`} className="pd-btn pd-btn-md">Open record</Link></div>
                </article>
              ))}</div>
            )}
          </section>
        ) : locked)}

        {tab === "Notes" && (approved ? (
          <section className="pd-panel pd-panel-pad">
            <label className="pd-form-field">Add a private note<textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Administration notes only — no clinical assessments." /></label>
            <button type="button" className="pd-btn pd-btn-primary" disabled={busy || !note.trim()} onClick={() => run(async () => { await api.post(`/pm/cases/${participantId}/notes`, { text: note }); setNote(""); }, "Note saved.")}>Save note</button>
            <ul className="m-0 mt-5 list-none divide-y divide-[#eef0f4] p-0">
              {[...c.notes].reverse().map((n) => <li key={n.id} className="py-3 text-sm"><p className="m-0 text-[#17181d]">{n.text}</p><small className="text-[#69707e]">{new Date(n.at).toLocaleString("en-AU")}</small></li>)}
            </ul>
          </section>
        ) : locked)}

        {tab === "Files" && (approved ? (
          <section className="pd-panel pd-panel-pad">
            <div className="grid gap-x-4 sm:grid-cols-2">
              <label className="pd-form-field">Record a file name<input value={file} onChange={(e) => setFile(e.target.value)} placeholder="e.g. Service agreement — signed.pdf" /></label>
              <label className="pd-form-field">Type
                <select value={fileType} onChange={(e) => setFileType(e.target.value)}>{CASE_FILE_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
              </label>
            </div>
            <button type="button" className="pd-btn pd-btn-primary" disabled={busy || !file.trim()} onClick={() => run(async () => { await api.post(`/pm/cases/${participantId}/files`, { name: file, type: fileType }); setFile(""); }, "File record added.")}>Add file record</button>
            <p className="m-0 mt-2 text-xs text-[#69707e]">Protected documents keep the file name only until secure storage is connected.</p>
            <ul className="m-0 mt-4 list-none divide-y divide-[#eef0f4] p-0">
              {c.files.map((f) => <li key={f.id} className="flex justify-between py-3 text-sm"><span className="text-[#17181d]">{f.name}{f.type ? <span className="pd-badge ml-2">{f.type}</span> : null}</span><small className="text-[#69707e]">{new Date(f.at).toLocaleDateString("en-AU")}</small></li>)}
            </ul>
          </section>
        ) : locked)}

        {tab === "Permissions" && form && (
          <section className="pd-panel pd-panel-pad">
            <p className="m-0 mb-3 text-sm text-[#17181d]">Approved: {c.approvedPermissions.length ? c.approvedPermissions.map(permLabel).join(", ") : "none yet"}</p>
            <CaseFields form={form} set={(f) => setForm(f)} />
            <button type="button" className="pd-btn pd-btn-primary mt-4" disabled={busy} onClick={() => run(() => api.put(`/pm/cases/${participantId}`, form), "Saved. Any new permission goes back to the participant for approval.")}>Request permission change</button>
          </section>
        )}
      </div>
    </>
  );
}
