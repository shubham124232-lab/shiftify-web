"use client";

// Plan Manager demo account pages: Organisation Profile (with Preview public profile and Connection enquiries)
// and Settings (notification preferences, display time zone, account links).
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { PageHeader } from "@/components/dashboard/page-header";
import { Notice, PmModal, type PmCaseRow } from "@/components/pm/pm-shared";
import { AllDetails } from "@/components/profile/AllDetails";

interface PmProfile { businessName?: string | null; businessEmail?: string | null; businessSuburb?: string | null; businessPostcode?: string | null; languages?: string | null; publicIntroduction?: string | null; acceptingClients?: boolean }

export function PmOrganisationProfile() {
  const { user, updateProfile } = useAuth();
  const [f, setF] = useState({ name: "", email: "", organisation: "", suburb: "", postcode: "", languages: "", intro: "", newParticipants: true });
  const [enquiries, setEnquiries] = useState<PmCaseRow[]>([]);
  const [dialog, setDialog] = useState<null | "preview" | PmCaseRow>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(0);

  useEffect(() => {
    api.get<{ profile: PmProfile | null }>("/users/me/profile/plan-manager").then((r) => {
      const p = r.profile ?? {};
      setF({ name: user?.name ?? "", email: p.businessEmail || user?.email || "", organisation: p.businessName ?? "", suburb: p.businessSuburb ?? "", postcode: p.businessPostcode ?? "",
        languages: p.languages ?? "", intro: p.publicIntroduction ?? "", newParticipants: p.acceptingClients !== false });
    }).catch((e) => setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load the profile" }));
    // Connection enquiries: participants who asked to connect with this Plan Manager.
    api.get<{ cases: PmCaseRow[] }>("/pm/cases").then((r) => setEnquiries((r.cases ?? []).filter((c) => c.connectionStatus === "PENDING" && c.initiatedBy !== "PLAN_MANAGER"))).catch(() => setEnquiries([]));
  }, [user?.name, user?.email]);

  async function save() {
    if (!f.name.trim() || !f.email.trim() || !f.organisation.trim() || !f.suburb.trim() || !f.postcode.trim()) { setMsg({ ok: false, text: "Complete the required fields." }); return; }
    setBusy(true); setMsg(null);
    try {
      await api.patch("/users/me/profile/plan-manager", { businessName: f.organisation.trim(), businessEmail: f.email.trim(), businessSuburb: f.suburb.trim(), businessPostcode: f.postcode.trim(),
        languages: f.languages.trim(), publicIntroduction: f.intro.trim(), acceptingClients: f.newParticipants });
      if (f.name.trim() !== user?.name) { await api.patch("/users/me", { name: f.name.trim() }); updateProfile({ name: f.name.trim() }); }
      setMsg({ ok: true, text: "Profile saved." }); setSaved((n) => n + 1);
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not save the profile" }); }
    finally { setBusy(false); }
  }
  const text = (k: keyof typeof f, label: string, type = "text", required = false) => (
    <label className="pd-form-field">{label}{required ? " *" : ""}<input type={type} value={f[k] as string} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
  );
  return (
    <>
      <PageHeader title="Organisation Profile" description="Your public Plan Management profile and professional contact details."
        actions={<button type="button" className="pd-btn" onClick={() => setDialog("preview")}>Preview public profile</button>} />
      <div className="ws-page">
        <Notice msg={msg} />
        <section className="pd-panel"><div className="pd-panel-head"><h2>Profile</h2></div>
          <div className="px-6 pb-6">
            <div className="grid gap-x-4 sm:grid-cols-2">
              {text("name", "Your name", "text", true)}{text("email", "Work email", "email", true)}{text("organisation", "Organisation", "text", true)}
              {text("suburb", "Service suburb", "text", true)}{text("postcode", "Postcode", "text", true)}{text("languages", "Languages")}
              <label className="pd-form-field sm:col-span-2">Public introduction<textarea rows={3} value={f.intro} onChange={(e) => setF({ ...f, intro: e.target.value })} /></label>
              <label className="pd-checkline sm:col-span-2"><input type="checkbox" checked={f.newParticipants} onChange={(e) => setF({ ...f, newParticipants: e.target.checked })} />Accepting participant enquiries</label>
            </div>
            <button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save profile"}</button>
          </div>
        </section>
        <section className="pd-panel"><div className="pd-panel-head"><h2>Connection enquiries</h2></div>
          <div className="px-6 pb-6">
            {enquiries.length === 0 ? <p className="m-0 text-sm text-[#69707e]">No new enquiries.</p> : enquiries.map((c) => (
              <div key={c.connectionId} className="flex items-center justify-between gap-3 border-b border-[#eef0f4] py-3 last:border-0">
                <p className="m-0 text-sm text-[#17181d]">{c.participant.name} would like to enquire about your plan management services.</p>
                <button type="button" className="pd-btn pd-btn-sm" onClick={() => setDialog(c)}>Review enquiry</button>
              </div>
            ))}
          </div>
        </section>
        <AllDetails role="PLAN_MANAGER" refreshKey={saved} />
      </div>
      {dialog === "preview" && (
        <PmModal title="Public Plan Manager profile" onClose={() => setDialog(null)} footer={null}>
          <h2 className="m-0 text-lg font-semibold text-[#17181d]">{f.organisation || "Organisation"}</h2>
          <p className="m-0 mt-2 text-sm text-[#17181d]">{f.intro}</p>
          <p className="m-0 mt-2 text-xs text-[#69707e]">{[f.suburb, f.languages].filter(Boolean).join(" · ")}</p>
          {f.newParticipants && <span className="pd-badge pd-badge-green mt-2 inline-block">Accepting participant enquiries</span>}
          <p className="pd-info-banner my-3">No private participant cases, administrative notes or contact database is included in the public profile.</p>
        </PmModal>
      )}
      {dialog && typeof dialog === "object" && (
        <PmModal title="Participant enquiry" onClose={() => setDialog(null)} footer={<Link href={`/pm/cases/${dialog.participant.id}`} className="pd-btn pd-btn-primary">Connect participant</Link>}>
          <p className="m-0 text-sm text-[#555a68]">A participant is exploring plan management options. Reply and obtain authority before opening a funding-linked case.</p>
        </PmModal>
      )}
    </>
  );
}

interface Prefs { emailEnabled?: boolean; pushEnabled?: boolean }
export function PmSettings() {
  const [prefs, setPrefs] = useState({ email: true, inApp: true });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    api.get<{ preference: Prefs }>("/notifications/preferences").then((r) => setPrefs({ email: r.preference?.emailEnabled !== false, inApp: r.preference?.pushEnabled !== false })).catch(() => undefined);
  }, []);
  async function save() {
    try { await api.patch("/notifications/preferences", { emailEnabled: prefs.email, pushEnabled: prefs.inApp }); setMsg({ ok: true, text: "Preferences saved." }); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not save" }); }
  }
  return (
    <>
      <PageHeader title="Settings" description="Account preferences and workspace access." />
      <div className="ws-page">
        <Notice msg={msg} />
        <section className="pd-panel"><div className="pd-panel-head"><h2>Notification preferences</h2></div>
          <div className="px-6 pb-6">
            <label className="pd-checkline"><input type="checkbox" checked={prefs.email} onChange={(e) => setPrefs({ ...prefs, email: e.target.checked })} />Email alerts for referral and connection activity</label>
            <label className="pd-checkline"><input type="checkbox" checked={prefs.inApp} onChange={(e) => setPrefs({ ...prefs, inApp: e.target.checked })} />In-app notifications</label>
            <label className="pd-form-field">Display time zone<select defaultValue="Australia/Sydney"><option>Australia/Sydney</option></select></label>
            <button type="button" className="pd-btn pd-btn-primary" onClick={save}>Save preferences</button>
          </div>
        </section>
        <section className="pd-panel"><div className="pd-panel-head"><h2>Account</h2></div>
          <div className="pd-buttons px-6 pb-6">
            <Link href="/profile" className="pd-btn">Organisation profile</Link>
            <Link href="/subscription" className="pd-btn">Membership</Link>
            <Link href="/pm/team" className="pd-btn">Team access</Link>
            <Link href="/provider/help" className="pd-btn">Help and Tickets</Link>
          </div>
        </section>
      </div>
    </>
  );
}
