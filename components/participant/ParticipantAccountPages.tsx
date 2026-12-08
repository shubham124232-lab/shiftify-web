"use client";

// Participant demo account pages: Profile & preferences, Settings, Documents & notes, Help & safety, Notifications.
import { TermHelp } from "@/components/shared/TermHelp";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { announceNotificationsChanged } from "@/lib/api/dashboard";
import { PageHeader } from "@/components/dashboard/page-header";
import { AllDetails } from "@/components/profile/AllDetails";

type Msg = { ok: boolean; text: string } | null;
function Notice({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return <p className={`mb-4 rounded-md border px-4 py-3 text-sm ${msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}>{msg.text}</p>;
}
function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="pd-panel"><div className="pd-panel-head"><h2>{title}</h2></div><div className="p-6">{children}</div></section>;
}
const errText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

interface Me { name?: string; participantProfile?: { preferredName?: string | null; suburb?: string | null; participantType?: string | null; fundingManagementType?: string | null; privateNote?: string | null } | null }

// ── Profile & preferences ────────────────────────────────────────────────────
const FUNDING: [string, string][] = [["SELF_MANAGED", "Self-managed"], ["PLAN_MANAGED", "Plan-managed"], ["NDIA_MANAGED", "NDIA-managed"], ["PRIVATE", "Private"], ["TO_BE_CONFIRMED", "Unknown"]];

export function ParticipantProfilePage() {
  const [saved, setSaved] = useState(0);
  const [f, setF] = useState({ preferredName: "", suburb: "", participantType: "SELF", fundingManagementType: "SELF_MANAGED" });
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get<{ user: Me }>("/users/me").then(({ user }) => {
      const p = user.participantProfile ?? {};
      setF({
        preferredName: p.preferredName || user.name || "", suburb: p.suburb ?? "",
        participantType: p.participantType === "AUTHORISED_REPRESENTATIVE" ? "AUTHORISED_REPRESENTATIVE" : "SELF",
        fundingManagementType: FUNDING.some(([v]) => v === p.fundingManagementType) ? p.fundingManagementType! : "SELF_MANAGED",
      });
    }).catch(() => {});
  }, []);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    try { await api.patch("/users/me/profile/participant", f); setMsg({ ok: true, text: "Profile saved." }); setSaved((n) => n + 1); }
    catch (err) { setMsg({ ok: false, text: errText(err, "Could not save your profile") }); }
    finally { setBusy(false); }
  }
  return (
    <>
      <PageHeader title="Profile & preferences" description="Save basic details for the next support request." />
      <div className="ws-page"><Notice msg={msg} />
        <Panel title="My profile">
          <form onSubmit={save}>
            <div className="grid gap-x-4 sm:grid-cols-2">
              <label className="pd-form-field">Preferred name *<input required value={f.preferredName} onChange={(e) => setF({ ...f, preferredName: e.target.value })} /></label>
              <label className="pd-form-field">Suburb *<input required value={f.suburb} onChange={(e) => setF({ ...f, suburb: e.target.value })} /></label>
              <label className="pd-form-field">Acting as *<select value={f.participantType} onChange={(e) => setF({ ...f, participantType: e.target.value })}><option value="SELF">Self</option><option value="AUTHORISED_REPRESENTATIVE">Authorised representative</option></select></label>
              <label className="pd-form-field">Usual funding *<select value={f.fundingManagementType} onChange={(e) => setF({ ...f, fundingManagementType: e.target.value })}>{FUNDING.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select><TermHelp text={`Usual funding ${FUNDING.map(([, l]) => l).join(" ")}`} /></label>
            </div>
            <p className="m-0 mb-4 text-sm text-[#69707e]">Each request confirms its own funding and authority.</p>
            <button className="pd-btn pd-btn-primary" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button>
          </form>
        </Panel>
        <div className="mt-6"><AllDetails role="PARTICIPANT" refreshKey={saved} /></div>
      </div>
    </>
  );
}

// ── Settings ─────────────────────────────────────────────────────────────────
const EASY_READ_KEY = "shiftify.easyRead";
export function ParticipantSettingsPage() {
  const [easyRead, setEasyRead] = useState(false);
  const [prefs, setPrefs] = useState<{ emailEnabled: boolean; pushEnabled: boolean } | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    try { setEasyRead(localStorage.getItem(EASY_READ_KEY) === "1"); } catch { /* storage unavailable */ }
    api.get<{ preference: { emailEnabled: boolean; pushEnabled: boolean } }>("/notifications/preferences")
      .then((r) => setPrefs({ emailEnabled: r.preference.emailEnabled, pushEnabled: r.preference.pushEnabled }))
      .catch(() => setPrefs({ emailEnabled: true, pushEnabled: true }));
  }, []);
  async function save(e: React.FormEvent) {
    e.preventDefault(); if (!prefs) return; setBusy(true); setMsg(null);
    try {
      try { localStorage.setItem(EASY_READ_KEY, easyRead ? "1" : "0"); } catch { /* storage unavailable */ }
      document.documentElement.classList.toggle("easy-read", easyRead);
      window.dispatchEvent(new Event("shiftify:easyread"));
      await api.patch("/notifications/preferences", prefs);
      setMsg({ ok: true, text: "Preferences saved." });
    } catch (err) { setMsg({ ok: false, text: errText(err, "Could not save preferences") }); }
    finally { setBusy(false); }
  }
  const box = (checked: boolean, onChange: (v: boolean) => void, text: string) => (
    <label className="mb-2 flex items-center gap-3 text-sm text-[#17181d]"><input type="checkbox" className="h-4 w-4 accent-[#c91355]" checked={checked} onChange={(e) => onChange(e.target.checked)} />{text}</label>
  );
  return (
    <>
      <PageHeader title="Settings" description="Choose how you would like to receive updates." />
      <div className="ws-page"><Notice msg={msg} />
        <Panel title="Notification preferences">
          {!prefs ? <p className="m-0 text-sm text-[#69707e]">Loading…</p> : (
            <form onSubmit={save}>
              {box(easyRead, setEasyRead, "Easy Read: larger text and more spacing")}
              {box(prefs.pushEnabled, (v) => setPrefs({ ...prefs, pushEnabled: v }), "In-app updates for requests and responses")}
              {box(prefs.emailEnabled, (v) => setPrefs({ ...prefs, emailEnabled: v }), "Email updates about my support")}
              <button className="pd-btn pd-btn-primary mt-3" disabled={busy}>{busy ? "Saving…" : "Save preferences"}</button>
            </form>
          )}
        </Panel>
        <Panel title="Privacy and support">
          <p className="m-0 mb-3 text-sm text-[#69707e]">Review people helping you and the permissions you have recorded.</p>
          <div className="pd-buttons"><Link href="/participant/support-team" className="pd-btn pd-btn-sm">My support team</Link><Link href="/help-safety" className="pd-btn pd-btn-sm">Help &amp; safety</Link></div>
        </Panel>
      </div>
    </>
  );
}

// ── Documents & notes ────────────────────────────────────────────────────────
interface Doc { id: string; docType: string; fileName: string; uploadedAt: string }
export function ParticipantDocumentsPage() {
  const [note, setNote] = useState("");
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get<{ user: Me }>("/users/me").then(({ user }) => setNote(user.participantProfile?.privateNote ?? "")).catch(() => {});
    api.get<{ documents: Doc[] }>("/users/me/documents").then((r) => setDocs(r.documents ?? [])).catch(() => setDocs([]));
  }, []);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    try { await api.patch("/users/me/profile/participant", { privateNote: note }); setMsg({ ok: true, text: "Note saved." }); }
    catch (err) { setMsg({ ok: false, text: errText(err, "Could not save the note") }); }
    finally { setBusy(false); }
  }
  return (
    <>
      <PageHeader title="Documents & notes" description="Keep track of information relevant to your support." />
      <div className="ws-page"><Notice msg={msg} />
        <Panel title="Private notes">
          <form onSubmit={save}>
            <label className="pd-form-field">My private note<textarea rows={5} maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} /><small className="font-normal text-[#69707e]">Only you can see this note.</small></label>
            <button className="pd-btn pd-btn-primary" disabled={busy}>{busy ? "Saving…" : "Save note"}</button>
          </form>
        </Panel>
        <section className="pd-panel"><div className="pd-panel-head"><h2>Support documents</h2></div>
          {docs === null ? <div className="pd-quiet-empty">Loading…</div> : docs.length === 0 ? (
            <div className="p-6"><p className="m-0 text-sm text-[#69707e]">No support documents saved yet.</p></div>
          ) : <div style={{ padding: "8px 0" }}>{docs.map((d) => (
            <article key={d.id} className="pd-request-row"><div><strong className="text-[15px] text-[#17181d]">{d.fileName}</strong>
              <p className="m-0 text-sm text-[#69707e]">{d.docType.replace(/_/g, " ").toLowerCase()} · {new Date(d.uploadedAt).toLocaleDateString("en-AU")}</p></div></article>
          ))}</div>}
        </section>
      </div>
    </>
  );
}

// ── Help & safety ────────────────────────────────────────────────────────────
export function ParticipantHelpPage() {
  const [subject, setSubject] = useState("");
  const [detail, setDetail] = useState("");
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (detail.trim().length < 10) { setMsg({ ok: false, text: "Add a few more details so support can help." }); return; }
    setBusy(true); setMsg(null);
    try {
      await api.post("/support-tickets", { subject: subject.trim(), category: "Other", impact: "General question", description: detail.trim() });
      setSubject(""); setDetail(""); setMsg({ ok: true, text: "Help request saved. Support will reply in Help requests." });
    } catch (err) { setMsg({ ok: false, text: errText(err, "Could not save the help request") }); }
    finally { setBusy(false); }
  }
  return (
    <>
      <PageHeader title="Help & safety" description="Get support with the platform or raise a concern." />
      <div className="ws-page"><Notice msg={msg} />
        <Panel title="Platform help">
          <form onSubmit={save}>
            <label className="pd-form-field">What do you need help with? *<input required minLength={3} maxLength={150} value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
            <label className="pd-form-field">Details *<textarea required rows={4} maxLength={4000} value={detail} onChange={(e) => setDetail(e.target.value)} /></label>
            <button className="pd-btn pd-btn-primary" disabled={busy}>{busy ? "Saving…" : "Save help request"}</button>
          </form>
        </Panel>
        <Panel title="Safety">
          <p className="m-0 mb-3 text-sm text-[#17181d]">Discuss an arrangement issue with the relevant professional, or record a private concern for review.</p>
          <p className="pd-info-banner m-0">If someone is in immediate danger or needs emergency assistance, call 000. Shiftify is not an emergency service.</p>
        </Panel>
      </div>
    </>
  );
}

// ── Notifications ────────────────────────────────────────────────────────────
interface Notification { id: string; title: string; body: string; createdAt: string; readAt?: string | null; data?: { jobId?: string } | null }
export function ParticipantNotificationsPage({ description = "Updates that may need your attention.", markRead = false, children }: { description?: string; markRead?: boolean; children?: React.ReactNode }) {
  const [items, setItems] = useState<Notification[] | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  function markAllRead() {
    setReadError(null);
    api.patch("/notifications/read-all", {})
      .then(() => { setItems((list) => (list ?? []).map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() }))); announceNotificationsChanged(); })
      .catch((e) => setReadError(e instanceof Error ? e.message : "Could not mark notifications as read"));
  }
  useEffect(() => {
    api.get<{ notifications: Notification[] }>("/notifications").then((r) => setItems(r.notifications ?? [])).catch(() => setItems([]));
  }, []);
  return (
    <>
      <PageHeader title="Notifications" description={description}
        actions={markRead ? <button type="button" className="pd-btn" onClick={markAllRead}>Mark all read</button> : undefined} />
      <div className="ws-page">
        {readError && <p role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{readError}</p>}
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>{markRead ? "Notifications" : "Updates"}</h2></div>
          {items === null ? <div className="pd-quiet-empty">Loading…</div> : items.length === 0 ? (
            <div className="pd-empty"><h3>No new updates</h3><p>Responses and completion reports will be shown here.</p></div>
          ) : (
            <div style={{ padding: "8px 0" }}>{items.map((n) => (
              <article key={n.id} className="pd-request-row">
                <div>{markRead && !n.readAt && <span className="pd-badge pd-badge-rapid mr-2">New</span>}<strong className="text-[15px] text-[#17181d]">{n.title}</strong><p className="m-0 text-sm text-[#555a68]">{n.body}</p></div>
                {n.data?.jobId && <div className="pd-row-end"><Link href={`/jobs/${n.data.jobId}`} className="pd-btn pd-btn-sm">Open</Link></div>}
              </article>
            ))}</div>
          )}
        </section>
        <Panel title="Alert preferences"><Link href="/settings" className="pd-btn pd-btn-sm">Manage preferences</Link></Panel>
        {children}
      </div>
    </>
  );
}
