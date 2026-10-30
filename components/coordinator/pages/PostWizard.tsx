"use client";

// Support Coordinator "Post Support Request": the approved nine-step wizard. Timing category is
// calculated from the actual start; the request is created through the same POST /jobs contract
// as the tier journeys (urgency, schedule, location, safety, funding and visibility fields).

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiError } from "@/lib/api";
import { getPostAttemptId } from "@/lib/store/guestJobDraft";
import { postFailureMessage } from "@/lib/guestDraftResume";
import { SERVICE_CATALOGUE } from "@/lib/constants/support-catalogue";
import { LiveRequestScreen } from "@/components/jobs/post/shared";
import {
  WorkspacePage, Panel, SubTabs, OutlineButton, PrimaryButton, ErrorNote, fieldClass, BORDER, TIER_LABEL,
  useCoordinatorParticipants, useParticipantScope, shortName,
} from "@/components/coordinator/workspace-ui";

const STEPS = [
  "Participant & authority", "Support & tasks", "Schedule", "Location", "Support & safety",
  "Professional requirements", "Funding & agreement", "Visibility", "Review & publish",
];

const PURPOSES: [string, string][] = [
  ["NEW_SUPPORT", "New support needed"], ["REPLACEMENT", "Replacement for cancelled service"], ["SERVICE_GAP", "Ongoing service gap"],
  ["TEMPORARY_BRIDGE", "Temporary bridge support"], ["HOSPITAL_DISCHARGE", "Hospital discharge / transition"],
  ["PROVIDER_CHANGE", "Provider change / transfer"], ["TRIAL", "Trial support"], ["HOUSING_SOURCING", "Housing-related support sourcing"], ["OTHER", "Other"],
];
const SETTINGS: [string, string][] = [
  ["AT_HOME", "Participant home"], ["COMMUNITY", "Community location"], ["APPOINTMENT", "Appointment / activity"],
  ["PICKUP", "Pick-up / drop-off"], ["PROVIDER", "Provider setting"], ["COMBINATION", "Other"],
];
const SAFETY: [string, string][] = [
  ["NONE", "No additional safety information"], ["INSTRUCTIONS", "Support instructions apply"], ["TWO_PERSON", "Two-person support / hoist"],
  ["BEHAVIOUR", "Behaviour support plan"], ["MEDICATION", "Medication / health plan"], ["CLINICAL", "Clinical / high-intensity support"], ["ACCESS", "Environmental / access risks"],
];
const CHECKS = ["NDIS Worker Screening", "Working with Children Check", "First aid", "CPR", "Manual handling", "Driver licence", "Insured vehicle", "Relevant nursing qualification", "Participant-specific training", "Behaviour support experience"];
const CONTINUITY = ["Same professional preferred", "Provider team acceptable", "Coordinator approval for replacement", "Backup worker required"];
const FUNDING: [string, string][] = [["SELF_MANAGED", "Self-managed"], ["PLAN_MANAGED", "Plan-managed"], ["NDIA_MANAGED", "NDIA-managed"], ["PRIVATE", "Private"], ["DISCUSS", "To be confirmed"]];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// Timing label follows the actual start (hours from now).
export function tierForStart(startIso: string): "RAPID" | "URGENT" | "LAST_MINUTE" | "ROUTINE" {
  const h = (new Date(startIso).getTime() - Date.now()) / 3_600_000;
  return h <= 2 ? "RAPID" : h <= 6 ? "URGENT" : h <= 48 ? "LAST_MINUTE" : "ROUTINE";
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block text-[13px] font-medium text-[#17181d]">
      {label}
      <span className="mt-1.5 block font-normal">{children}</span>
      {hint && <span className="mt-1 block text-xs font-normal text-[#69707e]">{hint}</span>}
    </label>
  );
}
function Chips({ options, value, onToggle }: { options: string[]; value: string[]; onToggle: (o: string) => void }) {
  return (
    <span className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o} type="button" onClick={() => onToggle(o)}
          className={`rounded-lg border px-3 py-2 text-[13px] font-semibold ${value.includes(o) ? "border-[#e5a5be] bg-[#fff0f5] text-[#c91355]" : `${BORDER} bg-white text-[#17181d] hover:bg-slate-50`}`}>{o}</button>
      ))}
    </span>
  );
}
const toggle = (arr: string[], o: string) => (arr.includes(o) ? arr.filter((x) => x !== o) : [...arr, o]);
const ctl = `${fieldClass} w-full`;

