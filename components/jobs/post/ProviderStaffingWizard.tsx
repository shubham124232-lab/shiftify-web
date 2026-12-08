"use client";

// Dedicated Provider staffing-request journey (Provider Complete User Journey, Journeys 5–7), built as the approved
// 7-step demo: Timing and request, When and where, Support and safety, Worker requirements, Rates and engagement,
// Distribution and visibility, Review.
// It is deliberately NOT the Participant/Coordinator wizard: the Provider document defines five
// sections — PR-R01 When and where, PR-R02 Support required, PR-R03 Essential worker requirements,
// PR-R04 Rate and engagement, PR-R05 Safety, consent and review (+ PR-C01 confirmation) — and the
// documented differences for Urgent (PR-U01), Short Notice (PR-L01) and Routine (PR-O01).

import { stateFromPostcode } from "@/lib/au-postcode";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import {
  QuickDateTimeChips, QuickDurationChips, stageForKey,
  WizardScreen, ModalShell, RadioCards, CheckboxRow, ReviewRow, LiveRequestScreen, ShiftPassPrompt, AddressReleaseNotice,
  CategoryPickerStep, TasksStep, RequirementsStep, SafetyStep, ProviderRateStep, ProviderSafetyExtras,
  ProviderVisibilityPreview, ProviderAuthorityConfirm, providerRateSummary, requirementsSummary, safetySummary,
  hasRequirementsChoice, hasSafetyChoice, providerContextError, applyProviderContext,
  buildWorkerPreferencesPayload, buildSafetyFlagsPayload, buildFundingPayload, buildSelectedTasksPayload,
  inp, lbl,
} from "@/components/jobs/post/shared";
import { getCatalogueCategory } from "@/lib/constants/support-catalogue";
import { ReusePostDialog } from "@/components/dashboard/ReusePostDialog";
import type { JobSummary } from "@/lib/api/dashboard";
import { getPostAttemptId, clearPostAttemptId } from "@/lib/store/guestJobDraft";
import { postFailureMessage } from "@/lib/guestDraftResume";
import {
  TIER_META, EMPTY_CATALOGUE, EMPTY_REQUIREMENTS, EMPTY_SAFETY, EMPTY_FUNDING, EMPTY_PROVIDER_CONTEXT,
  type PostingTier, type CatalogueSelection, type WorkerRequirements, type SafetyChecklist, type FundingChoice, type ProviderContext,
} from "@/lib/types/posting";
import { AU_STATES } from "@/lib/constants/states";

const STATES = AU_STATES;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

type SectionKey = "what" | "when" | "where" | "review";
// Provider demo (29 Nov 2026): four steps — What → When → Where → Review — each with an "Add more details" toggle.
const SECTIONS: SectionKey[] = ["what", "when", "where", "review"];

const SECTION_TITLES: Record<SectionKey, string> = {
  what: "What",
  when: "When",
  where: "Where",
  review: "Review",
};

const REQUEST_TYPES = [
  { v: "ONE_OFF", l: "One-off shift" }, { v: "REPLACEMENT", l: "Replacement cover" }, { v: "RECURRING_ROSTER", l: "Recurring roster" },
  { v: "OVERNIGHT", l: "Overnight / sleepover" }, { v: "SPECIALIST", l: "Specialist support" }, { v: "BACKUP", l: "Backup worker" },
];
const SHIFT_TYPES = [
  { v: "STANDARD", l: "Standard shift" }, { v: "ACTIVE_OVERNIGHT", l: "Active overnight" }, { v: "SLEEPOVER", l: "Sleepover" },
  { v: "SPLIT", l: "Split shift" }, { v: "SHORT_VISIT", l: "Short visit" },
];
const EXPERIENCE = [
  { v: "TASK_COMPETENT", l: "Task-competent worker" }, { v: "EXPERIENCED", l: "Experienced preferred" }, { v: "SPECIALIST", l: "Specialist competency required" },
];
const CONTINUITY = [
  { v: "ONE_OFF", l: "One-off worker" }, { v: "SAME_WORKER", l: "Same worker preferred" }, { v: "SMALL_TEAM", l: "Small consistent team" }, { v: "BACKUP_POOL", l: "Backup pool" },
];
const ONBOARDING = [
  { v: "INDUCTION", l: "Participant-specific induction" }, { v: "MEET_GREET", l: "Meet-and-greet" }, { v: "SHADOW", l: "Shadow shift" },
  { v: "PAPERWORK", l: "Paperwork first" }, { v: "INDUCTED", l: "Already inducted" },
];
const DISTRIBUTION_MODES = [
  { v: "EXTERNAL_NOW", l: "External now" }, { v: "INTERNAL_FIRST", l: "Internal first" }, { v: "INTERNAL_THEN_EXTERNAL", l: "Internal then external" },
];
const ESCALATIONS = [
  { v: "MANUAL_REVIEW", l: "Manual review before external publish" }, { v: "NOTIFY_NO_RESPONSE", l: "Notify me if no internal response" },
];
const AUDIENCES = [{ v: "VERIFIED", l: "Verified workers" }, { v: "INDEPENDENT", l: "Eligible independent workers" }];
const MATCHING = [{ v: "NOTIFY_MATCHES", l: "Notify eligible matches" }, { v: "MANUAL_ONLY", l: "Manual review only" }];
const optLabel = (list: { v: string; l: string }[], v: string) => list.find((o) => o.v === v)?.l ?? v;

interface BranchOpt { id: string; name: string; isActive?: boolean }
interface AdminOpt { id: string; status: string; user: { id: string; name: string } }
interface MemberOpt { key: string; name: string; status: string }

const DURATION_OPTIONS = [
  { v: "0.5", l: "30 minutes" }, { v: "1", l: "1 hour" }, { v: "2", l: "2 hours" }, { v: "3", l: "3 hours" },
  { v: "4", l: "4 hours" }, { v: "6", l: "6 hours" }, { v: "8", l: "8 hours" }, { v: "OTHER", l: "Other" },
];

const SUPPORT_NEEDS = [
  { v: "PERSONAL_CARE", l: "Personal care" },
  { v: "MOBILITY_MANUAL_HANDLING", l: "Mobility / manual handling" },
  { v: "MEDICATION", l: "Medication assistance" },
  { v: "CLINICAL", l: "Clinical or complex-support tasks" },
  { v: "TWO_PERSON", l: "Two-person transfer or support" },
  { v: "LONE_WORKER", l: "Lone-worker arrangements apply" },
  { v: "HANDOVER", l: "Handover required" },
  { v: "PROGRESS_NOTES", l: "Progress notes required" },
];
const LOGISTICS_NEEDS = [
  { v: "TRANSPORT", l: "Transport" },
  { v: "OVERNIGHT", l: "Overnight" },
  { v: "ACTIVE_NIGHT", l: "Active night" },
  { v: "SLEEPOVER", l: "Sleepover" },
];
const AGE_GROUPS = [
  { v: "CHILD", l: "Child" }, { v: "TEENAGER", l: "Teenager" }, { v: "ADULT", l: "Adult" }, { v: "OLDER_ADULT", l: "Older adult" },
];
const SCREENING_CHECKS = ["NDIS Worker Screening Check", "Working With Children Check", "Police check"];
const INTRO_STEPS = ["Phone introduction", "Meet and greet", "Interview", "Trial shift"];

const ARRIVAL_WINDOWS: Record<"RAPID" | "URGENT", { v: string; l: string }[]> = {
  RAPID: [{ v: "15", l: "Within 15 minutes of start" }, { v: "30", l: "Within 30 minutes of start" }, { v: "60", l: "Within 60 minutes of start" }, { v: "120", l: "Anytime within the 2-hour window" }],
  URGENT: [{ v: "30", l: "Within 30 minutes of start" }, { v: "60", l: "Within 1 hour of start" }, { v: "120", l: "Within 2 hours of start" }, { v: "360", l: "Anytime within the 6-hour window" }],
};

