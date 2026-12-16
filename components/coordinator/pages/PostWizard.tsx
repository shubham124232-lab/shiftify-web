"use client";

// Support Coordinator "Post Support Request": four steps (What, When, Where, Review) matching the
// client coordinator workspace demo (Nov 2026); previously nine steps. Timing category is
// calculated from the actual start; the request is created through the same POST /jobs contract
// as the tier journeys (urgency, schedule, location, safety, funding and visibility fields).

import { AU_STATES } from "@/lib/constants/states";
import { JOB_TIMINGS, defaultStartFor, startFitsTiming, timingForStart, timingLabel, timingStartBounds, type JobTiming } from "@/lib/job-timing";
import Link from "next/link";
import { WizardHeader, WizardFooter, WizardSection, wizardCardCls } from "@/components/shared/PostWizardChrome";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, ApiError } from "@/lib/api";
import { getPostAttemptId } from "@/lib/store/guestJobDraft";
import { postFailureMessage } from "@/lib/guestDraftResume";
import { SERVICE_CATALOGUE } from "@/lib/constants/support-catalogue";
import { LiveRequestScreen } from "@/components/jobs/post/shared";
import { useCoordinatorPlan } from "@/components/coordinator/useCoordinatorPlan";
import {
  WorkspacePage, ErrorNote, BORDER, TIER_LABEL,
  useCoordinatorParticipants, useParticipantScope, shortName,
} from "@/components/coordinator/workspace-ui";

const STEPS = ["What", "When", "Where", "Review"];

// The saved request fields a draft brings back into the wizard (GET /jobs/:id).
type Loose = Record<string, unknown>;
interface SavedDraft {
  id: string; status: string; title?: string; category?: string; description?: string | null;
  forParticipantUserId?: string | null; requestPurposeCategory?: string | null; caseReference?: string | null;
  scheduledStartAt?: string | null; scheduledEndAt?: string | null; timeFlexibility?: string | null;
  recurrencePattern?: { type?: string; arrangement?: string; days?: string[]; endDate?: string } | null;
  serviceDeliveryMode?: string | null; suburb?: string | null; state?: string | null; postcode?: string | null; addressLine?: string | null;
  selectedTasks?: { categories?: { tasks?: string[]; answers?: { assistanceRequirement?: string } }[] } | null;
  safetyFlags?: { twoPersonSupport?: boolean; behaviourPlan?: boolean; medicationMonitoring?: boolean; accessIssues?: boolean; other?: boolean } | null;
  riskSafetyNotes?: string | null; emergencyContactName?: string | null; workersRequired?: number | null;
  workerPreferences?: Loose | null; fundingType?: string | null; budgetType?: string | null; budgetPerHour?: number | string | null;
  travelReimbursement?: string | null; visibilityTarget?: string | null; hideParticipantName?: boolean | null;
}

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

// Coordinator demo task lists (coordinator workspace demo, Nov 2026). The shared SERVICE_CATALOGUE is
// used by the other roles, so the coordinator wizard keeps its own copy of the demo wording.
const DEMO_TASKS: Record<string, string[]> = {
  PERSONAL_CARE: ["Showering / bathing", "Dressing / grooming", "Toileting / continence", "Transfers and positioning", "Morning routine", "Evening routine", "Other personal care"],
  DOMESTIC_ASSISTANCE: ["Cleaning", "Laundry", "Shopping / errands", "Meal preparation", "Home organisation", "Skill-building", "Other household task"],
  COMMUNITY_ACCESS: ["Social outing", "Shopping", "Sport / recreation", "Group activity", "Day program", "Family visit", "Travel skills", "Other community activity"],
  TRANSPORT: ["Medical appointment", "Work / study", "Community activity", "One-way trip", "Return trip", "Waiting support", "Other transport"],
  MEAL_PREPARATION: ["Prepare / cook", "Eating / drinking assistance", "Prompting / supervision", "Modified food / fluid preparation", "Grocery shopping", "Other mealtime support"],
  MEDICATION_ASSISTANCE: ["Reminder", "Prompting / supervision", "Assist self-administration", "Authorised administration", "Medication collection", "Recording", "Other medication support"],
  OVERNIGHT_SUPPORT: ["Sleepover", "Active overnight", "Evening-to-morning", "Overnight personal care", "Monitoring / checks", "Other overnight support"],
  HIGH_INTENSITY: ["Complex bowel care", "Enteral feeding", "Severe dysphagia", "Tracheostomy", "Urinary catheter", "Ventilator", "Subcutaneous injection", "Complex wound support", "Other high-intensity task"],
  BEHAVIOUR_SUPPORT: ["Plan implementation", "Positive behaviour strategies", "De-escalation", "Data / incident recording", "Restrictive practice may be involved", "Other behaviour support"],
  NURSING_COMPLEX_CARE: ["Health monitoring", "Wound care", "Continence", "Diabetes-related nursing", "Medication-related nursing", "Post-hospital support", "Other nursing"],
  THERAPY_ASSISTANCE: ["Physiotherapy program", "OT program", "Speech program", "Exercise / skill practice", "Communication program", "Other delegated task"],
  RESPITE: ["In-home respite", "Overnight respite", "Day respite", "Community respite", "Short stay with support", "Other respite"],
  OTHER: ["Other support not listed"],
};
const SERVICE_LABEL: Record<string, string> = { OTHER: "Other disability-related support" };

