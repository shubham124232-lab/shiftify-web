"use client";

// Plan Manager demo response pieces: response cards (View profile, Shortlist, Compare, Message, Propose to participant,
// Decline), "Compare professional options", "Propose a professional option", the professional profile popup and
// "Invite <professional>" (choose an active referral and send an invitation message).
import { TermHelp } from "@/components/shared/TermHelp";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api";
import { PmModal, type PmReferral, type PmResponse } from "@/components/pm/pm-shared";
import { BasicRequired } from "@/components/pm/PmCaseFlows";
import { CATEGORY_LABEL } from "@/components/pm/PmReferralBits";
import { ApplicantDocuments, canOpenApplicantDocuments } from "@/components/jobs/ApplicantDocuments";

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex justify-between gap-4 border-b border-[#eef0f4] py-2.5 text-sm last:border-0"><span className="text-[#69707e]">{label}</span><span className="text-right font-semibold text-[#17181d]">{children || "—"}</span></div>
);
const Note = ({ children }: { children: React.ReactNode }) => <p className="pd-info-banner my-3">{children}</p>;
const list = (v: unknown) => (Array.isArray(v) ? v.map((x) => CATEGORY_LABEL(String(x))).join(", ") : "");

interface PublicProfile {
  kind: "PROVIDER" | "SUPPORT_WORKER"; user: { id: string; name: string };
  profile: Record<string, unknown> | null;
}

/** Demo professional popup: type, area, services, capabilities, continuity, intake, languages; Save to network, Invite to referral. */
export function ProfilePopup({ userId, onClose, onInvite }: { userId: string; onClose: () => void; onInvite?: () => void }) {
  const [p, setP] = useState<PublicProfile | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => { api.get<PublicProfile>(`/public-profiles/${userId}`).then(setP).catch((e) => setErr(e instanceof Error ? e.message : "Profile unavailable")); }, [userId]);
  const pr = (p?.profile ?? {}) as Record<string, unknown>;
  const provider = p?.kind === "PROVIDER";
  return (
    <PmModal title={p ? (provider ? String(pr.businessName || p.user.name) : p.user.name) : "Professional"} onClose={onClose}
      footer={<>
        <button type="button" className="pd-btn" disabled={saved || !p} onClick={() => api.post("/saved-professionals", { professionalUserId: userId }).then(() => setSaved(true)).catch((e) => setErr(e instanceof Error ? e.message : "Could not save"))}>{saved ? "Saved ✓" : "Save to network"}</button>
        {onInvite && <button type="button" className="pd-btn pd-btn-primary" onClick={onInvite}>Invite to referral</button>}
      </>}>
      {err && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      {!p ? !err && <p className="m-0 text-sm text-[#69707e]">Loading…</p> : (
        <>
          <Row label="Professional type">{provider ? "Provider" : "Independent Support Worker"}</Row>
          <Row label="Service area">{provider ? list(pr.serviceAreas) : [pr.suburb, pr.state].filter(Boolean).join(" ")}</Row>
          <Row label="Services">{list(provider ? pr.coreServices : pr.servicesOffered)}</Row>
          <Row label="Capabilities">{list(provider ? [...((pr.accessibilityCapabilities as string[]) ?? []), ...((pr.culturalCapabilities as string[]) ?? [])] : pr.communicationSupportSkills)}</Row>
          <Row label="Evidence">{provider ? String(pr.verification ?? "") : "Documents submitted on the profile"}</Row>
          <Row label="Continuity">{provider ? String(pr.continuityModel ?? "") : ""}</Row>
          <Row label="Intake">{provider ? String(pr.intakeProcess ?? pr.currentCapacityStatus ?? "") : ""}</Row>
          <Row label="Languages">{provider ? list(pr.languages) : ""}</Row>
          <Note>Evidence status is not a recommendation or guarantee. Confirm actual service capability, staff suitability, current availability and administrative compatibility directly.</Note>
        </>
      )}
    </PmModal>
  );
}

const DEFAULT_INVITE = "We are sourcing support for a participant we work with. Please review the public summary and respond if this suits your services.";