// Demo "Service category" choices, mapped onto the stored catalogue category ids.
const DEMO_CATEGORIES = [
  { v: "PERSONAL_CARE", l: "Personal Care" }, { v: "COMMUNITY_ACCESS", l: "Community Access" }, { v: "DOMESTIC_ASSISTANCE", l: "Daily Living" },
  { v: "OVERNIGHT_SUPPORT", l: "Overnight Support" }, { v: "NURSING_COMPLEX_CARE", l: "Complex Care" }, { v: "BEHAVIOUR_SUPPORT", l: "Behaviour Support" },
  { v: "TRANSPORT", l: "Transport" }, { v: "RESPITE", l: "Respite" }, { v: "OTHER", l: "Psychosocial Support" },
];
const DEMO_AGE_GROUPS = [{ v: "ADULT", l: "Adult" }, { v: "TEENAGER", l: "Teen" }, { v: "CHILD", l: "Child" }, { v: "OLDER_ADULT", l: "Older adult" }];
const RATE_BASES = [{ v: "HOURLY", l: "Hourly rate" }, { v: "FIXED", l: "Fixed shift rate" }, { v: "RANGE", l: "Range / quote requested" }];
const ENGAGEMENTS = [
  { v: "CONTRACTOR", l: "Contractor", fund: "CONTRACTOR" }, { v: "EMPLOYEE", l: "Employee / casual", fund: "EMPLOYEE" },
  { v: "AGENCY", l: "Agency", fund: "AGENCY" }, { v: "DISCUSS", l: "Discuss", fund: "" },
];
const TRAVEL_PAYMENTS = ["Included", "Additional agreed travel", "Capped", "Discuss", "Not applicable"];
const INVOICE_ROUTES = [{ v: "PROVIDER_BUSINESS", l: "Provider business" }, { v: "CONTRACTOR_INVOICE", l: "Agreed contractor invoice" }, { v: "DISCUSS", l: "Discuss" }];
const SKILL_OPTIONS = [
  "First Aid", "CPR", "Manual Handling", "Hoist", "Transport", "Medication competency", "Overnight Support", "Complex Care",
  "Behaviour Support", "NDIS screening", "WWCC", "Driver licence",
];
const MOBILITY_OPTIONS = [
  { v: "NONE", l: "No specific requirements" }, { v: "MANUAL", l: "Manual handling" }, { v: "HOIST", l: "Hoist transfer" }, { v: "TWO_PERSON", l: "Two-person transfer" },
];
const TRANSPORT_OPTIONS = [
  { v: "NO", l: "No" }, { v: "WORKER", l: "Worker vehicle" }, { v: "ACCESSIBLE", l: "Accessible vehicle" }, { v: "PROVIDER", l: "Provider vehicle" },
];
const START_MODES = [{ v: "SPECIFIC", l: "Specific start time" }, { v: "ASAP", l: "As soon as possible" }];
const ARRIVAL_FLEX = [
  { v: "EXACT", l: "Exact time" }, { v: "W15", l: "Within 15 minutes" }, { v: "W30", l: "Within 30 minutes" }, { v: "DISCUSS", l: "Discuss alternate time" },
];
const RECURRENCES = [
  { v: "ONE_OFF", l: "One-off" }, { v: "WEEKLY", l: "Weekly" }, { v: "FORTNIGHTLY", l: "Fortnightly" }, { v: "CUSTOM", l: "Custom" },
];
const FULL_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
// Support setting → the stored delivery mode + in-person/remote flag.
const SUPPORT_SETTINGS: { v: string; l: string; mode: string; delivery: "IN_PERSON" | "REMOTE" }[] = [
  { v: "HOME", l: "Participant home", mode: "HOME", delivery: "IN_PERSON" },
  { v: "COMMUNITY", l: "Community", mode: "OTHER", delivery: "IN_PERSON" },
  { v: "SIL", l: "SIL / shared home", mode: "OTHER", delivery: "IN_PERSON" },
  { v: "PROVIDER", l: "Provider premises", mode: "PROVIDER", delivery: "IN_PERSON" },
  { v: "REMOTE", l: "Remote support", mode: "OTHER", delivery: "REMOTE" },
];
// Public location is one box ("Parramatta 2150"): split a trailing 4-digit postcode off, and infer the state from it.
const COVER_REASONS = [
  { v: "SICK_LEAVE", l: "Sick leave" }, { v: "ANNUAL_LEAVE", l: "Annual leave" }, { v: "WORKER_CANCELLED", l: "Worker cancelled" },
  { v: "ROSTER_GAP", l: "Roster gap" }, { v: "ADDITIONAL_DEMAND", l: "Additional participant demand" }, { v: "OTHER", l: "Other" },
];

const TIER_NAME: Record<PostingTier, string> = { RAPID: "Last Min", URGENT: "Urgent", LAST_MINUTE: "Short Notice", ROUTINE: "Routine" };

// Minutes from now → [min, max] the start must fall in for each tier (PR-P01).
const START_WINDOW: Record<PostingTier, { min: number; max: number; msg: string }> = {
  RAPID: { min: -1, max: 120, msg: "Last Min must start within 2 hours. For a later start choose Urgent, Short Notice or Routine." },
  URGENT: { min: 120, max: 360, msg: "Urgent starts after 2 hours and within 6 hours. Choose Last Min for sooner or Short Notice for later." },
  LAST_MINUTE: { min: 360, max: 48 * 60, msg: "Short Notice starts after 6 hours and within 48 hours. Choose Urgent for sooner or Routine for later." },
  ROUTINE: { min: 48 * 60, max: Number.POSITIVE_INFINITY, msg: "Routine starts more than 48 hours from now. Choose Short Notice for sooner." },
};

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

