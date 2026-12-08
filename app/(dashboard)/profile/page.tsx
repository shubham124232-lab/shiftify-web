"use client";

import { useState, useEffect, useRef, FormEvent } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { useAuthStore } from "@/lib/store/auth.store";
import { api } from "@/lib/api";
import { presignUpload, putFileToR2 } from "@/lib/api/profile";
import { PageHeader } from "@/components/dashboard/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { WorkspacePage, Panel, OutlineButton } from "@/components/coordinator/workspace-ui";
import { Button } from "@/components/ui/button";
import { UserRole } from "@/lib/types";
import { JOB_CATEGORIES } from "@/lib/constants/categories";
import { inp as twInp, lbl as twLbl } from "@/components/jobs/post/shared";
import { ParticipantProfilePage } from "@/components/participant/ParticipantAccountPages";
import { WorkerProfileSteps } from "@/components/worker/WorkerProfileSteps";
import { PmOrganisationProfile } from "@/components/pm/PmAccountPages";
import { PM_EXTRAS } from "@/lib/feature-flags";
import { AllDetails, type DetailsRole } from "@/components/profile/AllDetails";
import { AU_STATES } from "@/lib/constants/states";

// ─── helpers ──────────────────────────────────────────────────────────────────

const inp: React.CSSProperties = {
  width: "100%", height: 40, padding: "0 10px",
  border: "1.5px solid var(--td-border)", borderRadius: 8,
  fontSize: 14, outline: "none", background: "var(--td-white)", boxSizing: "border-box",
};
const lbl: React.CSSProperties = {
  display: "block", fontSize: 12, fontWeight: 600,
  color: "var(--td-dark-text-soft)", marginBottom: 4,
};
const row: React.CSSProperties = {
  display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: 14,
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={lbl}>{label}</label>
      {children}
    </div>
  );
}

function Textarea({ value, onChange, rows = 3, placeholder }: {
  value: string; onChange: (v: string) => void; rows?: number; placeholder?: string;
}) {
  return (
    <textarea
      value={value}
      onChange={e => onChange(e.target.value)}
      rows={rows}
      placeholder={placeholder}
      style={{ ...inp, height: "auto", padding: "8px 10px", resize: "vertical" }}
    />
  );
}