/** Demo "Invite <name>": Choose active referral, Invitation message, Send invitation. */
export function InvitePopup({ professional, referralId = "", onClose, onSent }: { professional: { id: string; name: string }; referralId?: string; onClose: () => void; onSent: (text: string) => void }) {
  const [refs, setRefs] = useState<PmReferral[]>([]);
  const [form, setForm] = useState({ referral: referralId, message: DEFAULT_INVITE });
  const [err, setErr] = useState<string | null>(null);
  const [basic, setBasic] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get<{ referrals: PmReferral[] }>("/pm/workspace/referrals").then((r) => setRefs((r.referrals ?? []).filter((x) => x.status === "OPEN" && ["Live", "Gap reopened", "Service gap"].includes(x.display)))).catch(() => setRefs([]));
    api.get<{ items: { kind: string; body?: string | null }[] }>("/pm/workspace/items").then((r) => {
      const text = (r.items ?? []).find((i) => i.kind === "MESSAGE_TEMPLATE" && i.body)?.body;
      if (text) setForm((f) => ({ ...f, message: f.message === DEFAULT_INVITE ? text : f.message }));
    }).catch(() => undefined);
  }, []);
  async function send() {
    if (!form.referral) { setErr("Choose a referral."); return; }
    setBusy(true); setErr(null);
    try { await api.post(`/job-invites/${form.referral}`, { invitedUserId: professional.id, message: form.message.trim().slice(0, 500) || undefined }); onSent(`Invitation sent to ${professional.name}.`); }
    catch (e) {
      if (e instanceof ApiError && (e.code === "SUBSCRIPTION_REQUIRED" || e.code === "SUBSCRIPTION_LIMIT")) setBasic(true);
      else setErr(e instanceof Error ? e.message : "Could not send the invitation");
    } finally { setBusy(false); }
  }
  if (basic) return <BasicRequired onClose={onClose} />;
  return (
    <PmModal title={`Invite ${professional.name}`} onClose={onClose}
      footer={<button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={send}>{busy ? "Sending…" : "Send invitation"}</button>}>
      {err && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      <label className="pd-form-field">Choose active referral *
        <select value={form.referral} onChange={(e) => setForm({ ...form, referral: e.target.value })}>
          <option value="">Choose referral</option>{refs.map((r) => <option key={r.id} value={r.id}>{r.title}{r.participantShort ? ` · ${r.participantShort}` : ""}</option>)}
        </select><TermHelp text={refs.map((r) => r.title).join(" ")} /></label>
      <label className="pd-form-field">Invitation message *<textarea rows={4} maxLength={500} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></label>
      <Note>Only the public sourcing summary is included. Detailed information requires separate sharing permission and consent. No per-connection fee.</Note>
    </PmModal>
  );
}

const responseStatus = (r: PmResponse) =>
  r.status === "DECLINED" ? "Declined" : r.status === "REQUEST_FILLED" ? "Closed" : r.handoff.stage !== "RESPONSE" ? "Proposed" : r.status === "SHORTLISTED" ? "Shortlisted" : "New";

