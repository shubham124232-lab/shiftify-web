"use client";

// Participant demo "Post support request": one wizard with four steps, What, When, Where, Review.
// The timing band (Last Minute, Urgent, Short Notice, Routine) comes from the preferred start, never from a choice.
// Posting is free for participants. The private location is released only after confirmation.
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { WizardHeader, WizardFooter, WizardSection, wizardCardCls } from "@/components/shared/PostWizardChrome";
import { ErrorNote } from "@/components/coordinator/workspace-ui";
import { TierBadge } from "@/components/provider/timing";
import { QuickSchedule } from "@/components/shared/QuickSchedule";
import { TermHelp } from "@/components/shared/TermHelp";
import { shiftText } from "@/lib/schedule";
import { PARTICIPANT_EXTRAS } from "@/lib/feature-flags";
import { AU_STATES } from "@/lib/constants/states";
import { JOB_TIMINGS, defaultStartFor, startFitsTiming, timingForStart, timingLabel, timingStartBounds, toLocalInput, type JobTiming } from "@/lib/job-timing";

const SERVICES: [string, string][] = [
  ["COMMUNITY_ACCESS", "Community Access"], ["PERSONAL_CARE", "Personal Care"], ["DOMESTIC_ASSISTANCE", "Daily Living"],
  ["TRANSPORT", "Transport"], ["OVERNIGHT_SUPPORT", "Overnight Support"], ["SIL_SUPPORT", "SIL support"],
  ["RESPITE", "Short-stay or respite support"], ["OTHER", "Other support"],
];
const FUNDING: [string, string][] = [
  ["SELF_MANAGED", "Self-managed"], ["PLAN_MANAGED", "Plan-managed"], ["NDIA_MANAGED", "NDIA-managed"], ["PRIVATE", "Private"], ["DISCUSS", "Unknown"],
];
const REQUIREMENTS = ["First Aid", "Transport", "Manual Handling", "CPR", "Overnight Support"];
const STATES = AU_STATES;
const STEPS = ["What", "When", "Where", "Review"];

interface Draft {
  person: string; acting: "SELF" | "AUTHORISED_REPRESENTATIVE"; title: string; service: string; tasks: string; safety: string;
  funding: string; rate: string; requirements: string[];
  start: string; end: string; recurrence: "ONE_OFF" | "WEEKLY"; latestArrival: string;
  suburb: string; state: string; privateAddress: string; sharePhone: boolean; authority: boolean;
}

/** Same windows as the server's timing check: up to 2 hours, 6 hours, 48 hours, then Routine. */
function urgencyFor(start: string): "LAST_MINUTE" | "URGENT" | "SHORT_NOTICE" | "ROUTINE" {
  const minutes = (new Date(start).getTime() - Date.now()) / 60_000;
  if (minutes <= 120) return "LAST_MINUTE";
  if (minutes <= 360) return "URGENT";
  if (minutes <= 2880) return "SHORT_NOTICE";
  return "ROUTINE";
}
const label = (list: [string, string][], v: string) => list.find(([k]) => k === v)?.[1] ?? v;
const toLocal = (iso?: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : "");