// Datetime-local value (local time, minutes precision).
const toLocalInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// Timing label follows the actual start (hours from now).
export function tierForStart(startIso: string): "LAST_MINUTE" | "URGENT" | "SHORT_NOTICE" | "ROUTINE" {
  const h = (new Date(startIso).getTime() - Date.now()) / 3_600_000;
  return h <= 2 ? "LAST_MINUTE" : h <= 6 ? "URGENT" : h <= 48 ? "SHORT_NOTICE" : "ROUTINE";
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const required = label.endsWith(" *");
  return (
    <label className="block text-[13px] font-bold text-[#363636]">
      {required ? label.slice(0, -2) : label}{required && <span className="ml-1 text-[#cc2c61]">*</span>}
      <span className="mt-2 block font-normal">{children}</span>
      {hint && <span className="mt-2 block text-xs font-normal text-[#6b6b6b]">{hint}</span>}
    </label>
  );
}
function Chips({ options, value, onToggle }: { options: string[]; value: string[]; onToggle: (o: string) => void }) {
  return (
    <span className="flex flex-wrap gap-2.5">
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <button key={o} type="button" onClick={() => onToggle(o)} aria-pressed={on}
            className={`inline-flex h-[38px] items-center gap-2 rounded-full border-2 px-[18px] text-[13.5px] font-bold ${on ? "border-[#f5d3df] bg-[#fbeff3] text-[#d10a4d]" : "border-[#e4e4e4] bg-white text-[#373737] hover:bg-[#fafafa]"}`}>
            {on && <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>}
            {o}
          </button>
        );
      })}
    </span>
  );
}
// Card styling from the client design (post support request, option 2): dark header, numbered white cards, dark footer bar.
const cardCls = wizardCardCls;
const chkRow = "flex items-start gap-3 rounded-[14px] border-2 border-[#e4e4e4] bg-white px-[17px] py-[14px] text-sm text-[#373737]";
// Section and MoreToggle live at module level, not inside the wizard: a component defined inside another
// component's body is a new type on every render, so React rebuilds its children and a typed-in field loses focus.
const Section = WizardSection;
function MoreToggle({ more, onToggle }: { more: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} className="text-[13.5px] font-bold text-[#fd6e9b] underline underline-offset-2 hover:text-[#ff8fb2]">
      {more ? "Fewer details" : "Add more details"}
    </button>
  );
}
const toggle = (arr: string[], o: string) => (arr.includes(o) ? arr.filter((x) => x !== o) : [...arr, o]);
const ctlBase = "w-full rounded-[14px] border-2 border-transparent bg-[#f7f7f7] px-5 text-[14px] text-[#373737] outline-none placeholder:text-[#9a9a9a] focus:border-[#cd0c4d] focus:bg-white";
const ctl = `${ctlBase} h-[48px]`;
const ctlSel = `${ctl} pw-select`;

