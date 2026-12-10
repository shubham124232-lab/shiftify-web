"use client";

// Support Worker demo "Profile & Documents": nine saved steps as tabs (Essentials, Introduction, Services & tasks,
// Experience, Work & business, Transport, Rates, Boundaries, Visibility) plus a Documents tab. Each step saves with
// "Save & continue" (the last one "Save preferences"); "Complete later" returns to the dashboard.
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { JOB_CATEGORIES } from "@/lib/constants/categories";
import { presignUpload, putFileToR2 } from "@/lib/api/profile";
import { AllDetails } from "@/components/profile/AllDetails";

const STEPS = ["Essentials", "Introduction", "Services & tasks", "Experience", "Work & business", "Transport", "Rates", "Boundaries", "Visibility"];
type WP = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" ? v : "");
const list = (v: unknown) => (Array.isArray(v) ? (v as string[]).join("; ") : "");
const split = (v: string) => v.split(/[;,]/).map((x) => x.trim()).filter(Boolean);
const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});

const OPT = {
  work: [["CONTRACTOR", "Independent"], ["AGENCY", "Provider-employed"], ["BOTH", "Both"]],
  right: [["CITIZEN", "Australian citizen / permanent resident"], ["VISA_HOLDER", "Visa holder"], ["", "Provide later"]],
  years: [["0-1", "Less than 1 year"], ["1-3", "1–3 years"], ["3-5", "3–5 years"], ["5-10", "5+ years"]],
  ages: [["Adults", "Adults"], ["Children & teenagers", "Children & teenagers"], ["Older adults", "Older adults"], ["No preference", "No preference"]],
  gst: [["false", "Not registered"], ["true", "Registered"], ["", "Provide later"]],
  radius: [["5", "5 km"], ["10", "10 km"], ["15", "15 km"], ["25", "25 km"], ["50", "50 km"], ["100", "Regional"], ["200", "No strict limit"]],
  mode: [["OWN_VEHICLE", "Own vehicle"], ["PUBLIC_TRANSPORT", "Public transport"], ["BOTH", "Both"], ["OTHER", "Other"]],
  transport: [["NO", "No"], ["YES", "Yes"], ["DISCUSS", "Discuss case by case"]],
  minimum: [["NONE", "No minimum"], ["2", "2 hours"], ["3", "3 hours"], ["4", "4 hours"], ["DISCUSS", "Discuss"]],
  travel: [["DISCUSS", "Discuss"], ["INCLUDED", "Included"], ["CHARGED_SEPARATELY", "Additional"]],
  visible: [["ALL", "All eligible users"], ["PARTICIPANTS", "Participants"], ["COORDINATORS", "Support Coordinators"], ["PROVIDERS", "Providers"], ["PAUSED", "Paused"]],
  name: [["FIRST_NAME_INITIAL", "First name and surname initial"], ["FULL_NAME", "Full name"]],
  rate: [["PUBLIC", "Public"], ["AFTER_CONNECT", "After Connect"], ["HIDDEN", "Hidden"]],
  contact: [["ALLOW_INVITATIONS", "Allow invitations"], ["INVITATIONS_ONLY", "Invitations only"], ["ALLOW_MESSAGES", "Allow messages"]],
} satisfies Record<string, [string, string][]>;

