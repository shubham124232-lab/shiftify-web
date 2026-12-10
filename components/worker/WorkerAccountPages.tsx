"use client";

// Support Worker demo account pages: Settings (Preferences) and Help & Safety (Report a concern, Limit contact).
import Link from "next/link";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { Portal } from "@/components/ui/portal";
import { ProfilePrivacyPanel } from "@/components/profile/ProfilePrivacyPanel";

type Msg = { ok: boolean; text: string } | null;
const note = (m: Msg) => m && <p className={`mb-4 rounded-md border px-4 py-3 text-sm ${m.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}>{m.text}</p>;

interface Prefs { emailEnabled: boolean; jobUpdates: boolean; providerPrefs?: { workerAlerts?: Record<string, { on: boolean; frequency: string }> } & Record<string, unknown> | null }

export function WorkerSettingsPage() {
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [f, setF] = useState({ alerts: "On", delivery: "In-app", frequency: "Daily" });
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get<{ preference: Prefs }>("/notifications/preferences").then((r) => {
      const p = r.preference;
      setPrefs(p);
      const routine = p.providerPrefs?.workerAlerts?.ROUTINE;
      setF({ alerts: p.jobUpdates ? "On" : "Off", delivery: p.emailEnabled ? "In-app & email" : "In-app", frequency: routine ? routine.frequency[0] + routine.frequency.slice(1).toLowerCase() : "Daily" });
    }).catch(() => setPrefs({ emailEnabled: false, jobUpdates: true }));
  }, []);
  async function save(e: React.FormEvent) {
    e.preventDefault(); if (!prefs) return; setBusy(true); setMsg(null);
    const existing = prefs.providerPrefs ?? {};
    try {
      await api.patch("/notifications/preferences", {
        jobUpdates: f.alerts === "On", emailEnabled: f.delivery === "In-app & email",
        providerPrefs: { ...existing, workerAlerts: { ...(existing.workerAlerts ?? {}), ROUTINE: { on: f.alerts === "On", frequency: f.frequency.toUpperCase() } } },
      });
      setMsg({ ok: true, text: "Preferences saved." });
    } catch (err) { setMsg({ ok: false, text: err instanceof Error ? err.message : "Could not save preferences" }); }
    finally { setBusy(false); }
  }
  const sel = (k: keyof typeof f, label: string, options: string[]) => (
    <label className="pd-form-field">{label}<select value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })}>{options.map((o) => <option key={o}>{o}</option>)}</select></label>
  );
  return (
    <>
      <PageHeader title="Settings & help" description="Review account states and communication preferences." />
      <div className="ws-page">{note(msg)}
        <section className="pd-panel"><div className="pd-panel-head"><h2>Preferences</h2></div>
          {!prefs ? <div className="pd-quiet-empty">Loading…</div> : (
            <form className="p-6" onSubmit={save}>
              <div className="grid gap-x-4 sm:grid-cols-3">
                {sel("alerts", "Matching alerts", ["On", "Off"])}
                {sel("delivery", "Delivery", ["In-app", "In-app & email"])}
                {sel("frequency", "Routine alert frequency", ["Daily", "Weekly", "Instant"])}
              </div>
              <button className="pd-btn pd-btn-primary" disabled={busy}>{busy ? "Saving…" : "Save preferences"}</button>
            </form>
          )}
        </section>
        <div className="mt-5"><ProfilePrivacyPanel /></div>
      </div>
    </>
  );
}

const HUB: [string, [string, string][]][] = [
  ["Profile & account", [["My profile", "/profile"], ["Documents & Checks", "/documents"], ["Membership & billing", "/subscription"]]],
  ["Notifications & help", [["Notifications", "/notifications"], ["Saved searches & alerts", "/jobs/alerts"], ["Help & Tickets", "/provider/help"]]],
];

export function WorkerAccountHub() {
  return (
    <>
      <PageHeader title="Account settings" description="Manage your account, preferences and support." />
      <div className="ws-page grid gap-5 lg:grid-cols-2">
        {HUB.map(([title, links]) => (
          <section key={title} className="pd-panel"><div className="pd-panel-head"><h2>{title}</h2></div>
            <div className="pd-buttons p-5">{links.map(([label, href]) => <Link key={href} href={href} className="pd-btn">{label}</Link>)}</div>
          </section>
        ))}
        <ProfilePrivacyPanel />
      </div>
    </>
  );
}

const CONCERNS = ["Safety", "Misleading request", "Harassment", "Privacy", "Agreement concern", "Inappropriate content", "Other"];
const LIMITS = ["Block messages", "Hide profile from user", "Report and block"];

export function WorkerSafetyPage() {
  const [f, setF] = useState({ type: CONCERNS[0], related: "", details: "" });
  const [file, setFile] = useState<File | null>(null);
  const [limit, setLimit] = useState<null | { action: string; user: string }>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const [contacts, setContacts] = useState<{ id: string; name: string; record: string | null }[] | null>(null);
  useEffect(() => { api.get<{ contacts: { id: string; name: string; record: string | null }[] }>("/users/blocks/contacts").then((r) => setContacts(r.contacts ?? [])).catch(() => setContacts([])); }, []);

  async function report(subject: string, relatedRef: string, description: string, attachment?: File | null) {
    const body = new FormData();
    body.append("subject", subject.slice(0, 150));
    body.append("category", "Other");
    body.append("impact", "General question");
    if (relatedRef.trim()) body.append("relatedRef", relatedRef.trim().slice(0, 100));
    body.append("description", description);
    if (attachment) body.append("attachment", attachment);
    await api.post("/support-tickets", body);
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (f.details.trim().length < 10) { setMsg({ ok: false, text: "Describe what happened so support can help." }); return; }
    setBusy(true); setMsg(null);
    try { await report(`Concern: ${f.type}`, f.related, f.details.trim(), file); setF({ type: CONCERNS[0], related: "", details: "" }); setFile(null); setMsg({ ok: true, text: "Report submitted. Support will reply in Help & Tickets." }); }
    catch (err) { setMsg({ ok: false, text: err instanceof Error ? err.message : "Could not submit the report" }); }
    finally { setBusy(false); }
  }
  async function confirmLimit() {
    if (!limit) return;
    setBusy(true); setMsg(null);
    try {
      // A new limit adds to whatever is already in place for this person.
      const { blocks } = await api.get<{ blocks: { blockedUserId: string; blockMessages: boolean; hideProfile: boolean }[] }>("/users/blocks");
      const current = blocks.find((b) => b.blockedUserId === limit.user);
      const both = limit.action === "Report and block";
      await api.post("/users/blocks", {
        blockedUserId: limit.user,
        blockMessages: both || limit.action === "Block messages" || !!current?.blockMessages,
        hideProfile: both || limit.action === "Hide profile from user" || !!current?.hideProfile,
      });
      const name = contacts?.find((c) => c.id === limit.user)?.name ?? "this user";
      if (both) await report(`Report and block: ${name}`, name, `Reported and blocked: ${name}. Existing support records remain accessible.`);
      setLimit(null); setMsg({ ok: true, text: `Contact limit applied to ${name}.` });
    } catch (err) { setMsg({ ok: false, text: err instanceof Error ? err.message : "Could not apply the limit" }); }
    finally { setBusy(false); }
  }
  return (
    <>
      <PageHeader title="Help & Safety" description="Report a concern or manage unwanted contact." />
      <div className="ws-page">{note(msg)}
        <section className="pd-panel"><div className="pd-panel-head"><h2>Report a concern</h2></div>
          <form className="p-6" onSubmit={submit}>
            <label className="pd-form-field">Type<select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{CONCERNS.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label className="pd-form-field">Related support / request *<input required value={f.related} onChange={(e) => setF({ ...f, related: e.target.value })} /></label>
            <label className="pd-form-field">What happened / actions taken *<textarea required rows={4} maxLength={4000} value={f.details} onChange={(e) => setF({ ...f, details: e.target.value })} /></label>
            <label className="pd-form-field">Evidence attachment (optional)<input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
            <div className="pd-buttons">
              <button className="pd-btn pd-btn-primary" disabled={busy}>{busy ? "Submitting…" : "Submit report"}</button>
              <button type="button" className="pd-btn" style={{ color: "#da2950", borderColor: "#da2950" }} onClick={() => setLimit({ action: LIMITS[0], user: "" })}>Block or limit contact</button>
            </div>
          </form>
        </section>
        <p className="pd-info-banner">In an emergency, call 000. Shiftify is not an emergency service.</p>
      </div>
      {limit && (
        <Portal><div className="pd-modal-backdrop" onClick={() => setLimit(null)}><div role="dialog" aria-modal="true" aria-label="Limit contact" className="pd-modal" onClick={(e) => e.stopPropagation()}>
          <div className="pd-modal-head"><div><h2>Limit contact</h2></div><button type="button" onClick={() => setLimit(null)} aria-label="Close" className="rounded-md p-1 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button></div>
          <div className="pd-modal-body">
            <label className="pd-form-field">Action<select value={limit.action} onChange={(e) => setLimit({ ...limit, action: e.target.value })}>{LIMITS.map((l) => <option key={l}>{l}</option>)}</select></label>
            <label className="pd-form-field">Related user / record *<select value={limit.user} onChange={(e) => setLimit({ ...limit, user: e.target.value })}>
              <option value="">{contacts === null ? "Loading…" : contacts.length ? "Select" : "No contacts yet"}</option>
              {(contacts ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}{c.record ? ` · ${c.record}` : ""}</option>)}
            </select></label>
            <p className="pd-info-banner">Confirm before limiting future contact. Existing support records remain accessible.</p>
            <button type="button" className="pd-btn" style={{ color: "#da2950", borderColor: "#da2950" }} disabled={busy || !limit.user} onClick={confirmLimit}>Confirm limit</button>
          </div>
        </div></div></Portal>
      )}
    </>
  );
}
