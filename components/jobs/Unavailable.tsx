// A worker who has taken other work, or is outside their hours, stays listed but can't be picked.
export type Unavailable = "BOOKED" | "OUTSIDE_HOURS" | null | undefined;

const LABEL = { BOOKED: "Booked elsewhere", OUTSIDE_HOURS: "Not available at this time" } as const;

export function UnavailableBadge({ reason }: { reason: Unavailable }) {
  if (!reason) return null;
  return <span className="ml-2 inline-block rounded-md bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-600">{LABEL[reason]}</span>;
}