export function CoordinatorPostWizard() {
  const participants = useCoordinatorParticipants().filter((p) => !/Pending/.test(p.meta ?? ""));
  const [scope, setScope] = useParticipantScope();
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ id: string; draft: boolean; tier: string } | null>(null);
  const [allowance, setAllowance] = useState<{ applies: boolean; remaining: number } | null>(null);
  const [homeState, setHomeState] = useState("");

  // 1
  const [participantId, setParticipantId] = useState("");
  const [purpose, setPurpose] = useState("");
  const [caseRef, setCaseRef] = useState("");
  const [authorised, setAuthorised] = useState(false);
  // 2
  const [title, setTitle] = useState("");
  const [service, setService] = useState(SERVICE_CATALOGUE[0].id as string);
  const [tasks, setTasks] = useState<string[]>([]);
  const [assist, setAssist] = useState("");
  const [publicDesc, setPublicDesc] = useState("");
  // 3
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [repeat, setRepeat] = useState("ONE_TIME");
  const [days, setDays] = useState<string[]>([]);
  const [repeatUntil, setRepeatUntil] = useState("");
  const [latest, setLatest] = useState("");
  const [flex, setFlex] = useState("EXACT");
  // 4
  const [delivery, setDelivery] = useState("IN_PERSON");
  const [suburb, setSuburb] = useState("");
  const [postcode, setPostcode] = useState("");
  const [setting, setSetting] = useState("AT_HOME");
  const [privateAddress, setPrivateAddress] = useState("");
  // 5
  const [commPrefs, setCommPrefs] = useState("");
  const [safety, setSafety] = useState("NONE");
  const [capability, setCapability] = useState("");
  const [safetyDetail, setSafetyDetail] = useState("");
  const [escalation, setEscalation] = useState("");
  const [safetyConfirmed, setSafetyConfirmed] = useState(false);
  // 6
  const [seeking, setSeeking] = useState("EITHER");
  const [workers, setWorkers] = useState("1");
  const [gender, setGender] = useState("NONE");
  const [language, setLanguage] = useState("");
  const [reason, setReason] = useState("");
  const [checks, setChecks] = useState<string[]>([]);
  const [continuity, setContinuity] = useState<string[]>([]);
  // 7
  const [funding, setFunding] = useState("");
  const [rateMode, setRateMode] = useState("QUOTE");
  const [rate, setRate] = useState("");
  const [travel, setTravel] = useState("DISCUSS");
  const [needAgreement, setNeedAgreement] = useState(false);
  const [needApproval, setNeedApproval] = useState(false);
  const [internalNote, setInternalNote] = useState("");
  // 8
  const [audience, setAudience] = useState("ALL");
  const [radius, setRadius] = useState("25");
  const [identity, setIdentity] = useState("INITIALS");
  // 9
  const [confirmPrivacy, setConfirmPrivacy] = useState(false);
  const [confirmAccurate, setConfirmAccurate] = useState(false);

  useEffect(() => {
    api.get<{ allowance: { applies: boolean; remaining: number } }>("/subscriptions/me/allowance").then((r) => setAllowance(r.allowance ?? null)).catch(() => undefined);
    api.get<{ user: { defaultState?: string | null } }>("/users/me").then((r) => setHomeState(r.user.defaultState ?? "")).catch(() => undefined);
  }, []);
  useEffect(() => { if (scope !== "ALL" && !participantId) setParticipantId(scope); }, [scope, participantId]);

  const category = SERVICE_CATALOGUE.find((c) => c.id === service) ?? SERVICE_CATALOGUE[0];
  const startIso = start ? new Date(start).toISOString() : "";
  const tier = useMemo(() => (startIso ? tierForStart(startIso) : "ROUTINE"), [startIso]);
  const participantName = participants.find((p) => p.id === participantId)?.name ?? "Participant";

  function validate(s: number): string | null {
    if (s === 0) {
      if (!participantId || !purpose) return "Choose a participant and a request purpose.";
      if (!authorised) return "Confirm your authority before continuing.";
    }
    if (s === 1 && (title.trim().length < 3 || !tasks.length)) return "Add a title and at least one essential task.";
    if (s === 1 && !assist) return "Choose the assistance / transfer requirement.";
    if (s === 2) {
      if (!start || !end) return "Add the first support start and end.";
      if (new Date(start).getTime() <= Date.now() || new Date(end) <= new Date(start)) return "Choose a future start and an end after the start.";
      if (latest && (new Date(latest) < new Date(start) || new Date(latest) >= new Date(end))) return "Latest arrival must be at or after the preferred start and before the finish.";
      if (repeat !== "ONE_TIME" && !repeatUntil) return "Choose when the repeat ends.";
    }
    if (s === 3 && (!suburb.trim() || !postcode.trim() || !privateAddress.trim())) return "Add the suburb, postcode and private address instructions.";
    if (s === 4) {
      if (!capability.trim() || !safetyDetail.trim()) return "Add the public capability summary and the private safety instructions.";
      if (!safetyConfirmed) return "Confirm you have reviewed the safety information.";
    }
    if (s === 5 && (gender !== "NONE" || language.trim()) && !reason.trim()) return "Add the reason for the essential requirement.";
    if (s === 6) {
      if (!funding) return "Choose how funding is managed.";
      if (rateMode === "OFFERED" && !(parseFloat(rate) > 0)) return "Add the offered hourly rate.";
    }
    if (s === 8 && (!confirmPrivacy || !confirmAccurate)) return "Confirm both statements before publishing.";
    return null;
  }

  function next() {
    const e = validate(step);
    setError(e);
    if (!e) { setStep(step + 1); window.scrollTo({ top: 0, behavior: "smooth" }); }
  }

  function buildBody(asDraft: boolean): Record<string, unknown> {
    const safetyFlags = safety === "NONE" ? undefined : {
      twoPersonSupport: safety === "TWO_PERSON" || undefined,
      behaviourPlan: safety === "BEHAVIOUR" || undefined,
      medicationMonitoring: safety === "MEDICATION" || undefined,
      accessIssues: safety === "ACCESS" || undefined,
      other: safety === "INSTRUCTIONS" || safety === "CLINICAL" || undefined,
    };
    const recurrencePattern = repeat === "ONE_TIME"
      ? { type: "ONE_TIME", flexible: flex !== "EXACT" }
      : { type: "ONGOING", arrangement: repeat, days: repeat === "WEEKLY" ? days : undefined, endDate: repeatUntil || undefined, flexible: flex !== "EXACT" };
    const hours = (new Date(end).getTime() - new Date(start).getTime()) / 3_600_000;
    const fundingBudget = rateMode === "OFFERED" ? "FIXED_HOURLY" : rateMode === "QUOTE" ? "OPEN" : "DISCUSS";
    const notes = [
      internalNote.trim(),
      needAgreement ? "Service agreement required before confirmation" : "",
      needApproval ? "Participant / representative approval required before confirmation" : "",
    ].filter(Boolean).join("; ");
    return {
      title: title.trim(),
      description: capability.trim() || publicDesc.trim() || undefined,
      category: category.id,
      urgency: tier,
      scheduledStartAt: new Date(start).toISOString(),
      scheduledEndAt: new Date(end).toISOString(),
      totalHours: Number.isFinite(hours) && hours > 0 ? Math.round(hours * 100) / 100 : undefined,
      isRecurring: repeat !== "ONE_TIME",
      recurrencePattern,
      timeFlexibility: flex,
      suburb: suburb.trim(),
      state: homeState || "NSW",
      postcode: postcode.trim() || undefined,
      addressLine: privateAddress.trim() || undefined,
      serviceDeliveryMode: delivery === "IN_PERSON" ? setting : "ONLINE",
      selectedTasks: { primaryCategory: category.id, categories: [{ id: category.id, label: category.label, tasks, answers: assist ? { assistanceRequirement: assist } : {} }] },
      requestPurposeCategory: purpose || undefined,
      caseReference: caseRef.trim() || undefined,
      forParticipantUserId: participantId,
      safetyFlags,
      riskSafetyNotes: safetyDetail.trim() || undefined,
      emergencyContactName: escalation.trim() || undefined,
      workersRequired: Math.max(1, parseInt(workers, 10) || 1),
      workerPreferences: {
        workerOrProvider: seeking === "EITHER" ? undefined : seeking,
        genderRequirement: gender !== "NONE" ? gender : undefined,
        language: language.trim() || undefined,
        essentialReason: reason.trim() || undefined,
        requiredChecks: checks.length ? checks : undefined,
        continuity: continuity.length ? continuity : undefined,
        communicationPreferences: commPrefs.trim() || undefined,
        searchRadiusKm: Number(radius),
        publicSupportDescription: publicDesc.trim() || undefined,
      },
      fundingType: funding || undefined,
      budgetType: fundingBudget,
      budgetPerHour: rateMode === "OFFERED" ? parseFloat(rate) : undefined,
      allowQuotes: rateMode === "QUOTE",
      travelReimbursement: travel,
      internalNote: notes || undefined,
      visibilityTarget: audience,
      hideParticipantName: identity === "ANONYMOUS",
      clientRequestId: asDraft ? undefined : getPostAttemptId(),
      asDraft,
    };
  }

  async function submit(asDraft: boolean) {
    if (!asDraft) {
      const e = validate(8);
      setError(e);
      if (e) return;
    } else if (!title.trim() || !start || !end || !suburb.trim()) {
      setError("Add at least a title, schedule and suburb before saving a draft.");
      return;
    }
    setBusy(true); setError(null);
    try {
      const res = await api.post<{ job: { id: string; status?: string } }>("/jobs", buildBody(asDraft), { timeout: 45_000 });
      setDone({ id: res.job.id, draft: asDraft || res.job.status === "DRAFT", tier });
    } catch (err) {
      setError(err instanceof ApiError && err.code === "SUBSCRIPTION_LIMIT"
        ? "You have used your free support-request posts. Choose a plan to publish more."
        : postFailureMessage(err));
    } finally { setBusy(false); }
  }

  if (done) return <LiveRequestScreen tier={done.tier as "RAPID" | "URGENT" | "LAST_MINUTE" | "ROUTINE"} tierLabel={TIER_LABEL[done.tier] ?? "Support"} jobId={done.id} isDraft={done.draft} audience="COORDINATOR" />;

  const row = (k: string, v: ReactNode) => (
    <div className="grid grid-cols-[130px_1fr] gap-3 border-b border-[#e4e6ed] py-2.5 text-sm last:border-0"><span className="text-[#69707e]">{k}</span><span className="text-[#17181d]">{v}</span></div>
  );
  const when = (iso: string) => new Date(iso).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

  return (
    <WorkspacePage
      title="Post Support Request"
      description="Case-linked support, with private information kept separate."
      participantView={{ value: scope, onChange: setScope, participants }}
      actions={<OutlineButton size="md" onClick={() => void submit(true)} disabled={busy}>Save draft</OutlineButton>}
    >
      <SubTabs items={[
        { label: "All requests", href: "/jobs/my" },
        { label: "Responses", href: "/jobs/my?view=responses" },
        { label: "Post support request", active: true },
      ]} />
      <div className="grid grid-cols-1 gap-[22px] lg:grid-cols-[260px_minmax(0,1fr)]">
        <Panel title="Post support request" bodyClassName="p-3">
          <ol className="m-0 list-none space-y-1 p-0">
            {STEPS.map((s, i) => (
              <li key={s} className={`flex items-center gap-3 rounded-lg px-3 py-2 text-xs ${i === step ? "bg-brand-50 font-bold text-[#c91355]" : i < step ? "text-[#17181d]" : "text-[#69707e]"}`}>
                <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border text-xs ${i === step ? "font-bold" : "font-normal"} ${i <= step ? "border-brand-600 bg-brand-600 text-white" : `${BORDER} bg-white`}`}>{i + 1}</span>{s}
              </li>
            ))}
          </ol>
          <p className="mt-3 px-3 text-[11px] text-[#69707e]">Progress saves on each step.</p>
        </Panel>

        <Panel title={`${step + 1}. ${STEPS[step]}`} action={<span className="text-xs font-normal text-[#69707e]">{step + 1} / 9</span>} bodyClassName="p-6">
          {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
          <div className="space-y-5">
            {step === 0 && (<>
              <Field label="Who is this support for? *">
                <select className={ctl} value={participantId} onChange={(e) => setParticipantId(e.target.value)}>
                  <option value="">Choose participant</option>
                  {participants.map((p) => <option key={p.id} value={p.id}>{shortName(p.name)}{p.meta ? ` · ${p.meta}` : ""}</option>)}
                </select>
              </Field>
              <Field label="Request purpose *">
                <select className={ctl} value={purpose} onChange={(e) => setPurpose(e.target.value)}>
                  <option value="">Select…</option>
                  {PURPOSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </Field>
              <Field label="Private case / goal reference"><input className={ctl} value={caseRef} onChange={(e) => setCaseRef(e.target.value)} maxLength={120} /></Field>
              <label className="flex items-start gap-2 text-sm text-slate-800"><input type="checkbox" className="mt-1" checked={authorised} onChange={(e) => setAuthorised(e.target.checked)} />I am currently authorised to post and manage this request for this participant.</label>
              <OutlineButton href="/participants">Add or connect participant</OutlineButton>
            </>)}

            {step === 1 && (<>
              <Field label="Request title *" hint="Describe the support need. Do not include a participant’s full name, address or clinical details."><input className={ctl} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} /></Field>
              <Field label="Primary support service *">
                <select className={ctl} value={service} onChange={(e) => { setService(e.target.value); setTasks([]); }}>
                  {SERVICE_CATALOGUE.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </Field>
              <Field label="Essential tasks *"><Chips options={category.tasks} value={tasks} onToggle={(o) => setTasks(toggle(tasks, o))} /></Field>
              <Field label="Assistance / transfer requirement *">
                <select className={ctl} value={assist} onChange={(e) => setAssist(e.target.value)}>
                  <option value="">Choose</option>
                  {["Prompting / supervision", "One-person assistance", "Two-person assistance", "Hoist / equipment"].map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </Field>
              <Field label="Additional public support description" hint="Optional. Keep the public description free of identifying or clinical information."><textarea className={`${ctl} h-24 py-2`} value={publicDesc} onChange={(e) => setPublicDesc(e.target.value)} maxLength={2000} /></Field>
            </>)}

            {step === 2 && (<>
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="First support start *"><input type="datetime-local" className={ctl} value={start} onChange={(e) => setStart(e.target.value)} /></Field>
                <Field label="First support end *"><input type="datetime-local" className={ctl} value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
              </div>
              <Field label="Repeat pattern">
                <select className={ctl} value={repeat} onChange={(e) => setRepeat(e.target.value)}>
                  <option value="ONE_TIME">One-time</option><option value="WEEKLY">Weekly</option><option value="DAILY">Daily</option>
                </select>
              </Field>
              {repeat === "WEEKLY" && <Field label="Days"><Chips options={DAYS} value={days} onToggle={(o) => setDays(toggle(days, o))} /></Field>}
              {repeat !== "ONE_TIME" && <Field label="Repeat until *"><input type="date" className={ctl} value={repeatUntil} onChange={(e) => setRepeatUntil(e.target.value)} /></Field>}
              <Field label="Latest acceptable arrival" hint="Optional. A later arrival can still help only if the participant agrees. This does not change the timing category."><input type="datetime-local" className={ctl} value={latest} onChange={(e) => setLatest(e.target.value)} /></Field>
              <Field label="Timing flexibility">
                <select className={ctl} value={flex} onChange={(e) => setFlex(e.target.value)}>
                  <option value="EXACT">Exact start time</option><option value="FLEXIBLE_SLIGHT">Within 30 minutes</option><option value="FLEXIBLE_ANYTIME">Within 1 hour</option><option value="DISCUSS">Discuss with coordinator</option>
                </select>
              </Field>
              <p className="m-0 rounded-lg bg-slate-50 px-4 py-3 text-xs text-slate-600">Timing category is calculated from the actual start: Last Min 0–2 h; Urgent &gt;2–6 h; Short Notice &gt;6–48 h; Routine &gt;48 h. Current category: <strong>{TIER_LABEL[tier]}</strong>. These labels do not guarantee a response.</p>
            </>)}

            {step === 3 && (<>
              <Field label="Delivery">
                <select className={ctl} value={delivery} onChange={(e) => setDelivery(e.target.value)}>
                  <option value="IN_PERSON">In person</option><option value="ONLINE">Online</option><option value="PHONE">Phone</option>
                </select>
              </Field>
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Suburb *"><input className={ctl} value={suburb} onChange={(e) => setSuburb(e.target.value)} /></Field>
                <Field label="Postcode *"><input className={ctl} value={postcode} onChange={(e) => setPostcode(e.target.value)} maxLength={4} /></Field>
              </div>
              <Field label="Support setting">
                <select className={ctl} value={setting} onChange={(e) => setSetting(e.target.value)}>
                  {SETTINGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </Field>
              <Field label="Private address / meeting instructions *" hint="Shared only with the authorised confirmed professional after consent. Never published on the board or map."><textarea className={`${ctl} h-24 py-2`} value={privateAddress} onChange={(e) => setPrivateAddress(e.target.value)} maxLength={200} /></Field>
            </>)}

            {step === 4 && (<>
              <Field label="Communication, routine and cultural preferences (private)"><textarea className={`${ctl} h-20 py-2`} value={commPrefs} onChange={(e) => setCommPrefs(e.target.value)} /></Field>
              <Field label="Support and safety considerations *">
                <select className={ctl} value={safety} onChange={(e) => setSafety(e.target.value)}>{SAFETY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              </Field>
              <Field label="Public suitability and capability summary *" hint="Describe the capability required; do not identify the participant or disclose a diagnosis."><textarea className={`${ctl} h-20 py-2`} value={capability} onChange={(e) => setCapability(e.target.value)} maxLength={2000} /></Field>
              <Field label="Detailed support / safety instructions (private) *"><textarea className={`${ctl} h-24 py-2`} value={safetyDetail} onChange={(e) => setSafetyDetail(e.target.value)} maxLength={2000} /></Field>
              <Field label="Private escalation contact"><input className={ctl} value={escalation} onChange={(e) => setEscalation(e.target.value)} maxLength={120} /></Field>
              <label className="flex items-start gap-2 text-sm text-slate-800"><input type="checkbox" className="mt-1" checked={safetyConfirmed} onChange={(e) => setSafetyConfirmed(e.target.checked)} />I have reviewed safety information and identified essential requirements before any professional accepts.</label>
              <p className="m-0 text-xs text-[#69707e]">Shiftify is a connection platform, not an emergency response service. Immediate danger or medical emergencies require emergency services.</p>
            </>)}

            {step === 5 && (<>
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Seeking *">
                  <select className={ctl} value={seeking} onChange={(e) => setSeeking(e.target.value)}>
                    <option value="EITHER">Worker or provider</option><option value="WORKER">Independent Support Worker</option><option value="PROVIDER">Provider</option><option value="REGISTERED_PROVIDER">Registered provider</option>
                  </select>
                </Field>
                <Field label="Number of workers *"><input type="number" min={1} max={50} className={ctl} value={workers} onChange={(e) => setWorkers(e.target.value)} /></Field>
                <Field label="Essential gender requirement">
                  <select className={ctl} value={gender} onChange={(e) => setGender(e.target.value)}>
                    <option value="NONE">No preference</option><option value="FEMALE">Female</option><option value="MALE">Male</option><option value="DISCUSS">Discuss privately</option>
                  </select>
                </Field>
                <Field label="Language / Auslan requirement"><input className={ctl} value={language} onChange={(e) => setLanguage(e.target.value)} /></Field>
              </div>
              {(gender !== "NONE" || language.trim()) && <Field label="Reason for essential requirement *"><input className={ctl} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>}
              <Field label="Required checks and capabilities"><Chips options={CHECKS} value={checks} onToggle={(o) => setChecks(toggle(checks, o))} /></Field>
              <Field label="Continuity preference"><Chips options={CONTINUITY} value={continuity} onToggle={(o) => setContinuity(toggle(continuity, o))} /></Field>
            </>)}

            {step === 6 && (<>
              <Field label="Funding management *">
                <select className={ctl} value={funding} onChange={(e) => setFunding(e.target.value)}><option value="">Select…</option>{FUNDING.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              </Field>
              <Field label="Rate arrangement *">
                <select className={ctl} value={rateMode} onChange={(e) => setRateMode(e.target.value)}>
                  <option value="QUOTE">Ask for a quote</option><option value="OFFERED">Offered hourly rate</option><option value="DISCUSS">Discuss directly</option>
                </select>
              </Field>
              {rateMode === "OFFERED" && <Field label="Offered hourly rate ($) *"><input type="number" min={0} className={ctl} value={rate} onChange={(e) => setRate(e.target.value)} /></Field>}
              <Field label="Travel arrangement">
                <select className={ctl} value={travel} onChange={(e) => setTravel(e.target.value)}>
                  <option value="DISCUSS">Discuss directly</option><option value="INCLUDED">Included in agreed rate</option><option value="ADDITIONAL">Separate agreed travel</option><option value="NOT_REQUIRED">No travel reimbursement</option>
                </select>
              </Field>
              <label className="flex items-start gap-2 text-sm text-slate-800"><input type="checkbox" className="mt-1" checked={needAgreement} onChange={(e) => setNeedAgreement(e.target.checked)} />Service agreement required before confirmation</label>
              <label className="flex items-start gap-2 text-sm text-slate-800"><input type="checkbox" className="mt-1" checked={needApproval} onChange={(e) => setNeedApproval(e.target.checked)} />Participant / representative approval required before confirmation</label>
              <Field label="Internal coordination note" hint="Visible only to authorised coordinators. Never sent with the public request."><textarea className={`${ctl} h-20 py-2`} value={internalNote} onChange={(e) => setInternalNote(e.target.value)} maxLength={2000} /></Field>
              <p className="m-0 text-xs text-[#69707e]">Rates are indicative and agreed directly between the parties. Shiftify does not process support payments, invoices, claims or wages.</p>
            </>)}

            {step === 7 && (<>
              <div className="grid gap-4 md:grid-cols-3">
                <Field label="Who can respond?">
                  <select className={ctl} value={audience} onChange={(e) => setAudience(e.target.value)}>
                    <option value="ALL">Eligible workers and providers</option><option value="WORKERS_ONLY">Workers only</option><option value="PROVIDERS_ONLY">Providers only</option><option value="INVITE_ONLY">Invited professionals only</option>
                  </select>
                </Field>
                <Field label="Search radius (km)">
                  <select className={ctl} value={radius} onChange={(e) => setRadius(e.target.value)}>{["5", "10", "25", "50", "100"].map((r) => <option key={r}>{r}</option>)}</select>
                </Field>
                <Field label="Public participant identity">
                  <select className={ctl} value={identity} onChange={(e) => setIdentity(e.target.value)}><option value="INITIALS">Initials only</option><option value="ANONYMOUS">Anonymous participant</option></select>
                </Field>
              </div>
              <p className="m-0 text-xs text-[#69707e]">Full names, exact addresses, contact details, clinical plans, funding identifiers and internal notes are not published. Detailed instructions are shared privately after authority and professional eligibility checks.</p>
              <div className={`rounded-lg border ${BORDER} p-4`}>
                <p className="m-0 text-[11px] font-bold uppercase tracking-wide text-[#69707e]">Public board preview</p>
                <p className="mt-2 text-sm font-extrabold text-[#17181d]">{title || "Request title"}</p>
                <p className="mt-1 text-xs text-slate-500">{identity === "ANONYMOUS" ? "Participant" : shortName(participantName)} · {suburb || "Suburb"} · {TIER_LABEL[tier]}</p>
                <p className="mt-1 text-xs text-slate-500">{category.label}{tasks.length ? ` · ${tasks.join(", ")}` : ""}</p>
              </div>
            </>)}

            {step === 8 && (<>
              <div>
                <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-[#69707e]">Public request summary</p>
                {row("Request", title)}
                {row("Participant", identity === "ANONYMOUS" ? "Participant" : shortName(participantName))}
                {row("Support", `${category.label}${tasks.length ? ` · ${tasks.join(", ")}` : ""}`)}
                {row("When", `${start ? when(start) : ""} — ${end ? when(end) : ""} · ${TIER_LABEL[tier]}`)}
                {row("Repeat", repeat === "ONE_TIME" ? "One-time" : repeat === "WEEKLY" ? `Weekly${days.length ? ` · ${days.join(", ")}` : ""}` : "Daily")}
                {row("Location", `${suburb} ${postcode}`)}
                {row("Seeking", `${seeking === "EITHER" ? "Worker or provider" : seeking === "WORKER" ? "Independent Support Worker" : seeking === "PROVIDER" ? "Provider" : "Registered provider"} · ${workers} worker(s)`)}
                {row("Requirements", checks.length ? checks.join(", ") : "None specified")}
                {row("Rate", rateMode === "OFFERED" ? `Offered hourly rate: $${parseFloat(rate || "0").toFixed(2)}/hour` : rateMode === "QUOTE" ? "Quote requested" : "Discuss directly")}
                {row("Visibility", audience === "ALL" ? "Eligible workers and providers" : audience === "WORKERS_ONLY" ? "Workers only" : audience === "PROVIDERS_ONLY" ? "Providers only" : "Invited professionals only")}
                {row("Capability summary", capability)}
              </div>
              <div>
                <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-[#69707e]">Private coordination information</p>
                {row("Authority", "Participant")}
                {row("Private location", privateAddress)}
                {row("Safety instructions", safetyDetail)}
                {row("Private note", internalNote || "None")}
              </div>
              <label className="flex items-start gap-2 text-sm text-slate-800"><input type="checkbox" className="mt-1" checked={confirmPrivacy} onChange={(e) => setConfirmPrivacy(e.target.checked)} />I confirm the public summary protects participant identity and I have consent to share necessary private information with authorised professionals.</label>
              <label className="flex items-start gap-2 text-sm text-slate-800"><input type="checkbox" className="mt-1" checked={confirmAccurate} onChange={(e) => setConfirmAccurate(e.target.checked)} />I confirm this request reflects the participant’s needs and the essential support and safety information is accurate.</label>
              <p className="m-0 text-xs text-[#69707e]">{allowance?.applies && allowance.remaining <= 0 ? "Your free actions are used. Choose a subscription or a one-request Shift Pass before publishing." : allowance?.applies ? `Publishing uses one of your ${allowance.remaining} remaining free support-request posts.` : "Included in Shiftify Pro. Publishing uses no introductory action."}</p>
            </>)}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#e4e6ed] pt-5">
            <div className="flex gap-2">
              {step === 0 ? <OutlineButton size="md" href="/jobs/my">Cancel</OutlineButton> : <OutlineButton size="md" onClick={() => { setError(null); setStep(step - 1); }}>Back</OutlineButton>}
            </div>
            <div className="flex gap-2">
              <OutlineButton size="md" onClick={() => void submit(true)} disabled={busy}>Save draft</OutlineButton>
              {step < 8 ? <PrimaryButton size="md" onClick={next}>Continue</PrimaryButton> : <PrimaryButton size="md" onClick={() => void submit(false)} disabled={busy}>{busy ? "Publishing…" : "Publish support request"}</PrimaryButton>}
            </div>
          </div>
        </Panel>
      </div>
    </WorkspacePage>
  );
}
