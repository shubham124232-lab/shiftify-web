"use client";

// Provider "Shift Blast — SMS" (approved demo, Billing & Extras). No SMS backend or package exists yet,
// so this is an interactive preview over the Provider's real live requests: nothing is sent or charged.

import { useEffect, useMemo, useState } from "react";
import { Clock, ShieldCheck, MessageCircle, Check, LayoutGrid } from "lucide-react";
import Link from "next/link";
import { api } from "@/lib/api";
import { ModalShell } from "@/components/jobs/post/shared";
import { ProviderAreaTabs } from "@/components/provider/ProviderAreaTabs";
import { TierBadge, laneSlug, tierLabel } from "@/components/provider/timing";
import { JOB_CATEGORIES } from "@/lib/constants/categories";
import { cn } from "@/lib/utils";
import { SCHEDULE_TBC_LABEL, isScheduleTbc, shiftText } from "@/lib/schedule";

interface Job { id: string; title: string; status: string; urgency: string; suburb: string; category: string; scheduledStartAt: string; scheduledEndAt?: string; budgetPerHour?: number | string | null }
interface Recipient { name: string; km: number; avail: string; skills: string }
interface Blast { at: string; title: string; radius: number; audience: string }

// SMS permission is not collected yet and there is no SMS service, so no worker is an eligible recipient.
const RECIPIENTS: Recipient[] = [];
const toggleName = (list: string[], n: string) => (list.includes(n) ? list.filter((x) => x !== n) : [...list, n]);

const RADII = [10, 20, 30, 50];
const AUDIENCES = ["Support Workers who opted in to SMS", "Saved workers only"] as const;
const STEPS = ["Choose request", "Select recipients", "Preview SMS", "Review & send"];