interface SavedJob {
  id: string; status: string; title: string; category: string; description: string | null; riskSafetyNotes?: string | null;
  fundingType?: string | null; budgetPerHour?: number | string | null; participantPostedAs?: string | null; isRecurring?: boolean;
  scheduledStartAt: string; scheduledEndAt: string | null; suburb: string; state: string; addressLine?: string | null;
  workerPreferences?: Record<string, unknown> | null; responsePreferences?: Record<string, unknown> | null;
  contactPreferences?: Record<string, unknown> | null;
}
const when = (v: string) => shiftText(v, (v ? new Date(v).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—"));

function StateDetails({ empty, children }: { empty: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(empty);
  return (
    <details className="mb-3 rounded-lg border border-[#e4e6ed] px-3 py-2" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer text-sm font-semibold text-[#17181d]">Add more details</summary>
      {children}
    </details>
  );
}

/** Each section is a numbered white card, like the Coordinator form; without a number it is a plain card.
 *  Module level on purpose: a component defined inside the wizard would remount its fields on every key press. */
function Sec({ n, title, caption, children }: { n?: string; title?: string; caption?: string; children: React.ReactNode }) {
  if (!n || !title) return <div className={`${wizardCardCls} space-y-5`}>{children}</div>;
  return <WizardSection n={n} title={title} caption={caption}>{children}</WizardSection>;
}

/** With onClose the wizard is the demo popup; `query` carries the draft or repost id of the link that opened it. */
export function ParticipantPostWizard({ query, onClose }: { query?: string; onClose?: () => void } = {}) {
  const router = useRouter();
  const { user } = useAuth();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef<string>(typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : "");
  const [d, setD] = useState<Draft>({
    person: "", acting: "SELF", title: "", service: "COMMUNITY_ACCESS", tasks: "", safety: "", funding: "SELF_MANAGED", rate: "", requirements: [],
    start: "", end: "", recurrence: "ONE_OFF", latestArrival: "", suburb: "", state: "", privateAddress: "", sharePhone: false, authority: false,
  });
  const up = (p: Partial<Draft>) => { setD((x) => ({ ...x, ...p })); setError(null); };
  // Participant demo: "Continue draft" reopens this wizard with the saved answers; "Book again / Repost" copies a past
  // request with start, finish, latest arrival, authority and private location cleared.
  const [draftId, setDraftId] = useState<string | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(query ?? window.location.search);
    const source = q.get("draft") ?? q.get("repost");
    if (!source) return;
    const isDraft = q.has("draft");
    api.get<{ job: SavedJob }>(`/jobs/${source}`).then(({ job }) => {
      if (isDraft && job.status !== "DRAFT") return;
      if (isDraft) setDraftId(job.id);
      const prefs = job.responsePreferences ?? {};
      const reqs = Array.isArray(job.workerPreferences?.requirements) ? (job.workerPreferences!.requirements as string[]) : [];
      setD((x) => ({
        ...x,
        person: typeof prefs.whoNeedsSupport === "string" ? prefs.whoNeedsSupport : x.person,
        acting: job.participantPostedAs === "AUTHORISED_REPRESENTATIVE" ? "AUTHORISED_REPRESENTATIVE" : "SELF",
        title: job.title, service: SERVICES.some(([k]) => k === job.category) ? job.category : "OTHER",
        tasks: job.description ?? "", safety: job.riskSafetyNotes ?? "",
        funding: FUNDING.some(([k]) => k === job.fundingType) ? job.fundingType! : x.funding,
        rate: job.budgetPerHour != null ? String(Number(job.budgetPerHour)) : "", requirements: reqs,
        recurrence: job.isRecurring ? "WEEKLY" : "ONE_OFF", suburb: job.suburb, state: job.state,
        sharePhone: job.contactPreferences?.sharePhone === true,
        ...(isDraft ? {
          start: toLocal(job.scheduledStartAt), end: toLocal(job.scheduledEndAt),
          latestArrival: toLocal(typeof prefs.latestAcceptableArrivalAt === "string" ? prefs.latestAcceptableArrivalAt : null),
          privateAddress: job.addressLine ?? "",
        } : { start: "", end: "", latestArrival: "", privateAddress: "", authority: false }),
      }));
    }).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Prefill from the participant's own profile.
  useEffect(() => {
    api.get<{ user: { name?: string; defaultSuburb?: string | null; defaultState?: string | null; participantProfile?: { suburb?: string | null; state?: string | null; fundingManagementType?: string | null } | null } }>("/users/me")
      .then(({ user: u }) => setD((x) => ({
        ...x,
        person: x.person || u.name || "",
        suburb: x.suburb || u.participantProfile?.suburb || u.defaultSuburb || "",
        state: x.state || u.participantProfile?.state || u.defaultState || "",
        funding: FUNDING.some(([k]) => k === u.participantProfile?.fundingManagementType) ? u.participantProfile!.fundingManagementType! : x.funding,
      })))
      .catch(() => {});
  }, []);

  const tier = useMemo(() => (d.start ? urgencyFor(d.start) : null), [d.start]);
  // Job category is chosen first; the start must fall inside its window.
  const [timing, setTiming] = useState<JobTiming | "">("");
  // A loaded draft already has a start: show its category.
  useEffect(() => { if (!timing && d.start && new Date(d.start) > new Date()) setTiming(timingForStart(d.start)); }, [d.start]); // eslint-disable-line react-hooks/exhaustive-deps
  function pickTiming(t: JobTiming | "") {
    setTiming(t);
    if (!t || (d.start && startFitsTiming(d.start, t))) return;
    const st = defaultStartFor(t);
    const len = d.start && d.end ? new Date(d.end).getTime() - new Date(d.start).getTime() : 2 * 3_600_000;
    up({ start: toLocalInput(st), end: toLocalInput(new Date(st.getTime() + (len > 0 ? len : 2 * 3_600_000))), latestArrival: "" });
  }

  function stepError(i: number): string | null {
    if (i === 0) {
      if (!d.person.trim() || d.title.trim().length < 3 || !d.tasks.trim() || !d.safety.trim()) return "Complete the required fields. The title needs at least 3 characters.";
      if (!(Number(d.rate) > 0)) return "Enter a proposed hourly rate.";
    }
    if (i === 1) {
      if (!timing) return "Choose the job category.";
      if (!d.start || !d.end) return "Choose a preferred start and a finish.";
      if (new Date(d.start) <= new Date() || new Date(d.end) <= new Date(d.start)) return "Choose a future start and a finish after the start.";
      if (!startFitsTiming(d.start, timing)) return `${timingLabel(timing).label} requests must start ${timingLabel(timing).range}. Change the start or the job category.`;
      if (d.latestArrival && new Date(d.latestArrival) < new Date(d.start)) return "Latest acceptable arrival can't be before the preferred start.";
    }
    if (i === 2) {
      if (d.suburb.trim().length < 2 || !d.state) return "Enter the public suburb and state.";
      if (!d.privateAddress.trim()) return "Enter the private location.";
    }
    if (i === 3 && !d.authority) return "Confirm your authority before continuing.";
    return null;
  }

  function next() {
    const e = stepError(step);
    if (e) { setError(e); return; }
    if (step < 3) setStep(step + 1); else void submit(false);
  }

  async function submit(asDraft: boolean) {
    if (asDraft && d.title.trim().length < 3) { setError("Add a request title of at least 3 characters before saving a draft."); return; }
    if (asDraft && (!d.start || !d.end || d.suburb.trim().length < 2 || !d.state)) { setError("A draft needs a title, start, finish, suburb and state."); return; }
    setBusy(true); setError(null);
    const start = new Date(d.start);
    const end = new Date(d.end);
    try {
      const body = {
        title: d.title.trim(),
        description: d.tasks.trim() || undefined,
        category: d.service,
        participantPostedAs: d.acting,
        urgency: urgencyFor(d.start),
        scheduledStartAt: start.toISOString(),
        scheduledEndAt: end.toISOString(),
        totalHours: Math.round(((end.getTime() - start.getTime()) / 3_600_000) * 100) / 100 || undefined,
        isRecurring: d.recurrence === "WEEKLY",
        durationType: d.recurrence === "WEEKLY" ? "RECURRING" : "ONE_TIME",
        ...(d.recurrence === "WEEKLY" ? { recurrencePattern: { frequency: "WEEKLY", day: start.getDay() } } : {}),
        suburb: d.suburb.trim(),
        state: d.state,
        addressLine: d.privateAddress.trim() || undefined,
        riskSafetyNotes: d.safety.trim() || undefined,
        fundingType: d.funding,
        contactPreferences: { sharePhone: d.sharePhone },
        ...(Number(d.rate) > 0 ? { budgetType: "FIXED_HOURLY", budgetPerHour: Number(d.rate) } : {}),
        workerPreferences: { requirements: d.requirements },
        responsePreferences: {
          whoNeedsSupport: d.person.trim(),
          ...(d.latestArrival ? { latestAcceptableArrivalAt: new Date(d.latestArrival).toISOString() } : {}),
        },
      };
      let jobId: string;
      if (draftId) {
        await api.patch(`/jobs/${draftId}`, body);
        if (!asDraft) await api.patch(`/jobs/${draftId}/publish`, { authorityConfirmed: true });
        jobId = draftId;
      } else {
        const r = await api.post<{ job: { id: string } }>("/jobs", { ...(requestId.current ? { clientRequestId: requestId.current } : {}), ...body, asDraft });
        jobId = r.job.id;
      }
      const target = asDraft ? "/participant/drafts" : `/jobs/${jobId}`;
      // From the popup on the drafts page itself, reload so the saved draft shows.
      if (onClose && window.location.pathname === target) { window.location.reload(); return; }
      onClose?.();
      router.push(target);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save this request.");
      setBusy(false);
    }
  }

  const field = "pd-form-field";
  const content = (
    <>
          {error && <ErrorNote>{error}</ErrorNote>}

          {step === 0 && (
            <>
              <Sec n="01" title="Support request" caption="Who the support is for and what it is.">
              <div className="grid gap-x-4 sm:grid-cols-2">
                <label className={field}>Who needs support? *<input value={d.person} onChange={(e) => up({ person: e.target.value })} /></label>
                <label className={field}>Acting as *
                  <select value={d.acting} onChange={(e) => up({ acting: e.target.value as Draft["acting"] })}><option value="SELF">Self</option><option value="AUTHORISED_REPRESENTATIVE">Authorised representative</option></select>
                </label>
                <label className={field}>Request title *<input value={d.title} maxLength={200} onChange={(e) => up({ title: e.target.value })} /></label>
                <label className={field}>Service *
                  <select value={d.service} onChange={(e) => up({ service: e.target.value })}>{SERVICES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                  <TermHelp text={`Service ${SERVICES.map(([, l]) => l).join(" ")}`} />
                </label>
              </div>
              </Sec>
              <Sec n="02" title="Tasks & safety" caption="What needs doing and what the worker should know.">
              <div className="grid gap-x-4 sm:grid-cols-2">
                <label className={field}>Essential tasks *<textarea rows={3} maxLength={5000} value={d.tasks} onChange={(e) => up({ tasks: e.target.value })} /></label>
                <label className={field}>Essential safety summary *<textarea rows={3} maxLength={2000} value={d.safety} onChange={(e) => up({ safety: e.target.value })} /></label>
              </div>
              <fieldset className="m-0 border-0 p-0">
                <legend className="mb-2 text-sm font-semibold text-[#17181d]">Essential worker requirements</legend>
                <div className="flex flex-wrap gap-x-5 gap-y-2">{REQUIREMENTS.map((r) => (
                  <label key={r} className="flex items-center gap-2 text-sm text-[#17181d]">
                    <input type="checkbox" checked={d.requirements.includes(r)} onChange={(e) => up({ requirements: e.target.checked ? [...d.requirements, r] : d.requirements.filter((x) => x !== r) })} />{r}
                  </label>
                ))}</div>
              </fieldset>
              </Sec>
              <Sec n="03" title="Funding & rate" caption="How the support is funded and what you offer.">
              <div className="grid gap-x-4 sm:grid-cols-2">
                <label className={field}>Funding *
                  <select value={d.funding} onChange={(e) => up({ funding: e.target.value })}>{FUNDING.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                  <TermHelp text={`Funding ${FUNDING.map(([, l]) => l).join(" ")}`} />
                </label>
                <label className={field}>Proposed hourly rate AUD *<input type="number" min={1} max={9999} step="0.01" value={d.rate} onChange={(e) => up({ rate: e.target.value })} /></label>
              </div>
              </Sec>
            </>
          )}

          {step === 1 && (
            <Sec>
              <label className={field} style={{ maxWidth: 360 }}>Job category *
                <select value={timing} onChange={(e) => pickTiming(e.target.value as JobTiming | "")}>
                  <option value="">Select…</option>
                  {JOB_TIMINGS.map((t) => <option key={t.key} value={t.key}>{t.label} (starts {t.range})</option>)}
                </select>
              </label>
              {PARTICIPANT_EXTRAS.quickScheduleInWizard && <QuickSchedule start={d.start} end={d.end} onPick={(v) => { up({ ...v, latestArrival: "" }); if (v.start) setTiming(timingForStart(v.start)); }} />}
              <div className="grid gap-x-4 sm:grid-cols-3">
                <label className={field}>Preferred start *<input type="datetime-local" value={d.start} {...(timing ? timingStartBounds(timing) : {})} onChange={(e) => up({ start: e.target.value })} /></label>
                <label className={field}>Finish *<input type="datetime-local" value={d.end} onChange={(e) => up({ end: e.target.value })} /></label>
                <label className={field}>Schedule pattern *
                  <select value={d.recurrence} onChange={(e) => up({ recurrence: e.target.value as Draft["recurrence"] })}><option value="ONE_OFF">One-off</option><option value="WEEKLY">Weekly</option></select>
                </label>
              </div>
              <details className="mb-3 rounded-lg border border-[#e4e6ed] px-3 py-2" open={!!d.latestArrival}>
                <summary className="cursor-pointer text-sm font-semibold text-[#17181d]">Add more details</summary>
                <label className={`${field} mt-2`}>Latest acceptable arrival<input type="datetime-local" value={d.latestArrival} onChange={(e) => up({ latestArrival: e.target.value })} /></label>
              </details>
              {tier && <p className="m-0 mb-2 flex items-center gap-2 text-sm text-[#17181d]">Timing: <TierBadge urgency={tier} /></p>}
              <p className="m-0 text-sm text-[#69707e]">Choose the job category first; the start is limited to its window. Weekly support starts from the first occurrence.</p>
            </Sec>
          )}

          {step === 2 && (
            <Sec n="01" title="Location" caption="The suburb is public; the exact location stays private.">
              <div className="grid gap-x-4 sm:grid-cols-3">
                <label className={field}>Public suburb *<input value={d.suburb} onChange={(e) => up({ suburb: e.target.value })} /></label>
                <label className={field}>Private location *<input value={d.privateAddress} maxLength={200} onChange={(e) => up({ privateAddress: e.target.value })} /></label>
              </div>
              <StateDetails empty={!d.state}>
                <label className={`${field} mt-2`} style={{ maxWidth: 240 }}>State *
                  <select value={d.state} onChange={(e) => up({ state: e.target.value })}><option value="">Select…</option>{STATES.map((s) => <option key={s}>{s}</option>)}</select>
                </label>
              </StateDetails>
              <p className="m-0 text-sm text-[#69707e]">The exact location is private until authorised confirmation.</p>
              {PARTICIPANT_EXTRAS.sharePhoneInWizard && <label className="pd-checkline mt-3"><input type="checkbox" checked={d.sharePhone} onChange={(e) => up({ sharePhone: e.target.checked })} />Share my phone number with professionals I shortlist or select. Otherwise they use in-app messages only.</label>}
            </Sec>
          )}

          {step === 3 && (
            <Sec>
              <div className="mb-3 flex flex-wrap gap-2">{tier && <TierBadge urgency={tier} />}<span className="pd-badge pd-badge-green">Free participant posting</span></div>
              <dl className="m-0 mb-4">{[
                ["Request", d.title], ["Service", label(SERVICES, d.service)], ["Start", when(d.start)], ["Finish", when(d.end)],
                ["Schedule", d.recurrence === "WEEKLY" ? "Weekly" : "One-off"], ["Public area", `${d.suburb}${d.state ? `, ${d.state}` : ""}`],
                ["Tasks", d.tasks], ["Safety", d.safety], ["Requirements", d.requirements.join(", ") || "None"],
                ["Funding", label(FUNDING, d.funding)], ["Rate", d.rate ? `$${Number(d.rate).toFixed(2)}/hr` : "—"],
              ].map(([k, v]) => (
                <div key={k} className="flex gap-6 border-b border-[#eef0f4] py-2.5 text-sm"><dt className="w-36 shrink-0 text-[#69707e]">{k}</dt><dd className="m-0 whitespace-pre-wrap text-[#17181d]">{v}</dd></div>
              ))}</dl>
              <label className="pd-checkline"><input type="checkbox" checked={d.authority} onChange={(e) => up({ authority: e.target.checked })} />I am authorised to arrange this support and share necessary information.</label>
              <p className="m-0 mt-2 text-sm text-[#69707e]">Review private location and funding with the parties. Shiftify does not invoice for or pay for support.</p>
            </Sec>
          )}
    </>
  );
  // Same layout on the page and in the popup; the popup is the page laid over a dimmed backdrop.
  const shell = (
    <div className="pw-form space-y-5">
      <p className="sr-only" aria-live="polite">Step {step + 1} of {STEPS.length} · {STEPS[step]}</p>
      <WizardHeader steps={STEPS} step={step} onStep={(i) => { setError(null); setStep(i); }}
        eyebrow="Requests & Responses" title="Post support request" subtitle="Free for participants. The exact location stays private until support is confirmed."
        links={onClose ? [] : [{ href: "/jobs/my", label: "All requests" }, { href: "/jobs/my?view=responses", label: "Responses" }]} />
      <div className="space-y-5">{content}</div>
      <WizardFooter steps={STEPS} step={step} busy={busy} cancelHref="/jobs/my" onCancel={onClose}
        onBack={() => { setError(null); setStep(step - 1); }} onSaveDraft={() => void submit(true)} onNext={next} onPublish={() => void submit(false)}
        publishLabel="Post request — Free" publishingLabel="Saving…" />
    </div>
  );
  if (onClose) {
    return (
      <div className="fixed inset-0 z-[100] overflow-y-auto bg-black/55 p-4 sm:p-8" role="dialog" aria-modal="true" aria-label="Post support request"
        onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
        <div className="mx-auto w-full max-w-[1000px] rounded-[32px] bg-[#fafafa] p-4 sm:p-5">{shell}</div>
      </div>
    );
  }
  return <div className="ws-page">{shell}</div>;
}
