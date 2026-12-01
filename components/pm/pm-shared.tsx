"use client";

// Plan Manager workspace building blocks (client guide, 5 Nov 2026).
import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";
import { Portal } from "@/components/ui/portal";

export const PM_PERMISSIONS: { key: string; label: string }[] = [
  { key: "VIEW", label: "View approved case and admin details" },
  { key: "SOURCE", label: "Source providers and workers" },
  { key: "REVIEW_PROPOSE", label: "Review responses and propose options" },
  { key: "MESSAGE", label: "Message professionals" },
  { key: "SHARE_INFO", label: "Share necessary information" },
  { key: "RECORD_OUTCOMES", label: "Record outcomes and close referrals" },
];
export const permLabel = (k: string) => PM_PERMISSIONS.find((p) => p.key === k)?.label ?? k;

export const FUNDING_ROUTES = ["Plan-managed", "Self-managed", "NDIA-managed", "Private", "Unknown"];
export const AUTHORISING_ROLES = ["Participant", "Nominee", "Guardian", "Support Coordinator (authorised)", "Other verified representative"];

export interface PmCaseRow {
  connectionId: string; connectionStatus: string; initiatedBy: string;
  participant: { id: string; name: string; suburb: string | null };
  caseId: string | null; permissionStatus: string; approvedPermissions: string[]; requestedPermissions: string[];
  fundingRoute: string | null; openReferrals: number; archived: boolean;
}

export interface Readiness { agreement?: string | null; billingStatus?: string | null; billingRoute?: string | null; billingContact?: string | null; documentsReviewed?: boolean; handoverContact?: string | null }
export interface Handoff { stage: string; proposedAt?: string; participantDecisionAt?: string; professionalDecisionAt?: string; readiness?: Readiness; connectedAt?: string; reason?: string | null }
export interface PmResponse {
  id: string; status: string; createdAt: string; applicantRole: string; proposedRate: number | null; introduction: string | null;
  professional: { id: string; name: string; services: string[] | null };
  referral: { id: string; title: string; status: string; category: string; forParticipantUserId: string; scheduledStartAt: string };
  // missing = post-connection checklist items still to complete (never blocks the connection).
  handoff: Handoff; missing: string[]; respondBy?: string | null;
}
export interface PmReferral {
  id: string; title: string; status: string; urgency: string; category: string; suburb: string; state: string; scheduledStartAt: string;
  visibilityTarget: string | null; createdAt: string; isRecurring: boolean; applicationDeadlineAt: string | null; forParticipantUserId: string;
  participantShort: string | null; responses: number; newResponses: number; display: string; paused: boolean;
}

export const STAGE_LABEL: Record<string, string> = {
  // 3-step referral flow (18 Nov 2026): Posted → Proposed to participant / Offer sent → Connected.
  RESPONSE: "Response received", PROPOSED: "Proposed to participant", PARTICIPANT_APPROVED: "Offer sent",
  PARTICIPANT_DECLINED: "Participant declined", PROFESSIONAL_ACCEPTED: "Connected", PROFESSIONAL_DECLINED: "Professional declined",
  CONNECTED: "Connected", GAP_REOPENED: "Gap reopened",
};
export const PERMISSION_STATUS: Record<string, { label: string; cls: string }> = {
  APPROVED: { label: "Approved", cls: "pd-badge pd-badge-green" },
  PENDING: { label: "Pending approval", cls: "pd-badge pd-badge-urgent" },
  NOT_REQUESTED: { label: "No permissions requested", cls: "pd-badge" },
  DECLINED: { label: "Declined", cls: "pd-badge" },
  REVOKED: { label: "Revoked", cls: "pd-badge" },
};
export const DISPLAY_CLS: Record<string, string> = {
  Live: "pd-badge pd-badge-routine", "Gap reopened": "pd-badge pd-badge-rapid", "Proposed to participant": "pd-badge pd-badge-urgent", "Offer sent": "pd-badge pd-badge-urgent",
  Connected: "pd-badge pd-badge-green", Paused: "pd-badge", Draft: "pd-badge", Closed: "pd-badge",
};