const fmtDay = (iso: string) => shiftText(iso, new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short" }));
const fmtTime = (iso: string) => shiftText(iso, new Date(iso).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" }).toLowerCase());
const service = (v: string) => JOB_CATEGORIES.find((c) => c.value === v)?.label ?? v;

function startsIn(iso: string): string {
  if (isScheduleTbc(iso)) return SCHEDULE_TBC_LABEL;
  const mins = Math.round((new Date(iso).getTime() - Date.now()) / 60000);
  if (mins < 60) return `Starts in ${Math.max(mins, 0)} min`;
  if (mins < 48 * 60) return `Starts in ${Math.floor(mins / 60)} hr ${mins % 60} min`;
  return `${fmtDay(iso)} · ${fmtTime(iso)}`;
}

export default function ProviderShiftBlastPage() {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [chosen, setChosen] = useState<Job | null>(null);
  const [step, setStep] = useState(1);
  const [radius, setRadius] = useState(30);
  const [audience, setAudience] = useState<(typeof AUDIENCES)[number]>(AUDIENCES[0]);
  const [history, setHistory] = useState<Blast[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [consent, setConsent] = useState(false);
  const [planName, setPlanName] = useState<string | null>(null);
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const [locked, setLocked] = useState(false);
  const [activity, setActivity] = useState(false);
  const eligible = RECIPIENTS.filter((w) => w.km <= radius);

  useEffect(() => {
    api.get<{ jobs: Job[] }>("/jobs/my")
      .then((r) => setJobs((r.jobs ?? []).filter((j) => j.status === "OPEN" && new Date(j.scheduledStartAt) > new Date())
        .sort((a, b) => +new Date(a.scheduledStartAt) - +new Date(b.scheduledStartAt))))
      .catch(() => setJobs([]));
    api.get<{ capacity: { planLabel?: string } | null }>("/provider-org/capacity")
      .then((c) => { setSubscribed(!!c.capacity); setPlanName(c.capacity?.planLabel ?? null); })
      .catch(() => setSubscribed(false));
  }, []);

  const message = useMemo(() => chosen
    ? `Shiftify: ${tierLabel(chosen.urgency)} ${service(chosen.category).toLowerCase()} request in ${chosen.suburb}. ${fmtDay(chosen.scheduledStartAt)}, ${fmtTime(chosen.scheduledStartAt)}${chosen.scheduledEndAt ? `–${fmtTime(chosen.scheduledEndAt)}` : ""}.${chosen.budgetPerHour ? ` $${Number(chosen.budgetPerHour).toFixed(2)}/hr.` : ""} Review requirements and share your earliest arrival in Shiftify. Request ${chosen.id.slice(0, 4).toUpperCase()}.`
    : "", [chosen]);

  // A Shift Pass or the introductory allowance does not unlock Shift Blast; only a subscription does.
  function open(j: Job) {
    if (!subscribed) { setLocked(true); return; }
    setChosen(j); setStep(2); setPicked([]); setConsent(false);
  }
  function close() { setChosen(null); setStep(1); setConsent(false); }
  function record() {
    if (!chosen) return;
    setHistory((h) => [{ at: new Date().toISOString(), title: chosen.title, radius, audience: `${picked.length} Support Workers` }, ...h]);
    close();
  }

  return (
    <div className="pd-workspace">
      <div className="pd-content">
      <div className="pd-breadcrumb">Provider / Shift blast</div>
      <div className="pd-page-head">
        <ProviderAreaTabs />
        <div>
          <h1>Shift Blast — SMS</h1>
          <p>Reach suitable Support Workers directly, alongside ordinary matching.</p>
        </div>
        <div className="pd-buttons">
          <button type="button" className="pd-btn" onClick={() => setActivity(true)}><Clock />View SMS activity</button>
        </div>
      </div>

      <section className="pd-blast-hero">
        <div>
          <div className="pd-eyebrow">Speed tools</div>
          <h2>Get your shift in front of available workers.</h2>
          <p>Choose a live staffing request, select eligible SMS recipients and review the message before sending.</p>
          <div className="pd-tags">
            <span className="pd-badge pd-badge-pink">Subscribed Providers</span>
            <span className="pd-badge">All four timing categories</span>
            <span className="pd-badge">Separate optional purchase</span>
          </div>
        </div>
        <aside>
          <small>SMS packages &amp; rates</small>
          <strong>To be decided</strong>
          <small>No price or allowance has been assumed.</small>
        </aside>
      </section>

      <p className="pd-blast-disclosure">This is an interactive SMS preview. No messages are sent, no contacts are exposed and no payment is taken.</p>

      {subscribed === false && (
        <p className="pd-blast-disclosure">An active Provider subscription is required to use Shift Blast. <Link href="/subscription" className="pd-textbtn">View Provider plans</Link></p>
      )}

      <ol className="pd-blast-steps">
        {STEPS.map((s, i) => <li key={s} className={cn(chosen && i < step && "done")}><span>{i + 1}</span>{s}</li>)}
      </ol>

      <section className="pd-panel">
        <div className="pd-panel-head"><h2>Choose a live staffing request</h2></div>
        <div className="pd-board-body">
          {jobs === null ? (
            <p className="pd-quiet-empty m-0">Loading…</p>
          ) : jobs.length === 0 ? (
            <p className="pd-quiet-empty m-0">You have no live staffing requests. Post a shift first, then come back to prepare a blast.</p>
          ) : jobs.map((j) => (
            <article key={j.id} className="pd-request-row" data-urgency={laneSlug(j.urgency)}>
              <div>
                <div className="pd-row-title"><TierBadge urgency={j.urgency} /><strong>{j.title}</strong></div>
                <div className="pd-row-meta"><span>{j.suburb} · {fmtDay(j.scheduledStartAt)} · {fmtTime(j.scheduledStartAt)} · {startsIn(j.scheduledStartAt)}</span></div>
                <p className="pd-blast-row-note">{RECIPIENTS.filter((w) => w.km <= 30).length} eligible SMS recipients within 30 km</p>
              </div>
              <div className="pd-row-end">
                <button type="button" className="pd-btn pd-btn-md pd-btn-primary" disabled={subscribed === null} onClick={() => open(j)}>Prepare blast</button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="pd-panel">
        <div className="pd-panel-head"><h2>How this works</h2></div>
        <div className="pd-blast-how">
          <div><ShieldCheck /><h3>Relevant recipients</h3><p>Current evidence, service fit, availability, area and SMS permission determine the audience.</p></div>
          <div><MessageCircle /><h3>Privacy-safe message</h3><p>Recipients see timing, service, general area and a request reference. Private support details stay out of SMS.</p></div>
          <div><Check /><h3>Connection comes next</h3><p>Workers review the request and respond. An SMS or connection does not confirm the shift.</p></div>
        </div>
      </section>

      <section className="pd-panel" id="sms-activity">
        <div className="pd-panel-head"><h2>SMS activity</h2></div>
        {history.length === 0 ? (
          <div className="pd-empty"><LayoutGrid /><h3>No Shift Blasts yet</h3><p>Prepare a request to explore recipient selection and SMS preview.</p></div>
        ) : history.map((b) => (
          <div key={b.at} className="pd-task-row">
            <div><strong>{b.title}</strong><p>Preview only · {b.audience} · within {b.radius} km · {fmtDay(b.at)} {fmtTime(b.at)}</p></div>
            <span className="pd-badge">Not sent</span>
          </div>
        ))}
      </section>

      {activity && (
        <ModalShell title="Shift Blast · SMS activity" onClose={() => setActivity(false)}>
          <div className="pd-modal-body">
            <h3 className="m-0 mb-3 text-base font-semibold text-slate-900">SMS activity</h3>
            {history.length === 0 ? (
              <div className="pd-empty"><LayoutGrid /><h3>No Shift Blasts yet</h3><p>Prepare a request to explore recipient selection and SMS preview.</p></div>
            ) : history.map((b) => (
              <div key={b.at} className="pd-task-row">
                <div><strong>{b.title}</strong><p>Preview only · {b.audience} · within {b.radius} km · {fmtDay(b.at)} {fmtTime(b.at)}</p></div>
                <span className="pd-badge">Not sent</span>
              </div>
            ))}
          </div>
          <div className="pd-modal-foot">
            <button type="button" className="pd-btn" onClick={() => setActivity(false)}>Close</button>
          </div>
        </ModalShell>
      )}

      {locked && (
        <ModalShell title="Subscription required" onClose={() => setLocked(false)}>
          <div className="pd-modal-body">
            <p className="m-0 mb-3 text-sm text-slate-600">Shift Blast is an optional extra for subscribed Providers. A Shift Pass or introductory allowance does not unlock it.</p>
            <p className="pd-muted m-0 text-sm">Your staffing request and ordinary matching remain available.</p>
          </div>
          <div className="pd-modal-foot">
            <button type="button" className="pd-btn" onClick={() => setLocked(false)}>Back</button>
            <Link href="/subscription" className="pd-btn pd-btn-primary">View plans</Link>
          </div>
        </ModalShell>
      )}

      {chosen && (
        <ModalShell title={step === 2 ? "Shift Blast · Select recipients" : step === 3 ? "Shift Blast · SMS preview" : "Shift Blast · Review and send"} onClose={close}>
          <div className="pd-modal-body">
            <div className="mb-4 flex items-center gap-2">
              <TierBadge urgency={chosen.urgency} />
              <span className="pd-badge pd-badge-pink">Step {step} of 4</span>
            </div>
            {step === 2 && (
              <div className="space-y-4">
                <div>
                  <strong className="block text-base font-extrabold">{chosen.title}</strong>
                  <p className="m-0 text-base">{chosen.suburb} · {fmtDay(chosen.scheduledStartAt)} · {fmtTime(chosen.scheduledStartAt)}</p>
                </div>
                <label className="block text-sm font-semibold">Matching radius
                  <select className="mt-2 block !w-40" value={radius} onChange={(e) => { const r = Number(e.target.value); setRadius(r); setPicked((p) => p.filter((n) => RECIPIENTS.some((w) => w.name === n && w.km <= r))); }}>
                    {RADII.map((r) => <option key={r} value={r}>{r} km</option>)}
                  </select>
                </label>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong className="block text-base">{eligible.length} eligible worker{eligible.length === 1 ? "" : "s"}</strong>
                    <span className="pd-muted text-xs">Private contact details hidden</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" className="pd-btn !h-9 !min-h-9 !py-0 !text-sm" onClick={() => setPicked(eligible.map((w) => w.name))}>Select all eligible</button>
                    <button type="button" className="pd-btn !h-9 !min-h-9 !py-0 !text-sm" onClick={() => setPicked([])}>Clear selection</button>
                    <span className="text-sm">{picked.length} selected</span>
                  </div>
                </div>
                <div>
                  {eligible.length === 0 && <p className="pd-quiet-empty m-0">No eligible SMS recipients yet. Workers have not given SMS permission, and SMS packages and rates are to be decided.</p>}
                  {eligible.map((w) => (
                    <label key={w.name} className="flex cursor-pointer items-center gap-3 border-b border-[#f0f1f5] py-3.5">
                      <input type="checkbox" checked={picked.includes(w.name)} onChange={() => setPicked(toggleName(picked, w.name))} />
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#fde8f0] text-sm font-bold text-[#c91355]">{w.name.split(" ").map((p) => p[0]).join("")}</span>
                      <span className="min-w-0 flex-1">
                        <strong className="block text-sm">{w.name}</strong>
                        <span className="pd-muted block text-[11px]">{w.avail} · {w.km} km · SMS permission recorded</span>
                        <span className="pd-muted block text-[11px]">{w.skills}</span>
                      </span>
                      <span className="pd-badge pd-badge-green">Eligible</span>
                    </label>
                  ))}
                </div>
                <p className="pd-blast-disclosure">Choose as many eligible recipients as needed. SMS packages, allowances and prices are not final. This preview makes no charge.</p>
              </div>
            )}
            {step === 3 && (
              <div className="space-y-4">
                <div><span className="pd-badge">{picked.length} selected recipient{picked.length === 1 ? "" : "s"}</span></div>
                <div className="pd-bubble"><span className="mb-1 block text-[10px] font-normal tracking-wide text-[#737987]">SHIFTIFY</span>{message}</div>
                <p className="pd-blast-disclosure">This preview uses a fixed, privacy-safe template. No participant names, exact addresses, private plans or phone numbers are included.</p>
                <div className="pd-review-row"><span>Audience</span><b>Support Workers only</b></div>
                <div className="pd-review-row"><span>SMS usage pricing</span><b>To be decided</b></div>
                <p className="m-0 text-base">Recipients review the full request before responding. Ask them to confirm their earliest feasible arrival before agreeing support.</p>
              </div>
            )}
            {step === 4 && (
              <div className="space-y-4">
                <div><strong className="block text-base font-extrabold">{chosen.title}</strong></div>
                <div>
                  <div className="pd-review-row"><span>Selected audience</span><b>{picked.length} eligible Support Workers</b></div>
                  <div className="pd-review-row"><span>Area</span><b>{chosen.suburb} · within {radius} km</b></div>
                  <div className="pd-review-row"><span>Subscription</span><b>{planName ? `${planName} · active` : "No active plan"}</b></div>
                  <div className="pd-review-row"><span>SMS package and charge</span><b>Not finalised · preview only</b></div>
                </div>
                <div className="pd-bubble">{message}</div>
                <p className="pd-blast-disclosure">No real SMS will be sent and no payment will be taken. Production sending will require a priced package and explicit cost confirmation.</p>
                <label className="flex cursor-pointer items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                  I have authority to share this request and understand that this demonstration does not confirm or fill the shift.
                </label>
              </div>
            )}
          </div>
          <div className="pd-modal-foot">
            <button type="button" className="pd-btn" onClick={() => (step === 2 ? close() : setStep(step - 1))}>{step === 2 ? "Cancel" : step === 3 ? "Back to recipients" : "Back to preview"}</button>
            <div className="pd-buttons">
              {step === 2 && <button type="button" className="pd-btn pd-btn-primary" disabled={picked.length === 0} onClick={() => setStep(3)}>Preview SMS</button>}
              {step === 3 && <button type="button" className="pd-btn pd-btn-primary" onClick={() => setStep(4)}>Review blast</button>}
              {step === 4 && <button type="button" className="pd-btn pd-btn-primary" disabled={!consent} onClick={record}>Run demo blast</button>}
            </div>
          </div>
        </ModalShell>
      )}
      </div>
    </div>
  );
}
