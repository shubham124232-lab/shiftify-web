// Types for the public (no-login) Live Shiftboard — GET /public/shiftboard.
// Kept separate from the authenticated live-dashboard job shape (job-card.tsx)
// since this response is deliberately a smaller, privacy-safe field set.

export type ShiftboardUrgency = "LAST_MINUTE" | "URGENT" | "SHORT_NOTICE" | "ROUTINE";
export type TimeOfDay = "MORNING" | "AFTERNOON" | "EVENING" | "OVERNIGHT";
export type DatePreset = "today" | "tomorrow" | "week" | "month";

export interface ShiftboardRequirements {
  driversLicence: boolean;
  vehicle: boolean;
  certIIIOrAbove: boolean;
  restrictivePractices: boolean;
  firstAid: boolean;
  alliedHealth: boolean;
}

export interface ShiftboardJob {
  id: string;
  title: string;
  category: string;
  subcategory: string | null;
  urgency: ShiftboardUrgency;
  shiftType: string | null;
  isRecurring: boolean;
  suburb: string;
  state: string;
  scheduledStartAt: string;
  scheduledEndAt: string;
  totalHours: number | null;
  budgetPerHour: number | null;
  totalBudget: number | null;
  budgetType: string | null;
  fundingType: string | null;
  createdAt: string;
  status: string;
  lat: number | null;
  lng: number | null;
  distanceKm: number | null;
  requirements: ShiftboardRequirements;
}

export type ShiftboardCounts = Record<"ALL" | ShiftboardUrgency, number>;

export interface ShiftboardResponse {
  jobs: ShiftboardJob[];
  total: number;
  page: number;
  limit: number;
  pages: number;
  counts: ShiftboardCounts;
}

export interface ShiftboardFilters {
  suburb: string;
  radiusKm: number;
  nearLat: number | null;
  nearLng: number | null;
  urgency: ShiftboardUrgency | "";
  category: string;
  shiftType: string;
  startFrom: string;
  startTo: string;
  // Relative range ("Today", "Next 7 days"), resolved to real dates at request
  // time so a saved search never goes stale. Optional because searches saved
  // before this field existed don't carry it.
  datePreset?: DatePreset | "";
  timeOfDay: TimeOfDay[];
  requirements: Partial<ShiftboardRequirements>;
  sortBy: "newest" | "urgency" | "startDate" | "nearest";
  page: number;
}

export const DEFAULT_SHIFTBOARD_FILTERS: ShiftboardFilters = {
  suburb: "",
  radiusKm: 25,
  nearLat: null,
  nearLng: null,
  urgency: "",
  category: "",
  shiftType: "",
  startFrom: "",
  startTo: "",
  datePreset: "",
  timeOfDay: [],
  requirements: {},
  sortBy: "urgency",
  page: 1,
};
