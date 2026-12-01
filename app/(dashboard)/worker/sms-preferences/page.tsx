"use client";

// Support Worker "SMS preferences" (Support Worker demo). Turning this on lists the worker as a Shift Blast recipient
// for their services and travel area. No SMS service is connected yet, so nothing is sent.
import { useEffect, useState } from "react";
import { MessageSquare } from "lucide-react";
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

  const changed = on !== null && want !== on;
  return (
    <>
      <PageHeader title="SMS preferences" description="Choose whether suitable requests can reach you by SMS." />
      <div className="ws-page">
        {msg && <p className={`mb-4 rounded-md border px-4 py-3 text-sm ${msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}>{msg.text}</p>}
        <section className="pd-panel pd-panel-pad">
          <MessageSquare className="h-5 w-5 text-[#c91355]" strokeWidth={1.7} />
          <h2 className="m-0 mt-2 text-base font-extrabold text-[#17181d]">Receive shift-specific SMS</h2>
          {on === null ? <p className="m-0 mt-2 text-sm text-[#69707e]">Loading…</p> : (
            <>
              <div className="mt-3 flex gap-2">
                {[false, true].map((v) => (
                  <button key={String(v)} type="button" onClick={() => { setWant(v); setConsent(false); }}
                    className={`rounded-lg border px-4 py-2 text-[13px] font-semibold ${want === v ? "border-[#f3c1d3] bg-[#fff0f5] text-[#c91355]" : "border-[#e4e6ed] bg-white"}`}>{v ? "On" : "Off"}</button>
                ))}
              </div>
              {on && since && <p className="m-0 mt-2 text-xs text-[#69707e]">On since {new Date(since).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" })}.</p>}
              {want && !on && (
                <label className="pd-checkline mt-3"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />{CONSENT}</label>
              )}
              <button type="button" className="pd-btn pd-btn-primary mt-4" disabled={busy || !changed || (want && !consent)} onClick={save}>{busy ? "Saving…" : "Save preference"}</button>
            </>
          )}
        </section>
      </div>
    </>
  );
}
