"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ProviderAreaTabs } from "@/components/provider/ProviderAreaTabs";
import { readLearning, writeLearning, type ProviderLearning } from "@/lib/providerLearning";

// Provider "Account settings" (approved demo + doc P82): shortcuts into profile, billing, notifications, privacy and help.
const GROUPS: { title: string; links: { href: string; label: string }[] }[] = [
  { title: "Profile & account", links: [
    { href: "/provider/organisation", label: "Organisation profile" },
    { href: "/documents", label: "Documents" },
    { href: "/subscription", label: "Membership & billing" },
  ] },
  { title: "Notifications & help", links: [
    { href: "/notifications", label: "Notifications" },
    { href: "/provider/saved-searches", label: "Saved searches & alerts" },
    { href: "/provider/help", label: "Help & Tickets" },
    { href: "/help-safety", label: "Safety concerns" },
  ] },
];

export default function ProviderSettingsPage() {
  const [learn, setLearn] = useState<ProviderLearning>({ enabled: true, events: [], hidden: [] });
  const [note, setNote] = useState("");
  useEffect(() => { setLearn(readLearning()); }, []);
  return (
    <div className="pd-workspace">
      <div className="pd-content">
        <div className="pd-page-head">
          <ProviderAreaTabs />
          <div>
            <h1>Account settings</h1>
            <p>Manage your account, preferences and support.</p>
          </div>
        </div>
        {note && <p role="status" className="pd-info-banner">{note}</p>}
        <div className="pd-grid2">
          {GROUPS.map((g) => (
            <section key={g.title} className="pd-panel">
              <div className="pd-panel-head"><h2>{g.title}</h2></div>
              <div className="pd-panel-body">
                <div className="pd-buttons">
                  {g.links.map((l) => <Link key={l.href} href={l.href} className="pd-btn">{l.label}</Link>)}
                </div>
              </div>
            </section>
          ))}
          <section className="pd-panel">
            <div className="pd-panel-head"><h2>Smart matching and learning</h2></div>
            <div className="pd-panel-body">
              <p>Matching checks service, listed area, funding and open status first. Enabled feedback and repeated or submitted posts adjust ranking for this browser session. No background AI model is trained.</p>
              <p className="pd-small pd-muted">{learn.events.length} session signals recorded · {learn.enabled ? "Learning enabled" : "Learning paused"}. Closing the browser resets this history.</p>
              <div className="pd-buttons">
                <button type="button" className="pd-btn" onClick={() => { const n = writeLearning({ ...learn, enabled: !learn.enabled }); setLearn(n); setNote("Session learning " + (n.enabled ? "enabled" : "paused") + "."); }}>{learn.enabled ? "Pause learning" : "Enable learning"}</button>
                <button type="button" className="pd-btn" onClick={() => { setLearn(writeLearning({ ...learn, events: [], hidden: [] })); setNote("Session learning cleared. Your posts and responses remain unchanged."); }}>Clear learning history</button>
                <Link href="/provider/matched-requests" className="pd-btn">Review matched requests</Link>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