/** Demo response cards with Compare selected, compare table and Propose popup. */
export function ResponseCards({ rows, participantName, reload, onMsg, compareInHeader = true }:
  { rows: PmResponse[]; participantName?: (r: PmResponse) => string; reload: () => Promise<unknown>; onMsg: (m: { ok: boolean; text: string }) => void; compareInHeader?: boolean }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const [proposing, setProposing] = useState<PmResponse | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [profile, setProfile] = useState<PmResponse | null>(null);
  const [inviting, setInviting] = useState<PmResponse | null>(null);
  const [basic, setBasic] = useState(false);
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<unknown>, text: string) {
    setBusy(true);
    try { await fn(); onMsg({ ok: true, text }); setProposing(null); await reload(); }
    catch (e) {
      if (e instanceof ApiError && (e.code === "SUBSCRIPTION_REQUIRED" || e.code === "SUBSCRIPTION_LIMIT")) { setProposing(null); setBasic(true); }
      else onMsg({ ok: false, text: e instanceof Error ? e.message : "That action failed" });
    } finally { setBusy(false); }
  }
  const compareRows = rows.filter((r) => picked.includes(r.id));
  const compareButton = <button type="button" className="pd-btn pd-btn-sm" onClick={() => (picked.length < 2 ? onMsg({ ok: false, text: "Select two or three responses to compare." }) : setComparing(true))}>Compare selected ({picked.length})</button>;

  return (
    <>
      {compareInHeader && <div className="mb-4">{compareButton}</div>}
      {rows.length === 0 ? <div className="pd-quiet-empty">Responses appear after eligible professionals reply.</div> : rows.map((r) => {
        const st = responseStatus(r);
        const open = r.handoff.stage === "RESPONSE" && !["DECLINED", "REQUEST_FILLED"].includes(r.status);
        return (
          <article key={r.id} className="mb-3.5 rounded-xl border border-[#e4e6ed] bg-white p-4">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#eef2ff] font-bold text-[#3b4bc8]">{r.professional.name.charAt(0).toUpperCase()}</span>
              <div><h3 className="m-0 text-[15px] font-bold text-[#17181d]">{r.professional.name}</h3><small className="text-[#69707e]">{r.applicantRole === "PROVIDER" ? "Provider" : "Independent Support Worker"}</small></div>
              <span className="flex-1" /><span className={st === "Shortlisted" ? "pd-badge pd-badge-routine" : st === "Declined" ? "pd-badge" : "pd-badge pd-badge-urgent"}>{st}</span>
            </div>
            <p className="m-0 mt-2 text-xs text-[#69707e]">{[participantName?.(r), r.referral.title].filter(Boolean).join(" · ")}</p>
            {r.introduction && <p className="m-0 mt-2 text-sm text-[#17181d]">{r.introduction}</p>}
            <p className="m-0 mt-2 text-xs text-[#69707e]">{r.proposedRate != null ? `$${Number(r.proposedRate).toFixed(2)}/hour indicative` : "Rate to be agreed"}{(r.professional.services ?? []).length ? ` · ${list(r.professional.services)}` : ""}</p>
            {canOpenApplicantDocuments(r.status) && <ApplicantDocuments jobId={r.referral.id} applicationId={r.id} />}
            <div className="pd-buttons mt-3">
              <button type="button" className="pd-btn pd-btn-sm" onClick={() => setProfile(r)}>View profile</button>
              {open && <button type="button" className="pd-btn pd-btn-sm" disabled={busy} onClick={() => r.status === "SHORTLISTED"
                ? run(() => api.patch(`/jobs/${r.referral.id}/applications/${r.id}/unshortlist`, {}), `${r.professional.name} removed from the shortlist.`)
                : run(() => api.patch(`/jobs/${r.referral.id}/applications/${r.id}/shortlist`, {}), `${r.professional.name} shortlisted.`)}>{r.status === "SHORTLISTED" ? "Remove shortlist" : "Shortlist"}</button>}
              <button type="button" className="pd-btn pd-btn-sm" onClick={() => setPicked((p) => (p.includes(r.id) ? p.filter((x) => x !== r.id) : [...p, r.id].slice(-3)))}>{picked.includes(r.id) ? "Selected" : "Compare"}</button>
              <Link href={`/jobs/${r.referral.id}#job-messages`} className="pd-btn pd-btn-sm">Message</Link>
              {(open || r.handoff.stage === "GAP_REOPENED") && <button type="button" className="pd-btn pd-btn-sm pd-btn-primary" onClick={() => { setReviewed(false); setProposing(r); }}>Propose to participant</button>}
              {open && <button type="button" className="pd-btn pd-btn-sm" style={{ color: "#da2950", borderColor: "#da2950" }} disabled={busy} onClick={() => run(() => api.patch(`/jobs/${r.referral.id}/applications/${r.id}/decline`, {}), `${r.professional.name} declined.`)}>Decline</button>}
              {r.handoff.stage !== "RESPONSE" && <Link href={`/pm/handoffs?app=${r.id}`} className="pd-btn pd-btn-sm">Open connection</Link>}
            </div>
          </article>
        );
      })}
      {!compareInHeader && rows.length > 0 && <div className="mt-2">{compareButton}</div>}

      {basic && <BasicRequired onClose={() => setBasic(false)} />}
      {comparing && (
        <PmModal wide title="Compare professional options" onClose={() => setComparing(false)} footer={null}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr><th className="p-2 text-[#69707e]">Criteria</th>{compareRows.map((r) => <th key={r.id} className="p-2 text-[#17181d]">{r.professional.name}</th>)}</tr></thead>
              <tbody>
                {([["Services", (r: PmResponse) => list(r.professional.services)],
                  ["Continuity", () => "Confirm directly"],
                  ["Intake readiness", (r: PmResponse) => (r.respondBy ? `Respond by ${new Date(r.respondBy).toLocaleDateString("en-AU")}` : "Confirm directly")],
                  ["Agreement", (r: PmResponse) => r.handoff.readiness?.agreement ? r.handoff.readiness.agreement.replace(/_/g, " ").toLowerCase() : "Not requested"],
                  ["Billing compatibility", (r: PmResponse) => r.handoff.readiness?.billingStatus ? r.handoff.readiness.billingStatus.replace(/_/g, " ").toLowerCase() : "Not confirmed"],
                  ["Indicative hourly rate", (r: PmResponse) => (r.proposedRate != null ? `$${Number(r.proposedRate).toFixed(2)}` : "To be agreed")],
                  ["Response", (r: PmResponse) => r.introduction ?? "—"]] as [string, (r: PmResponse) => string][]).map(([label, fn]) => (
                  <tr key={label} className="border-t border-[#eef0f4]"><th className="p-2 font-semibold text-[#69707e]">{label}</th>{compareRows.map((r) => <td key={r.id} className="p-2 align-top text-[#17181d]">{fn(r) || "—"}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </PmModal>
      )}
      {proposing && (
        <PmModal title="Propose a professional option" onClose={() => setProposing(null)}
          footer={<button type="button" className="pd-btn pd-btn-primary" disabled={busy || !reviewed} onClick={() => run(() => api.patch(`/pm/referrals/${proposing.referral.id}/responses/${proposing.id}/propose`, {}), "Sent for participant decision. The professional is asked only after the participant approves.")}>Send for participant decision</button>}>
          <Row label="Participant">{participantName?.(proposing) || "Linked participant"}</Row>
          <Row label="Professional">{proposing.professional.name}</Row>
          <label className="pd-checkline mt-3"><input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} />I have reviewed service suitability, administration requirements and the participant’s preferences.</label>
          <Note>The participant or authorised representative must decide. The professional separately accepts the referral handoff. The Plan Manager cannot choose on the participant’s behalf.</Note>
        </PmModal>
      )}
      {profile && <ProfilePopup userId={profile.professional.id} onClose={() => setProfile(null)} onInvite={() => { setInviting(profile); setProfile(null); }} />}
      {inviting && <InvitePopup professional={inviting.professional} referralId={inviting.referral.id} onClose={() => setInviting(null)} onSent={(text) => { setInviting(null); onMsg({ ok: true, text }); }} />}
    </>
  );
}