export function CoordinatorPostWizard() {
  const participants = useCoordinatorParticipants().filter((p) => !/Pending/.test(p.meta ?? ""));
  const [scope, setScope] = useParticipantScope();
  const [step, setStep] = useState(0);
  const [more, setMore] = useState(false);
  const plan = useCoordinatorPlan();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ id: string; draft: boolean; tier: string } | null>(null);
  const [allowance, setAllowance] = useState<{ applies: boolean; remaining: number } | null>(null);
  // The participant's state, not the Coordinator's: a request happens where the participant is.
  const [jobState, setJobState] = useState("");

  // 1
  const [participantId, setParticipantId] = useState("");
  const [purpose, setPurpose] = useState("NEW_SUPPORT");
  const [caseRef, setCaseRef] = useState("");
  const [authorised, setAuthorised] = useState(false);
  // 2
  const [title, setTitle] = useState("");
  const [service, setService] = useState(SERVICE_CATALOGUE[0].id as string);
  const [tasks, setTasks] = useState<string[]>([]);
  const [assist, setAssist] = useState("");
  const [publicDesc, setPublicDesc] = useState("");
  // 3
  // Job category is chosen first; the start must fall inside its window.
  const [timing, setTiming] = useState<JobTiming | "">("");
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
  const [funding, setFunding] = useState("SELF_MANAGED");
  const [rateMode, setRateMode] = useState("OFFERED");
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
  }, []);
  // "Continue draft" and "Cancel and repost" open /jobs/post?draft=<id>: load that draft's answers, then
  // save and publish the same draft instead of creating a second request.
  const [draftId, setDraftId] = useState<string | null>(null);
  const keepDraftPlace = useRef(false);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("draft");
    if (!id) return;
    api.get<{ job: SavedDraft }>(`/jobs/${id}`).then(({ job }) => {
      if (job.status !== "DRAFT") return;
      setDraftId(job.id);
      keepDraftPlace.current = true;
      const wp = job.workerPreferences ?? {};
      const cat0 = job.selectedTasks?.categories?.[0];
      const rp = job.recurrencePattern ?? {};
      const sf = job.safetyFlags ?? {};
      if (job.forParticipantUserId) setParticipantId(job.forParticipantUserId);
      if (job.requestPurposeCategory) setPurpose(job.requestPurposeCategory);
      setCaseRef(job.caseReference ?? "");
      setTitle(job.title ?? "");
      if (SERVICE_CATALOGUE.some((c) => c.id === job.category)) setService(job.category!);
      setTasks(Array.isArray(cat0?.tasks) ? cat0!.tasks : []);
      setAssist(typeof cat0?.answers?.assistanceRequirement === "string" ? cat0.answers.assistanceRequirement : "");
      setPublicDesc(typeof wp.publicSupportDescription === "string" ? wp.publicSupportDescription : "");
      setCapability(job.description ?? "");
      // A start in the past (a repost of an old request) must be chosen again.
      const future = job.scheduledStartAt && new Date(job.scheduledStartAt).getTime() > Date.now();
      if (future) {
        setStart(toLocalInput(new Date(job.scheduledStartAt!)));
        if (job.scheduledEndAt) setEnd(toLocalInput(new Date(job.scheduledEndAt)));
        setTiming(timingForStart(job.scheduledStartAt!));
      }
      if (rp.type === "ONGOING" && (rp.arrangement === "WEEKLY" || rp.arrangement === "DAILY")) {
        setRepeat(rp.arrangement);
        setDays(Array.isArray(rp.days) ? rp.days : []);
        setRepeatUntil(typeof rp.endDate === "string" ? rp.endDate : "");
      }
      if (job.timeFlexibility) setFlex(job.timeFlexibility);
      if (job.serviceDeliveryMode === "ONLINE") setDelivery("ONLINE");
      else if (job.serviceDeliveryMode && SETTINGS.some(([v]) => v === job.serviceDeliveryMode)) setSetting(job.serviceDeliveryMode);
      setSuburb(job.suburb ?? "");
      setJobState(job.state && (AU_STATES as readonly string[]).includes(job.state) ? job.state : "");
      setPostcode(job.postcode ?? "");
      setPrivateAddress(job.addressLine ?? "");
      setSafety(sf.twoPersonSupport ? "TWO_PERSON" : sf.behaviourPlan ? "BEHAVIOUR" : sf.medicationMonitoring ? "MEDICATION" : sf.accessIssues ? "ACCESS" : sf.other ? "INSTRUCTIONS" : "NONE");
      setSafetyDetail(job.riskSafetyNotes ?? "");
      setEscalation(job.emergencyContactName ?? "");
      if (job.workersRequired) setWorkers(String(job.workersRequired));
      if (typeof wp.workerOrProvider === "string") setSeeking(wp.workerOrProvider);
      if (typeof wp.genderRequirement === "string") setGender(wp.genderRequirement);
      setLanguage(typeof wp.language === "string" ? wp.language : "");
      setReason(typeof wp.essentialReason === "string" ? wp.essentialReason : "");
      setChecks(Array.isArray(wp.requiredChecks) ? (wp.requiredChecks as string[]) : []);
      setContinuity(Array.isArray(wp.continuity) ? (wp.continuity as string[]) : []);
      setCommPrefs(typeof wp.communicationPreferences === "string" ? wp.communicationPreferences : "");
      if (typeof wp.searchRadiusKm === "number") setRadius(String(wp.searchRadiusKm));
      if (job.fundingType) setFunding(job.fundingType);
      setRateMode("OFFERED");
      setRate(job.budgetPerHour != null ? String(Number(job.budgetPerHour)) : "");
      if (job.travelReimbursement) setTravel(job.travelReimbursement);
      if (job.visibilityTarget && !job.visibilityTarget.startsWith("PAUSED:")) setAudience(job.visibilityTarget);
      setIdentity(job.hideParticipantName ? "ANONYMOUS" : "INITIALS");
    }).catch(() => {});
  }, []);
  useEffect(() => { if (scope !== "ALL" && !participantId) setParticipantId(scope); }, [scope, participantId]);
  // Choosing a participant fills in where they live; the Coordinator can still change it.
  const chosen = participants.find((p) => p.id === participantId);
  useEffect(() => {
    if (!chosen) return;
    // A loaded draft keeps its own place the first time its participant resolves.
    if (keepDraftPlace.current) { keepDraftPlace.current = false; return; }
    setJobState(chosen.state && (AU_STATES as readonly string[]).includes(chosen.state) ? chosen.state : "");
    if (chosen.suburb) setSuburb((cur) => cur.trim() ? cur : chosen.suburb!);
  }, [chosen?.id, chosen?.state, chosen?.suburb]); // eslint-disable-line react-hooks/exhaustive-deps

  const category = SERVICE_CATALOGUE.find((c) => c.id === service) ?? SERVICE_CATALOGUE[0];
  const startIso = start ? new Date(start).toISOString() : "";
  const tier = useMemo(() => (startIso ? tierForStart(startIso) : "ROUTINE"), [startIso]);
  const participantName = participants.find((p) => p.id === participantId)?.name ?? "Participant";
  const taskOptions = DEMO_TASKS[category.id] ?? category.tasks;
  const serviceLabel = SERVICE_LABEL[category.id] ?? category.label;
  const needsAssist = category.id === "PERSONAL_CARE";

  // Quick schedule (demo step 2): a day sets the start, an hour chip sets the end from the start.
  function quickDay(d: "Today" | "Tomorrow" | "This weekend") {
    const now = new Date();
    let s: Date;
    if (d === "Today") { s = new Date(now.getTime() + 60 * 60_000); s.setMinutes(s.getMinutes() < 30 ? 30 : 60, 0, 0); }
    else if (d === "Tomorrow") { s = new Date(now); s.setDate(s.getDate() + 1); s.setHours(9, 0, 0, 0); }
    else { s = new Date(now); const add = (6 - s.getDay() + 7) % 7 || 7; s.setDate(s.getDate() + add); s.setHours(9, 0, 0, 0); }
    const len = start && end ? new Date(end).getTime() - new Date(start).getTime() : 2 * 3_600_000;
    setStart(toLocalInput(s));
    setEnd(toLocalInput(new Date(s.getTime() + (len > 0 ? len : 2 * 3_600_000))));
    setTiming(timingForStart(s));
  }
  function pickTiming(t: JobTiming | "") {
    setTiming(t);
    if (!t || (start && startFitsTiming(start, t))) return;
    const s = defaultStartFor(t);
    const len = start && end ? new Date(end).getTime() - new Date(start).getTime() : 2 * 3_600_000;
    setStart(toLocalInput(s));
    setEnd(toLocalInput(new Date(s.getTime() + (len > 0 ? len : 2 * 3_600_000))));
  }
  function quickHours(h: number) {
    let s = start ? new Date(start) : null;
    if (!s) { s = new Date(Date.now() + 60 * 60_000); s.setMinutes(s.getMinutes() < 30 ? 30 : 60, 0, 0); setStart(toLocalInput(s)); setTiming(timingForStart(s)); }
    setEnd(toLocalInput(new Date(s.getTime() + h * 3_600_000)));
  }

  function validate(s: number): string | null {
    if (s === 0) {
      if (!participantId || !purpose) return "Choose a participant and a request purpose.";
      if (!authorised) return "Confirm your authority before continuing.";
      if (title.trim().length < 3 || !tasks.length) return "Add a title and at least one essential task.";
      if (needsAssist && !assist) return "Choose the assistance / transfer requirement.";
      if (!safetyConfirmed) return "Confirm you have reviewed the safety information.";
      if ((gender !== "NONE" || language.trim()) && !reason.trim()) return "Add the reason for the essential requirement.";
      if (!funding) return "Choose how funding is managed.";
      if (rateMode === "OFFERED" && !(parseFloat(rate) > 0)) return "Add the offered hourly rate.";
    }
    if (s === 1) {
      if (!timing) return "Choose the job category.";
      if (!start || !end) return "Add the first support start and end.";
      if (new Date(start).getTime() <= Date.now() || new Date(end) <= new Date(start)) return "Choose a future start and an end after the start.";
      if (!startFitsTiming(start, timing)) return `${timingLabel(timing).label} requests must start ${timingLabel(timing).range}. Change the start or the job category.`;
      if (latest && (new Date(latest) < new Date(start) || new Date(latest) >= new Date(end))) return "Latest arrival must be at or after the preferred start and before the finish.";
      if (repeat !== "ONE_TIME" && !repeatUntil) return "Choose when the repeat ends.";
    }
    if (s === 2 && (!suburb.trim() || !jobState || !postcode.trim() || !privateAddress.trim())) return "Add the suburb, state, postcode and private address instructions.";
    if (s === 3 && (!confirmPrivacy || !confirmAccurate)) return "Confirm both statements before publishing.";
    return null;
  }

  function next() {
    const e = validate(step);
    setError(e);
    if (!e) { setMore(false); setStep(step + 1); window.scrollTo({ top: 0, behavior: "smooth" }); }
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
    const fundingBudget = "FIXED_HOURLY";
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
      state: jobState,
      postcode: postcode.trim() || undefined,
      addressLine: privateAddress.trim() || undefined,
      serviceDeliveryMode: delivery === "IN_PERSON" ? setting : "ONLINE",
      selectedTasks: { primaryCategory: category.id, categories: [{ id: category.id, label: category.label, tasks, answers: needsAssist && assist ? { assistanceRequirement: assist } : {} }] },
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
      allowQuotes: false,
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
      const e = validate(3);
      setError(e);
      if (e) return;
    } else if (!title.trim() || !start || !end || !suburb.trim() || !jobState) {
      setError("Add at least a title, schedule, suburb and state before saving a draft.");
      return;
    }
    setBusy(true); setError(null);
    try {
      if (draftId) {
        // The draft edit endpoint takes only editable fields; the rest were copied into the draft already.
        const { caseReference: _c, forParticipantUserId: _p, allowQuotes: _q, travelReimbursement: _t, hideParticipantName: _h, clientRequestId: _r, asDraft: _d, ...edit } = buildBody(asDraft);
        await api.patch(`/jobs/${draftId}`, edit, { timeout: 45_000 });
        if (!asDraft) await api.patch(`/jobs/${draftId}/publish`, { authorityConfirmed: true });
        setDone({ id: draftId, draft: asDraft, tier });
        return;
      }
      const res = await api.post<{ job: { id: string; status?: string } }>("/jobs", buildBody(asDraft), { timeout: 45_000 });
      setDone({ id: res.job.id, draft: asDraft || res.job.status === "DRAFT", tier });
    } catch (err) {
      setError(err instanceof ApiError && err.code === "SUBSCRIPTION_LIMIT"
        ? "You have used your free support-request posts. Choose a plan to publish more."
        : postFailureMessage(err));
    } finally { setBusy(false); }
  }

  if (done) return <LiveRequestScreen tier={done.tier as "LAST_MINUTE" | "URGENT" | "SHORT_NOTICE" | "ROUTINE"} tierLabel={TIER_LABEL[done.tier] ?? "Support"} jobId={done.id} isDraft={done.draft} audience="COORDINATOR" />;

  const row = (k: string, v: ReactNode) => (
    <div className="grid grid-cols-[130px_1fr] gap-3 border-b border-[#e4e6ed] py-2.5 text-sm last:border-0"><span className="text-[#69707e]">{k}</span><span className="text-[#17181d]">{v}</span></div>
  );
  const when = (iso: string) => new Date(iso).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const seekingLabel = seeking === "EITHER" ? "Worker or provider" : seeking === "WORKER" ? "Independent Support Worker" : seeking === "PROVIDER" ? "Provider" : "Registered provider";
  const selectedParticipant = participants.find((p) => p.id === participantId);

  return (
    <WorkspacePage
      title="Post Support Request"
      description="Case-linked support, with private information kept separate."
      participantView={{ value: scope, onChange: setScope, participants }}
      hideHead
    >
      <p className="sr-only" aria-live="polite">Step {step + 1} of 4 · {STEPS[step]}</p>
      <WizardHeader steps={STEPS} step={step} onStep={(i) => { setError(null); setMore(false); setStep(i); }}
        eyebrow="Requests & Responses" title="Post a support request" subtitle="Case-linked support, with private information kept separate."
        links={[{ href: "/jobs/my", label: "All requests" }, { href: "/jobs/my?view=responses", label: "Responses" }]} />

      <div className="space-y-5">
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="space-y-5">
            {step === 0 && (<>
              <Section n="01" title="Participant & authority" caption="Who the support is for and your right to post it.">
                <div className="grid gap-4 md:grid-cols-2">
                <Field label="Who is this support for? *" hint={selectedParticipant ? "Authority: Participant. Review permissions in the participant workspace." : undefined}>
                  <select className={ctlSel} value={participantId} onChange={(e) => setParticipantId(e.target.value)}>
                    <option value="">Choose participant</option>
                    {participants.map((p) => <option key={p.id} value={p.id}>{shortName(p.name)}{p.meta ? ` · ${p.meta}` : ""}</option>)}
                  </select>
                </Field>
                <Field label="Request purpose *">
                  <select className={ctlSel} value={purpose} onChange={(e) => setPurpose(e.target.value)}>
                    {PURPOSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </Field>
                </div>
                {more && <Field label="Private case / goal reference"><input className={ctl} value={caseRef} onChange={(e) => setCaseRef(e.target.value)} maxLength={120} /></Field>}
                <label className={chkRow}><input type="checkbox" className="pw-check" checked={authorised} onChange={(e) => setAuthorised(e.target.checked)} />I am currently authorised to post and manage this request for this participant.</label>
                <Link href="/participants" className="inline-flex h-10 items-center rounded-full bg-[#fbeff3] px-[17px] text-sm font-bold text-[#d10a4d] hover:bg-[#f8e1e9]">+ Add or connect participant</Link>
              </Section>

              <Section n="02" title="Support & tasks" caption="What needs doing during the support.">
                <Field label="Request title *" hint="Describe the support need. Do not include a participant’s full name, address or clinical details."><input className={ctl} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} /></Field>
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Primary support service *">
                    <select className={ctlSel} value={service} onChange={(e) => { setService(e.target.value); setTasks([]); setAssist(""); }}>
                      {SERVICE_CATALOGUE.map((c) => <option key={c.id} value={c.id}>{SERVICE_LABEL[c.id] ?? c.label}</option>)}
                    </select>
                  </Field>
                  {needsAssist && (
                    <Field label="Assistance / transfer requirement *">
                      <select className={ctlSel} value={assist} onChange={(e) => setAssist(e.target.value)}>
                        <option value="">Choose</option>
                        {["Prompting / supervision", "One-person assistance", "Two-person assistance", "Hoist / equipment"].map((o) => <option key={o} value={o}>{o}</option>)}
                      </select>
                    </Field>
                  )}
                </div>
                <Field label="Essential tasks *"><Chips options={taskOptions} value={tasks} onToggle={(o) => setTasks(toggle(tasks, o))} /></Field>
                {more && <Field label="Additional public support description" hint="Optional. Keep the public description free of identifying or clinical information."><textarea className={`${ctlBase} h-24 py-3`} value={publicDesc} onChange={(e) => setPublicDesc(e.target.value)} maxLength={2000} /></Field>}
              </Section>

              <Section n="03" title="Support & safety" caption="Public summary first; private details stay hidden until confirmed.">
                {more && <Field label="Communication, routine and cultural preferences (private)"><textarea className={`${ctlBase} h-20 py-3`} value={commPrefs} onChange={(e) => setCommPrefs(e.target.value)} /></Field>}
                <Field label="Support and safety considerations *">
                  <select className={ctlSel} value={safety} onChange={(e) => setSafety(e.target.value)}>{SAFETY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                </Field>
                <Field label="Public suitability and capability summary" hint="Describe the capability required; do not identify the participant or disclose a diagnosis."><textarea className={`${ctlBase} h-20 py-3`} value={capability} onChange={(e) => setCapability(e.target.value)} maxLength={2000} /></Field>
                <div className="space-y-4 rounded-[22px] bg-[#fbeff3] p-[18px] [&_input]:bg-white [&_textarea]:bg-white">
                  <p className="m-0 flex items-center gap-2 text-[13px] font-bold text-[#d10a4d]">
                    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></svg>
                    Private — shared only with the confirmed professional
                  </p>
                  <Field label="Detailed support / safety instructions"><textarea className={`${ctlBase} h-24 py-3`} value={safetyDetail} onChange={(e) => setSafetyDetail(e.target.value)} maxLength={2000} /></Field>
                  <Field label="Private escalation contact"><input className={ctl} value={escalation} onChange={(e) => setEscalation(e.target.value)} maxLength={120} /></Field>
                </div>
                <label className={chkRow}><input type="checkbox" className="pw-check" checked={safetyConfirmed} onChange={(e) => setSafetyConfirmed(e.target.checked)} />I have reviewed safety information and identified essential requirements before any professional accepts.</label>
                <p className="m-0 text-xs text-[#69707e]">Shiftify is a connection platform, not an emergency response service. Immediate danger or medical emergencies require emergency services.</p>
              </Section>

              <Section n="04" title="Professional requirements" caption="Who you're looking for and what they must hold.">
                <div className="grid gap-4 md:grid-cols-3">
                  <Field label="Seeking *">
                    <select className={ctlSel} value={seeking} onChange={(e) => setSeeking(e.target.value)}>
                      <option value="EITHER">Worker or provider</option><option value="WORKER">Independent Support Worker</option><option value="PROVIDER">Provider</option><option value="REGISTERED_PROVIDER">Registered provider</option>
                    </select>
                  </Field>
                  <Field label="Number of workers *"><input type="number" min={1} max={50} className={ctl} value={workers} onChange={(e) => setWorkers(e.target.value)} /></Field>
                  <Field label="Essential gender requirement">
                    <select className={ctlSel} value={gender} onChange={(e) => setGender(e.target.value)}>
                      <option value="NONE">No preference</option><option value="FEMALE">Female</option><option value="MALE">Male</option><option value="DISCUSS">Discuss privately</option>
                    </select>
                  </Field>
                  {more && <Field label="Language / Auslan requirement"><input className={ctl} value={language} onChange={(e) => setLanguage(e.target.value)} /></Field>}
                </div>
                {(gender !== "NONE" || language.trim()) && <Field label="Reason for essential requirement *"><input className={ctl} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>}
                <Field label="Required checks and capabilities"><Chips options={CHECKS} value={checks} onToggle={(o) => setChecks(toggle(checks, o))} /></Field>
                {more && <Field label="Continuity preference"><Chips options={CONTINUITY} value={continuity} onToggle={(o) => setContinuity(toggle(continuity, o))} /></Field>}
              </Section>

              <Section n="05" title="Funding & agreement" caption="How the support is funded and confirmed.">
                <div className="grid gap-4 md:grid-cols-2">
                <Field label="Funding management *">
                  <select className={ctlSel} value={funding} onChange={(e) => setFunding(e.target.value)}>{FUNDING.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                </Field>
                <Field label="Rate arrangement *">
                  <select className={ctlSel} value={rateMode} onChange={(e) => setRateMode(e.target.value)}>
                    <option value="OFFERED">Offered hourly rate</option>
                  </select>
                </Field>
                </div>
                {rateMode === "OFFERED" && <Field label="Offered hourly rate ($) *"><input type="number" min={0} className={ctl} value={rate} onChange={(e) => setRate(e.target.value)} /></Field>}
                {more && (
                  <Field label="Travel arrangement">
                    <select className={ctlSel} value={travel} onChange={(e) => setTravel(e.target.value)}>
                      <option value="DISCUSS">Discuss directly</option><option value="INCLUDED">Included in agreed rate</option><option value="ADDITIONAL">Separate agreed travel</option><option value="NOT_REQUIRED">No travel reimbursement</option>
                    </select>
                  </Field>
                )}
                <div className="grid gap-4 md:grid-cols-2">
                  <label className={chkRow}><input type="checkbox" className="pw-check" checked={needAgreement} onChange={(e) => setNeedAgreement(e.target.checked)} />Service agreement required before confirmation</label>
                  <label className={chkRow}><input type="checkbox" className="pw-check" checked={needApproval} onChange={(e) => setNeedApproval(e.target.checked)} />Participant / representative approval required before confirmation</label>
                </div>
                {more && <Field label="Internal coordination note" hint="Visible only to authorised coordinators. Never sent with the public request."><textarea className={`${ctlBase} h-20 py-3`} value={internalNote} onChange={(e) => setInternalNote(e.target.value)} maxLength={2000} /></Field>}
                <p className="m-0 text-xs text-[#69707e]">Rates are indicative and agreed directly between the parties. Shiftify does not process support payments, invoices, claims or wages.</p>
              </Section>
            </>)}

            {step === 1 && (<div className={`${cardCls} space-y-5`}>
              <Field label="Job category *" hint="Choose this first. The start date and time are limited to its window.">
                <select className={ctlSel} value={timing} onChange={(e) => pickTiming(e.target.value as JobTiming | "")}>
                  <option value="">Select...</option>
                  {JOB_TIMINGS.map((t) => <option key={t.key} value={t.key}>{t.label} (starts {t.range})</option>)}
                </select>
              </Field>
              <Field label="Quick schedule">
                <span className="flex flex-wrap gap-2">
                  {(["Today", "Tomorrow", "This weekend"] as const).map((d) => (
                    <button key={d} type="button" onClick={() => quickDay(d)} className={`rounded-lg border ${BORDER} bg-white px-3 py-2 text-[13px] font-semibold text-[#17181d] hover:bg-slate-50`}>{d}</button>
                  ))}
                  {[2, 4, 8].map((h) => (
                    <button key={h} type="button" onClick={() => quickHours(h)} className={`rounded-lg border ${BORDER} bg-white px-3 py-2 text-[13px] font-semibold text-[#17181d] hover:bg-slate-50`}>{h}h</button>
                  ))}
                </span>
              </Field>
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="First support start *"><input type="datetime-local" className={ctl} value={start} {...(timing ? timingStartBounds(timing) : {})} onChange={(e) => setStart(e.target.value)} /></Field>
                <Field label="First support end *"><input type="datetime-local" className={ctl} value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
              </div>
              <Field label="Repeat pattern">
                <select className={ctlSel} value={repeat} onChange={(e) => setRepeat(e.target.value)}>
                  <option value="ONE_TIME">One-time</option><option value="WEEKLY">Weekly</option><option value="DAILY">Daily</option>
                </select>
              </Field>
              {repeat === "WEEKLY" && <Field label="Days"><Chips options={DAYS} value={days} onToggle={(o) => setDays(toggle(days, o))} /></Field>}
              {repeat !== "ONE_TIME" && <Field label="Repeat until *"><input type="date" className={ctl} value={repeatUntil} onChange={(e) => setRepeatUntil(e.target.value)} /></Field>}
              <Field label="Latest acceptable arrival" hint="Optional. A later arrival can still help only if the participant agrees. This does not change the timing category."><input type="datetime-local" className={ctl} value={latest} onChange={(e) => setLatest(e.target.value)} /></Field>
              <Field label="Timing flexibility">
                <select className={ctlSel} value={flex} onChange={(e) => setFlex(e.target.value)}>
                  <option value="EXACT">Exact start time</option><option value="FLEXIBLE_SLIGHT">Within 30 minutes</option><option value="FLEXIBLE_ANYTIME">Within 1 hour</option><option value="DISCUSS">Discuss with coordinator</option>
                </select>
              </Field>
              <p className="m-0 rounded-lg bg-slate-50 px-4 py-3 text-xs text-slate-600">Job category windows: Last Minute 0–2 h; Urgent &gt;2–6 h; Short Notice &gt;6–48 h; Routine &gt;48 h. Chosen: <strong>{timing ? TIER_LABEL[timing] : "none yet"}</strong>. These labels do not guarantee a response.</p>
            </div>)}

            {step === 2 && (<>
              <Section n="01" title="Location">
                <Field label="Delivery">
                  <select className={ctlSel} value={delivery} onChange={(e) => setDelivery(e.target.value)}>
                    <option value="IN_PERSON">In person</option><option value="ONLINE">Online</option><option value="PHONE">Phone</option>
                  </select>
                </Field>
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Suburb *"><input className={ctl} value={suburb} onChange={(e) => setSuburb(e.target.value)} /></Field>
                  <Field label="State *"><select className={ctlSel} value={jobState} onChange={(e) => setJobState(e.target.value)}><option value="">Select...</option>{AU_STATES.map((v) => <option key={v} value={v}>{v}</option>)}</select></Field>
                  <Field label="Postcode *"><input className={ctl} value={postcode} onChange={(e) => setPostcode(e.target.value)} maxLength={4} /></Field>
                </div>
                <Field label="Support setting">
                  <select className={ctlSel} value={setting} onChange={(e) => setSetting(e.target.value)}>
                    {SETTINGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </Field>
                <Field label="Private address / meeting instructions *" hint="Shared only with the authorised confirmed professional after consent. Never published on the board or map."><textarea className={`${ctlBase} h-24 py-3`} value={privateAddress} onChange={(e) => setPrivateAddress(e.target.value)} maxLength={200} /></Field>
              </Section>
              <Section n="02" title="Visibility">
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Who can respond?">
                    <select className={ctlSel} value={audience} onChange={(e) => setAudience(e.target.value)}>
                      <option value="ALL">Eligible workers and providers</option><option value="WORKERS_ONLY">Workers only</option><option value="PROVIDERS_ONLY">Providers only</option><option value="INVITE_ONLY">Invited professionals only</option>
                    </select>
                  </Field>
                  <Field label="Public participant identity">
                    <select className={ctlSel} value={identity} onChange={(e) => setIdentity(e.target.value)}><option value="INITIALS">Initials only</option><option value="ANONYMOUS">Anonymous participant</option></select>
                  </Field>
                  {more && (
                    <Field label="Search radius (km)">
                      <select className={ctlSel} value={radius} onChange={(e) => setRadius(e.target.value)}>{["5", "10", "25", "50", "100"].map((r) => <option key={r}>{r}</option>)}</select>
                    </Field>
                  )}
                </div>
                {audience === "INVITE_ONLY" && plan && !plan.hasGrowth && (
                  <p className="m-0 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                    A private invited-professionals request uses Direct Invite, which needs active Pro and the Growth add-on. It isn&apos;t available with free posts or a Shift Pass. <a href="/add-ons" className="font-semibold underline">View Growth</a>
                  </p>
                )}
                <p className="m-0 text-xs text-[#69707e]">Full names, exact addresses, contact details, clinical plans, funding identifiers and internal notes are not published. Detailed instructions are shared privately after authority and professional eligibility checks.</p>
                <div className={`rounded-lg border ${BORDER} p-4`}>
                  <p className="m-0 text-[11px] font-bold uppercase tracking-wide text-[#69707e]">Public board preview</p>
                  <p className="mt-2 text-sm font-semibold text-[#17181d]">{title || "Request title"}</p>
                  <p className="mt-1 text-xs text-slate-500">{identity === "ANONYMOUS" ? "Participant" : shortName(participantName)} · {suburb || "Suburb"} · {TIER_LABEL[tier]}</p>
                  <p className="mt-1 text-xs text-slate-500">{serviceLabel}{tasks.length ? ` · ${tasks.join(", ")}` : ""}</p>
                  <p className="mt-2 text-xs text-slate-500">Essential support requirements shared on review.</p>
                </div>
              </Section>
            </>)}

            {step === 3 && (<div className={`${cardCls} space-y-5`}>
              <div>
                <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-[#69707e]">Public request summary</p>
                {row("Request", title)}
                {row("Participant", identity === "ANONYMOUS" ? "Participant" : shortName(participantName))}
                {row("Support", <>{serviceLabel}{tasks.length ? <><br />{tasks.join(", ")}</> : null}</>)}
                {row("When", <>{start ? when(start) : ""} — {end ? when(end) : ""} <span className="ml-1 text-[#69707e]">{TIER_LABEL[tier]}</span></>)}
                {row("Repeat", repeat === "ONE_TIME" ? "One-time" : repeat === "WEEKLY" ? `Weekly${days.length ? ` · ${days.join(", ")}` : ""}` : "Daily")}
                {row("Location", `${suburb} ${jobState} ${postcode}`)}
                {row("Seeking", `${seekingLabel} · ${workers} worker(s)`)}
                {row("Requirements", checks.length ? checks.join(", ") : "—")}
                {row("Rate", `Offered hourly rate: $${parseFloat(rate || "0").toFixed(2)}/hour`)}
                {row("Visibility", audience === "ALL" ? "Eligible workers and providers" : audience === "WORKERS_ONLY" ? "Workers only" : audience === "PROVIDERS_ONLY" ? "Providers only" : "Invited professionals only")}
                {row("Capability summary", capability || "—")}
              </div>
              <div>
                <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-[#69707e]">Private coordination information</p>
                {row("Authority", "Participant")}
                {row("Private location", privateAddress)}
                {row("Safety instructions", safetyDetail || "—")}
                {row("Private note", internalNote || "—")}
              </div>
              <label className={chkRow}><input type="checkbox" className="pw-check" checked={confirmPrivacy} onChange={(e) => setConfirmPrivacy(e.target.checked)} />I confirm the public summary protects participant identity and I have consent to share necessary private information with authorised professionals.</label>
              <label className={chkRow}><input type="checkbox" className="pw-check" checked={confirmAccurate} onChange={(e) => setConfirmAccurate(e.target.checked)} />I confirm this request reflects the participant’s needs and the essential support and safety information is accurate.</label>
              <p className="m-0 text-xs text-[#69707e]">{allowance?.applies && allowance.remaining <= 0 ? "Your free actions are used. Choose a subscription or a one-request Shift Pass before publishing." : allowance?.applies ? `Publishing uses one of your ${allowance.remaining} remaining free support-request posts.` : "Included in Shiftify Pro. Publishing uses no introductory action."}</p>
            </div>)}
          </div>

        <WizardFooter steps={STEPS} step={step} busy={busy} cancelHref="/jobs/my"
          onBack={() => { setError(null); setMore(false); setStep(step - 1); }}
          onSaveDraft={() => void submit(true)} onNext={next} onPublish={() => void submit(false)}
          publishLabel="Publish support request" publishingLabel="Publishing…"
          extra={(step === 0 || step === 2) ? <MoreToggle more={more} onToggle={() => setMore(!more)} /> : undefined} />
      </div>
    </WorkspacePage>
  );
}