export function WorkerProfileSteps() {
  const [step, setStep] = useState(0);
  const [f, setF] = useState<Record<string, string>>({});
  const [services, setServices] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(0);

  useEffect(() => {
    api.get<{ user: { name: string; workerProfile?: WP | null } }>("/users/me").then(({ user }) => {
      const w = user.workerProfile ?? {};
      const wpf = obj(w.workPreferences), bounds = obj(w.supportBoundaries);
      setServices(Array.isArray(w.servicesOffered) ? (w.servicesOffered as string[]) : []);
      setF({
        name: user.name, suburb: s(w.suburb), postcode: s(w.postcode), work: s(w.workType) || "CONTRACTOR", right: w.rightToWork === "PR" ? "CITIZEN" : s(w.rightToWork), dob: s(w.dob).slice(0, 10),
        intro: s(w.introSummary) || s(w.bio), years: s(w.experienceYearsBucket) === "10+" ? "5-10" : s(w.experienceYearsBucket) || "1-3", approach: list(w.approachTags),
        tasks: list(w.subServices), areas: list(w.disabilityExperience), ages: list(w.ageGroupsSupported) || "Adults", languages: list(w.languagesSpoken), settings: list(w.settingsExperience),
        abn: s(w.abn), gst: w.gstRegistered === true ? "true" : w.gstRegistered === false ? "false" : "", insurance: s(w.publicLiabilityPolicyNumber),
        radius: w.travelRadiusKm != null ? String(w.travelRadiusKm) : "15", mode: s(w.travelMode) || "OWN_VEHICLE", transport: s(wpf.transportParticipants) || "NO", vehicle: s(wpf.vehicleEvidence),
        rate: w.hourlyRate != null ? String(w.hourlyRate) : "", otherRates: s(wpf.otherRates), minimum: s(wpf.minimumShift) || "NONE", travel: s(w.travelCharges) || "DISCUSS",
        environment: s(bounds.notes), boundaries: list(bounds.taskExclusions), shifts: list(wpf.shiftBoundaries),
        visible: s(w.visibleTo) || "ALL", nameDisplay: s(w.nameDisplayMode) || "FIRST_NAME_INITIAL", rateDisplay: s(w.rateDisplayMode) || "PUBLIC", contact: s(w.contactPreference) || "ALLOW_INVITATIONS",
      });
    }).catch(() => setF({}));
  }, []);

  function payload(i: number): WP {
    switch (i) {
      case 0: return { suburb: f.suburb, postcode: f.postcode || undefined, workType: f.work, ...(f.right ? { rightToWork: f.right } : {}), ...(f.dob ? { dob: f.dob } : {}) };
      case 1: return { introSummary: f.intro, bio: f.intro, experienceYearsBucket: f.years, approachTags: split(f.approach) };
      case 2: return { servicesOffered: services, subServices: split(f.tasks) };
      case 3: return { disabilityExperience: split(f.areas), ageGroupsSupported: [f.ages], languagesSpoken: split(f.languages), settingsExperience: split(f.settings) };
      case 4: return { abn: f.abn || undefined, ...(f.gst ? { gstRegistered: f.gst === "true" } : {}), publicLiabilityPolicyNumber: f.insurance || undefined };
      case 5: return { travelRadiusKm: Number(f.radius), travelMode: f.mode, workPreferences: { transportParticipants: f.transport, vehicleEvidence: f.vehicle || undefined } };
      case 6: return { ...(f.rate ? { hourlyRate: Number(f.rate) } : {}), travelCharges: f.travel, workPreferences: { otherRates: f.otherRates || undefined, minimumShift: f.minimum } };
      case 7: return { supportBoundaries: { environmentExclusions: [], taskExclusions: split(f.boundaries), notes: f.environment || undefined }, workPreferences: { shiftBoundaries: split(f.shifts) } };
      default: return { visibleTo: f.visible, nameDisplayMode: f.nameDisplay, rateDisplayMode: f.rateDisplay, contactPreference: f.contact };
    }
  }

  async function uploadPhoto(file: File) {
    setBusy(true); setMsg(null);
    try {
      const presign = await presignUpload("avatars", file.name, file.type);
      await putFileToR2(presign.uploadUrl, file);
      await api.patch("/users/me", { avatarUrl: presign.publicUrl });
      setMsg({ ok: true, text: "Profile photo saved." }); setSaved((n) => n + 1);
    } catch { setMsg({ ok: false, text: "Photo upload failed. Please try again." }); }
    finally { setBusy(false); }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      if (step === 0 && f.name?.trim()) await api.patch("/users/me", { name: f.name.trim() });
      // workPreferences is one JSON field: merge the step's keys into what is already saved.
      const body = payload(step);
      if (body.workPreferences) {
        const me = await api.get<{ user: { workerProfile?: WP | null } }>("/users/me");
        body.workPreferences = { ...obj(me.user.workerProfile?.workPreferences), ...(body.workPreferences as WP) };
      }
      await api.patch("/users/me/profile/worker", body);
      setMsg({ ok: true, text: "Profile saved." }); setSaved((n) => n + 1);
      if (step < STEPS.length - 1) setStep(step + 1);
    } catch (err) { setMsg({ ok: false, text: err instanceof Error ? err.message : "Could not save" }); }
    finally { setBusy(false); }
  }

  const input = (k: string, label: string, type = "text") => <label className="pd-form-field">{label}<input type={type} value={f[k] ?? ""} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>;
  const area = (k: string, label: string) => <label className="pd-form-field sm:col-span-2">{label}<textarea rows={3} value={f[k] ?? ""} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>;
  const sel = (k: string, label: string, opts: [string, string][]) => <label className="pd-form-field">{label}<select value={f[k] ?? ""} onChange={(e) => setF({ ...f, [k]: e.target.value })}>{opts.map(([v, l]) => <option key={l} value={v}>{l}</option>)}</select></label>;

  const body = [
    <>{input("name", "Display name")}{input("suburb", "Base suburb / postcode")}{sel("work", "Work arrangement", OPT.work)}{sel("right", "Right to work", OPT.right)}{input("dob", "Date of birth", "date")}</>,
    <><label className="pd-form-field sm:col-span-2">Profile photo<input type="file" accept="image/*" disabled={busy} onChange={(e) => { const file = e.target.files?.[0]; if (file) void uploadPhoto(file); }} /></label>{area("intro", "About me")}{sel("years", "Experience", OPT.years)}{input("approach", "Approach / interests")}</>,
    <><div className="grid gap-1 sm:col-span-2 sm:grid-cols-2">{JOB_CATEGORIES.map((c) => (
      <label key={c.value} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={services.includes(c.value)} onChange={(e) => setServices((x) => e.target.checked ? [...x, c.value] : x.filter((v) => v !== c.value))} />{c.label}</label>
    ))}</div>{input("tasks", "Specific tasks and competencies")}<p className="pd-info-banner m-0 sm:col-span-2">Select only tasks you genuinely provide. High-intensity, transport, nursing and delegated tasks need relevant competencies, documents and instructions.</p></>,
    <>{input("areas", "Experience areas")}{sel("ages", "Age groups", OPT.ages)}{input("languages", "Languages")}{input("settings", "Preferred settings")}</>,
    <>{input("abn", "ABN / organisation")}{sel("gst", "GST status", OPT.gst)}{input("insurance", "Insurance details")}</>,
    <>{sel("radius", "Travel radius", OPT.radius)}{sel("mode", "Travel mode", OPT.mode)}{sel("transport", "Transport participants", OPT.transport)}{input("vehicle", "Vehicle / licence evidence")}</>,
    <>{input("rate", "Weekday hourly rate", "number")}{input("otherRates", "Other rates / sleepover")}{sel("minimum", "Minimum shift", OPT.minimum)}{sel("travel", "Travel costs", OPT.travel)}</>,
    <>{input("environment", "Environment preferences")}{input("boundaries", "Task boundaries")}{input("shifts", "Shift preferences")}</>,
    <>{sel("visible", "Visible to", OPT.visible)}{sel("nameDisplay", "Name display", OPT.name)}{sel("rateDisplay", "Rate visibility", OPT.rate)}{sel("contact", "Contact preferences", OPT.contact)}</>,
  ];

  return (
    <>
      <PageHeader title="Profile & Documents" description="Save standing information once; avoid repeating it for every request." actions={<Link href="/worker/profile-preview" className="pd-btn">Preview profile</Link>} />
      <div className="ws-page">
        <div className="mb-4 flex flex-wrap gap-2">
          {STEPS.map((t, i) => <button key={t} type="button" onClick={() => { setMsg(null); setStep(i); }} className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold ${i === step ? "border-[#c91355] bg-[#fff0f5] text-[#c91355]" : "border-[#e4e6ed] bg-white text-[#555a68]"}`}>{t}</button>)}
          <Link href="/documents" className="rounded-full border border-[#e4e6ed] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#555a68]">Documents</Link>
        </div>
        {msg && <p className={`mb-4 rounded-md border px-4 py-3 text-sm ${msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}>{msg.text}</p>}
        <section className="pd-panel"><div className="pd-panel-head"><h2>{STEPS[step]}</h2></div>
          <form className="p-6" onSubmit={save}>
            <div className="grid gap-x-4 sm:grid-cols-2">{body[step]}</div>
            <div className="pd-buttons mt-4"><button className="pd-btn pd-btn-primary" disabled={busy}>{busy ? "Saving…" : step < STEPS.length - 1 ? "Save & continue" : "Save preferences"}</button><Link href="/dashboard/worker" className="pd-btn">Complete later</Link></div>
          </form>
        </section>
        <div className="mt-6"><AllDetails role="SUPPORT_WORKER" refreshKey={saved} /></div>
      </div>
    </>
  );
}
