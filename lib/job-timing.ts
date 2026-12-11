// Job category ("timing") windows for the posting wizards. They match the
// server's tier check: up to 2 hours, over 2–6 hours, over 6–48 hours, then Routine.

export type JobTiming = "LAST_MINUTE" | "URGENT" | "SHORT_NOTICE" | "ROUTINE";

export const JOB_TIMINGS: { key: JobTiming; label: string; range: string }[] = [
  { key: "LAST_MINUTE",       label: "Last Minute",     range: "within 2 hours" },
  { key: "URGENT",      label: "Urgent",       range: "in 2 to 6 hours" },
  { key: "SHORT_NOTICE", label: "Short Notice", range: "in 6 to 48 hours" },
  { key: "ROUTINE",     label: "Routine",      range: "in more than 48 hours" },
];

// Minutes from now: [earliest, latest] start for each category.
const WINDOW_MIN: Record<JobTiming, [number, number | null]> = {
  LAST_MINUTE:       [1, 120],
  URGENT:      [121, 360],
  SHORT_NOTICE: [361, 2880],
  ROUTINE:     [2881, null],
};
// Where a start lands when the category is picked first (stays inside its window).
const DEFAULT_START_MIN: Record<JobTiming, number> = { LAST_MINUTE: 45, URGENT: 240, SHORT_NOTICE: 1440, ROUTINE: 4320 };

/** "YYYY-MM-DDTHH:mm" in local time, the format a datetime-local input uses. */
export const toLocalInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export function timingForStart(start: string | Date): JobTiming {
  const minutes = (new Date(start).getTime() - Date.now()) / 60_000;
  if (minutes <= 120) return "LAST_MINUTE";
  if (minutes <= 360) return "URGENT";
  if (minutes <= 2880) return "SHORT_NOTICE";
  return "ROUTINE";
}

/** min/max values for the start input while a category is chosen. */
export function timingStartBounds(t: JobTiming, now = Date.now()): { min: string; max?: string } {
  const [lo, hi] = WINDOW_MIN[t];
  return { min: toLocalInput(new Date(now + lo * 60_000)), max: hi == null ? undefined : toLocalInput(new Date(now + hi * 60_000)) };
}

/** A start inside the window, rounded up to the next quarter hour. */
export function defaultStartFor(t: JobTiming, now = Date.now()): Date {
  const d = new Date(now + DEFAULT_START_MIN[t] * 60_000);
  d.setSeconds(0, 0);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15);
  return d;
}

/** True when the start falls inside the chosen category's window. */
export const startFitsTiming = (start: string, t: JobTiming) => new Date(start).getTime() > Date.now() && timingForStart(start) === t;

export const timingLabel = (t: JobTiming) => JOB_TIMINGS.find((x) => x.key === t)!;