export function Notice({ msg }: { msg: { ok: boolean; text: string } | null }) {
  if (!msg) return null;
  return <p className={`mb-4 rounded-md border px-4 py-3 text-sm ${msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}>{msg.text}</p>;
}

export function PmModal({ title, subtitle, onClose, footer, children, wide }: { title: string; subtitle?: string; onClose: () => void; footer: ReactNode; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <Portal>
      <div className="pd-modal-backdrop" onClick={onClose}>
        <div role="dialog" aria-modal="true" aria-label={title} className={`pd-modal${wide ? " pd-modal-wide" : ""}`} onClick={(e) => e.stopPropagation()}>
          <div className="pd-modal-head">
            <div><h2>{title}</h2>{subtitle ? <p>{subtitle}</p> : null}</div>
            <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X className="h-5 w-5" /></button>
          </div>
          <div className="pd-modal-body">{children}</div>
          <div className="pd-modal-foot">{footer}</div>
        </div>
      </div>
    </Portal>
  );
}

/** Plan Manager demo case fields kept on the case as private details. */
export interface CaseDetails {
  contactEmail?: string; postcode?: string; ageGroup?: string; coordinatorName?: string; coordinatorEmail?: string;
  billingContact?: string; serviceNeeds?: string; preferences?: string; supportSummary?: string;
}
export const AGE_GROUPS = ["Adult", "Child / young person"];
export const CASE_FILE_TYPES = ["Authority / consent", "Service agreement record", "Administration note", "Other"];

/** Case form shared by "Add or connect" and "Edit permissions". */
export interface CaseForm { email?: string; preferredName: string; area: string; fundingRoute: string; authorisingRole: string; authorisingPerson: string; sourcingAuthority: boolean; permissions: string[]; details?: CaseDetails }
export const emptyCaseForm = (): CaseForm => ({ email: "", preferredName: "", area: "", fundingRoute: "Plan-managed", authorisingRole: "Participant", authorisingPerson: "", sourcingAuthority: false, permissions: ["VIEW", "MESSAGE"], details: {} });

export function CaseFields({ form, set, withEmail }: { form: CaseForm; set: (f: CaseForm) => void; withEmail?: boolean }) {
  const up = (k: keyof CaseForm, v: unknown) => set({ ...form, [k]: v });
  const d = form.details ?? {};
  const upD = (k: keyof CaseDetails, v: string) => set({ ...form, details: { ...d, [k]: v } });
  return (
    <>
      {withEmail && (
        <label className="pd-form-field">Participant email *
          <input type="email" value={form.email ?? ""} onChange={(e) => up("email", e.target.value)} placeholder="name@example.com" />
          <small className="font-normal text-[#69707e]">We send a permission request. Status stays Pending until the participant or a verified representative approves.</small>
        </label>
      )}
      <div className="grid gap-x-4 sm:grid-cols-2">
        <label className="pd-form-field">Preferred name<input value={form.preferredName} onChange={(e) => up("preferredName", e.target.value)} /></label>
        <label className="pd-form-field">Area (suburb)<input value={form.area} onChange={(e) => up("area", e.target.value)} /></label>
        <label className="pd-form-field">Funding route
          <select value={form.fundingRoute} onChange={(e) => up("fundingRoute", e.target.value)}>{FUNDING_ROUTES.map((f) => <option key={f}>{f}</option>)}</select>
        </label>
        <label className="pd-form-field">Authorising role
          <select value={form.authorisingRole} onChange={(e) => up("authorisingRole", e.target.value)}>{AUTHORISING_ROLES.map((f) => <option key={f}>{f}</option>)}</select>
        </label>
      </div>
      <label className="pd-form-field">Authorising person (if not the participant)<input value={form.authorisingPerson} onChange={(e) => up("authorisingPerson", e.target.value)} /></label>
      <div className="grid gap-x-4 sm:grid-cols-2">
        <label className="pd-form-field">Postcode<input inputMode="numeric" maxLength={4} value={d.postcode ?? ""} onChange={(e) => upD("postcode", e.target.value.replace(/\D/g, ""))} /></label>
        <label className="pd-form-field">Age group
          <select value={d.ageGroup ?? ""} onChange={(e) => upD("ageGroup", e.target.value)}><option value="">Select…</option>{AGE_GROUPS.map((a) => <option key={a}>{a}</option>)}</select>
        </label>
        {!withEmail && <label className="pd-form-field">Participant / representative email<input type="email" value={d.contactEmail ?? ""} onChange={(e) => upD("contactEmail", e.target.value)} /></label>}
        <label className="pd-form-field">Private billing contact<input value={d.billingContact ?? ""} onChange={(e) => upD("billingContact", e.target.value)} /></label>
        <label className="pd-form-field">Coordinator / support contact<input value={d.coordinatorName ?? ""} onChange={(e) => upD("coordinatorName", e.target.value)} /></label>
        <label className="pd-form-field">Coordinator email<input type="email" value={d.coordinatorEmail ?? ""} onChange={(e) => upD("coordinatorEmail", e.target.value)} /></label>
      </div>
      <label className="pd-form-field">Service sourcing needs<textarea rows={2} value={d.serviceNeeds ?? ""} onChange={(e) => upD("serviceNeeds", e.target.value)} /></label>
      <label className="pd-form-field">Participant preferences<textarea rows={2} value={d.preferences ?? ""} onChange={(e) => upD("preferences", e.target.value)} /></label>
      <label className="pd-form-field">Approved support summary and source<textarea rows={2} value={d.supportSummary ?? ""} onChange={(e) => upD("supportSummary", e.target.value)} /></label>
      <label className="pd-checkline"><input type="checkbox" checked={form.sourcingAuthority} onChange={(e) => up("sourcingAuthority", e.target.checked)} />
        The participant or authorised person has given explicit sourcing authority. Plan management alone does not confer clinical or sourcing authority.</label>
      <p className="m-0 mb-2 text-sm font-semibold text-[#17181d]">Permissions to request</p>
      <div className="mb-2 grid gap-1 sm:grid-cols-2">
        {PM_PERMISSIONS.map((p) => (
          <label key={p.key} className="flex items-center gap-2 text-sm text-[#17181d]">
            <input type="checkbox" checked={form.permissions.includes(p.key)} disabled={p.key === "SOURCE" && !form.sourcingAuthority}
              onChange={(e) => up("permissions", e.target.checked ? [...form.permissions, p.key] : form.permissions.filter((x) => x !== p.key))} />
            {p.label}
          </label>
        ))}
      </div>
      <p className="m-0 text-xs text-[#69707e]">Staff can request permission changes but cannot approve their own access. Revocation or expiry removes private access and new sourcing.</p>
    </>
  );
}
