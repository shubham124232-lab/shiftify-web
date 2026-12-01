"use client";

// Support Worker "SMS preferences" (Support Worker demo). Turning this on lists the worker as a Shift Blast recipient
// for their services and travel area. No SMS service is connected yet, so nothing is sent.
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";

const CONSENT = "I consent to receive relevant Shift Blast SMS for my selected services and travel area. I can turn this off at any time.";

export default function WorkerSmsPreferencesPage() {
  const [on, setOn] = useState<boolean | null>(null);
  const [since, setSince] = useState<string | null>(null);
  const [want, setWant] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    api.get<{ user: { workerProfile?: { smsShiftOptIn?: boolean; smsShiftOptInAt?: string | null } | null } }>("/users/me")
      .then(({ user }) => { const v = !!user.workerProfile?.smsShiftOptIn; setOn(v); setWant(v); setSince(user.workerProfile?.smsShiftOptInAt ?? null); })
      .catch(() => { setOn(false); setMsg({ ok: false, text: "Could not load your SMS preference." }); });
  }, []);

  async function save() {
    setBusy(true); setMsg(null);
    try {
      await api.patch("/users/me/profile/worker", { smsShiftOptIn: want });
      setOn(want); setConsent(false);
      if (want) setSince(new Date().toISOString());
      setMsg({ ok: true, text: want ? "Shift-specific SMS turned on." : "Shift-specific SMS turned off." });
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not save" }); }
    finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="SMS preferences" description="Choose whether eligible Providers and Support Coordinators can reach you through Shift Blast." />
      <div className="ws-page">
        {msg && <p className={`mb-4 rounded-md border px-4 py-3 text-sm ${msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}>{msg.text}</p>}
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Shift Blast notifications</h2></div>
          {on === null ? <div className="pd-quiet-empty">Loading…</div> : (
            <div className="p-6">
              <label className="pd-form-field" style={{ maxWidth: 320 }}>Receive shift-specific SMS
                <select value={want ? "On" : "Off"} onChange={(e) => { setWant(e.target.value === "On"); setConsent(false); }}><option>Off</option><option>On</option></select>
              </label>
              {on && since && <p className="m-0 mb-3 text-xs text-[#69707e]">On since {new Date(since).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" })}.</p>}
              <p className="pd-info-banner">Optional. SMS does not confirm a shift or reserve work. Review the request and respond in Shiftify. Standard matching notifications remain separate. No Worker add-on purchase is needed.</p>
              <label className="pd-checkline mt-3"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />{CONSENT}</label>
              <button type="button" className="pd-btn pd-btn-primary mt-4" disabled={busy || (want && !on && !consent)} onClick={save}>{busy ? "Saving…" : "Save SMS preference"}</button>
              <p className="m-0 mt-4 text-sm text-[#69707e]">Only suitable requests within your matching preferences should be sent. Participant identity and exact addresses stay out of SMS.</p>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
