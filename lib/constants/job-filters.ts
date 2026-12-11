// Matches the backend's JobUrgency enum (LAST_MINUTE | URGENT | SHORT_NOTICE | ROUTINE).
export const URGENCY_TABS: { value: string; label: string }[] = [
  { value: "",            label: "All" },
  { value: "LAST_MINUTE",       label: "Last Minute" },
  { value: "URGENT",      label: "Urgent" },
  { value: "SHORT_NOTICE", label: "Short Notice" },
  { value: "ROUTINE",     label: "Routine" },
];

// Display label for a JobUrgency code (LAST_MINUTE -> "Last Minute"). Falls back to the code.
export function urgencyLabel(code: string | null | undefined): string {
  if (!code) return "";
  return URGENCY_TABS.find((t) => t.value === code)?.label ?? code.replace(/_/g, " ");
}

// `bg`/`color` are a soft chip pair (tinted background + readable ink on it).
// `solid` is the same tier as a filled surface — use it wherever the urgency
// colour becomes a background, rail or dot carrying white text, since `color`
// is an ink value there and can be indistinguishable from the card.
export interface UrgencyStyle { bg: string; color: string; solid: string }

export const URGENCY_STYLE: Record<string, UrgencyStyle> = {
  LAST_MINUTE:        { bg: "var(--td-rapid-soft)",   color: "var(--td-rapid)",   solid: "var(--td-rapid)" },
  URGENT:       { bg: "var(--td-urgent-soft)",  color: "var(--td-urgent)",  solid: "var(--td-urgent)" },
  SHORT_NOTICE:  { bg: "var(--td-lastmin-soft)", color: "var(--td-lastmin)", solid: "var(--td-lastmin)" },
  ROUTINE:      { bg: "var(--td-routine-soft)", color: "var(--td-routine)", solid: "var(--td-routine)" },
};

export const SHIFT_TYPE_LABELS: Record<string, string> = {
  STANDARD: "Standard", ACTIVE_OVERNIGHT: "Overnight", SLEEPOVER: "Sleepover",
  TWENTY_FOUR_HOUR: "24-Hour", DROP_IN: "Drop-in",
};

// Values must match Prisma's FundingType enum (SELF_MANAGED | PLAN_MANAGED | NDIA_MANAGED | ...)
export const FUNDING_LABELS: Record<string, string> = {
  SELF_MANAGED: "Self-managed", PLAN_MANAGED: "Plan-managed", NDIA_MANAGED: "NDIA-managed",
};

export const POSTED_WITHIN_OPTIONS = [
  { value: "", label: "Any time" },
  { value: "1", label: "Last 24 hours" },
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
];

// Values must match the backend's jobFiltersSchema sortBy enum (newest | urgency | startDate | bestMatch)
export const SORT_OPTIONS = [
  { value: "newest", label: "Most recent" },
  { value: "urgency", label: "Urgency" },
  { value: "startDate", label: "Start date" },
];

// SW Journey Window 16 sort set (Find Work). Values match the backend jobFiltersSchema sortBy enum.
export const WORKER_SORT_OPTIONS = [
  { value: "bestMatch", label: "Best match" },
  { value: "startDate", label: "Soonest" },
  { value: "nearest",   label: "Nearest" },
  { value: "newest",    label: "Newest" },
  { value: "rate",      label: "Rate" },
];

export const TIME_OF_DAY_FILTERS = [
  { value: "", label: "Any time" },
  { value: "MORNING", label: "Morning (6am – 12pm)" },
  { value: "AFTERNOON", label: "Afternoon (12 – 5pm)" },
  { value: "EVENING", label: "Evening (5 – 10pm)" },
  { value: "OVERNIGHT", label: "Overnight (10pm – 6am)" },
];

// ─── Public Live Shiftboard only (GET /public/shiftboard) ──────────────────
// Kept separate from SORT_OPTIONS/URGENCY_STYLE above — those are the
// authenticated dashboard's taxonomy and "nearest" only makes sense once a
// visitor's location is known, which the dashboard feed never has.

export const PUBLIC_SORT_OPTIONS = [
  { value: "urgency", label: "Urgency" },
  { value: "nearest", label: "Nearest" },
  { value: "newest", label: "Most recent" },
  { value: "startDate", label: "Start date" },
];

export const TIME_OF_DAY_OPTIONS: { value: "MORNING" | "AFTERNOON" | "EVENING" | "OVERNIGHT"; label: string }[] = [
  { value: "MORNING",   label: "Morning (6am – 12pm)" },
  { value: "AFTERNOON", label: "Afternoon (12pm – 6pm)" },
  { value: "EVENING",   label: "Evening (6pm – 12am)" },
  { value: "OVERNIGHT", label: "Overnight (12am – 6am)" },
];

// Matches the workerPreferences JSON keys the posting flow writes (see
// Web/components/jobs/post/shared.tsx buildWorkerPreferencesPayload and
// Web/lib/types/posting.ts ROUTINE_PREFERENCE_LABELS) — this is a job-side
// "this shift requires X" filter, not a worker-profile filter.
export const WORKER_REQUIREMENT_FILTERS: { value: string; label: string }[] = [
  { value: "driversLicence",       label: "Driver's licence" },
  { value: "vehicle",              label: "Own vehicle" },
  { value: "certIIIOrAbove",       label: "Cert III or above" },
  { value: "restrictivePractices", label: "Restrictive practices" },
  { value: "firstAid",             label: "First aid" },
  { value: "alliedHealth",         label: "Allied health background" },
];

// Labels of the requirements a job's workerPreferences marks as true (what the posting flow wrote).
export function requirementLabels(prefs: unknown): string[] {
  if (!prefs || typeof prefs !== "object") return [];
  const p = prefs as Record<string, unknown>;
  return WORKER_REQUIREMENT_FILTERS.filter((f) => p[f.value] === true).map((f) => f.label);
}

export const RADIUS_OPTIONS = [5, 10, 25, 50, 100];

export const DATE_PRESET_OPTIONS: { value: "" | "today" | "tomorrow" | "week" | "month"; label: string }[] = [
  { value: "",         label: "Any date" },
  { value: "today",    label: "Today" },
  { value: "tomorrow", label: "Tomorrow" },
  { value: "week",     label: "Next 7 days" },
  { value: "month",    label: "Next 30 days" },
];

// The shiftboard's plain-language category list. The endpoint takes a single
// `category`, so each label maps to its closest JOB_CATEGORIES value and the
// sidebar treats these as a pick-one list.
export const SHIFTBOARD_CATEGORY_FILTERS: { value: string; label: string }[] = [
  { value: "PERSONAL_CARE",        label: "Daily Living" },
  { value: "COMMUNITY_ACCESS",     label: "Community Access" },
  { value: "SOCIAL_RECREATIONAL",  label: "Social & Recreational" },
  { value: "HIGH_INTENSITY",       label: "High Support Needs" },
  { value: "NURSING_COMPLEX_CARE", label: "Complex Care" },
  { value: "BEHAVIOUR_SUPPORT",    label: "Behaviour Support" },
];

export const inp = "w-full h-9 px-2.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-brand-400 bg-white";
export const lbl = "block text-xs font-semibold text-slate-600 mb-1";
