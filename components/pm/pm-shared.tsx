"use client";

// Plan Manager workspace building blocks (client guide, 5 Nov 2026).
import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";
import { Portal } from "@/components/ui/portal";
import { TermHelp } from "@/components/shared/TermHelp";

export const PM_PERMISSIONS: { key: string; label: string }[] = [
  { key: "VIEW", label: "View approved case and administration details" },
  { key: "SOURCE", label: "Post sourcing requests and invite professionals" },
  { key: "REVIEW_PROPOSE", label: "Review and propose provider options" },
  { key: "MESSAGE", label: "Message about authorised referrals" },
  { key: "SHARE_INFO", label: "Share necessary referral information with consent" },
  { key: "RECORD_OUTCOMES", label: "Record connection outcomes and close referrals" },
];
export const permLabel = (k: string) => PM_PERMISSIONS.find((p) => p.key === k)?.label ?? k;

export interface PmCaseRow {
  connectionId: string; connectionStatus: string; initiatedBy: string;
  participant: { id: string; name: string; suburb: string | null };
  caseId: string | null; permissionStatus: string; approvedPermissions: string[]; requestedPermissions: string[];
  fundingRoute: string | null; openReferrals: number; archived: boolean;
  managed?: boolean; needs?: string | null; authorityReviewAt?: string | null;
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
  participantShort: string | null; responses: number; newResponses: number; display: string; paused: boolean; closedReasonCategory?: string | null;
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

/** Plan Manager demo case form ("Connect an existing participant", "Add an authorised participant case", "Update participant case"). */
export type CaseMode = "existing" | "managed";
export const CASE_FUNDING = ["Plan-managed", "Mixed — confirm plan-managed component"];
export const CASE_AUTHORITY = ["Participant", "Nominee", "Guardian", "Authorised representative", "Parent / family representative"];
export interface CaseForm {
  name: string; contact: string; suburb: string; postcode: string; age: string; funding: string; authority: string; authoriser: string;
  coordinator: string; coordinatorEmail: string; billingContact: string; needs: string; preferences: string; supportSummary: string;
  permissions: string[]; authorityConfirmed: boolean; consent: boolean;
}
export const emptyCaseForm = (): CaseForm => ({
  name: "", contact: "", suburb: "", postcode: "", age: "Adult", funding: "Plan-managed", authority: "Participant", authoriser: "",
  coordinator: "", coordinatorEmail: "", billingContact: "", needs: "", preferences: "", supportSummary: "",
  permissions: PM_PERMISSIONS.map((p) => p.key), authorityConfirmed: false, consent: false,
});

/** The body the Backend case endpoints take (connect, managed, update). */
export function caseBody(f: CaseForm, mode: CaseMode) {
  const details: CaseDetails = { contactEmail: f.contact.trim() || undefined, postcode: f.postcode.trim(), ageGroup: f.age, coordinatorName: f.coordinator.trim(),
    coordinatorEmail: f.coordinatorEmail.trim() || undefined, billingContact: f.billingContact.trim(), serviceNeeds: f.needs.trim(), preferences: f.preferences.trim(), supportSummary: f.supportSummary.trim() };
  const managed = mode === "managed";
  const permissions = managed ? PM_PERMISSIONS.map((p) => p.key) : f.permissions;
  return {
    email: f.contact.trim(), preferredName: f.name.trim(), area: f.suburb.trim(), postcode: f.postcode.trim(), ageGroup: f.age, fundingRoute: f.funding,
    authorisingRole: managed ? f.authority : "Participant", authorisingPerson: managed ? f.authoriser.trim() : "",
    // Requesting "Post sourcing requests" records the sourcing authority the participant is asked to approve.
    sourcingAuthority: managed || permissions.includes("SOURCE"), permissions, authorityConfirmed: f.authorityConfirmed, consent: f.consent, details,
  };
}

/** What stops the demo form from saving, or null. */
export function caseFormError(f: CaseForm, mode: CaseMode, editing = false): string | null {
  if (!f.name.trim()) return "Enter the preferred name.";
  if (mode === "existing" && !editing && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.contact.trim())) return "Enter the participant or representative email.";
  if (!f.suburb.trim()) return "Enter the suburb.";
  if (!/^\d{4}$/.test(f.postcode.trim())) return "Enter a four-digit postcode.";
  if (mode === "managed" && !f.authoriser.trim()) return "Enter the authorising person.";
  if (mode === "existing" && f.permissions.length === 0) return "Choose at least one permission.";
  if (mode === "managed" && !f.authorityConfirmed) return "Confirm you have current, explicit authority.";
  if (!f.consent) return "Confirm the participant or authorised representative can review and withdraw access.";
  return null;
}

export function CaseFields({ form, set, mode }: { form: CaseForm; set: (f: CaseForm) => void; mode: CaseMode }) {
  const up = <K extends keyof CaseForm>(k: K, v: CaseForm[K]) => set({ ...form, [k]: v });
  const text = (k: keyof CaseForm, label: string, type = "text", required = false) => (
    <label className="pd-form-field">{label}{required ? " *" : ""}<input type={type} required={required} value={form[k] as string} onChange={(e) => up(k, e.target.value as never)} /></label>
  );
  const pick = (k: keyof CaseForm, label: string, options: string[]) => (
    <label className="pd-form-field">{label}<select value={form[k] as string} onChange={(e) => up(k, e.target.value as never)}>{options.map((o) => <option key={o}>{o}</option>)}</select><TermHelp text={`${label} ${options.join(" ")}`} /></label>
  );
  const area = (k: keyof CaseForm, label: string, hint?: string) => (
    <label className="pd-form-field">{label}<textarea rows={2} value={form[k] as string} onChange={(e) => up(k, e.target.value as never)} />{hint && <small className="font-normal text-[#69707e]">{hint}</small>}</label>
  );
  const check = (checked: boolean, onChange: (v: boolean) => void, label: string) => (
    <label className="pd-checkline"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />{label}</label>
  );
  return (
    <>
      <div className="grid gap-x-4 sm:grid-cols-2">
        {text("name", "Preferred name", "text", true)}
        {text("contact", "Participant / representative email", "email", mode === "existing")}
        {text("suburb", "Suburb", "text", true)}
        {text("postcode", "Postcode", "text", true)}
        {pick("age", "Age group", AGE_GROUPS)}
        {pick("funding", "Funding route", CASE_FUNDING)}
        {mode === "managed" && pick("authority", "Authority provided by", CASE_AUTHORITY)}
        {mode === "managed" && text("authoriser", "Authorising person", "text", true)}
        {text("coordinator", "Coordinator / support contact")}
        {text("coordinatorEmail", "Coordinator email", "email")}
        {text("billingContact", "Private billing contact", "email")}
        {area("needs", "Service sourcing needs")}
        {area("preferences", "Participant preferences")}
        {area("supportSummary", "Approved support summary and source", "Record participant/coordinator-provided capability needs. Do not create a clinical assessment.")}
      </div>
      {mode === "existing"
        ? PM_PERMISSIONS.map((p) => <div key={p.key}>{check(form.permissions.includes(p.key), (v) => up("permissions", v ? [...form.permissions, p.key] : form.permissions.filter((x) => x !== p.key)), p.label)}</div>)
        : check(form.authorityConfirmed, (v) => up("authorityConfirmed", v), "I have current, explicit authority for sourcing and the information recorded here.")}
      {check(form.consent, (v) => up("consent", v), "I understand that the participant or authorised representative can review and withdraw access.")}
    </>
  );
}