function pad(n: number) { return String(n).padStart(2, "0"); }
function localInput(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The demo's "Add more details" toggle: optional fields stay hidden until the poster asks for them. */
function MoreDetails({ open, onToggle, children }: { open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <div className="space-y-4">
      <button type="button" onClick={onToggle} aria-expanded={open} className="pd-btn pd-btn-sm">Add more details</button>
      {open && children}
    </div>
  );
}

// Step names shown on the popup tabs (Provider demo wording, doc fields unchanged).
const TAB_NAMES = SECTIONS.map((k) => SECTION_TITLES[k]);

export function ProviderStaffingWizard({ tier: startTier, onClose, onBackToLanes, editJobId, onSaved, onViewRequest }: { tier: PostingTier; onClose?: () => void; onBackToLanes?: () => void; editJobId?: string; onSaved?: () => void; onViewRequest?: (id: string) => void }) {
  const [tier, setTierState] = useState<PostingTier>(startTier);
  const name = TIER_NAME[tier];
  const tierLabel = `${TIER_NAME[tier]} Support`;
  const router = useRouter();
  const [step, setStep] = useState(0);
  const key = SECTIONS[step];
  const goTo = (k: SectionKey) => setStep(SECTIONS.indexOf(k));
  const [error, setError] = useState<string | null>(null);
  // A draft can be resumed in place from the "Draft saved" screen, so the record being edited can change after mount.
  const [resumeId, setResumeId] = useState<string | null>(null);
  const editId = editJobId ?? resumeId;
  const [draftEdit, setDraftEdit] = useState(false);
  const [editLoading, setEditLoading] = useState(!!editJobId);
  const [saving, setSaving] = useState(false);
  const [shiftPassBlocked, setShiftPassBlocked] = useState(false);
  const [submitted, setSubmitted] = useState<{ id: string; isDraft: boolean; verificationRequired: boolean; scheduledFor?: string | null } | null>(null);
  const [allowance, setAllowance] = useState<{ applies: boolean; remaining: number; limit: number } | null>(null);

  // PR-R01 — when
  const [timing, setTiming] = useState<"ASAP" | "CHOOSE">("ASAP");
  const [startAt, setStartAt] = useState("");
  const [arrivalWindow, setArrivalWindow] = useState(startTier === "RAPID" ? "30" : "60");
  function setTier(t: PostingTier) {
    setTierState(t);
    setArrivalWindow(t === "RAPID" ? "30" : "60");
    setError(null);
  }

  // Step 1 — timing and request
  const [title, setTitle] = useState("");
  const [branchId, setBranchId] = useState("");
  // A Participant case ("Post a Shift" on /provider/participants/[id]) arrives as ?case=<id>; the request is linked to it.
  const [providerCaseId, setProviderCaseId] = useState("");
  const [caseName, setCaseName] = useState("");
  const [requestType, setRequestType] = useState("ONE_OFF");
  const [adminId, setAdminId] = useState("");
  const [workersRequired, setWorkersRequired] = useState("1");
  const [branches, setBranches] = useState<BranchOpt[]>([]);
  const [admins, setAdmins] = useState<AdminOpt[]>([]);
  const [owner, setOwner] = useState<string>("");
  const [members, setMembers] = useState<MemberOpt[]>([]);
  const [reuseOpen, setReuseOpen] = useState(false);
  const [pastPosts, setPastPosts] = useState<JobSummary[]>([]);
  // Step 2/4 extras
  const [shiftType, setShiftType] = useState("STANDARD");
  const [continuity, setContinuity] = useState("ONE_OFF");
  const [experience, setExperience] = useState("TASK_COMPETENT");
  const [onboarding, setOnboarding] = useState("INDUCTION");
  // Step 6 — distribution and visibility
  const [distMode, setDistMode] = useState("EXTERNAL_NOW");
  const [internalTeam, setInternalTeam] = useState<string[]>([]);
  const [escalation, setEscalation] = useState("MANUAL_REVIEW");
  const [audience, setAudience] = useState("VERIFIED");
  const [matching, setMatching] = useState("NOTIFY_MATCHES");
  const [internalNotes, setInternalNotes] = useState("");
  const [duration, setDuration] = useState("2");
  const [otherHours, setOtherHours] = useState("");
  const [altTimes, setAltTimes] = useState("");
  const [reason, setReason] = useState("");
  const [flexible, setFlexible] = useState<"EXACT" | "FLEXIBLE">("EXACT");
  const [flexNote, setFlexNote] = useState("");
  const [responseDeadline, setResponseDeadline] = useState("");
  // Step 2 (demo layout): explicit end time, start/arrival preferences, one-box public location and a single support setting.
  const [endAt, setEndAt] = useState("");
  const [startMode, setStartMode] = useState<"SPECIFIC" | "ASAP">("SPECIFIC");
  const [arrivalFlex, setArrivalFlex] = useState("EXACT");
  const [latestArrival, setLatestArrival] = useState("");
  const [publicLoc, setPublicLoc] = useState("");
  const [supportSetting, setSupportSetting] = useState("HOME");
  // PR-O01 — routine
  const [pattern, setPattern] = useState<"ONE_OFF" | "RECURRING">("ONE_OFF");
  const [days, setDays] = useState<string[]>([]);
  const [frequency, setFrequency] = useState("WEEKLY");
  const [endDate, setEndDate] = useState("");
  const [openEnded, setOpenEnded] = useState(false);
  const [consistency, setConsistency] = useState<"ONE_REGULAR" | "SMALL_TEAM" | "NO_PREFERENCE">("NO_PREFERENCE");
  const [serviceGoals, setServiceGoals] = useState("");
  const [introSteps, setIntroSteps] = useState<string[]>([]);
  // PR-R01 — where
  const [locationType, setLocationType] = useState("HOME");
  const [delivery, setDelivery] = useState<"IN_PERSON" | "REMOTE">("IN_PERSON");
  const [suburb, setSuburb] = useState("");
  const [state, setState] = useState("NSW");
  const [postcode, setPostcode] = useState("");
  const [travelRadiusKm, setTravelRadiusKm] = useState("25");
  const [addressLine, setAddressLine] = useState("");
  const [meetingDetails, setMeetingDetails] = useState("");
  // PR-R02 — support
  const [catalogue, setCatalogue] = useState<CatalogueSelection>({ ...EMPTY_CATALOGUE, categoryId: "PERSONAL_CARE" as CatalogueSelection["categoryId"] });
  const [ageGroup, setAgeGroup] = useState("ADULT");
  // Step 3 (demo layout)
  const [commNeeds, setCommNeeds] = useState("");
  // Step 4 (demo layout)
  const [skills, setSkills] = useState<string[]>(["First Aid", "Manual Handling"]);
  // Step 5 (demo layout)
  const [rateBasis, setRateBasis] = useState("HOURLY");
  const [engagementSel, setEngagementSel] = useState("CONTRACTOR");
  const [invoiceRoute, setInvoiceRoute] = useState("PROVIDER_BUSINESS");
  const [langNeeds, setLangNeeds] = useState("");
  const [mobility, setMobility] = useState("NONE");
  const [transport, setTransport] = useState("NO");
  const [privateNotes, setPrivateNotes] = useState("");
  const [needs, setNeeds] = useState<string[]>([]);
  const [behaviour, setBehaviour] = useState(false);
  const [behaviourDetail, setBehaviourDetail] = useState("");
  const [logistics, setLogistics] = useState<string[]>([]);
  // PR-R03 — requirements
  const [requirements, setRequirements] = useState<WorkerRequirements>(EMPTY_REQUIREMENTS);
  const [training, setTraining] = useState(false);
  const [trainingDetail, setTrainingDetail] = useState("");
  const [screening, setScreening] = useState<string[]>([]);
  // PR-R04 — rate
  const [funding, setFunding] = useState<FundingChoice>({ ...EMPTY_FUNDING, offeredRate: "64" });
  // PR-R05 — safety, consent
  const [safety, setSafety] = useState<SafetyChecklist>(EMPTY_SAFETY);
  const [environmental, setEnvironmental] = useState("");
  const [safetyCtx, setSafetyCtx] = useState<ProviderContext>(EMPTY_PROVIDER_CONTEXT);
  const [authority, setAuthority] = useState(false);
  // "Add more details" toggles, one per step (Provider demo).
  const [moreOpen, setMoreOpen] = useState<Record<string, boolean>>({});
  const [agreeShare, setAgreeShare] = useState(false);

  // New requests open with the demo's sample timing for the chosen lane; a saved request keeps its own times.
  useEffect(() => {
    if (editJobId || startAt) return;
    const lead: Record<PostingTier, number> = { RAPID: 45, URGENT: 180, LAST_MINUTE: 720, ROUTINE: 4 * 24 * 60 };
    const start = new Date(Date.now() + lead[startTier] * 60000);
    setStartAt(localInput(start));
    setEndAt(localInput(new Date(start.getTime() + 4 * 3600000)));
    setResponseDeadline(localInput(new Date(start.getTime() - 9 * 60000)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // A paid organisation plan has unlimited core actions, so the once-only counter only applies without one.
    Promise.all([
      api.get<{ allowance: { applies: boolean; remaining: number; limit: number } }>("/subscriptions/me/allowance"),
      api.get<{ capacity: unknown | null }>("/provider-org/capacity").catch(() => ({ capacity: null })),
    ])
      .then(([r, cap]) => setAllowance(cap.capacity ? null : r.allowance))
      .catch(() => setAllowance(null));
  }, []);

  useEffect(() => {
    const caseId = editJobId ? null : new URLSearchParams(window.location.search).get("case");
    if (!caseId) return;
    api.get<{ case: { id: string; name: string; service: string; suburb: string; branchId: string | null; canPost: boolean } }>(`/provider-cases/${caseId}`)
      .then((r) => {
        const c = r.case;
        if (!c.canPost) { setError("New linked staffing is blocked until current authority is recorded."); return; }
        setProviderCaseId(c.id); setCaseName(c.name);
        if (c.branchId) setBranchId(c.branchId);
        setTitle((t) => t || `${c.service} support`);
        const m = c.suburb.match(/^(.*?)[\s,]*(\d{4})?\s*$/);
        setPublicLoc(c.suburb); setSuburb((m?.[1] ?? c.suburb).trim()); setPostcode(m?.[2] ?? "");
      })
      .catch(() => setError("Could not load that participant case."));
  }, [editJobId]);

  useEffect(() => {
    api.get<{ branches: BranchOpt[] }>("/provider-org/branches").then((r) => {
      const active = (r.branches ?? []).filter((b) => b.isActive !== false);
      setBranches(active);
      setBranchId((cur) => cur || active[0]?.id || "");
    }).catch(() => undefined);
    api.get<{ administrators: AdminOpt[]; owner?: { name: string } }>("/provider-org/administrators").then((r) => {
      setAdmins((r.administrators ?? []).filter((a) => a.status === "ACTIVE"));
      setOwner(r.owner?.name ?? "");
    }).catch(() => undefined);
    api.get<{ members: MemberOpt[] }>("/provider-workspace/team-availability").then((r) => setMembers((r.members ?? []).filter((m) => m.status !== "INVITED"))).catch(() => undefined);
    api.get<{ jobs: JobSummary[] }>("/jobs/my").then((r) => setPastPosts(r.jobs ?? [])).catch(() => undefined);
  }, []);


  // Edit mode: load the saved request and fill every step from it (the inverse of what submit() sends).
  useEffect(() => {
    if (!editId) return;
    type Rec = Record<string, unknown>;
    const rec = (v: unknown): Rec => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    const arr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
    setEditLoading(true);
    api.get<{ job: Rec }>(`/jobs/${editId}`).then(({ job }) => {
      setDraftEdit(str(job.status) === "DRAFT");
      const prefs = rec(job.workerPreferences);
      const dist = rec(job.distribution);
      const flags = rec(job.safetyFlags);
      const resp = rec(job.responsePreferences);
      const rp = rec(job.recurrencePattern);
      const startD = new Date(str(job.scheduledStartAt));
      const hrs = Number(job.totalHours);

      setTitle(str(job.title)); setBranchId(str(job.branchId)); setRequestType(str(job.requestType) || "ONE_OFF");
      setAdminId(str(job.responsibleAdminUserId)); setWorkersRequired(String(job.workersRequired ?? 1)); setShiftType(str(job.shiftType) || "STANDARD");
      setTiming("CHOOSE"); setStartAt(Number.isNaN(startD.getTime()) ? "" : localInput(startD));
      const endD = new Date(startD.getTime() + (hrs > 0 ? hrs : 1) * 3600000);
      setEndAt(Number.isNaN(startD.getTime()) ? "" : localInput(new Date(str(job.scheduledEndAt) || endD)));
      const tf = str(job.timeFlexibility);
      const prefFlex = str(prefs.arrivalFlexibility);
      setArrivalFlex(ARRIVAL_FLEX.find((a) => a.l === prefFlex)?.v ?? (tf && tf !== "EXACT" ? (ARRIVAL_FLEX.find((a) => a.l === tf)?.v ?? "DISCUSS") : "EXACT"));
      setStartMode(prefs.startPreference === "As soon as possible" ? "ASAP" : "SPECIFIC");
      if (typeof prefs.latestAcceptableArrival === "string") { const la = new Date(prefs.latestAcceptableArrival); if (!Number.isNaN(la.getTime())) setLatestArrival(localInput(la)); }
      setReason(str(job.requestPurposeCategory));
      if (rp.type === "ONGOING") {
        setPattern("RECURRING"); setDays(arr(rp.days)); setFrequency(str(rp.frequency) || "WEEKLY");
        setOpenEnded(rp.arrangement === "OPEN_ENDED"); setEndDate(str(rp.endDate));
      } else setPattern("ONE_OFF");
      if (tier === "ROUTINE") setIntroSteps(arr(resp.introductorySteps));
      const mode = str(job.serviceDeliveryMode) || "HOME";
      setLocationType(mode); setSuburb(str(job.suburb)); setState(str(job.state) || "NSW");
      setPostcode(str(job.postcode)); setAddressLine(str(job.addressLine)); setMeetingDetails(str(job.locationNotes));
      setPublicLoc([str(job.suburb), str(job.postcode)].filter(Boolean).join(" "));
      setSupportSetting(SUPPORT_SETTINGS.some((s) => s.v === prefs.supportSetting) ? str(prefs.supportSetting)
        : prefs.deliveryMode === "REMOTE" ? "REMOTE" : mode === "PROVIDER" ? "PROVIDER" : mode === "OTHER" ? "COMMUNITY" : "HOME");

      // Support: catalogue tasks (flat list, or the richer object when follow-up answers were given).
      const st = job.selectedTasks;
      const first = Array.isArray(rec(st).categories) ? rec((rec(st).categories as unknown[])[0]) : {};
      const description = str(job.description);
      setCatalogue({
        categoryId: str(job.category),
        tasks: Array.isArray(st) ? arr(st) : arr(first.tasks),
        otherTask: !description.includes(" staffing request:") ? description : "",
        answers: Object.fromEntries(Object.entries(rec(first.answers)).filter(([, v]) => typeof v === "string")) as Record<string, string>,
      });
      if (tier === "ROUTINE") setServiceGoals(description);
      setCommNeeds(str(prefs.communicationNeeds)); setPrivateNotes(str(job.medicalNotes));
      setMobility(MOBILITY_OPTIONS.find((o) => o.l === prefs.mobilityHandling)?.v ?? "NONE");
      setTransport(TRANSPORT_OPTIONS.find((o) => o.l === prefs.transportRequired)?.v ?? "NO");
      setAgeGroup(str(prefs.participantAgeGroup) || "ADULT"); setDelivery(prefs.deliveryMode === "REMOTE" ? "REMOTE" : "IN_PERSON");
      const needLabels = arr(prefs.supportNeeds);
      setNeeds(SUPPORT_NEEDS.filter((n) => needLabels.includes(n.l)).map((n) => n.v));
      setLogistics(LOGISTICS_NEEDS.filter((n) => needLabels.includes(n.l)).map((n) => n.v));
      const beh = needLabels.find((n) => n.startsWith("Behaviour-related / complex support: "));
      setBehaviour(!!beh); setBehaviourDetail(beh ? beh.replace("Behaviour-related / complex support: ", "") : "");
      setTravelRadiusKm(prefs.travelRadiusKm ? String(prefs.travelRadiusKm) : "");
      setAltTimes(str(prefs.alternativeTimes));

      // Requirements
      const bool = (k: string) => prefs[k] === true;
      const anyReq = ["genderRequired", "driversLicence", "vehicle", "wheelchairVehicle", "twoWorkers", "certIIIOrAbove", "restrictivePractices", "firstAid", "alliedHealth"].some(bool) || !!prefs.language || !!prefs.qualification;
      setRequirements({
        ...EMPTY_REQUIREMENTS, none: !anyReq && !prefs.participantSpecificTraining && arr(prefs.screeningChecks).length === 0,
        genderRequired: bool("genderRequired"), genderValue: str(prefs.genderValue), genderReason: str(prefs.genderReason),
        driversLicence: bool("driversLicence"), vehicle: bool("vehicle"), wheelchairVehicle: bool("wheelchairVehicle"),
        language: !!prefs.language, languageValue: typeof prefs.language === "string" ? prefs.language : "",
        qualification: !!prefs.qualification, qualificationValue: typeof prefs.qualification === "string" ? prefs.qualification : "",
        twoWorkers: bool("twoWorkers"), certIIIOrAbove: bool("certIIIOrAbove"), restrictivePractices: bool("restrictivePractices"),
        firstAid: bool("firstAid"), alliedHealth: bool("alliedHealth"),
      });
      setTraining(!!prefs.participantSpecificTraining); setTrainingDetail(str(prefs.participantSpecificTraining));
      setScreening(arr(prefs.screeningChecks));
      setSkills(Array.isArray(prefs.essentialSkills) ? arr(prefs.essentialSkills) : [
        ...(bool("firstAid") ? ["First Aid"] : []), ...(bool("driversLicence") ? ["Driver licence"] : []),
        ...(arr(prefs.screeningChecks).includes("NDIS Worker Screening Check") ? ["NDIS screening"] : []),
        ...(arr(prefs.screeningChecks).includes("Working With Children Check") ? ["WWCC"] : []),
      ]);
      setLangNeeds(typeof prefs.language === "string" ? prefs.language : "");
      if (prefs.continuityPreference) setContinuity(str(prefs.continuityPreference));
      if (prefs.minimumExperience) setExperience(str(prefs.minimumExperience));
      if (prefs.onboardingRequirement) setOnboarding(str(prefs.onboardingRequirement));
      if (prefs.consistencyPreference === "ONE_REGULAR" || prefs.consistencyPreference === "SMALL_TEAM") setConsistency(prefs.consistencyPreference);
      const aw = tier === "RAPID" || tier === "URGENT" ? ARRIVAL_WINDOWS[tier].find((a) => a.l === prefs.arrivalWindow) : undefined;
      if (aw) setArrivalWindow(aw.v);

      // Safety
      const fl = (k: string) => flags[k] === true;
      setSafety({
        ...EMPTY_SAFETY, none: Object.keys(flags).filter((k) => k !== "environmentalInfo").length === 0,
        twoPersonSupport: fl("twoPersonSupport"), manualTransfer: fl("manualTransfer"), behaviourPlan: fl("behaviourPlan"),
        medicationMonitoring: fl("medicationMonitoring"), accessIssues: fl("accessIssues"),
        other: !!flags.other, otherDetail: typeof flags.other === "string" ? flags.other : "",
        communicationInstructions: fl("communicationInstructions"), mobilityInstructions: fl("mobilityInstructions"),
        mealtimePlan: fl("mealtimePlan"), allergyInfo: fl("allergyInfo"), homeAccessInfo: fl("homeAccessInfo"),
      });
      setEnvironmental(str(flags.environmentalInfo));
      const deadline = job.applicationDeadlineAt ? new Date(str(job.applicationDeadlineAt)) : null;
      setSafetyCtx({
        ageGroup: str(prefs.participantAgeGroup), delivery: prefs.deliveryMode === "REMOTE" ? "REMOTE" : "IN_PERSON",
        travelRadiusKm: prefs.travelRadiusKm ? String(prefs.travelRadiusKm) : "",
        emergencyName: str(job.emergencyContactName), emergencyPhone: str(job.emergencyContactPhone),
        escalationRoute: str(job.riskSafetyNotes).replace(/^Escalation route: /, ""),
        responseDeadline: deadline && !Number.isNaN(deadline.getTime()) ? localInput(deadline) : "", alternativeTimes: str(prefs.alternativeTimes),
      });
      if (deadline && !Number.isNaN(deadline.getTime())) setResponseDeadline(localInput(deadline));

      // Rate: the inverse of buildFundingPayload.
      const bt = str(job.budgetType);
      const note = str(job.internalNote).split("; ").filter(Boolean);
      const pick = (p: string) => note.find((n) => n.startsWith(p))?.slice(p.length) ?? "";
      const ft = str(job.fundingType);
      const engagement = pick("Engagement: ").toUpperCase();
      setFunding({
        ...EMPTY_FUNDING,
        fundingType: ft === "DISCUSS" ? "UNSURE" : ft === "MIXED" ? "" : (ft as FundingChoice["fundingType"]),
        differentPartsManaged: ft === "MIXED", planManagerName: str(job.planManagerName),
        rateChoice: bt === "NDIS" ? "NDIS_RATE" : bt === "FIXED_HOURLY" ? "OFFERED_RATE" : bt === "OPEN" ? "ASK_WORKERS" : bt === "DISCUSS" ? "DECIDE_LATER" : "",
        offeredRate: job.budgetPerHour != null ? String(job.budgetPerHour) : "",
        engagement: (["EMPLOYEE", "AGENCY", "CONTRACTOR"].includes(engagement) ? engagement : "") as FundingChoice["engagement"],
        travelPayment: pick("Travel payment: "), minShift: pick("Minimum shift: "), cancelConditions: pick("Cancellation: "),
        rateNotes: note.filter((n) => !/^(Engagement|Travel payment|Minimum shift|Cancellation): /.test(n)).join("; "),
      });

      setRateBasis(RATE_BASES.find((o) => o.l === prefs.rateBasis)?.v ?? "HOURLY");
      setEngagementSel(ENGAGEMENTS.find((o) => o.l === prefs.engagementArrangement)?.v ?? ENGAGEMENTS.find((o) => o.fund === engagement)?.v ?? "CONTRACTOR");
      setInvoiceRoute(INVOICE_ROUTES.find((o) => o.l === prefs.invoiceRoute)?.v ?? "PROVIDER_BUSINESS");

      // Distribution
      setDistMode(str(dist.mode) || "EXTERNAL_NOW"); setInternalTeam(arr(dist.internalTeam)); setEscalation(str(dist.escalation) || "MANUAL_REVIEW");
      setAudience(str(dist.audience) || "VERIFIED"); setMatching(str(dist.matching) || "NOTIFY_MATCHES"); setInternalNotes(str(dist.internalNotes));
      setAuthority(true); setAgreeShare(true);
    }).catch((e) => setError(e instanceof Error ? e.message : "Could not load the request to edit.")).finally(() => setEditLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId]);

  const effectiveStart = (): Date | null => {
    if (startMode === "ASAP") return new Date();
    return startAt ? new Date(startAt) : null;
  };
  const effectiveFunding: FundingChoice = {
    ...funding, rateChoice: "OFFERED_RATE",
    engagement: (ENGAGEMENTS.find((o) => o.v === engagementSel)?.fund ?? "") as FundingChoice["engagement"],
    travelPayment: funding.travelPayment || "Included",
  };
  const effectiveEnd = (): Date | null => (endAt ? new Date(endAt) : null);
  // Duration is derived from the typed start and end (kept as totalHours for the backend).
  const hours = (() => {
    const s = effectiveStart(); const e = effectiveEnd();
    return s && e && !Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime()) && e > s ? (e.getTime() - s.getTime()) / 3600000 : NaN;
  })();

  function validate(): string | null {
    if (key === "what") {
      if (!title.trim()) return "Enter a request title.";
      if (!(parseInt(workersRequired, 10) >= 1)) return "Enter how many workers are required.";
      if (!catalogue.categoryId) return "Select the service category.";
      if (catalogue.tasks.length === 0 && !catalogue.otherTask.trim()) return "Enter the tasks and handover requirements.";
      if (!environmental.trim()) return "Enter the essential safety and environmental information.";
      if (!safetyCtx.escalationRoute.trim()) return "Enter the private escalation contact / route.";
      const e = providerContextError(safetyCtx, null);
      if (e) return e;
      if (skills.length === 0) return "Select the essential skills and checks.";
      if (!(parseFloat(funding.offeredRate) > 0)) return "Enter the offered rate.";
      if (!engagementSel) return "Choose the engagement arrangement.";
    }
    if (key === "when") {
      const start = effectiveStart();
      if (!start || Number.isNaN(start.getTime())) return "Choose the start date and time.";
      const mins = (start.getTime() - Date.now()) / 60000;
      const w = START_WINDOW[tier];
      if (mins < w.min || mins > w.max) return w.msg;
      if (!endAt) return "Choose the end date and time.";
      if (!(hours > 0)) return "The end must be after the start.";
      if (!responseDeadline) return "Choose the response deadline.";
      const d = new Date(responseDeadline).getTime();
      if (Number.isNaN(d) || d < Date.now()) return "The response deadline must be in the future.";
      if (startMode !== "ASAP" && d > start.getTime()) return "The response deadline must be before the support starts.";
      if (pattern === "RECURRING" && days.length === 0) return "Select the recurring days.";
    }
    if (key === "where") {
      if (branches.length > 0 && !branchId) return "Choose the operational Branch.";
      if (!suburb.trim()) return "Enter the public suburb / postcode.";
      if (!addressLine.trim()) return "Enter the private exact address.";
      if (distMode !== "EXTERNAL_NOW" && internalTeam.length === 0) return "Choose at least one internal team member to contact first.";
    }
    if (key === "review") {
      if (!authority || !agreeShare) return "Confirm the details are accurate and that you have appropriate authority and consent.";
    }
    return null;
  }

  function next() {
    const err = validate();
    if (err) { setError(err); return; }
    setError(null);
    if (step === SECTIONS.length - 1) { void submit(false); return; }
    setStep(step + 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function back() {
    setError(null);
    if (step === 0) { if (!onClose) router.push("/jobs/post"); return; }
    setStep(step - 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const [scheduleAt, setScheduleAt] = useState("");
  async function submit(asDraft: boolean, publishAt?: Date) {
    const start = effectiveStart() ?? new Date();
    const total = Number.isFinite(hours) && hours > 0 ? hours : 1;
    const typedEnd = effectiveEnd();
    const end = typedEnd && !Number.isNaN(typedEnd.getTime()) && typedEnd > start ? typedEnd : new Date(start.getTime() + total * 3600000);
    const flexLabel = ARRIVAL_FLEX.find((a) => a.v === arrivalFlex)?.l ?? "Exact time";
    const isRecurring = pattern === "RECURRING";
    const category = getCatalogueCategory(catalogue.categoryId);
    setSaving(true); setError(null); setShiftPassBlocked(false);
    try {
      const demoNeeds = [
        ...(mobility !== "NONE" ? ["MOBILITY_MANUAL_HANDLING"] : []),
        ...(mobility === "TWO_PERSON" ? ["TWO_PERSON"] : []),
      ];
      const supportNeeds = [
        ...Array.from(new Set([...needs, ...demoNeeds])).map((n) => SUPPORT_NEEDS.find((s) => s.v === n)?.l ?? n),
        ...(transport !== "NO" && !logistics.includes("TRANSPORT") ? ["Transport"] : []),
        ...(behaviour ? [`Behaviour-related / complex support: ${behaviourDetail.trim()}`] : []),
        ...logistics.map((n) => LOGISTICS_NEEDS.find((s) => s.v === n)?.l ?? n),
      ];
      const lang = langNeeds.trim();
      const reqPrefs = (buildWorkerPreferencesPayload({
        ...requirements, none: false,
        firstAid: skills.includes("First Aid"), driversLicence: skills.includes("Driver licence"),
        language: !!lang, languageValue: lang,
      }) ?? {}) as Record<string, unknown>;
      const screeningNow = [...(skills.includes("NDIS screening") ? ["NDIS Worker Screening Check"] : []), ...(skills.includes("WWCC") ? ["Working With Children Check"] : [])];
      const workerPreferences: Record<string, unknown> = {
        ...reqPrefs,
        workerOrProvider: "WORKER",
        participantAgeGroup: ageGroup || undefined,
        deliveryMode: delivery,
        travelRadiusKm: travelRadiusKm ? Number(travelRadiusKm) : undefined,
        supportNeeds: supportNeeds.length ? supportNeeds : undefined,
        participantSpecificTraining: training ? trainingDetail.trim() : undefined,
        screeningChecks: screeningNow.length ? screeningNow : undefined,
        essentialSkills: skills,
        rateBasis: RATE_BASES.find((o) => o.v === rateBasis)?.l,
        engagementArrangement: ENGAGEMENTS.find((o) => o.v === engagementSel)?.l,
        invoiceRoute: INVOICE_ROUTES.find((o) => o.v === invoiceRoute)?.l,
        arrivalWindow: (tier === "RAPID" || tier === "URGENT") && (arrivalFlex === "W15" || arrivalFlex === "W30")
          ? `Within ${arrivalFlex === "W15" ? 15 : 30} minutes of start` : undefined,
        arrivalFlexibility: flexLabel,
        startPreference: START_MODES.find((s) => s.v === startMode)?.l,
        latestAcceptableArrival: latestArrival ? new Date(latestArrival).toISOString() : undefined,
        supportSetting,
        communicationNeeds: commNeeds.trim() || undefined,
        mobilityHandling: MOBILITY_OPTIONS.find((o) => o.v === mobility)?.l,
        transportRequired: TRANSPORT_OPTIONS.find((o) => o.v === transport)?.l,
        alternativeTimes: tier === "URGENT" && altTimes.trim() ? altTimes.trim() : undefined,
        consistencyPreference: tier === "ROUTINE" ? consistency : undefined,
        continuityPreference: continuity,
        minimumExperience: experience,
        onboardingRequirement: onboarding,
        externalAudience: audience,
        matchingMode: matching,
      };
      const openEndedNow = !endDate;
      const recurrencePattern = isRecurring
        ? { type: "ONGOING", arrangement: openEndedNow ? "OPEN_ENDED" : "FIXED_END", days, frequency, hoursPerVisit: total, endDate: openEndedNow ? undefined : endDate, openEnded: openEndedNow || undefined }
        : tier === "ROUTINE" ? { type: "ONE_TIME", flexible: arrivalFlex !== "EXACT" } : undefined;
      const body: Record<string, unknown> = {
        title: title.trim() || `${category?.label ?? "Support"} — ${name} staffing request`,
        description: serviceGoals.trim() || catalogue.otherTask.trim() || `${name} staffing request: ${category?.label ?? ""}`,
        category: catalogue.categoryId,
        urgency: TIER_META[tier].urgency,
        scheduledStartAt: start.toISOString(),
        scheduledEndAt: end.toISOString(),
        totalHours: total,
        isRecurring,
        recurrencePattern,
        timeFlexibility: tier === "LAST_MINUTE" ? (arrivalFlex === "EXACT" ? "EXACT" : flexLabel) : undefined,
        requestPurposeCategory: tier === "LAST_MINUTE" ? reason : undefined,
        suburb: suburb.trim(),
        state: stateFromPostcode(postcode.trim(), state),
        postcode: postcode.trim() || undefined,
        serviceDeliveryMode: locationType,
        addressLine: addressLine.trim() || undefined,
        locationNotes: meetingDetails.trim() || undefined,
        selectedTasks: buildSelectedTasksPayload(catalogue),
        workerPreferences,
        visibilityTarget: "WORKERS_ONLY",
        shiftType,
        branchId: branchId || undefined,
        providerCaseId: providerCaseId || undefined,
        requestType,
        responsibleAdminUserId: adminId || undefined,
        workersRequired: Math.max(1, parseInt(workersRequired, 10) || 1),
        distribution: { mode: distMode, internalTeam, escalation, audience, matching, internalNotes: internalNotes.trim() || undefined },
        safetyFlags: {
          ...(buildSafetyFlagsPayload(safety) ?? {}),
          ...(mobility === "TWO_PERSON" ? { twoPersonSupport: true } : mobility === "MANUAL" || mobility === "HOIST" ? { manualTransfer: true } : {}),
          environmentalInfo: environmental.trim() || undefined,
        },
        medicalNotes: privateNotes.trim() || undefined,
        responsePreferences: (tier === "ROUTINE" && introSteps.length) || publishAt
          ? { ...(tier === "ROUTINE" && introSteps.length ? { introductorySteps: introSteps } : {}), ...(publishAt ? { scheduledPublishAtMs: publishAt.getTime(), scheduledPublishRole: "PROVIDER" } : {}) }
          : undefined,
        ...buildFundingPayload(effectiveFunding),
        clientRequestId: asDraft ? undefined : getPostAttemptId(),
        asDraft,
      };
      // Emergency contact + escalation route (private until confirmation) and the response deadline.
      const payload = applyProviderContext(body, { ...safetyCtx, responseDeadline, ageGroup: "", delivery: "", travelRadiusKm: "" });
      if (editId) {
        // Editing keeps the request's lane and publication state; only the saved details change.
        const { urgency: _u, asDraft: _d, clientRequestId: _c, ...patch } = payload;
        void _u; void _d; void _c;
        await api.patch(`/jobs/${editId}`, patch, { timeout: 45_000 });
        if (draftEdit && !asDraft) {
          // Resuming a saved draft: post it like a new request (external now) or ask the internal team first.
          if (distMode !== "EXTERNAL_NOW") {
            if (internalTeam.length > 0) await api.post("/provider-workspace/team-availability/requests", { jobId: editId, memberKeys: internalTeam }).catch(() => undefined);
            setSubmitted({ id: editId, isDraft: true, verificationRequired: false, scheduledFor: null });
            return;
          }
          const pub = await api.patch<{ job: { status?: string } }>(`/jobs/${editId}/publish`, {}, { timeout: 45_000 });
          setSubmitted({ id: editId, isDraft: pub.job.status === "DRAFT", verificationRequired: false, scheduledFor: null });
          return;
        }
        onSaved?.();
        return;
      }
      const internalFirst = distMode !== "EXTERNAL_NOW";
      const res = await api.post<{ job: { id: string; status?: string } }>("/jobs", { ...payload, ...(internalFirst ? { asDraft: true, clientRequestId: undefined } : {}) }, { timeout: 45_000 });
      clearPostAttemptId();
      // Internal first: nothing is published externally yet (so no action is used); the chosen people are asked now.
      if (internalFirst && !asDraft && internalTeam.length > 0) {
        await api.post("/provider-workspace/team-availability/requests", { jobId: res.job.id, memberKeys: internalTeam }).catch(() => undefined);
      }
      // PR-R06 — incomplete minimum verification: the server keeps the request as a draft to resume.
      const held = !asDraft && !internalFirst && res.job.status === "DRAFT";
      setSubmitted({ id: res.job.id, isDraft: asDraft || held || internalFirst, verificationRequired: held, scheduledFor: publishAt ? publishAt.toLocaleString("en-AU", { dateStyle: "medium", timeStyle: "short" }) : null });
    } catch (e) {
      if (e instanceof ApiError && e.code === "SUBSCRIPTION_LIMIT") setShiftPassBlocked(true);
      else setError(postFailureMessage(e));
    } finally {
      setSaving(false);
    }
  }

  if (submitted && onClose && !submitted.isDraft && !submitted.verificationRequired && !submitted.scheduledFor) {
    // Provider demo: a short confirmation with Done / Open request.
    return (
      <ModalShell title="Staffing request is live" onClose={onClose}>
        <div className="pd-modal-body">
          <p className="m-0 text-sm text-slate-700">Request {submitted.id.slice(0, 8)} is ready. Core matching is included. Exact addresses remain private.</p>
        </div>
        <div className="pd-modal-foot">
          <div />
          <div className="flex items-center gap-2">
            <button type="button" className="pd-btn pd-btn-sm" onClick={onClose}>Done</button>
            <button type="button" className="pd-btn pd-btn-sm pd-btn-primary" onClick={() => { if (onViewRequest) onViewRequest(submitted.id); else onClose(); }}>Open request</button>
          </div>
        </div>
      </ModalShell>
    );
  }
  if (submitted) {
    const live = <LiveRequestScreen tier={tier} tierLabel={tierLabel} jobId={submitted.id} isDraft={submitted.isDraft} verificationRequired={submitted.verificationRequired} scheduledFor={submitted.scheduledFor} audience="PROVIDER"
      onOpenJob={(id, draft) => { if (draft) { setSubmitted(null); setResumeId(id); } else if (onViewRequest) onViewRequest(id); else onClose?.(); }} />;
    return onClose ? <ModalShell title="Post a staffing request" onClose={onClose}><div className="min-h-0 flex-1 overflow-y-auto">{live}</div></ModalShell> : live;
  }

  const category = getCatalogueCategory(catalogue.categoryId);
  const nextLabel = key === "review" ? (editId && !draftEdit ? "Save changes" : distMode !== "EXTERNAL_NOW" ? "Save and ask internal team" : tier === "RAPID" || tier === "URGENT" ? `Verify and Post ${name} Request` : "Publish request")
    : "Continue";
  const startWindow = START_WINDOW[tier];

  return (
    <WizardScreen
      stage={key === "what" ? "What" : key === "when" ? "When" : key === "where" ? "Where" : "Review"}
      tierLabel={`${name} staffing request`} screenTitle={SECTION_TITLES[key]} step={step} total={SECTIONS.length}
      error={error} onBack={back} onNext={next} nextLabel={nextLabel} saving={saving}
      backAtStart={!onClose}
      onSaveDraft={!(editId && !draftEdit) ? () => void submit(true) : undefined}
      modal={onClose ? { onClose, title: editId && !draftEdit ? "Edit staffing request" : "Post a staffing request", subtitle: editId && !draftEdit ? "Edit existing record" : undefined, tabs: TAB_NAMES, firstBack: onBackToLanes } : undefined}
      belowError={shiftPassBlocked ? <ShiftPassPrompt onPurchased={() => { setShiftPassBlocked(false); void submit(false); }} onDismiss={() => setShiftPassBlocked(false)} /> : undefined}
    >
      {key === "what" && (
        <div className="space-y-5">
          {editLoading && <p className="m-0 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-800">Loading the saved request…</p>}
          <p className="m-0 text-sm text-slate-500">Support, requirements and offered terms.</p>
          <div className="pd-fgrid grid grid-cols-1 sm:grid-cols-2">
            <div><label className={lbl}>Request title *</label><input className={inp} value={title} onChange={(e) => setTitle(e.target.value)} /></div>
            <div><label className={lbl}>Responsible administrator *</label>
              <select className={inp} value={adminId} onChange={(e) => setAdminId(e.target.value)}>
                <option value="">{owner || "Organisation owner"}</option>
                {admins.map((a) => <option key={a.id} value={a.user.id}>{a.user.name}</option>)}
              </select></div>
            <div><label className={lbl}>Workers required *</label><input type="number" min={1} className={inp} value={workersRequired} onChange={(e) => setWorkersRequired(e.target.value)} /></div>
            <div><label className={lbl}>Service category *</label>
              <select className={inp} value={catalogue.categoryId || ""} onChange={(e) => setCatalogue({ ...catalogue, categoryId: e.target.value as CatalogueSelection["categoryId"], tasks: [], answers: {} })}>
                {!catalogue.categoryId && <option value="">Select…</option>}
                {catalogue.categoryId && !DEMO_CATEGORIES.some((c) => c.v === catalogue.categoryId) && <option value={catalogue.categoryId}>{getCatalogueCategory(catalogue.categoryId)?.label ?? catalogue.categoryId}</option>}
                {DEMO_CATEGORIES.map((c) => <option key={c.v} value={c.v}>{c.l}</option>)}
              </select></div>
            <div className="sm:col-span-2"><label className={lbl}>Tasks and handover requirements *</label>
              <textarea className={inp} rows={3} value={catalogue.otherTask} onChange={(e) => setCatalogue({ ...catalogue, otherTask: e.target.value })} /></div>
            <div><label className={lbl}>Age group</label>
              <select className={inp} value={ageGroup} onChange={(e) => setAgeGroup(e.target.value)}>{DEMO_AGE_GROUPS.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select></div>
            <div><label className={lbl}>Mobility / manual handling</label>
              <select className={inp} value={mobility} onChange={(e) => setMobility(e.target.value)}>{MOBILITY_OPTIONS.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select></div>
            <div><label className={lbl}>Transport required</label>
              <select className={inp} value={transport} onChange={(e) => setTransport(e.target.value)}>{TRANSPORT_OPTIONS.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select></div>
            <div className="sm:col-span-2"><label className={lbl}>Essential safety and environmental information *</label>
              <textarea className={inp} rows={3} value={environmental} onChange={(e) => setEnvironmental(e.target.value)} /></div>
            <div className="sm:col-span-2"><label className={lbl}>Private escalation contact / route *</label>
              <input className={inp} value={safetyCtx.escalationRoute} onChange={(e) => setSafetyCtx({ ...safetyCtx, escalationRoute: e.target.value })} /></div>
            <div className="sm:col-span-2"><label className={lbl}>Essential skills and checks *</label>
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                {SKILL_OPTIONS.map((sk) => (
                  <label key={sk} className="flex cursor-pointer items-center gap-2 text-sm">
                    <input type="checkbox" checked={skills.includes(sk)} onChange={() => setSkills(toggle(skills, sk))} />{sk}
                  </label>
                ))}
              </div></div>
            <div><label className={lbl}>Onboarding requirement</label>
              <select className={inp} value={onboarding} onChange={(e) => setOnboarding(e.target.value)}>{ONBOARDING.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select></div>
            <div><label className={lbl}>Rate basis</label>
              <select className={inp} value={rateBasis} onChange={(e) => setRateBasis(e.target.value)}>{RATE_BASES.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select></div>
            <div><label className={lbl}>Offered rate AUD *</label>
              <input type="number" min="0" step="0.01" className={inp} value={funding.offeredRate} onChange={(e) => setFunding({ ...funding, rateChoice: "OFFERED_RATE", offeredRate: e.target.value })} /></div>
            <div><label className={lbl}>Engagement arrangement *</label>
              <select className={inp} value={engagementSel} onChange={(e) => {
                const o = ENGAGEMENTS.find((x) => x.v === e.target.value); if (!o) return;
                setEngagementSel(o.v); setFunding({ ...funding, rateChoice: "OFFERED_RATE", engagement: o.fund as FundingChoice["engagement"] });
              }}>{ENGAGEMENTS.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select></div>
          </div>
          <MoreDetails open={!!moreOpen.what} onToggle={() => setMoreOpen({ ...moreOpen, what: !moreOpen.what })}>
            <div className="pd-fgrid grid grid-cols-1 sm:grid-cols-2">
              <div><label className={lbl}>Request type *</label>
                <select className={inp} value={requestType} onChange={(e) => setRequestType(e.target.value)}>{REQUEST_TYPES.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select></div>
              <div><label className={lbl}>Communication and language needs</label>
                <input className={inp} value={commNeeds} onChange={(e) => setCommNeeds(e.target.value)} /></div>
              <div className="sm:col-span-2"><label className={lbl}>Private care / Participant notes</label>
                <textarea className={inp} rows={3} value={privateNotes} onChange={(e) => setPrivateNotes(e.target.value)} />
                <p className="pd-note m-0 mt-1">Not included in the public preview.</p></div>
              <div><label className={lbl}>Experience</label>
                <select className={inp} value={experience} onChange={(e) => setExperience(e.target.value)}>{EXPERIENCE.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select></div>
              <div><label className={lbl}>Required language / communication</label>
                <input className={inp} value={langNeeds} onChange={(e) => setLangNeeds(e.target.value)} /></div>
              <div><label className={lbl}>Continuity preference</label>
                <select className={inp} value={continuity} onChange={(e) => setContinuity(e.target.value)}>{CONTINUITY.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select></div>
              <div><label className={lbl}>Travel / km payment</label>
                <select className={inp} value={funding.travelPayment ?? "Included"} onChange={(e) => setFunding({ ...funding, rateChoice: "OFFERED_RATE", travelPayment: e.target.value })}>
                  {TRAVEL_PAYMENTS.map((o) => <option key={o} value={o}>{o}</option>)}</select></div>
              <div className="sm:col-span-2"><label className={lbl}>Weekend / public holiday / overnight terms</label>
                <textarea className={inp} rows={3} value={funding.rateNotes ?? ""} onChange={(e) => setFunding({ ...funding, rateNotes: e.target.value })} /></div>
              <div className="sm:col-span-2"><label className={lbl}>Cancellation and minimum commitment</label>
                <textarea className={inp} rows={3} value={funding.cancelConditions ?? ""} onChange={(e) => setFunding({ ...funding, cancelConditions: e.target.value })} /></div>
              <div><label className={lbl}>Invoice route</label>
                <select className={inp} value={invoiceRoute} onChange={(e) => setInvoiceRoute(e.target.value)}>{INVOICE_ROUTES.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select></div>
            </div>
          </MoreDetails>
          <div className="pd-info-banner" style={{ alignItems: "center", flexWrap: "wrap" }}>
            <span>Reuse your own previous posts to reduce repetitive entry.</span>
            <button type="button" onClick={() => setReuseOpen(true)} className="pd-btn pd-btn-sm">Find similar previous posts</button>
          </div>
          {reuseOpen && (
            <ReusePostDialog posts={pastPosts} busyId={null} error={null} onClose={() => setReuseOpen(false)}
              onPick={(id) => { const p = pastPosts.find((x) => x.id === id); if (p) { setTitle(p.title); setSuburb(p.suburb); setPublicLoc(p.suburb); if (p.state) setState(p.state); } setReuseOpen(false); }} />
          )}
        </div>
      )}

      {key === "when" && (
        <div className="space-y-5">
          <p className="m-0 text-sm text-slate-500">Choose the start and finish.</p>
          <div>
            <label className={lbl}>Quick schedule</label>
            <div className="flex flex-wrap gap-2">
              <QuickDateTimeChips value={startAt} onChange={(v) => {
                // Keep the same shift length when the start moves.
                const len = startAt && endAt ? new Date(endAt).getTime() - new Date(startAt).getTime() : 0;
                setStartAt(v);
                if (len > 0) setEndAt(localInput(new Date(new Date(v).getTime() + len)));
              }} />
              {[2, 4, 8].map((h) => {
                const active = !!startAt && !!endAt && (new Date(endAt).getTime() - new Date(startAt).getTime()) / 3600000 === h;
                return (
                  <button key={h} type="button" aria-pressed={active} disabled={!startAt}
                    onClick={() => startAt && setEndAt(localInput(new Date(new Date(startAt).getTime() + h * 3600000)))}
                    className={`mb-2 min-h-[44px] rounded-full border px-4 text-[15px] font-semibold transition-colors disabled:opacity-50 ${active ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>{h}h</button>
                );
              })}
            </div>
          </div>
          <div className="pd-fgrid grid grid-cols-1 sm:grid-cols-2">
            <div><label className={lbl}>Timing lane *</label>
              <select className={inp} value={tier} disabled={!!editId} onChange={(e) => setTier(e.target.value as PostingTier)}>
                {(["RAPID", "URGENT", "LAST_MINUTE", "ROUTINE"] as PostingTier[]).map((t) => <option key={t} value={t}>{TIER_NAME[t]}</option>)}
              </select></div>
            <div><label className={lbl}>Start date and time *</label>
              <input type="datetime-local" className={inp} value={startAt} onChange={(e) => setStartAt(e.target.value)} /></div>
            <div><label className={lbl}>End date and time *</label>
              <input type="datetime-local" className={inp} value={endAt} min={startAt || undefined} onChange={(e) => setEndAt(e.target.value)} /></div>
            <div><label className={lbl}>Response deadline *</label>
              <input type="datetime-local" className={inp} value={responseDeadline} onChange={(e) => setResponseDeadline(e.target.value)} /></div>
            <div><label className={lbl}>Recurrence</label>
              <select className={inp} value={pattern === "ONE_OFF" ? "ONE_OFF" : frequency}
                onChange={(e) => { const v = e.target.value; setPattern(v === "ONE_OFF" ? "ONE_OFF" : "RECURRING"); if (v !== "ONE_OFF") setFrequency(v); }}>
                {RECURRENCES.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
              </select></div>
          </div>
          <MoreDetails open={!!moreOpen.when} onToggle={() => setMoreOpen({ ...moreOpen, when: !moreOpen.when })}>
            <div className="pd-fgrid grid grid-cols-1 sm:grid-cols-2">
              <div><label className={lbl}>Latest acceptable arrival (optional)</label>
                <input type="datetime-local" className={inp} value={latestArrival} onChange={(e) => setLatestArrival(e.target.value)} /></div>
              <div><label className={lbl}>Start preference</label>
                <select className={inp} value={startMode} onChange={(e) => setStartMode(e.target.value as "SPECIFIC" | "ASAP")}>{START_MODES.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select></div>
              <div><label className={lbl}>Arrival / flexibility</label>
                <select className={inp} value={arrivalFlex} onChange={(e) => setArrivalFlex(e.target.value)}>{ARRIVAL_FLEX.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select></div>
              <div className="sm:col-span-2"><label className={lbl}>Recurring days</label>
                <div className="flex flex-wrap gap-x-6 gap-y-2">
                  {FULL_DAYS.map((d) => {
                    const short = d.slice(0, 3);
                    return <label key={d} className="flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={days.includes(short)} onChange={() => setDays(toggle(days, short))} />{d}</label>;
                  })}
                </div></div>
              <div><label className={lbl}>Recurrence end date</label>
                <input type="date" className={inp} value={endDate} onChange={(e) => setEndDate(e.target.value)} /></div>
              <div><label className={lbl}>Shift type</label>
                <select className={inp} value={shiftType} onChange={(e) => setShiftType(e.target.value)}>{SHIFT_TYPES.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select></div>
            </div>
          </MoreDetails>
        </div>
      )}

      {key === "where" && (
        <div className="space-y-5">
          <p className="m-0 text-sm text-slate-500">Private location and who may respond.</p>
          {caseName && <p className="m-0 text-sm font-semibold text-slate-700">Linked to participant case: {caseName}</p>}
          <div className="pd-fgrid grid grid-cols-1 sm:grid-cols-2">
            <div><label className={lbl}>Branch *</label>
              <select className={inp} value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                {branches.length === 0 ? <option value="">No branches yet</option> : branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select></div>
            <div><label className={lbl}>Public suburb / postcode *</label>
              <input className={inp} value={publicLoc} onChange={(e) => {
                const v = e.target.value;
                const m = v.match(/^(.*?)[\s,]*(\d{4})?\s*$/);
                setPublicLoc(v); setSuburb((m?.[1] ?? v).trim()); setPostcode(m?.[2] ?? "");
              }} /></div>
            <div className="sm:col-span-2"><label className={lbl}>Private exact address *</label>
              <input className={inp} value={addressLine} onChange={(e) => setAddressLine(e.target.value)} />
              <p className="pd-note m-0 mt-1">Shared only at the permitted connection/confirmation stage.</p></div>
            <div><label className={lbl}>Distribution *</label>
              <select className={inp} value={distMode} onChange={(e) => setDistMode(e.target.value)}>{DISTRIBUTION_MODES.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select></div>
            <div className="sm:col-span-2"><label className={lbl}>Internal team to contact</label>
              {members.length === 0 ? <p className="m-0 text-sm text-slate-500">No internal team members yet. Add them from Internal Team.</p>
                : <div className="flex flex-wrap gap-x-6 gap-y-2">{members.map((m) => (
                  <label key={m.key} className="flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={internalTeam.includes(m.key)} onChange={() => setInternalTeam(toggle(internalTeam, m.key))} />{m.name}</label>
                ))}</div>}</div>
            <div><label className={lbl}>External audience</label>
              <select className={inp} value={audience} onChange={(e) => setAudience(e.target.value)}>{AUDIENCES.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select></div>
          </div>
          <MoreDetails open={!!moreOpen.where} onToggle={() => setMoreOpen({ ...moreOpen, where: !moreOpen.where })}>
            <div className="pd-fgrid grid grid-cols-1 sm:grid-cols-2">
              <div><label className={lbl}>Support setting</label>
                <select className={inp} value={supportSetting} onChange={(e) => {
                  const st = SUPPORT_SETTINGS.find((x) => x.v === e.target.value); if (!st) return;
                  setSupportSetting(st.v); setLocationType(st.mode); setDelivery(st.delivery);
                }}>{SUPPORT_SETTINGS.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select></div>
              <div><label className={lbl}>Travel radius (km)</label>
                <input type="number" min={0} className={inp} value={travelRadiusKm} onChange={(e) => setTravelRadiusKm(e.target.value.replace(/[^0-9]/g, ""))} /></div>
              <div><label className={lbl}>External escalation</label>
                <select className={inp} value={escalation} onChange={(e) => setEscalation(e.target.value)}>{ESCALATIONS.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select></div>
              <div><label className={lbl}>Matching</label>
                <select className={inp} value={matching} onChange={(e) => setMatching(e.target.value)}>{MATCHING.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select></div>
              <div className="sm:col-span-2"><label className={lbl}>Internal Provider notes</label>
                <textarea className={inp} rows={3} value={internalNotes} onChange={(e) => setInternalNotes(e.target.value)} /></div>
            </div>
          </MoreDetails>
        </div>
      )}

      {key === "review" && (
        <div className="space-y-5">
          <p className="m-0 text-sm text-slate-500">Check the public preview and commercial trigger before completing.</p>

          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-lg border p-4 text-sm font-bold" style={{ background: "#fff5f9", color: "#9d2250", borderColor: "#f4d5e2" }}>
              {allowance?.applies ? "Uses one once-only Provider Action when published" : "Included in your plan"}
            </div>
            {([
              ["What", [
                ["Request title", title.trim()], ["Request type", optLabel(REQUEST_TYPES, requestType)],
                ["Responsible administrator", admins.find((a) => a.user.id === adminId)?.user.name ?? owner], ["Workers required", workersRequired],
                ["Service category", DEMO_CATEGORIES.find((c) => c.v === catalogue.categoryId)?.l ?? category?.label ?? ""], ["Tasks and handover requirements", [...catalogue.tasks, catalogue.otherTask.trim()].filter(Boolean).join(", ")],
                ["Age group", optLabel(DEMO_AGE_GROUPS, ageGroup)], ["Communication and language needs", commNeeds.trim()], ["Mobility / manual handling", optLabel(MOBILITY_OPTIONS, mobility)],
                ["Transport required", optLabel(TRANSPORT_OPTIONS, transport)], ["Essential safety and environmental information", environmental.trim()],
                ["Private care / Participant notes", privateNotes.trim()], ["Private escalation contact / route", safetyCtx.escalationRoute.trim()],
                ["Essential skills and checks", skills.join(", ")], ["Experience", optLabel(EXPERIENCE, experience)], ["Required language / communication", langNeeds.trim()],
                ["Continuity preference", optLabel(CONTINUITY, continuity)], ["Onboarding requirement", optLabel(ONBOARDING, onboarding)],
                ["Rate basis", optLabel(RATE_BASES, rateBasis)], ["Offered rate AUD", funding.offeredRate], ["Engagement arrangement", optLabel(ENGAGEMENTS, engagementSel)],
                ["Travel / km payment", effectiveFunding.travelPayment ?? ""], ["Weekend / public holiday / overnight terms", (funding.rateNotes ?? "").trim()],
                ["Cancellation and minimum commitment", (funding.cancelConditions ?? "").trim()], ["Invoice route", optLabel(INVOICE_ROUTES, invoiceRoute)],
              ]],
              ["When", [
                ["Timing lane", name], ["Start date and time", startMode === "ASAP" ? "As soon as possible" : startAt], ["End date and time", endAt], ["Response deadline", responseDeadline],
                ["Latest acceptable arrival", latestArrival], ["Start preference", optLabel(START_MODES, startMode)], ["Arrival / flexibility", optLabel(ARRIVAL_FLEX, arrivalFlex)],
                ["Recurrence", pattern === "ONE_OFF" ? "One-off" : optLabel(RECURRENCES, frequency)], ["Recurring days", pattern === "ONE_OFF" ? "" : days.join(", ")],
                ["Recurrence end date", pattern === "ONE_OFF" ? "" : endDate], ["Shift type", optLabel(SHIFT_TYPES, shiftType)],
              ]],
              ["Where", [
                ["Branch", branches.find((b) => b.id === branchId)?.name ?? ""], ["Public suburb / postcode", publicLoc.trim()], ["Private exact address", addressLine.trim()],
                ["Support setting", optLabel(SUPPORT_SETTINGS.map((x) => ({ v: x.v, l: x.l })), supportSetting)], ["Travel radius (km)", travelRadiusKm],
                ["Distribution", optLabel(DISTRIBUTION_MODES, distMode)], ["Internal team to contact", members.filter((m) => internalTeam.includes(m.key)).map((m) => m.name).join(", ")],
                ["External escalation", optLabel(ESCALATIONS, escalation)], ["External audience", optLabel(AUDIENCES, audience)], ["Matching", optLabel(MATCHING, matching)],
                ["Internal Provider notes", internalNotes.trim()],
              ]],
            ] as [string, [string, string][]][]).map(([heading, rows]) => (
              <div key={heading} className="mb-6">
                <h3 className="m-0 mb-2 text-base font-semibold text-slate-900">{heading}</h3>
                {rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="pd-review-row"><span>{k}</span><span>{v}</span></div>)}
              </div>
            ))}
            <div className="pd-info-banner">Public preview excludes exact addresses, private care notes, escalation contacts and internal Provider notes. Evidence visibility follows the selected audience.</div>
            {distMode !== "EXTERNAL_NOW" && (
              <p className="m-0 rounded-lg border border-brand-200 bg-brand-50/50 px-3 py-2.5 text-xs text-slate-700">
                Publication trigger: nothing is published externally when you save. The selected team members are asked first. This request goes to external workers, and uses one action, only when you publish the saved draft yourself.
              </p>
            )}
            {allowance?.applies && (
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 m-0">
                {`Publishing uses one of your once-only Provider Actions (${allowance.remaining} of ${allowance.limit} remaining). Urgency never costs extra and drafts are free.`}
              </p>
            )}
            <CheckboxRow checked={authority && agreeShare} onChange={(v) => { setAuthority(v); setAgreeShare(v); }}
              label="I confirm these details are accurate, I have appropriate authority and consent, and I will update capacity or shift status when it changes." />
            {(tier === "ROUTINE" || tier === "LAST_MINUTE") && (
              <div className="rounded-lg border border-slate-200 px-3 py-2.5 space-y-2">
                <p className="text-xs font-semibold text-slate-700 m-0">Schedule instead of publishing now</p>
                <div className="flex flex-wrap items-center gap-2">
                  <input type="datetime-local" className={`${inp} w-60`} value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} />
                  <button
                    type="button"
                    disabled={saving || !scheduleAt || !authority || !agreeShare}
                    onClick={() => {
                      const at = new Date(scheduleAt);
                      if (!(at.getTime() > Date.now() + 60_000)) { setError("Choose a publish time in the future."); return; }
                      const start = effectiveStart();
                      if (start && at.getTime() >= start.getTime()) { setError("The publish time must be before the shift starts."); return; }
                      if (tier === "LAST_MINUTE" && start && start.getTime() - at.getTime() > 48 * 3600000) { setError("A Short Notice request can be published at most 48 hours before it starts."); return; }
                      void submit(true, at);
                    }}
                    className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                  >Schedule publish</button>
                </div>
                <p className="text-xs text-slate-500 m-0">Nothing is used until it publishes. If it cannot publish (for example your allowance has run out) it stays a draft and you are told.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </WizardScreen>
  );
}