function TagToggleGroup({ label, options, value, onChange }: {
  label: string; options: string[]; value: string[]; onChange: (v: string[]) => void;
}) {
  return (
    <div>
      <label style={lbl}>{label}</label>
      <div className="flex flex-wrap gap-2">
        {options.map(opt => {
          const selected = value.includes(opt);
          return (
            <button key={opt} type="button"
              onClick={() => onChange(selected ? value.filter(v => v !== opt) : [...value, opt])}
              className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${
                selected ? "border-indigo-600 bg-indigo-50 text-indigo-700" : "border-slate-200 bg-white text-slate-600"
              }`}
            >
              {opt}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ProfileRoute() {
  const { activeRole, user } = useAuth();
  if (activeRole === "SUPPORT_WORKER" && user?.accountType !== "MANAGED") return <WorkerProfileSteps />;
  // Plan Manager demo "Organisation Profile".
  if (activeRole === "PLAN_MANAGER" && !PM_EXTRAS.legacyAccountPages) return <PmOrganisationProfile />;
  return activeRole === "PARTICIPANT" ? <ParticipantProfilePage /> : <ProfilePage />;
}

// Roles that have an "All details" panel (a managed Support Worker reaches this generic page).
const DETAILS_ROLES = { PROVIDER: 1, SUPPORT_WORKER: 1, COORDINATOR: 1, PARTICIPANT: 1, PLAN_MANAGER: 1 } satisfies Record<DetailsRole, 1>;

function ProfilePage() {
  const { user, activeRole, updateProfile } = useAuth();

  // ── Basic contact fields ──────────────────────────────────────────────────
  const [name,  setName]  = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [suburb, setSuburb] = useState("");
  const [username,      setUsername]      = useState<string | null>(null);
  // Participant extra fields (needed for 100% completion)
  const [preferredName,  setPreferredName]  = useState("");
  const [primaryDisability, setPrimaryDisability] = useState("");
  const [fundingType,    setFundingType]    = useState<string>("");
  const [emergencyName,  setEmergencyName]  = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [emergencyRel,   setEmergencyRel]   = useState("");

  // ── Role-specific fields ──────────────────────────────────────────────────
  const [bio,            setBio]            = useState("");
  const [businessName,   setBusinessName]   = useState("");
  const [abn,            setAbn]            = useState("");
  const [ndisRegistered, setNdisRegistered] = useState(false);
  const [ndisNumber,     setNdisNumber]     = useState("");
  // Part B: self-declared NDIS registration (supports + expiry), saved only with the declaration tick.
  const [registeredSupports, setRegisteredSupports] = useState<string[]>([]);
  const [registrationExpiry, setRegistrationExpiry] = useState("");
  const [registrationDeclared, setRegistrationDeclared] = useState(false);
  const [acceptingClients, setAcceptingClients] = useState(true);
  const [servicesOffered, setServicesOffered] = useState<string[]>([]);

  // Worker-only visibility controls (SW doc §2-3 Window 14)

  // Worker-only introduction (Window 6), boundaries (Window 13), travel (Window 11),
  // rate breakdown / meet-and-greet (Window 12), document visibility (Window 9)

  // Coordinator-only fields (SC-A05/A08 + capacity/availability)
  const [roleType,               setRoleType]               = useState("");
  const [organisationRole,       setOrganisationRole]       = useState("");
  const [preferredContactMethod, setPreferredContactMethod] = useState("");
  const [currentCapacityStatus,  setCurrentCapacityStatus]  = useState("");
  const [availabilityType,       setAvailabilityType]       = useState("");
  const [maxParticipantLoad,     setMaxParticipantLoad]     = useState("");
  const [orgInviteCode,          setOrgInviteCode]          = useState<string | null>(null);
  // Demo "Professional profile" fields
  const [postcode,       setPostcode]       = useState("");
  const [stateAu,        setStateAu]        = useState("");
  const [coordLevel,     setCoordLevel]     = useState("");
  const [languagesText,  setLanguagesText]  = useState("");
  const [serviceMode,    setServiceMode]    = useState("");
  const [previewOpen,    setPreviewOpen]    = useState(false);
  const [detailsKey,     setDetailsKey]     = useState(0);
  const [acceptingEnq,   setAcceptingEnq]   = useState(true);
  const [generatingCode,         setGeneratingCode]         = useState(false);

  // ── Avatar ────────────────────────────────────────────────────────────────
  const [avatarUrl,      setAvatarUrl]      = useState<string | null>(null);
  const [uploading,      setUploading]      = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // ── Phone verification state ──────────────────────────────────────────────
  const [phoneVerified,  setPhoneVerified]  = useState(false);
  const [verifyStep,     setVerifyStep]     = useState<"idle" | "sent" | "done">("idle");
  const [otpCode,        setOtpCode]        = useState("");
  const [otpSending,     setOtpSending]     = useState(false);
  const [otpConfirming,  setOtpConfirming]  = useState(false);
  const [otpError,       setOtpError]       = useState<string | null>(null);
  const [otpDevCode,     setOtpDevCode]     = useState<string | null>(null);

  // ── UI state ──────────────────────────────────────────────────────────────
  const [saving,     setSaving]     = useState(false);
  const [pageLoading,setPageLoading] = useState(true);
  const [error,      setError]      = useState<string | null>(null);
  const [success,    setSuccess]    = useState(false);
  const [profile,    setProfile]    = useState<any>(null);
  const [completion, setCompletion] = useState<number>(0);
  const [completionMissing, setCompletionMissing] = useState<string[]>([]);

  useEffect(() => {
    // Guard lives inside the effect — fires on every mount and activeRole change,
    // not gated on the `user` object reference (which stays stable after login
    // and would prevent a fresh fetch after wizard completion).
    if (!user) return;
    setName(user.name ?? "");
    setEmail((user as any).email ?? "");
    setPhone((user as any).phone ?? "");
    setAvatarUrl((user as any).avatarUrl ?? null);
    setPhoneVerified(!!(user as any).phoneVerified);

    // Load full user (includes embedded role profile)
    api.get<{ user: any; profileCompletion: number; completionMissing: string[] }>("/users/me")
      .then(res => {
        const u = res.user;
        if (
          u.name !== user.name ||
          u.email !== user.email ||
          u.phone !== user.phone ||
          u.avatarUrl !== (user as any).avatarUrl ||
          u.status !== user.status
        ) {
          updateProfile(u);
        }
        setName(u.name ?? "");
        setEmail(u.email ?? "");
        setPhone(u.phone ?? "");
        setAvatarUrl(u.avatarUrl ?? null);
        setCompletion(res.profileCompletion ?? 0);
        setCompletionMissing(res.completionMissing ?? []);
        setPhoneVerified(!!u.phoneVerified);
        // Pick profile for the current active role only (multi-role users have multiple profiles)
        const profileByRole: Record<string, any> = {
          SUPPORT_WORKER: u.workerProfile,
          PROVIDER:       u.providerProfile,
          COORDINATOR:    u.coordinatorProfile,
          PLAN_MANAGER:   u.planManagerProfile,
          PARTICIPANT:    u.participantProfile,
        };
        const p = profileByRole[activeRole ?? ""] ?? {};
        setProfile(p);
        setBio(p.bio ?? "");
        // Coordinator stores org name under organisationName; others use businessName
        setBusinessName(p.businessName ?? p.organisationName ?? "");
        setAbn(p.abn ?? "");
        setNdisRegistered(p.ndisRegistered ?? false);
        setNdisNumber(p.ndisNumber ?? "");
        setRegisteredSupports(Array.isArray(p.registeredSupports) ? p.registeredSupports : []);
        setRegistrationExpiry(p.registrationExpiryDate ? String(p.registrationExpiryDate).slice(0, 10) : "");
        setRegistrationDeclared(!!p.registrationDeclaredAt);
        // Suburb lives on base user for all roles
        setSuburb((u as any).defaultSuburb ?? "");
        setUsername((u as any).username ?? null);
        setAcceptingClients(p.acceptingClients ?? true);
        // Participant extra fields
        setPreferredName(p.preferredName ?? "");
        setPrimaryDisability(p.primaryDisability ?? "");
        setFundingType(p.fundingManagementType ?? "");
        setEmergencyName(p.emergencyContactName ?? "");
        setEmergencyPhone(p.emergencyContactPhone ?? "");
        setEmergencyRel(p.emergencyContactRelationship ?? "");
        // Workers: servicesOffered  Providers: coreServices
        setServicesOffered(p.servicesOffered ?? p.coreServices ?? []);
        // Coordinator-only fields
        setRoleType(p.roleType ?? "");
        setOrganisationRole(p.organisationRole ?? "");
        setPreferredContactMethod(p.preferredContactMethod ?? "");
        setCurrentCapacityStatus(p.currentCapacityStatus ?? "");
        setAvailabilityType(p.availabilityType ?? "");
        setMaxParticipantLoad(p.maxParticipantLoad != null ? String(p.maxParticipantLoad) : "");
        setOrgInviteCode(p.orgInviteCode ?? null);
        setPostcode((u as any).defaultPostcode ?? "");
        setStateAu((u as any).defaultState ?? "");
        setCoordLevel(Array.isArray(p.supportCoordinationLevel) ? (p.supportCoordinationLevel[0] ?? "") : "");
        setLanguagesText(Array.isArray(p.languages) ? p.languages.join(", ") : "");
        setServiceMode(p.serviceMode ?? "");
        setAcceptingEnq(p.isPubliclyListed ?? true);
      })
      .catch(() => {})
      .finally(() => setPageLoading(false));
  }, [activeRole]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Avatar upload ──────────────────────────────────────────────────────────
  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const presign = await presignUpload("avatars", file.name, file.type);
      await putFileToR2(presign.uploadUrl, file);
      await api.patch("/users/me", { avatarUrl: presign.publicUrl });
      setAvatarUrl(presign.publicUrl);
      updateProfile({ avatarUrl: presign.publicUrl } as any);
      // Photo counts toward profile completion — keep the gate in sync,
      // same as the profile-save and document-save paths.
      useAuthStore.getState().refreshGateStatus();
    } catch {
      setError("Avatar upload failed.");
    } finally {
      setUploading(false);
    }
  }

  // ── Save ──────────────────────────────────────────────────────────────────
  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(false);
    // Role → profile endpoint path
    const ROLE_PROFILE_PATH: Partial<Record<UserRole, string>> = {
      [UserRole.SUPPORT_WORKER]: "worker",
      [UserRole.PROVIDER]:       "provider",
      [UserRole.COORDINATOR]:    "coordinator",
      [UserRole.PLAN_MANAGER]:   "plan-manager",
      [UserRole.PARTICIPANT]:    "participant",
    };

    try {
      // Update base user — only send non-empty values
      const base = await api.patch<{ user: any }>("/users/me", {
        name:          name.trim()   || undefined,
        phone:         phone.trim()  || undefined,
        defaultSuburb: suburb.trim() || undefined,
        ...(activeRole === UserRole.COORDINATOR ? {
          defaultPostcode: postcode.trim() || undefined,
          defaultState:    stateAu || undefined,
        } : {}),
      });
      updateProfile(base.user);

      // Update role profile
      const profilePayload: Record<string, any> = {};
      if (activeRole === UserRole.PROVIDER) {
        profilePayload.businessName   = businessName || undefined;
        profilePayload.abn            = abn || undefined;
        profilePayload.ndisRegistered = ndisRegistered;
        profilePayload.coreServices   = servicesOffered;
        profilePayload.registeredSupports     = ndisRegistered ? registeredSupports : [];
        profilePayload.registrationExpiryDate = ndisRegistered && registrationExpiry ? registrationExpiry : null;
        profilePayload.registrationDeclaration = registrationDeclared;
      } else if (activeRole === UserRole.COORDINATOR) {
        // coordinator schema uses organisationName, not businessName
        profilePayload.organisationName       = businessName || undefined;
        profilePayload.abn                    = abn || undefined;
        profilePayload.bio                    = bio || undefined;
        profilePayload.organisationRole       = organisationRole || undefined;
        profilePayload.preferredContactMethod = preferredContactMethod || undefined;
        profilePayload.currentCapacityStatus  = currentCapacityStatus || undefined;
        profilePayload.availabilityType       = availabilityType || undefined;
        profilePayload.maxParticipantLoad     = maxParticipantLoad ? Number(maxParticipantLoad) : undefined;
        profilePayload.roleType               = roleType || undefined;
        profilePayload.supportCoordinationLevel = coordLevel ? [coordLevel] : undefined;
        profilePayload.languages              = languagesText.split(",").map((l) => l.trim()).filter(Boolean);
        profilePayload.serviceMode            = serviceMode || undefined;
        profilePayload.isPubliclyListed       = acceptingEnq;
      } else if (activeRole === UserRole.PLAN_MANAGER) {
        profilePayload.businessName     = businessName || undefined;
        profilePayload.abn              = abn || undefined;
        profilePayload.acceptingClients = acceptingClients;
      } else if (activeRole === UserRole.PARTICIPANT) {
        profilePayload.ndisNumber                    = ndisNumber || undefined;
        profilePayload.preferredName                 = preferredName || undefined;
        profilePayload.primaryDisability             = primaryDisability || undefined;
        profilePayload.fundingManagementType         = fundingType || undefined;
        profilePayload.emergencyContactName          = emergencyName || undefined;
        profilePayload.emergencyContactPhone         = emergencyPhone || undefined;
        profilePayload.emergencyContactRelationship  = emergencyRel || undefined;
      }
      const rolePath = ROLE_PROFILE_PATH[activeRole as UserRole];
      if (rolePath && Object.keys(profilePayload).length > 0) {
        await api.post(`/users/me/profile/${rolePath}`, profilePayload);
      }

      // Re-fetch profileCompletion/marketplaceMissing now that both saves are in —
      // otherwise AppLayout's gate keeps reading pre-save values and bounces the
      // user straight back here even though the profile is now complete. Also
      // updates this page's own completion bar (local state, not the auth store)
      // from the same response — no second /users/me round trip, and a failure
      // here (it never throws) can't mask an already-successful save.
      const gate = await useAuthStore.getState().refreshGateStatus();
      if (gate) {
        setCompletion(gate.profileCompletion ?? 0);
        setCompletionMissing(gate.completionMissing);
      }

      setSuccess(true);
      setDetailsKey((n) => n + 1);
    } catch (err: any) {
      setError(err?.message ?? "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerateInviteCode() {
    setGeneratingCode(true);
    try {
      const res = await api.post<{ profile: { orgInviteCode: string | null } }>("/users/me/profile/coordinator/invite-code", {});
      setOrgInviteCode(res.profile.orgInviteCode ?? null);
    } catch (err: any) { setError(err?.message ?? "Failed to generate invite code."); }
    finally { setGeneratingCode(false); }
  }

  function toggleService(val: string) {
    setServicesOffered(prev =>
      prev.includes(val) ? prev.filter(v => v !== val) : [...prev, val]
    );
  }

  // ── Phone OTP handlers ────────────────────────────────────────────────────
  async function handleSendOtp() {
    if (!phone.trim()) { setOtpError("Please enter a phone number first."); return; }
    setOtpSending(true); setOtpError(null);
    try {
      // Save phone to user first so backend can send OTP to it
      await api.patch("/users/me", { phone: phone.trim() });
      const res = await api.post<{ _dev_code?: string }>("/auth/verify/request", { channel: "phone" });
      setVerifyStep("sent");
      if (res._dev_code) setOtpDevCode(res._dev_code);
    } catch (err: any) { setOtpError(err?.message ?? "Failed to send code."); }
    finally { setOtpSending(false); }
  }

  async function handleConfirmOtp() {
    if (!otpCode.trim()) return;
    setOtpConfirming(true); setOtpError(null);
    try {
      await api.post("/auth/verify/confirm", { channel: "phone", code: otpCode.trim() });
      setPhoneVerified(true);
      useAuthStore.getState().markPhoneVerified();
      // marketplaceMissing's "Verify your phone number" item is backend-derived —
      // markPhoneVerified only updates the local flag, so re-fetch to clear it.
      useAuthStore.getState().refreshGateStatus();
      setVerifyStep("done");
      setOtpCode("");
    } catch (err: any) { setOtpError(err?.message ?? "Incorrect code."); }
    finally { setOtpConfirming(false); }
  }

  if (!user) return null;

  const initials = (name || user.name || "User").split(" ").filter(Boolean).map((w: string) => w[0]).join("").slice(0, 2).toUpperCase();

  if (pageLoading && activeRole === UserRole.COORDINATOR) {
    return (
      <WorkspacePage title="My Profile" description="Your Support Coordination profile and professional details.">
        <Panel><p className="py-10 text-center text-sm text-slate-500">Loading…</p></Panel>
      </WorkspacePage>
    );
  }
  if (pageLoading) {
    return (
      <>
        <PageHeader title="My Profile" description="Update your contact details and role information." />
        <div style={{ maxWidth: 720, margin: "0 auto", padding: "32px 20px", display: "flex", flexDirection: "column", gap: 20 }}>
          {[1,2,3].map(i => (
            <div key={i} style={{ background: "var(--td-white)", border: "1px solid var(--td-border)", borderRadius: 12, padding: 24 }}>
              <div style={{ height: 16, width: "30%", background: "var(--td-grey)", borderRadius: 6, marginBottom: 20, animation: "pulse 1.5s ease-in-out infinite" }} />
              {[1,2].map(j => (
                <div key={j} style={{ marginBottom: 14 }}>
                  <div style={{ height: 10, width: "20%", background: "var(--td-grey)", borderRadius: 4, marginBottom: 6 }} />
                  <div style={{ height: 40, background: "var(--td-grey-tint)", borderRadius: 8, border: "1px solid var(--td-border)" }} />
                </div>
              ))}
            </div>
          ))}
        </div>
      </>
    );
  }

  const form = (
        <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 24 }}>


          {activeRole === UserRole.COORDINATOR && (
            <div className="rounded-xl border border-[#e4e6ed] bg-white">
              <div className="border-b border-[#e4e6ed] px-6 py-4"><h2 className="m-0 text-base font-semibold text-[#17181d]">Professional profile</h2></div>
              <div className="grid grid-cols-1 gap-x-6 gap-y-4 p-6 md:grid-cols-2 [&_label]:!mb-1.5 [&_label]:!text-[13px] [&_label]:!font-medium [&_label]:!text-[#17181d]">
                <Field label="Full name *"><input className={twInp} value={name} onChange={e => setName(e.target.value)} /></Field>
                <Field label="Work email *"><div className={`${twInp} flex items-center bg-slate-50 text-slate-600`}>{email || "—"}</div></Field>
                <Field label="Work setup">
                  <select className={twInp} value={roleType} onChange={e => setRoleType(e.target.value)}>
                    <option value="">Select…</option>
                    <option value="INDEPENDENT">Independent Support Coordinator</option>
                    <option value="SC_ORGANISATION">Support Coordination organisation</option>
                    <option value="NDIS_PROVIDER">NDIS provider</option>
                    <option value="OTHER_ORGANISATION">Other organisation</option>
                  </select>
                </Field>
                <Field label="Organisation name"><input className={twInp} value={businessName} onChange={e => setBusinessName(e.target.value)} /></Field>
                <Field label="Coordination level">
                  <select className={twInp} value={coordLevel} onChange={e => setCoordLevel(e.target.value)}>
                    <option value="">Select…</option>
                    <option value="SUPPORT_CONNECTION">Level 1 — Support Connection</option>
                    <option value="SUPPORT_COORDINATION">Level 2 — Support Coordination</option>
                    <option value="SPECIALIST_SUPPORT_COORD">Level 3 — Specialist Support Coordination</option>
                  </select>
                </Field>
                <Field label="Suburb *"><input className={twInp} value={suburb} onChange={e => setSuburb(e.target.value)} /></Field>
                <Field label="Postcode *"><input className={twInp} value={postcode} onChange={e => setPostcode(e.target.value)} maxLength={4} /></Field>
                <Field label="State / territory">
                  <select className={twInp} value={stateAu} onChange={e => setStateAu(e.target.value)}>
                    <option value="">Select…</option>
                    {AU_STATES.map((st) => <option key={st} value={st}>{st}</option>)}
                  </select>
                </Field>
                <Field label="Languages"><input className={twInp} value={languagesText} onChange={e => setLanguagesText(e.target.value)} placeholder="English, Hindi" /></Field>
                <Field label="Delivery">
                  <select className={twInp} value={serviceMode} onChange={e => setServiceMode(e.target.value)}>
                    <option value="">Select…</option>
                    <option value="IN_PERSON">In person</option>
                    <option value="TELEHEALTH">Online</option>
                    <option value="PHONE">Phone</option>
                    <option value="HYBRID">In person and online</option>
                  </select>
                </Field>
                <div className="md:col-span-2">
                  <Field label="Professional introduction"><Textarea value={bio} onChange={setBio} placeholder="Helping participants find the right support…" /></Field>
                </div>
                <label className="flex items-center gap-2 text-[13px] text-[#17181d] md:col-span-2">
                  <input type="checkbox" checked={acceptingEnq} onChange={e => setAcceptingEnq(e.target.checked)} />
                  Accepting enquiries from new participants
                </label>
              </div>
              <div className="border-t border-[#e4e6ed] px-6 py-4">
                <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save profile"}</Button>
                {success && <span className="ml-3 text-[13px] text-slate-600">Saved successfully</span>}
                {error && <span className="ml-3 text-[13px] text-[var(--td-pink)]">{error}</span>}
              </div>
              <div className="border-t border-[#e4e6ed] px-6 pt-4"><h2 className="m-0 text-base font-semibold text-[#17181d]">Verification &amp; compliance</h2></div>
            </div>
          )}

          {/* Profile completion bar */}
          {completion > 0 && (
            <div style={{ background: "var(--td-white)", borderRadius: 12, padding: "16px 20px", border: "1.5px solid var(--td-border)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: "var(--td-dark-text-soft)" }}>Profile completion</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: completion >= 80 ? "var(--td-dark-text-soft)" : "var(--td-muted-dark)" }}>{completion}%</span>
              </div>
              <div style={{ height: 6, borderRadius: 6, background: "var(--td-border)" }}>
                <div style={{ height: 6, borderRadius: 6, width: `${completion}%`, background: completion >= 80 ? "var(--td-dark-text-soft)" : "var(--td-muted-dark)", transition: "width 0.3s" }} />
              </div>
              {completionMissing.length > 0 && (
                <ul style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--td-grey)", display: "flex", flexDirection: "column", gap: 6 }}>
                  {completionMissing.map((label) => (
                    <li key={label} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--td-muted-dark)" }}>
                      <span style={{ width: 14, height: 14, borderRadius: 4, border: "1.5px solid var(--td-border-hard)", flexShrink: 0 }} />
                      {label}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Avatar */}
          <Card>
            <CardHeader><CardTitle>Photo</CardTitle></CardHeader>
            <CardContent>
              <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
                <div
                  onClick={() => fileRef.current?.click()}
                  style={{
                    width: 80, height: 80, borderRadius: "50%", cursor: "pointer",
                    background: avatarUrl ? "transparent" : "var(--clr-primary, var(--td-pink))",
                    border: "3px solid var(--td-border)", overflow: "hidden",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 28, fontWeight: 700, color: "var(--td-white)",
                  }}
                >
                  {avatarUrl
                    ? <img src={avatarUrl} alt="avatar" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    : initials}
                </div>
                <div>
                  <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={uploading}>
                    {uploading ? "Uploading..." : "Change photo"}
                  </Button>
                  <p style={{ fontSize: 12, color: "var(--td-muted)", marginTop: 6 }}>JPG or PNG, max 5 MB</p>
                </div>
                <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={handleAvatarChange} />
              </div>
            </CardContent>
          </Card>

          {/* Contact */}
          <Card>
            <CardHeader><CardTitle>Contact details</CardTitle></CardHeader>
            <CardContent style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {activeRole !== UserRole.COORDINATOR && (
              <Field label="Full name">
                <input style={inp} value={name} onChange={e => setName(e.target.value)} placeholder="Jane Smith" />
              </Field>)}
              {(username !== null) && (
                <Field label="Username">
                  <div style={{ ...inp, display: 'flex', alignItems: 'center', background: 'var(--td-grey-tint)', color: 'var(--td-dark-text-soft)', cursor: 'default', userSelect: 'all' as const }}>
                    {username || '—'}
                  </div>
                </Field>
              )}
              <div style={row}>
                <Field label="Email">
                  <div style={{ ...inp, display: 'flex', alignItems: 'center', background: 'var(--td-grey-tint)', color: 'var(--td-dark-text-soft)', cursor: 'default', userSelect: 'all' as const }}>
                    {email || '—'}
                  </div>
                </Field>
                <div>
                  <label style={lbl}>Phone</label>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <input style={{ ...inp, flex: 1 }} type="tel" value={phone} onChange={e => { setPhone(e.target.value); setVerifyStep("idle"); }} placeholder="+61 4xx xxx xxx" />
                    {phoneVerified ? (
                      <span style={{ fontSize: 12, fontWeight: 700, color: "var(--td-dark-text-soft)", whiteSpace: "nowrap" }}>✓ Verified</span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleSendOtp}
                        disabled={otpSending || verifyStep === "sent"}
                        style={{ height: 40, padding: "0 14px", background: "var(--td-pink)", color: "var(--td-white)", border: "none", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap", opacity: otpSending ? 0.7 : 1 }}
                      >
                        {otpSending ? "Sending…" : verifyStep === "sent" ? "Code sent" : "Verify phone"}
                      </button>
                    )}
                  </div>
                  {verifyStep === "sent" && !phoneVerified && otpDevCode && (
                    <div style={{ background: 'var(--td-grey)', border: '1px solid var(--td-border-hard)', borderRadius: 8, padding: '8px 12px', fontSize: 12, color: 'var(--td-ink-700)', marginTop: 8 }}>
                      <span style={{ fontWeight: 700 }}>Dev OTP: </span>
                      <span style={{ fontFamily: 'monospace', fontWeight: 700, letterSpacing: 2 }}>{otpDevCode}</span>
                    </div>
                  )}
                  {verifyStep === "sent" && !phoneVerified && (
                    <div style={{ marginTop: 10, display: "flex", gap: 8, alignItems: "center" }}>
                      <input
                        style={{ ...inp, width: 140 }}
                        value={otpCode}
                        onChange={e => setOtpCode(e.target.value)}
                        placeholder="6-digit code"
                        maxLength={6}
                      />
                      <button
                        type="button"
                        onClick={handleConfirmOtp}
                        disabled={otpConfirming || otpCode.length < 6}
                        style={{ height: 40, padding: "0 14px", background: "var(--td-ink-800)", color: "var(--td-white)", border: "none", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer", opacity: otpConfirming ? 0.7 : 1 }}
                      >
                        {otpConfirming ? "Verifying…" : "Confirm"}
                      </button>
                      <button type="button" onClick={handleSendOtp} style={{ fontSize: 12, color: "var(--td-pink)", background: "none", border: "none", cursor: "pointer" }}>
                        Resend
                      </button>
                    </div>
                  )}
                  {otpError && <p style={{ fontSize: 12, color: "var(--td-pink-hover)", marginTop: 6 }}>{otpError}</p>}
                  {!phoneVerified && verifyStep !== "sent" && (
                    <p style={{ fontSize: 12, color: "var(--td-muted-dark)", marginTop: 6 }}>⚠ Phone not verified — required to post support requests.</p>
                  )}
                </div>
              </div>
              {activeRole !== UserRole.COORDINATOR && (
              <Field label="Default suburb">
                <input style={inp} value={suburb} onChange={e => setSuburb(e.target.value)} placeholder="e.g. Parramatta" />
              </Field>)}
            </CardContent>
          </Card>

          {/* Role-specific fields */}
          {activeRole === UserRole.SUPPORT_WORKER && (
            <Card>
              <CardHeader><CardTitle>Your Support Worker profile</CardTitle></CardHeader>
              <CardContent className="flex flex-col gap-3">
                <p className="text-sm text-slate-600">
                  Services, documents, rates, travel, boundaries and who can find you are set once in the profile builder, so you are not asked again on each request.
                </p>
                <div>
                  <Link href="/profile/build" className="btn-shiftify inline-flex items-center no-underline">Open profile builder</Link>
                </div>
              </CardContent>
            </Card>
          )}

          {activeRole === UserRole.COORDINATOR && (
            <Card>
              <CardHeader><CardTitle>Availability & capacity</CardTitle></CardHeader>
              <CardContent className="flex flex-col gap-3.5">
                <Field label="Current capacity status">
                  <select className={twInp} value={currentCapacityStatus} onChange={e => setCurrentCapacityStatus(e.target.value)}>
                    <option value="">Select…</option>
                    <option value="ACCEPTING">Accepting new participants</option>
                    <option value="LIMITED">Limited availability</option>
                    <option value="WAITLIST_ONLY">Waitlist only</option>
                    <option value="NOT_ACCEPTING">Not accepting</option>
                  </select>
                </Field>
                <div className="grid grid-cols-2 gap-3.5">
                  <Field label="Availability type">
                    <select className={twInp} value={availabilityType} onChange={e => setAvailabilityType(e.target.value)}>
                      <option value="">Select…</option>
                      <option value="BUSINESS_HOURS">Business hours</option>
                      <option value="FLEXIBLE">Flexible</option>
                      <option value="EMERGENCY_AVAILABLE">Short-notice availability</option>
                    </select>
                  </Field>
                  <Field label="Maximum participant load">
                    <input className={twInp} type="number" min={0} max={200} value={maxParticipantLoad}
                      onChange={e => setMaxParticipantLoad(e.target.value)} placeholder="e.g. 20" />
                  </Field>
                </div>
              </CardContent>
            </Card>
          )}

          {activeRole === UserRole.PARTICIPANT && (
            <>
              <Card>
                <CardHeader><CardTitle>NDIS details</CardTitle></CardHeader>
                <CardContent style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <Field label="NDIS number">
                    <input style={inp} value={ndisNumber} onChange={e => setNdisNumber(e.target.value)} placeholder="43 000 000 00" />
                  </Field>
                  <Field label="Preferred name">
                    <input style={inp} value={preferredName} onChange={e => setPreferredName(e.target.value)} placeholder="e.g. Alex" />
                  </Field>
                  <Field label="Primary disability">
                    <input style={inp} value={primaryDisability} onChange={e => setPrimaryDisability(e.target.value)} placeholder="e.g. Autism Spectrum Disorder" />
                  </Field>
                  <Field label="Funding management type">
                    <select style={inp} value={fundingType} onChange={e => setFundingType(e.target.value)}>
                      <option value="">Select…</option>
                      <option value="SELF_MANAGED">Self-managed</option>
                      <option value="PLAN_MANAGED">Plan-managed</option>
                      <option value="NDIA_MANAGED">NDIA-managed</option>
                    </select>
                  </Field>
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle>Emergency contact</CardTitle></CardHeader>
                <CardContent style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <Field label="Contact name">
                    <input style={inp} value={emergencyName} onChange={e => setEmergencyName(e.target.value)} placeholder="e.g. Jane Smith" />
                  </Field>
                  <div style={row}>
                    <Field label="Contact phone">
                      <input style={inp} value={emergencyPhone} onChange={e => setEmergencyPhone(e.target.value)} placeholder="+61 4xx xxx xxx" />
                    </Field>
                    <Field label="Relationship">
                      <input style={inp} value={emergencyRel} onChange={e => setEmergencyRel(e.target.value)} placeholder="e.g. Parent, Carer" />
                    </Field>
                  </div>
                </CardContent>
              </Card>
            </>
          )}

          {activeRole === UserRole.PROVIDER && (
            <Card>
              <CardHeader><CardTitle>Services offered</CardTitle></CardHeader>
              <CardContent>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {JOB_CATEGORIES.map(cat => {
                    const selected = servicesOffered.includes(cat.value);
                    return (
                      <button
                        key={cat.value}
                        type="button"
                        onClick={() => toggleService(cat.value)}
                        style={{
                          padding: "6px 12px", borderRadius: 20, fontSize: 12, fontWeight: 600, cursor: "pointer",
                          border: selected ? "2px solid var(--td-pink)" : "1.5px solid var(--td-border)",
                          background: selected ? "rgba(183,37,88,0.08)" : "var(--td-white)",
                          color: selected ? "var(--td-pink)" : "var(--td-muted-dark)",
                        }}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {(activeRole === UserRole.PROVIDER || activeRole === UserRole.COORDINATOR || activeRole === UserRole.PLAN_MANAGER) && (
            <Card>
              <CardHeader><CardTitle>Business details</CardTitle></CardHeader>
              <CardContent style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <Field label={activeRole === UserRole.COORDINATOR ? "Organisation name" : "Business name"}>
                  <input style={inp} value={businessName} onChange={e => setBusinessName(e.target.value)}
                    placeholder={activeRole === UserRole.COORDINATOR ? "e.g. Sunrise Coordination" : "Sunrise Care Pty Ltd"} />
                </Field>
                <Field label="ABN">
                  <input style={inp} value={abn} onChange={e => setAbn(e.target.value)} placeholder="12 345 678 901" />
                </Field>
                {activeRole === UserRole.PROVIDER && (
                  <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13, cursor: "pointer" }}>
                    <input type="checkbox" checked={ndisRegistered} onChange={e => setNdisRegistered(e.target.checked)} />
                    NDIS registered provider
                  </label>
                )}
                {activeRole === UserRole.PROVIDER && ndisRegistered && (
                  <>
                    <Field label="NDIS registered supports (self-declared)">
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                        {JOB_CATEGORIES.map(c => (
                          <label key={c.value} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
                            <input type="checkbox" checked={registeredSupports.includes(c.value)}
                              onChange={e => setRegisteredSupports(s => e.target.checked ? [...s, c.value] : s.filter(v => v !== c.value))} />
                            {c.label}
                          </label>
                        ))}
                      </div>
                    </Field>
                    <Field label="Registration expiry date (if any)">
                      <input type="date" style={inp} value={registrationExpiry} onChange={e => setRegistrationExpiry(e.target.value)} />
                    </Field>
                    <label style={{ display: "flex", alignItems: "flex-start", gap: 10, fontSize: 13, cursor: "pointer" }}>
                      <input type="checkbox" checked={registrationDeclared} onChange={e => setRegistrationDeclared(e.target.checked)} />
                      I confirm this registration information is accurate and current.
                    </label>
                  </>
                )}
                {activeRole === UserRole.PLAN_MANAGER && (
                  <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13, cursor: "pointer" }}>
                    <input type="checkbox" checked={acceptingClients} onChange={e => setAcceptingClients(e.target.checked)} />
                    Currently accepting new clients
                  </label>
                )}
                {activeRole === UserRole.COORDINATOR && (
                  <>
                    <div className="grid grid-cols-2 gap-3.5">
                      <div>
                        <label className={twLbl}>Coordinator type</label>
                        <div className="h-10 flex items-center px-2.5 rounded-lg bg-slate-50 text-slate-600 text-sm">
                          {{ INDEPENDENT: "Independent", SC_ORGANISATION: "SC Organisation", NDIS_PROVIDER: "NDIS Provider", OTHER_ORGANISATION: "Other Organisation" }[roleType] ?? "—"}
                        </div>
                      </div>
                      <Field label="Your role in the organisation">
                        <input className={twInp} value={organisationRole} onChange={e => setOrganisationRole(e.target.value)} placeholder="e.g. Senior Support Coordinator" />
                      </Field>
                    </div>
                    <Field label="Preferred contact method">
                      <select className={twInp} value={preferredContactMethod} onChange={e => setPreferredContactMethod(e.target.value)}>
                        <option value="">Select…</option>
                        <option value="EMAIL">Email</option>
                        <option value="PHONE">Phone call</option>
                        <option value="SMS">SMS</option>
                        <option value="PLATFORM_MESSAGE">Platform message</option>
                      </select>
                    </Field>
                    {roleType && roleType !== "INDEPENDENT" && (
                      <div>
                        <label className={twLbl}>Team invitation code</label>
                        {orgInviteCode ? (
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-sm px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 tracking-widest">{orgInviteCode}</span>
                            <span className="text-xs text-slate-400">Share this with colleagues joining your organisation.</span>
                          </div>
                        ) : (
                          <Button type="button" variant="outline" size="sm" onClick={handleGenerateInviteCode} disabled={generatingCode}>
                            {generatingCode ? "Generating…" : "Generate invite code"}
                          </Button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          )}

            {/* Edit full profile link */}
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <Link href="/profile/edit" style={{ fontSize: 13, color: "var(--clr-primary)", textDecoration: "none", display: "flex", alignItems: "center", gap: 4 }}>
                Edit full profile <i className="bi bi-arrow-right" />
              </Link>
            </div>

            {/* Save button */}
            <div style={{ display: "flex", gap: 12, justifyContent: "flex-start" }}>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save profile"}
              </Button>
              {success && (
                <span style={{ fontSize: 13, color: "var(--td-dark-text-soft)", display: "flex", alignItems: "center", gap: 6 }}>
                  <i className="bi bi-check-circle-fill" /> Saved successfully
                </span>
              )}
              {error && (
                <span style={{ fontSize: 13, color: "var(--td-pink)" }}>{error}</span>
              )}
            </div>
          </form>
  );

  // Support Coordinator workspace frame: the same form, with participant enquiries alongside.
  if (activeRole === UserRole.COORDINATOR) {
    return (
      <WorkspacePage
        title="My Profile"
        description="Your Support Coordination profile and professional details."
        actions={<OutlineButton onClick={() => setPreviewOpen(true)}>Preview public profile</OutlineButton>}
      >
        {previewOpen && (
          <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/40 p-4" onClick={() => setPreviewOpen(false)}>
            <div className="w-full max-w-md rounded-xl border border-[#e4e6ed] bg-white p-6" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-base font-semibold text-slate-900">Public coordinator profile</h3>
                <button type="button" aria-label="Close" className="text-xl leading-none text-slate-500" onClick={() => setPreviewOpen(false)}>×</button>
              </div>
              <p className="mt-4 text-lg font-semibold text-slate-900">{name || user.name}</p>
              {businessName && <p className="text-sm text-slate-600">{businessName}</p>}
              {coordLevel && <p className="text-sm text-slate-600">{{ SUPPORT_CONNECTION: "Level 1 — Support Connection", SUPPORT_COORDINATION: "Level 2 — Support Coordination", SPECIALIST_SUPPORT_COORD: "Level 3 — Specialist Support Coordination" }[coordLevel] ?? coordLevel}</p>}
              {acceptingEnq && <p className="mt-2 text-sm font-semibold text-emerald-700">Accepting participant enquiries</p>}
              {bio && <p className="mt-3 text-sm text-slate-700">{bio}</p>}
              <p className="mt-3 text-sm text-slate-600">
                {[suburb, { IN_PERSON: "In person", TELEHEALTH: "Online", PHONE: "Phone", HYBRID: "In person and online" }[serviceMode]].filter(Boolean).join(" · ")}
              </p>
              {languagesText && <p className="text-sm text-slate-600">{languagesText}</p>}
              <p className="mt-4 text-xs text-slate-500">Participant case records, authority documents and private notes are never part of the public profile.</p>
            </div>
          </div>
        )}
        <div className="sc-workspace grid grid-cols-1 items-start gap-[22px]">
          {form}
          <Panel title="Participant enquiries">
            <p className="text-xs leading-relaxed text-[#69707e]">
              Participants may enquire through your public Support Coordination profile. A conversation does not establish
              authority to act. Connect the participant and obtain the required permissions first.
            </p>
            <OutlineButton href="/coordinator-connections" size="xs" className="mt-4">View enquiry</OutlineButton>
          </Panel>
          <AllDetails role="COORDINATOR" refreshKey={detailsKey} />
        </div>
      </WorkspacePage>
    );
  }

  return (
    <>
      <PageHeader title="My Profile" description="Update your contact details and role information." />
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "32px 20px" }}>
        {form}
        {activeRole && activeRole in DETAILS_ROLES && <div className="mt-6"><AllDetails role={activeRole as DetailsRole} refreshKey={detailsKey} /></div>}
      </div>
    </>
  );
}
