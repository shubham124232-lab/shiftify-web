// Offer response deadline (booking flow spec, 11 Dec 2026) — mirrors the backend's lib/offer-window.ts.
// Last Minute 5 min · Urgent 15 min · Short Notice 30 min · Routine 2 h, capped 30 min before the shift start (travel).
const MIN = 60_000;
const HOUR = 60 * MIN;
export const TRAVEL_BUFFER_MS = 30 * MIN;

export function offerWindowMs(start: Date, sentAt: Date): number {
  const h = (start.getTime() - sentAt.getTime()) / HOUR;
  if (h <= 2) return 5 * MIN;
  if (h <= 6) return 15 * MIN;
  if (h <= 48) return 30 * MIN;
  return 2 * HOUR;
}

export function offerDeadline(sentAt: string | Date, start: string | Date): Date {
  const s = new Date(sentAt), st = new Date(start);
  return new Date(Math.min(s.getTime() + offerWindowMs(st, s), st.getTime() - TRAVEL_BUFFER_MS));
}

export function respondByLabel(deadline: string | Date | null | undefined, now: Date = new Date()): string {
  if (!deadline) return "";
  const d = new Date(deadline);
  if (Number.isNaN(d.getTime())) return "";
  const when = d.toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  if (d <= now) return `Expired · ${when}`;
  return `Respond by ${when} (${timeLeftLabel(Math.round((d.getTime() - now.getTime()) / MIN))})`;
}

// "24 min left" / "5 h left" / "3 days left": long offer windows never read as "1437 min left".
export function timeLeftLabel(mins: number): string {
  return mins < 60 ? `${mins} min left` : mins < 48 * 60 ? `${Math.round(mins / 60)} h left` : `${Math.round(mins / 1440)} days left`;
}
